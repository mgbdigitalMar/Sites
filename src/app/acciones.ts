"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { empleadoParaAccion, ErrorAcceso, gestionParaAccion, usuarioPortal } from "@/lib/auth/dal";
import { enviarCorreosPendientes, reintentarCorreos as reintentar } from "@/lib/correo";
import { calendarioOutlookActivo, outlookConfigurado, probarOutlook, sincronizarCalendario, urlApp } from "@/lib/outlook";
import { ejecutarTareas } from "@/lib/tareas";
import { obtenerLista, type Lista } from "@/lib/listas";
import { prisma } from "@/lib/prisma";
import * as repo from "@/lib/repositorio";
import type { DetalleElemento, Resultado, ValorFormulario } from "@/lib/tipos";
import * as usuarios from "@/lib/usuarios";
import type { DatosUsuario } from "@/lib/usuarios";

const TAMANO_MAXIMO_ADJUNTO = 25 * 1024 * 1024;

function listaValida(slug: string): Lista {
  const lista = obtenerLista(slug);
  if (!lista) throw new repo.ErrorValidacion("Lista desconocida");
  return lista;
}

function idValido(id: unknown): number {
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) throw new repo.ErrorValidacion("Identificador no válido");
  return id;
}

function idsValidos(ids: unknown): number[] {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500) throw new repo.ErrorValidacion("Selección no válida");
  return ids.map(idValido);
}

async function ejecutar<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
  try {
    return { ok: true, datos: await fn() };
  } catch (e) {
    if (e instanceof repo.ErrorValidacion || e instanceof ErrorAcceso) return { ok: false, error: e.message };
    const codigo = (e as { code?: string }).code;
    if (codigo === "P2025") return { ok: false, error: "El elemento ya no existe." };
    if (codigo === "P2003" || codigo === "P2018") return { ok: false, error: "Alguna de las personas o clientes seleccionados ya no existe." };
    console.error(e);
    return { ok: false, error: "No se pudo completar la operación." };
  }
}

/** Todas las pantallas leen los datos desde el layout del panel: se refresca entero */
function refrescar() {
  revalidatePath("/", "layout");
}

/** Los correos de las notificaciones se envían después de responder */
function enviarCorreos() {
  after(() => enviarCorreosPendientes().catch((e) => console.error("Correo:", e)));
}

/** Después de responder: lleva los cambios de fechas, estado y asignaciones al calendario de Outlook */
function sincronizarOutlook(lista: Lista, ids: number[]) {
  after(async () => {
    try {
      await sincronizarCalendario({ lista: lista.slug, ids });
      // Un preacuerdo confirmado puede haber creado su expediente
      if (lista.slug === "preacuerdos") {
        const exp = await prisma.expediente.findMany({ where: { preacuerdoId: { in: ids } }, select: { id: true } });
        if (exp.length) await sincronizarCalendario({ lista: "expedientes", ids: exp.map((e) => e.id) });
      }
    } catch (e) {
      console.error("Outlook:", e);
    }
  });
}

// ─── Elementos ──────────────────────────────────────────────

export async function guardarElemento(
  slug: string,
  id: number | null,
  valores: Record<string, ValorFormulario>,
): Promise<Resultado<{ id: number; avisos: string[] }>> {
  return ejecutar(async () => {
    const u = await empleadoParaAccion();
    const lista = listaValida(slug);
    if (!valores || typeof valores !== "object") throw new repo.ErrorValidacion("Datos no válidos");
    const r = await repo.guardarElemento(lista, id === null ? null : idValido(id), valores, u);
    refrescar();
    enviarCorreos();
    sincronizarOutlook(lista, [r.id]);
    return r;
  });
}

export async function eliminarElementos(slug: string, ids: number[]): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await empleadoParaAccion();
    const lista = listaValida(slug);
    const validos = idsValidos(ids);
    await repo.eliminarElementos(lista, validos, u);
    refrescar();
    sincronizarOutlook(lista, validos);
    return undefined;
  });
}

export async function cargarDetalle(slug: string, id: number): Promise<Resultado<DetalleElemento>> {
  return ejecutar(async () => repo.detalleElemento(listaValida(slug), idValido(id), await empleadoParaAccion()));
}

// ─── Adjuntos ───────────────────────────────────────────────

export async function subirAdjuntos(slug: string, id: number, formData: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await empleadoParaAccion();
    const lista = listaValida(slug);
    const archivos = formData.getAll("archivos").filter((a): a is File => a instanceof File && a.size > 0);
    for (const archivo of archivos)
      if (archivo.size > TAMANO_MAXIMO_ADJUNTO) throw new repo.ErrorValidacion(`«${archivo.name}» supera el tamaño máximo de 25 MB.`);
    for (const archivo of archivos) await repo.crearAdjunto(lista, idValido(id), archivo, u);
    return undefined;
  });
}

export async function eliminarAdjunto(slug: string, idElemento: number, idAdjunto: number): Promise<Resultado> {
  return ejecutar(async () => {
    await repo.eliminarAdjunto(listaValida(slug), idValido(idElemento), idValido(idAdjunto), await empleadoParaAccion());
    return undefined;
  });
}

export async function publicarAdjunto(slug: string, idElemento: number, idAdjunto: number, visible: boolean): Promise<Resultado> {
  return ejecutar(async () => {
    await repo.publicarAdjunto(listaValida(slug), idValido(idElemento), idValido(idAdjunto), visible === true, await empleadoParaAccion());
    revalidatePath("/portal");
    enviarCorreos();
    return undefined;
  });
}

// ─── Comentarios ────────────────────────────────────────────

/** `paraCliente`: el comentario es un mensaje a la conversación con el cliente (lo ve en su portal y le llega por correo) */
export async function agregarComentario(slug: string, id: number, texto: string, paraCliente = false): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await empleadoParaAccion();
    if (typeof texto !== "string" || !texto.trim()) throw new repo.ErrorValidacion("Escribe un comentario.");
    if (texto.length > 10_000) throw new repo.ErrorValidacion("El comentario es demasiado largo.");
    await repo.crearComentario(listaValida(slug), idValido(id), texto.trim(), u, paraCliente === true);
    if (paraCliente === true) {
      revalidatePath("/portal");
      enviarCorreos();
    }
    return undefined;
  });
}

export async function eliminarComentario(slug: string, idElemento: number, idComentario: number): Promise<Resultado> {
  return ejecutar(async () => {
    await repo.eliminarComentario(listaValida(slug), idValido(idElemento), idValido(idComentario), await empleadoParaAccion());
    return undefined;
  });
}

// ─── Acciones rápidas (tablero, selección múltiple, plazos) ──

export async function cambiarProgreso(slug: string, ids: number[], progreso: string): Promise<Resultado<{ avisos: string[] }>> {
  return ejecutar(async () => {
    const u = await empleadoParaAccion();
    if (typeof progreso !== "string") throw new repo.ErrorValidacion("Estado no válido");
    const lista = listaValida(slug);
    const validos = idsValidos(ids);
    const avisos = await repo.cambiarProgreso(lista, validos, progreso, u);
    refrescar();
    enviarCorreos();
    sincronizarOutlook(lista, validos);
    return { avisos };
  });
}

export async function asignarPersona(slug: string, ids: number[], personaId: number): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await empleadoParaAccion();
    const lista = listaValida(slug);
    const validos = idsValidos(ids);
    await repo.asignarPersona(lista, validos, idValido(personaId), u);
    refrescar();
    enviarCorreos();
    sincronizarOutlook(lista, validos);
    return undefined;
  });
}

export async function cambiarDiasTrabajo(id: number, dias: number): Promise<Resultado> {
  return ejecutar(async () => {
    await repo.cambiarDiasTrabajo(idValido(id), Number(dias), await empleadoParaAccion());
    refrescar();
    enviarCorreos();
    sincronizarOutlook(listaValida("expedientes"), [idValido(id)]);
    return undefined;
  });
}

// ─── Festivos (gestión) ─────────────────────────────────────

export async function agregarFestivo(fecha: string, nombre: string): Promise<Resultado> {
  return ejecutar(async () => {
    await gestionParaAccion();
    await repo.agregarFestivo(String(fecha), String(nombre ?? "").trim());
    refrescar();
    return undefined;
  });
}

export async function quitarFestivo(fecha: string): Promise<Resultado> {
  return ejecutar(async () => {
    await gestionParaAccion();
    await repo.quitarFestivo(String(fecha));
    refrescar();
    return undefined;
  });
}

// ─── Notificaciones ─────────────────────────────────────────

/** Marca como leídas las notificaciones indicadas (o todas si no se indican) */
export async function marcarNotificaciones(ids: number[] | "todas"): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await empleadoParaAccion();
    const donde = ids === "todas" ? { usuarioId: u.id } : { usuarioId: u.id, id: { in: idsValidos(ids) } };
    await prisma.notificacion.updateMany({ where: donde, data: { leida: true } });
    refrescar();
    return undefined;
  });
}

export async function reintentarCorreos(): Promise<Resultado<{ enviados: number }>> {
  return ejecutar(async () => {
    await gestionParaAccion();
    const enviados = await reintentar();
    refrescar();
    return { enviados };
  });
}

// ─── Usuarios y clientes (administración y coordinación) ────

export async function guardarUsuario(id: number | null, datos: DatosUsuario): Promise<Resultado> {
  return ejecutar(async () => {
    const actor = await gestionParaAccion();
    const limpio: DatosUsuario = {
      nombre: String(datos?.nombre ?? ""),
      email: String(datos?.email ?? ""),
      rol: datos?.rol,
      clienteId: typeof datos?.clienteId === "number" ? datos.clienteId : null,
      activo: datos?.activo !== false,
      contrasena: typeof datos?.contrasena === "string" && datos.contrasena ? datos.contrasena : undefined,
    };
    if (id === null) await usuarios.crearUsuario(limpio, actor);
    else await usuarios.actualizarUsuario(idValido(id), limpio, actor);
    refrescar();
    return undefined;
  });
}

export async function restablecerContrasenaUsuario(id: number, nueva: string): Promise<Resultado> {
  return ejecutar(async () => {
    await usuarios.restablecerContrasena(idValido(id), String(nueva ?? ""), await gestionParaAccion());
    return undefined;
  });
}

export async function guardarClienteCatalogo(id: number | null, datos: { nombre: string; alias: string[]; activo: boolean }): Promise<Resultado> {
  return ejecutar(async () => {
    await gestionParaAccion();
    const alias = Array.isArray(datos?.alias) ? datos.alias.map(String) : [];
    await usuarios.guardarCliente(id === null ? null : idValido(id), { nombre: String(datos?.nombre ?? ""), alias, activo: datos?.activo !== false });
    refrescar();
    return undefined;
  });
}

// ─── Portal de clientes ─────────────────────────────────────

export async function marcarNovedadesPortal(): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await usuarioPortal();
    if (!u) throw new ErrorAcceso("Tu sesión ha caducado. Vuelve a iniciar sesión.");
    await prisma.notificacion.updateMany({ where: { usuarioId: u.id, leida: false }, data: { leida: true } });
    revalidatePath("/portal");
    return undefined;
  });
}

// ─── Calendario de Outlook ──────────────────────────────────

export interface EstadoCalendario {
  /** URL de suscripción iCal personal, si ya se ha generado */
  urlIcal: string | null;
  /** La sincronización directa con Outlook (Microsoft Graph) está activa */
  outlookDirecto: boolean;
  /** Eventos ya creados en su calendario de Outlook */
  eventos: number;
}

export async function estadoCalendario(): Promise<Resultado<EstadoCalendario>> {
  return ejecutar(async () => {
    const u = await empleadoParaAccion();
    const fila = await prisma.usuario.findUnique({ where: { id: u.id }, select: { tokenCalendario: true, _count: { select: { eventosOutlook: true } } } });
    return {
      urlIcal: fila?.tokenCalendario ? urlApp(`/ical/${fila.tokenCalendario}.ics`) : null,
      outlookDirecto: calendarioOutlookActivo(),
      eventos: fila?._count.eventosOutlook ?? 0,
    };
  });
}

/** Crea (o regenera, invalidando la anterior) la URL de suscripción iCal del usuario */
export async function generarEnlaceCalendario(): Promise<Resultado<string>> {
  return ejecutar(async () => {
    const u = await empleadoParaAccion();
    const token = randomBytes(24).toString("hex");
    await prisma.usuario.update({ where: { id: u.id }, data: { tokenCalendario: token } });
    return urlApp(`/ical/${token}.ics`);
  });
}

// ─── Automatizaciones (gestión) ─────────────────────────────

export async function ejecutarTareasAhora(): Promise<Resultado<{ recordatorios: number; correos: number; creados: number; actualizados: number; borrados: number; errores: number }>> {
  return ejecutar(async () => {
    await gestionParaAccion();
    const r = await ejecutarTareas();
    refrescar();
    return { recordatorios: r.recordatorios, correos: r.correos, ...r.calendario };
  });
}

export async function probarConexionOutlook(): Promise<Resultado<string>> {
  return ejecutar(async () => {
    await gestionParaAccion();
    if (!outlookConfigurado()) throw new repo.ErrorValidacion("Faltan las variables MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET o MS_REMITENTE en el servidor.");
    try {
      return await probarOutlook();
    } catch (e) {
      throw new repo.ErrorValidacion((e as Error).message);
    }
  });
}
