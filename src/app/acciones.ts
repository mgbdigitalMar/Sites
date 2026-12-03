"use server";

import { revalidatePath } from "next/cache";
import { obtenerLista, type Lista } from "@/lib/listas";
import * as repo from "@/lib/repositorio";
import type { AdjuntoInfo, ComentarioInfo, Resultado, ValorFormulario } from "@/lib/tipos";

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

async function ejecutar<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
  try {
    return { ok: true, datos: await fn() };
  } catch (e) {
    if (e instanceof repo.ErrorValidacion) return { ok: false, error: e.message };
    const codigo = (e as { code?: string }).code;
    if (codigo === "P2025") return { ok: false, error: "El elemento ya no existe." };
    if (codigo === "P2003" || codigo === "P2018") return { ok: false, error: "Alguna de las personas seleccionadas ya no existe." };
    console.error(e);
    return { ok: false, error: "No se pudo completar la operación." };
  }
}

/** Todas las pantallas leen los datos desde el layout del panel: se refresca entero */
function refrescar(_lista?: Lista) {
  revalidatePath("/", "layout");
}

function idsValidos(ids: unknown): number[] {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500) throw new repo.ErrorValidacion("Selección no válida");
  return ids.map(idValido);
}

// ─── Elementos ──────────────────────────────────────────────

export async function guardarElemento(
  slug: string,
  id: number | null,
  valores: Record<string, ValorFormulario>,
): Promise<Resultado<{ id: number }>> {
  return ejecutar(async () => {
    const lista = listaValida(slug);
    let idGuardado: number;
    if (id === null) {
      idGuardado = await repo.crearElemento(lista, valores);
    } else {
      idGuardado = idValido(id);
      await repo.actualizarElemento(lista, idGuardado, valores);
    }
    refrescar(lista);
    return { id: idGuardado };
  });
}

export async function eliminarElemento(slug: string, id: number): Promise<Resultado> {
  return ejecutar(async () => {
    const lista = listaValida(slug);
    await repo.eliminarElemento(lista, idValido(id));
    refrescar(lista);
    return undefined;
  });
}

export async function cargarDetalle(
  slug: string,
  id: number,
): Promise<Resultado<{ adjuntos: AdjuntoInfo[]; comentarios: ComentarioInfo[] }>> {
  return ejecutar(() => repo.detalleElemento(listaValida(slug), idValido(id)));
}

// ─── Adjuntos ───────────────────────────────────────────────

export async function subirAdjuntos(slug: string, id: number, formData: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const lista = listaValida(slug);
    const archivos = formData.getAll("archivos").filter((a): a is File => a instanceof File && a.size > 0);
    for (const archivo of archivos) {
      if (archivo.size > TAMANO_MAXIMO_ADJUNTO) {
        throw new repo.ErrorValidacion(`"${archivo.name}" supera el tamaño máximo de 25 MB.`);
      }
    }
    for (const archivo of archivos) await repo.crearAdjunto(lista, idValido(id), archivo);
    refrescar(lista);
    return undefined;
  });
}

export async function eliminarAdjunto(slug: string, idElemento: number, idAdjunto: number): Promise<Resultado> {
  return ejecutar(async () => {
    await repo.eliminarAdjunto(listaValida(slug), idValido(idElemento), idValido(idAdjunto));
    return undefined;
  });
}

// ─── Comentarios ────────────────────────────────────────────

export async function agregarComentario(slug: string, id: number, autor: string, texto: string): Promise<Resultado> {
  return ejecutar(async () => {
    const lista = listaValida(slug);
    if (typeof texto !== "string" || !texto.trim()) throw new repo.ErrorValidacion("Escribe un comentario.");
    if (typeof autor !== "string" || !autor.trim()) throw new repo.ErrorValidacion("Indica quién escribe el comentario.");
    await repo.crearComentario(lista, idValido(id), autor.trim(), texto.trim());
    return undefined;
  });
}

export async function eliminarComentario(slug: string, idElemento: number, idComentario: number): Promise<Resultado> {
  return ejecutar(async () => {
    await repo.eliminarComentario(listaValida(slug), idValido(idElemento), idValido(idComentario));
    return undefined;
  });
}

// ─── Acciones rápidas (tablero, selección múltiple, plazos) ──

export async function cambiarProgreso(slug: string, ids: number[], progreso: string): Promise<Resultado> {
  return ejecutar(async () => {
    const lista = listaValida(slug);
    if (typeof progreso !== "string") throw new repo.ErrorValidacion("Progreso no válido");
    await repo.cambiarProgreso(lista, idsValidos(ids), progreso);
    refrescar(lista);
    return undefined;
  });
}

export async function asignarPersona(slug: string, ids: number[], personaId: number): Promise<Resultado> {
  return ejecutar(async () => {
    const lista = listaValida(slug);
    await repo.asignarPersona(lista, idsValidos(ids), idValido(personaId));
    refrescar(lista);
    return undefined;
  });
}

export async function eliminarElementos(slug: string, ids: number[]): Promise<Resultado> {
  return ejecutar(async () => {
    const lista = listaValida(slug);
    await repo.eliminarElementos(lista, idsValidos(ids));
    refrescar(lista);
    return undefined;
  });
}

export async function cambiarDiasTrabajo(id: number, dias: number): Promise<Resultado> {
  return ejecutar(async () => {
    await repo.cambiarDiasTrabajo(idValido(id), Number(dias));
    refrescar();
    return undefined;
  });
}

export async function agregarFestivo(fecha: string, nombre: string): Promise<Resultado> {
  return ejecutar(async () => {
    await repo.agregarFestivo(String(fecha), String(nombre ?? "").trim());
    refrescar();
    return undefined;
  });
}

export async function quitarFestivo(fecha: string): Promise<Resultado> {
  return ejecutar(async () => {
    await repo.quitarFestivo(String(fecha));
    refrescar();
    return undefined;
  });
}
