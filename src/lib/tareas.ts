import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { enviarCorreosPendientes } from "./correo";
import { cerrada, faseDe } from "./dominio";
import { diferenciaDias, fechaAISO, hoyISO } from "./fechas";
import { etiquetaEstado, type ListaSlug } from "./listas";
import { sincronizarCalendario, type ResumenSincronizacion } from "./outlook";
import { prisma } from "./prisma";

/**
 * Tareas periódicas (cada hora desde src/instrumentation.ts, o desde un cron externo
 * llamando a /api/tareas):
 *  - Recordatorio a los responsables antes de la fecha de fin (AVISO_DIAS_ANTES, por defecto «3,1,0»).
 *  - Aviso único cuando un elemento abierto supera su fecha de fin.
 *  - Envío de los correos pendientes y sincronización completa del calendario de Outlook.
 * Todo es idempotente: cada recordatorio tiene una clave única por usuario.
 */
export function diasAviso(): number[] {
  const lista = (process.env.AVISO_DIAS_ANTES || "3,1,0")
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 60);
  return [...new Set(lista)].sort((a, b) => a - b);
}

const formatoFecha = (iso: string) => iso.split("-").reverse().join("/");

export async function crearRecordatorios(hoy = hoyISO()): Promise<number> {
  const umbrales = diasAviso();
  const maximo = umbrales.at(-1) ?? 0;
  const personas = { select: { id: true, activo: true } } as const;
  const [expedientes, preacuerdos] = await Promise.all([
    prisma.expediente.findMany({ where: { fechaVencimiento: { not: null } }, include: { cliente: { select: { nombre: true } }, verificadores: personas, revisorTecnico: personas } }),
    prisma.preacuerdo.findMany({ where: { fechaVencimiento: { not: null } }, include: { cliente: { select: { nombre: true } }, asignados: personas } }),
  ]);
  const elementos: { lista: ListaSlug; id: number; codigo: string; estado: string; cliente: string | null; vencimiento: string; responsables: { id: number; activo: boolean }[] }[] = [
    ...expedientes.map((e) => ({
      lista: "expedientes" as const, id: e.id, codigo: e.numeroExpediente, estado: etiquetaEstado("expedientes", e.estado), cliente: e.cliente?.nombre ?? null,
      vencimiento: fechaAISO(e.fechaVencimiento)!, responsables: [...e.verificadores, ...(e.revisorTecnico ? [e.revisorTecnico] : [])],
    })),
    ...preacuerdos.map((p) => ({
      lista: "preacuerdos" as const, id: p.id, codigo: p.codigo, estado: etiquetaEstado("preacuerdos", p.estado), cliente: p.cliente?.nombre ?? null,
      vencimiento: fechaAISO(p.fechaVencimiento)!, responsables: p.asignados,
    })),
  ];

  const filas: Prisma.NotificacionCreateManyInput[] = [];
  for (const el of elementos) {
    if (cerrada(faseDe(el.lista, el.estado))) continue;
    const dias = diferenciaDias(hoy, el.vencimiento);
    if (dias > maximo) continue;
    const entidad = el.lista === "expedientes" ? "expediente" : "preacuerdo";
    const nombre = el.lista === "expedientes" ? "expediente" : "preacuerdo";
    const de = el.cliente ? ` (${el.cliente})` : "";
    let aviso: { tipo: string; clave: string; titulo: string; texto: string };
    if (dias < 0) {
      aviso = {
        tipo: "vencido",
        clave: `vencido:${entidad}:${el.id}:${el.vencimiento}`,
        titulo: `Vencido: ${el.codigo}`,
        texto: `El ${nombre} ${el.codigo}${de} tenía fecha de fin el ${formatoFecha(el.vencimiento)} y sigue en «${el.estado}». Revísalo o actualiza la fecha.`,
      };
    } else {
      // El umbral más pequeño que cubre los días que faltan: si el servidor estuvo parado el día exacto, el aviso sale igualmente
      const umbral = umbrales.find((u) => u >= dias)!;
      const cuando = dias === 0 ? "hoy" : dias === 1 ? "mañana" : `en ${dias} días`;
      aviso = {
        tipo: "recordatorio",
        clave: `recordatorio:${entidad}:${el.id}:${el.vencimiento}:${umbral}`,
        titulo: dias === 0 ? `Termina hoy: ${el.codigo}` : `Termina ${cuando}: ${el.codigo}`,
        texto: `Recordatorio: el ${nombre} ${el.codigo}${de} tiene que estar terminado ${cuando} (${formatoFecha(el.vencimiento)}). Estado actual: «${el.estado}».`,
      };
    }
    const destinatarios = el.responsables.filter((p, i, a) => p.activo && a.findIndex((x) => x.id === p.id) === i);
    for (const p of destinatarios) filas.push({ usuarioId: p.id, entidad, entidadId: el.id, ...aviso });
  }
  if (!filas.length) return 0;
  const r = await prisma.notificacion.createMany({ data: filas, skipDuplicates: true });
  return r.count;
}

export interface ResumenTareas {
  recordatorios: number;
  correos: number;
  calendario: ResumenSincronizacion;
  fecha: string;
}

let ultima: ResumenTareas | null = null;
let enCurso: Promise<ResumenTareas> | null = null;

export function ultimaEjecucion() {
  return ultima;
}

export function ejecutarTareas(): Promise<ResumenTareas> {
  enCurso ??= (async () => {
    try {
      const recordatorios = await crearRecordatorios();
      const correos = await enviarCorreosPendientes();
      const calendario = await sincronizarCalendario();
      ultima = { recordatorios, correos, calendario, fecha: new Date().toISOString() };
      return ultima;
    } finally {
      enCurso = null;
    }
  })();
  return enCurso;
}
