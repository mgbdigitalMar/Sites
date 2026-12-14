import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { enviarCorreoOutlook, outlookConfigurado } from "./outlook";
import { prisma } from "./prisma";

/**
 * Envío de los correos de las notificaciones.
 *  1. Outlook / Microsoft 365 mediante Microsoft Graph (MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET, MS_REMITENTE).
 *  2. Si no, SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM).
 * Sin ninguno, los correos quedan como «sin_smtp» (sin configurar) en la bandeja de salida
 * de Automatizaciones y se pueden reenviar cuando se configure.
 */
export function smtpConfigurado() {
  return !!process.env.SMTP_HOST && !!process.env.SMTP_FROM;
}

export function canalCorreo(): "outlook" | "smtp" | null {
  return outlookConfigurado() ? "outlook" : smtpConfigurado() ? "smtp" : null;
}

const escapar = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Plantilla HTML sencilla y compatible con Outlook (tablas y estilos en línea) */
function plantilla(nombre: string, titulo: string, texto: string, enlace: string) {
  const parrafos = escapar(texto).replace(/\n/g, "<br>");
  return `<!doctype html><html lang="es"><body style="margin:0;background:#eff0f5;font-family:Segoe UI,Arial,sans-serif;color:#071033">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eff0f5;padding:24px 0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px 16px 4px 16px;overflow:hidden">
<tr><td style="background:#071033;padding:18px 24px;color:#ffffff;font-size:15px;font-weight:600">Margube · Verificación de Ahorro Energético</td></tr>
<tr><td style="padding:24px">
<p style="margin:0 0 12px;font-size:14px">Hola, ${escapar(nombre.split(" ")[0])}:</p>
<p style="margin:0 0 8px;font-size:17px;font-weight:600">${escapar(titulo)}</p>
<p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:#2b3563">${parrafos}</p>
<a href="${enlace}" style="display:inline-block;background:#2251ff;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:18px 18px 6px 18px">Abrir en la web</a>
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #e3e5ef;font-size:12px;color:#56639a">Aviso automático. Puedes ver todos tus avisos en la campana de la web.</td></tr>
</table></td></tr></table></body></html>`;
}

let transporte: Transporter | null = null;
function obtenerTransporte() {
  if (!transporte) {
    const puerto = Number(process.env.SMTP_PORT || 587);
    transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: puerto,
      secure: puerto === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transporte;
}

export function urlAplicacion(ruta: string) {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return base + ruta;
}

// Un solo envío a la vez en este proceso: evita mandar dos veces la misma notificación
let enCurso: Promise<number> | null = null;

/** Envía los correos pendientes. Devuelve cuántos se enviaron. */
export function enviarCorreosPendientes(): Promise<number> {
  enCurso ??= (async () => {
    try {
      return await enviar();
    } finally {
      enCurso = null;
    }
  })();
  return enCurso;
}

async function enviar(): Promise<number> {
  const pendientes = await prisma.notificacion.findMany({
    where: { correo: "pendiente" },
    include: { usuario: { select: { email: true, nombre: true, activo: true, rol: true } } },
    orderBy: { id: "asc" },
    take: 100,
  });
  if (pendientes.length === 0) return 0;
  const canal = canalCorreo();
  if (!canal) {
    await prisma.notificacion.updateMany({ where: { id: { in: pendientes.map((p) => p.id) } }, data: { correo: "sin_smtp" } });
    return 0;
  }
  let enviados = 0;
  for (const n of pendientes) {
    if (!n.usuario.email || !n.usuario.activo) {
      await prisma.notificacion.update({ where: { id: n.id }, data: { correo: "no_aplica" } });
      continue;
    }
    const lista = n.entidad === "expediente" ? "expedientes" : "preacuerdos";
    const enlace = urlAplicacion(n.usuario.rol === "cliente" ? `/portal?trabajo=${lista}-${n.entidadId}` : `/listas/${lista}?elemento=${n.entidadId}`);
    const asunto = `[Margube] ${n.titulo}`;
    try {
      if (canal === "outlook") {
        await enviarCorreoOutlook({ para: n.usuario.email, nombre: n.usuario.nombre, asunto, html: plantilla(n.usuario.nombre, n.titulo, n.texto, enlace) });
      } else {
        await obtenerTransporte().sendMail({
          from: process.env.SMTP_FROM,
          to: `"${n.usuario.nombre.replace(/"/g, "")}" <${n.usuario.email}>`,
          subject: asunto,
          text: `Hola, ${n.usuario.nombre.split(" ")[0]}:\n\n${n.texto}\n\nAbrir: ${enlace}\n\n— Margube · Verificación de Ahorro Energético`,
          html: plantilla(n.usuario.nombre, n.titulo, n.texto, enlace),
        });
      }
      await prisma.notificacion.update({ where: { id: n.id }, data: { correo: "enviado", correoFecha: new Date(), correoError: null } });
      enviados++;
    } catch (e) {
      await prisma.notificacion.update({ where: { id: n.id }, data: { correo: "error", correoError: String((e as Error).message ?? e).slice(0, 2000) } });
    }
  }
  return enviados;
}

/** Vuelve a poner en cola los correos con error o sin SMTP y los envía */
export async function reintentarCorreos() {
  await prisma.notificacion.updateMany({ where: { correo: { in: ["error", "sin_smtp"] } }, data: { correo: "pendiente" } });
  return enviarCorreosPendientes();
}
