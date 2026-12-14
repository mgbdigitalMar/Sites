import "server-only";
import { createHash } from "node:crypto";
import { cerrada, faseDe } from "./dominio";
import { fechaAISO, hoyISO, sumarDias } from "./fechas";
import { etiquetaEstado, type ListaSlug } from "./listas";
import { prisma } from "./prisma";

/**
 * Integración con Outlook (Microsoft 365) mediante Microsoft Graph, con una aplicación
 * registrada en Entra ID (permisos de aplicación Mail.Send y Calendars.ReadWrite).
 *
 *   MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET  → credenciales de la aplicación
 *   MS_REMITENTE                                   → buzón desde el que se envían los avisos
 *   OUTLOOK_CALENDARIO=0                           → desactiva la sincronización del calendario
 *   OUTLOOK_RECORDATORIO_MINUTOS                   → antelación del recordatorio de Outlook (900 = 9:00 del día anterior)
 */
export function outlookConfigurado() {
  return !!(process.env.MS_TENANT_ID && process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET && process.env.MS_REMITENTE);
}

export function calendarioOutlookActivo() {
  return outlookConfigurado() && process.env.OUTLOOK_CALENDARIO !== "0";
}

const ZONA = process.env.APP_TIMEZONE || "Europe/Madrid";
/** Graph usa nombres de zona de Windows o IANA; IANA funciona en la API v1.0 */
const minutosRecordatorio = () => Number(process.env.OUTLOOK_RECORDATORIO_MINUTOS || 900);

// ─── Cliente de Graph ───────────────────────────────────────

let token: { valor: string; caduca: number } | null = null;

async function tokenGraph(): Promise<string> {
  if (token && token.caduca > Date.now() + 60_000) return token.valor;
  const r = await fetch(`https://login.microsoftonline.com/${process.env.MS_TENANT_ID}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.MS_CLIENT_ID!,
      client_secret: process.env.MS_CLIENT_SECRET!,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
  });
  const datos = (await r.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!r.ok || !datos.access_token) throw new Error(`Microsoft Entra ID: ${datos.error_description?.split("\r\n")[0] ?? r.statusText}`);
  token = { valor: datos.access_token, caduca: Date.now() + (datos.expires_in ?? 3600) * 1000 };
  return token.valor;
}

export class ErrorGraph extends Error {
  constructor(
    public estado: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

async function graph<T = unknown>(metodo: "GET" | "POST" | "PATCH" | "DELETE", ruta: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(`https://graph.microsoft.com/v1.0${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${await tokenGraph()}`, "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  if (r.status === 204 || r.status === 202) return undefined as T;
  const texto = await r.text();
  if (!r.ok) {
    let mensaje = r.statusText;
    try {
      mensaje = (JSON.parse(texto) as { error?: { message?: string } }).error?.message ?? mensaje;
    } catch {}
    throw new ErrorGraph(r.status, `Microsoft Graph (${r.status}): ${mensaje}`);
  }
  return (texto ? JSON.parse(texto) : undefined) as T;
}

const usuarioGraph = (email: string) => `/users/${encodeURIComponent(email)}`;

// ─── Correo ─────────────────────────────────────────────────

export async function enviarCorreoOutlook(m: { para: string; nombre: string; asunto: string; html: string }) {
  await graph("POST", `${usuarioGraph(process.env.MS_REMITENTE!)}/sendMail`, {
    message: {
      subject: m.asunto,
      body: { contentType: "HTML", content: m.html },
      toRecipients: [{ emailAddress: { address: m.para, name: m.nombre } }],
    },
    saveToSentItems: false,
  });
}

/** Prueba la conexión: pide un token y lee el buzón remitente */
export async function probarOutlook(): Promise<string> {
  const u = await graph<{ displayName?: string; mail?: string }>("GET", `${usuarioGraph(process.env.MS_REMITENTE!)}?$select=displayName,mail`);
  return `${u.displayName ?? ""} <${u.mail ?? process.env.MS_REMITENTE}>`;
}

// ─── Calendario ─────────────────────────────────────────────

type TipoEvento = "vence" | "inicio";

interface EventoDeseado {
  usuarioId: number;
  email: string;
  entidad: "preacuerdo" | "expediente";
  entidadId: number;
  tipo: TipoEvento;
  fecha: string;
  asunto: string;
  html: string;
  recordatorio: boolean;
}

interface ElementoCalendario {
  lista: ListaSlug;
  id: number;
  codigo: string;
  estado: string;
  cliente: string | null;
  inicio: string | null;
  vencimiento: string | null;
  responsables: { id: number; email: string | null; activo: boolean }[];
}

const personas = { select: { id: true, email: true, activo: true } } as const;

async function cargarElementos(filtro?: { entidad: "preacuerdo" | "expediente"; ids: number[] }): Promise<ElementoCalendario[]> {
  const out: ElementoCalendario[] = [];
  if (!filtro || filtro.entidad === "expediente") {
    const filas = await prisma.expediente.findMany({
      where: filtro ? { id: { in: filtro.ids } } : undefined,
      include: { cliente: { select: { nombre: true } }, verificadores: personas, revisorTecnico: personas },
    });
    for (const e of filas)
      out.push({
        lista: "expedientes",
        id: e.id,
        codigo: e.numeroExpediente,
        estado: etiquetaEstado("expedientes", e.estado),
        cliente: e.cliente?.nombre ?? null,
        inicio: fechaAISO(e.fechaInicio),
        vencimiento: fechaAISO(e.fechaVencimiento),
        responsables: [...e.verificadores, ...(e.revisorTecnico ? [e.revisorTecnico] : [])],
      });
  }
  if (!filtro || filtro.entidad === "preacuerdo") {
    const filas = await prisma.preacuerdo.findMany({
      where: filtro ? { id: { in: filtro.ids } } : undefined,
      include: { cliente: { select: { nombre: true } }, asignados: personas },
    });
    for (const p of filas)
      out.push({
        lista: "preacuerdos",
        id: p.id,
        codigo: p.codigo,
        estado: etiquetaEstado("preacuerdos", p.estado),
        cliente: p.cliente?.nombre ?? null,
        inicio: fechaAISO(p.fechaInicio),
        vencimiento: fechaAISO(p.fechaVencimiento),
        responsables: p.asignados,
      });
  }
  return out;
}

const escapar = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function urlApp(ruta: string) {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "") + ruta;
}

function eventosDeseados(el: ElementoCalendario): EventoDeseado[] {
  if (cerrada(faseDe(el.lista, el.estado))) return [];
  const entidad = el.lista === "expedientes" ? "expediente" : "preacuerdo";
  const nombre = el.lista === "expedientes" ? "Expediente" : "Preacuerdo";
  const enlace = urlApp(`/listas/${el.lista}?elemento=${el.id}`);
  const cuerpo = (titulo: string) =>
    `<p><strong>${escapar(titulo)}</strong></p><p>${nombre}: ${escapar(el.codigo)}<br>Cliente: ${escapar(el.cliente ?? "—")}<br>Estado: ${escapar(el.estado)}</p>` +
    `<p><a href="${enlace}">Abrir en la web de Margube</a></p><p style="color:#56639a;font-size:12px">Evento sincronizado automáticamente. Los cambios hechos aquí se sobrescriben.</p>`;
  const out: EventoDeseado[] = [];
  const destinatarios = el.responsables.filter((p) => p.activo && p.email).filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i);
  for (const p of destinatarios) {
    if (el.vencimiento)
      out.push({
        usuarioId: p.id, email: p.email!, entidad, entidadId: el.id, tipo: "vence", fecha: el.vencimiento,
        asunto: `⏰ Fin previsto: ${el.codigo}${el.cliente ? ` · ${el.cliente}` : ""}`,
        html: cuerpo(`Fecha de fin prevista del ${nombre.toLowerCase()} ${el.codigo}`),
        recordatorio: true,
      });
    if (el.inicio && el.inicio !== el.vencimiento)
      out.push({
        usuarioId: p.id, email: p.email!, entidad, entidadId: el.id, tipo: "inicio", fecha: el.inicio,
        asunto: `▶ Inicio: ${el.codigo}${el.cliente ? ` · ${el.cliente}` : ""}`,
        html: cuerpo(`Inicio del ${nombre.toLowerCase()} ${el.codigo}`),
        recordatorio: false,
      });
  }
  return out;
}

const firmaDe = (e: EventoDeseado) => createHash("sha256").update(JSON.stringify([e.fecha, e.asunto, e.html, e.recordatorio, minutosRecordatorio()])).digest("hex").slice(0, 64);

function cuerpoEvento(e: EventoDeseado) {
  return {
    subject: e.asunto,
    body: { contentType: "HTML", content: e.html },
    start: { dateTime: `${e.fecha}T00:00:00`, timeZone: ZONA },
    end: { dateTime: `${sumarDias(e.fecha, 1)}T00:00:00`, timeZone: ZONA },
    isAllDay: true,
    showAs: "free",
    isReminderOn: e.recordatorio,
    reminderMinutesBeforeStart: e.recordatorio ? minutosRecordatorio() : 0,
    categories: ["Margube"],
  };
}

let sincronizando: Promise<ResumenSincronizacion> | null = null;

export interface ResumenSincronizacion {
  creados: number;
  actualizados: number;
  borrados: number;
  errores: number;
}

/**
 * Lleva al calendario de Outlook de cada responsable la fecha de fin (con recordatorio)
 * y la de inicio de sus elementos abiertos. Sin argumentos sincroniza todo; con
 * `objetivo`, solo esos elementos (tras guardarlos). Los eventos de elementos cerrados,
 * eliminados o reasignados se borran.
 */
export async function sincronizarCalendario(objetivo?: { lista: ListaSlug; ids: number[] }): Promise<ResumenSincronizacion> {
  const vacio = { creados: 0, actualizados: 0, borrados: 0, errores: 0 };
  if (!calendarioOutlookActivo()) return vacio;
  // Las sincronizaciones se encadenan para no escribir dos veces el mismo evento
  const anterior = sincronizando ?? Promise.resolve(vacio);
  const actual = anterior.catch(() => vacio).then(() => sincronizar(objetivo));
  sincronizando = actual.finally(() => {
    if (sincronizando === actual) sincronizando = null;
  }) as Promise<ResumenSincronizacion>;
  return actual;
}

async function sincronizar(objetivo?: { lista: ListaSlug; ids: number[] }): Promise<ResumenSincronizacion> {
  const r = { creados: 0, actualizados: 0, borrados: 0, errores: 0 };
  const entidad = objetivo ? (objetivo.lista === "expedientes" ? "expediente" : "preacuerdo") : undefined;
  const elementos = await cargarElementos(objetivo ? { entidad: entidad!, ids: objetivo.ids } : undefined);
  const deseados = elementos.flatMap(eventosDeseados);
  const existentes = await prisma.eventoOutlook.findMany({
    where: objetivo ? { entidad, entidadId: { in: objetivo.ids } } : undefined,
    include: { usuario: { select: { email: true } } },
  });
  const clave = (e: { usuarioId: number; entidad: string; entidadId: number; tipo: string }) => `${e.usuarioId}|${e.entidad}|${e.entidadId}|${e.tipo}`;
  const porClave = new Map(existentes.map((e) => [clave(e), e]));
  const hoy = hoyISO();

  for (const d of deseados) {
    const firma = firmaDe(d);
    const previo = porClave.get(clave(d));
    porClave.delete(clave(d));
    if (previo && previo.firma === firma && previo.graphId && !previo.error) continue;
    // No se crean eventos de fechas ya pasadas (sí se mantienen los que existían)
    if (!previo && d.fecha < sumarDias(hoy, -1)) continue;
    try {
      let graphId = previo?.graphId ?? null;
      if (graphId) {
        try {
          await graph("PATCH", `${usuarioGraph(d.email)}/events/${encodeURIComponent(graphId)}`, cuerpoEvento(d));
          r.actualizados++;
        } catch (e) {
          if (!(e instanceof ErrorGraph && e.estado === 404)) throw e;
          graphId = null; // lo borraron en Outlook: se vuelve a crear
        }
      }
      if (!graphId) {
        const creado = await graph<{ id: string }>("POST", `${usuarioGraph(d.email)}/events`, cuerpoEvento(d));
        graphId = creado.id;
        r.creados++;
      }
      await prisma.eventoOutlook.upsert({
        where: { usuarioId_entidad_entidadId_tipo: { usuarioId: d.usuarioId, entidad: d.entidad, entidadId: d.entidadId, tipo: d.tipo } },
        create: { usuarioId: d.usuarioId, entidad: d.entidad, entidadId: d.entidadId, tipo: d.tipo, graphId, firma, error: null },
        update: { graphId, firma, error: null },
      });
    } catch (e) {
      r.errores++;
      const mensaje = String((e as Error).message ?? e).slice(0, 2000);
      await prisma.eventoOutlook.upsert({
        where: { usuarioId_entidad_entidadId_tipo: { usuarioId: d.usuarioId, entidad: d.entidad, entidadId: d.entidadId, tipo: d.tipo } },
        create: { usuarioId: d.usuarioId, entidad: d.entidad, entidadId: d.entidadId, tipo: d.tipo, graphId: previo?.graphId ?? null, firma: "", error: mensaje },
        update: { error: mensaje },
      });
    }
  }

  // Lo que sobra: elementos cerrados, eliminados, sin fecha o reasignados
  for (const sobra of porClave.values()) {
    try {
      if (sobra.graphId && sobra.usuario.email) {
        try {
          await graph("DELETE", `${usuarioGraph(sobra.usuario.email)}/events/${encodeURIComponent(sobra.graphId)}`);
        } catch (e) {
          if (!(e instanceof ErrorGraph && e.estado === 404)) throw e;
        }
      }
      await prisma.eventoOutlook.delete({ where: { id: sobra.id } });
      r.borrados++;
    } catch (e) {
      r.errores++;
      await prisma.eventoOutlook.update({ where: { id: sobra.id }, data: { error: String((e as Error).message ?? e).slice(0, 2000) } });
    }
  }
  return r;
}
