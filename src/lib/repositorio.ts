import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./prisma";
import { fechaAISO, hoyISO, isoAFecha, sumarDias } from "./fechas";
import { PROGRESO_PAUSA } from "./dominio";
import { contarLaborables, enesimoLaborable } from "./plazos";
import type { Campo, Lista, ListaSlug } from "./listas";
import type { AdjuntoInfo, ComentarioInfo, Elemento, PersonaRef, Valor, ValorFormulario } from "./tipos";

const soloNombre = { select: { id: true, nombre: true } } as const;

/** Columna de Adjunto / Comentario que apunta a un elemento de cada lista. */
const CLAVE_ELEMENTO = {
  "seguimiento-verificacion": "verificacionId",
  "seguimiento-preacuerdo": "preacuerdoId",
} as const satisfies Record<ListaSlug, string>;

export class ErrorValidacion extends Error {}

// ─── Lectura ────────────────────────────────────────────────

export async function listarElementos(lista: Lista): Promise<Elemento[]> {
  const filas =
    lista.slug === "seguimiento-verificacion"
      ? await prisma.seguimientoVerificacion.findMany({
          include: { verificadores: soloNombre, revisorTecnico: soloNombre },
          orderBy: { id: "asc" },
        })
      : await prisma.seguimientoPreacuerdo.findMany({
          include: { asignadoA: soloNombre },
          orderBy: { id: "asc" },
        });
  return filas.map((fila) => normalizar(lista, fila as unknown as Record<string, unknown>));
}

function normalizar(lista: Lista, fila: Record<string, unknown>): Elemento {
  const valores: Record<string, Valor> = {};
  for (const campo of lista.campos) {
    const bruto = fila[campo.clave];
    switch (campo.tipo) {
      case "fecha":
        valores[campo.clave] = fechaAISO(bruto as Date | null);
        break;
      case "personas":
        valores[campo.clave] = [...((bruto as PersonaRef[] | undefined) ?? [])].sort((a, b) =>
          a.nombre.localeCompare(b.nombre, "es"),
        );
        break;
      case "persona":
        valores[campo.clave] = (bruto as PersonaRef | null) ?? null;
        break;
      default:
        valores[campo.clave] = (bruto as Valor) ?? null;
    }
  }
  return {
    id: fila.id as number,
    valores,
    meta: { creado: (fila.creado as Date).toISOString(), modificado: (fila.modificado as Date).toISOString() },
  };
}

export async function detalleElemento(
  lista: Lista,
  id: number,
): Promise<{ adjuntos: AdjuntoInfo[]; comentarios: ComentarioInfo[] }> {
  const donde = { [CLAVE_ELEMENTO[lista.slug]]: id };
  const [adjuntos, comentarios] = await Promise.all([
    prisma.adjunto.findMany({
      where: donde,
      select: { id: true, nombre: true, tamano: true, creado: true },
      orderBy: { nombre: "asc" },
    }),
    prisma.comentario.findMany({ where: donde, orderBy: { creado: "desc" } }),
  ]);
  return {
    adjuntos: adjuntos.map((a) => ({ ...a, creado: a.creado.toISOString() })),
    comentarios: comentarios.map((c) => ({ id: c.id, texto: c.texto, autor: c.autor, creado: c.creado.toISOString() })),
  };
}

// ─── Escritura de elementos ─────────────────────────────────

const esquemaFecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida");
const esquemaIdPersona = z.number().int().positive();

/** Convierte y valida el valor de un campo enviado desde el formulario. */
function convertir(campo: Campo, valor: ValorFormulario | undefined): unknown {
  const vacio = valor === null || valor === undefined || valor === "";
  const error = (msg: string) => new ErrorValidacion(`${campo.etiqueta}: ${msg}`);

  switch (campo.tipo) {
    case "texto": {
      const texto = vacio ? "" : String(valor).trim();
      if (campo.obligatorio && !texto) throw error("este campo es obligatorio");
      if (texto.length > 255) throw error("máximo 255 caracteres");
      return texto || null;
    }
    case "textoLargo": {
      const texto = vacio ? "" : String(valor);
      if (campo.obligatorio && !texto.trim()) throw error("este campo es obligatorio");
      return texto.trim() ? texto : null;
    }
    case "numero": {
      if (vacio) return null;
      const n = typeof valor === "number" ? valor : Number(String(valor).replace(",", "."));
      if (!Number.isFinite(n)) throw error("debe ser un número");
      return n;
    }
    case "fecha": {
      if (vacio) return null;
      const r = esquemaFecha.safeParse(valor);
      if (!r.success || Number.isNaN(isoAFecha(r.data).getTime())) throw error("fecha no válida");
      return isoAFecha(r.data);
    }
    case "sino":
      return valor === true;
    case "opcion": {
      if (vacio) return null;
      const texto = String(valor);
      if (!campo.opciones?.includes(texto)) throw error(`opción no válida "${texto}"`);
      return texto;
    }
    case "persona": {
      if (vacio) return null;
      const r = esquemaIdPersona.safeParse(valor);
      if (!r.success) throw error("persona no válida");
      return r.data;
    }
    case "personas": {
      const r = z.array(esquemaIdPersona).safeParse(vacio ? [] : valor);
      if (!r.success) throw error("personas no válidas");
      return [...new Set(r.data)];
    }
  }
}

function construirDatos(lista: Lista, valores: Record<string, ValorFormulario>, modo: "crear" | "editar") {
  const datos: Record<string, unknown> = {};
  for (const campo of lista.campos) {
    const valor = convertir(campo, valores[campo.clave]);
    if (campo.tipo === "persona") {
      datos[`${campo.clave}Id`] = valor;
    } else if (campo.tipo === "personas") {
      const ids = (valor as number[]).map((id) => ({ id }));
      datos[campo.clave] = modo === "crear" ? { connect: ids } : { set: ids };
    } else {
      datos[campo.clave] = valor;
    }
  }
  return datos;
}

export async function crearElemento(lista: Lista, valores: Record<string, ValorFormulario>): Promise<number> {
  const datos = construirDatos(lista, valores, "crear");
  if (lista.slug === "seguimiento-verificacion") await aplicarReglasVerificacion(null, datos);
  const creado =
    lista.slug === "seguimiento-verificacion"
      ? await prisma.seguimientoVerificacion.create({
          data: datos as Prisma.SeguimientoVerificacionUncheckedCreateInput,
          select: { id: true },
        })
      : await prisma.seguimientoPreacuerdo.create({
          data: datos as Prisma.SeguimientoPreacuerdoUncheckedCreateInput,
          select: { id: true },
        });
  return creado.id;
}

export async function actualizarElemento(lista: Lista, id: number, valores: Record<string, ValorFormulario>) {
  const datos = construirDatos(lista, valores, "editar");
  if (lista.slug === "seguimiento-verificacion") {
    const antes = await prisma.seguimientoVerificacion.findUnique({ where: { id }, select: { progreso: true } });
    await aplicarReglasVerificacion(antes?.progreso ?? null, datos);
    await prisma.seguimientoVerificacion.update({
      where: { id },
      data: datos as Prisma.SeguimientoVerificacionUncheckedUpdateInput,
    });
  } else {
    await prisma.seguimientoPreacuerdo.update({
      where: { id },
      data: datos as Prisma.SeguimientoPreacuerdoUncheckedUpdateInput,
    });
  }
}

export async function eliminarElemento(lista: Lista, id: number) {
  // Los adjuntos y comentarios se eliminan en cascada.
  if (lista.slug === "seguimiento-verificacion") {
    await prisma.seguimientoVerificacion.delete({ where: { id } });
  } else {
    await prisma.seguimientoPreacuerdo.delete({ where: { id } });
  }
}

// ─── Adjuntos y comentarios ─────────────────────────────────

export async function crearAdjunto(lista: Lista, id: number, archivo: File) {
  const contenido = new Uint8Array(await archivo.arrayBuffer());
  await prisma.adjunto.create({
    data: {
      nombre: archivo.name.slice(0, 255),
      tipoMime: (archivo.type || "application/octet-stream").slice(0, 255),
      tamano: contenido.byteLength,
      contenido,
      [CLAVE_ELEMENTO[lista.slug]]: id,
    },
  });
}

export async function eliminarAdjunto(lista: Lista, idElemento: number, idAdjunto: number) {
  await prisma.adjunto.deleteMany({ where: { id: idAdjunto, [CLAVE_ELEMENTO[lista.slug]]: idElemento } });
}

export async function crearComentario(lista: Lista, id: number, autor: string, texto: string) {
  await prisma.comentario.create({
    data: { autor: autor.slice(0, 255), texto, [CLAVE_ELEMENTO[lista.slug]]: id },
  });
}

export async function eliminarComentario(lista: Lista, idElemento: number, idComentario: number) {
  await prisma.comentario.deleteMany({ where: { id: idComentario, [CLAVE_ELEMENTO[lista.slug]]: idElemento } });
}

// ─── Reglas de plazo de «Seguimiento Verificación» ──────────
//
// Sustituyen a los flujos que mantenían DiasPausados, FechaPausa,
// FechaFinPrevista y Fecha FINALIZADO en SharePoint:
//  - Al pasar a «Parado» se anota FechaPausa (si estaba vacía).
//  - Al salir de «Parado» se suman a DiasPausados los laborables en pausa
//    (desde FechaPausa hasta ayer) y se vacía FechaPausa.
//  - Con Fecha de inicio y DiasTrabajo se recalcula FechaFinPrevista:
//    inicio + DiasTrabajo + DiasPausados laborables.
//  - Al pasar a «Finalizado» se anota Fecha FINALIZADO si estaba vacía.

export async function obtenerFestivos(): Promise<Set<string>> {
  const filas = await prisma.festivo.findMany({ select: { fecha: true } });
  return new Set(filas.map((f) => fechaAISO(f.fecha)!));
}

async function aplicarReglasVerificacion(progresoAntes: string | null, datos: Record<string, unknown>) {
  const { pausa, finalizado } = PROGRESO_PAUSA["seguimiento-verificacion"];
  const hoy = hoyISO();
  const festivos = await obtenerFestivos();
  const progreso = datos.progreso as string | null;
  const iso = (v: unknown) => (v instanceof Date ? fechaAISO(v) : null);

  if (progreso === pausa && progresoAntes !== pausa && !datos.fechaPausa) {
    datos.fechaPausa = isoAFecha(hoy);
  }
  if (progresoAntes === pausa && progreso !== pausa) {
    const desde = iso(datos.fechaPausa);
    const ayer = sumarDias(hoy, -1);
    const dias = desde && desde <= ayer ? contarLaborables(desde, ayer, festivos) : 0;
    datos.diasPausados = ((datos.diasPausados as number | null) ?? 0) + dias;
    datos.fechaPausa = null;
  }
  if (progreso === finalizado && !datos.fechaFinalizadoVerificacion) {
    datos.fechaFinalizadoVerificacion = isoAFecha(hoy);
  }
  const inicio = iso(datos.fechaInicio);
  const dias = datos.diasTrabajo as number | null;
  if (inicio && dias && dias > 0) {
    const pausados = Math.round((datos.diasPausados as number | null) ?? 0);
    datos.fechaFinPrevista = isoAFecha(enesimoLaborable(inicio, Math.round(dias) + pausados, festivos));
  }
}

/** Cambia solo el progreso (tablero, acciones en bloque, pausar y reanudar) */
export async function cambiarProgreso(lista: Lista, ids: number[], progreso: string) {
  const campo = lista.campos.find((c) => c.clave === "progreso")!;
  if (!campo.opciones?.includes(progreso)) throw new ErrorValidacion(`Progreso no válido "${progreso}"`);
  for (const id of ids) {
    if (lista.slug === "seguimiento-verificacion") {
      const fila = await prisma.seguimientoVerificacion.findUnique({ where: { id } });
      if (!fila) continue;
      const datos: Record<string, unknown> = { ...fila, progreso };
      await aplicarReglasVerificacion(fila.progreso, datos);
      await prisma.seguimientoVerificacion.update({
        where: { id },
        data: {
          progreso,
          fechaPausa: datos.fechaPausa as Date | null,
          diasPausados: datos.diasPausados as number | null,
          fechaFinPrevista: datos.fechaFinPrevista as Date | null,
          fechaFinalizadoVerificacion: datos.fechaFinalizadoVerificacion as Date | null,
        },
      });
    } else {
      await prisma.seguimientoPreacuerdo.update({ where: { id }, data: { progreso } });
    }
  }
}

/** Cambia los días de trabajo de una verificación y recalcula su fecha fin prevista */
export async function cambiarDiasTrabajo(id: number, dias: number) {
  if (!Number.isFinite(dias) || dias < 1 || dias > 500) throw new ErrorValidacion("Los días de trabajo deben estar entre 1 y 500.");
  const fila = await prisma.seguimientoVerificacion.findUnique({ where: { id } });
  if (!fila) throw new ErrorValidacion("El elemento ya no existe.");
  const datos: Record<string, unknown> = { ...fila, diasTrabajo: dias };
  await aplicarReglasVerificacion(fila.progreso, datos);
  await prisma.seguimientoVerificacion.update({ where: { id }, data: { diasTrabajo: dias, fechaFinPrevista: datos.fechaFinPrevista as Date | null } });
}

/** Asigna responsables en bloque (Verificador@ o Asignado a) */
export async function asignarPersona(lista: Lista, ids: number[], personaId: number) {
  for (const id of ids) {
    if (lista.slug === "seguimiento-verificacion") {
      await prisma.seguimientoVerificacion.update({ where: { id }, data: { verificadores: { connect: { id: personaId } } } });
    } else {
      await prisma.seguimientoPreacuerdo.update({ where: { id }, data: { asignadoA: { connect: { id: personaId } } } });
    }
  }
}

export async function eliminarElementos(lista: Lista, ids: number[]) {
  if (lista.slug === "seguimiento-verificacion") await prisma.seguimientoVerificacion.deleteMany({ where: { id: { in: ids } } });
  else await prisma.seguimientoPreacuerdo.deleteMany({ where: { id: { in: ids } } });
}

// ─── Festivos ───────────────────────────────────────────────

export async function listarFestivos() {
  const filas = await prisma.festivo.findMany({ orderBy: { fecha: "asc" } });
  return filas.map((f) => ({ fecha: fechaAISO(f.fecha)!, nombre: f.nombre }));
}

export async function agregarFestivo(fecha: string, nombre: string) {
  if (!esquemaFecha.safeParse(fecha).success) throw new ErrorValidacion("Fecha no válida");
  await prisma.festivo.upsert({ where: { fecha: isoAFecha(fecha) }, update: { nombre: nombre.slice(0, 255) }, create: { fecha: isoAFecha(fecha), nombre: nombre.slice(0, 255) } });
}

export async function quitarFestivo(fecha: string) {
  if (!esquemaFecha.safeParse(fecha).success) throw new ErrorValidacion("Fecha no válida");
  await prisma.festivo.deleteMany({ where: { fecha: isoAFecha(fecha) } });
}
