"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { ErrorAcceso, usuarioPortal } from "@/lib/auth/dal";
import { enviarCorreosPendientes } from "@/lib/correo";
import * as portal from "@/lib/portal";
import { ErrorValidacion } from "@/lib/repositorio";
import type { ListaSlug } from "@/lib/listas";
import type { Resultado } from "@/lib/tipos";

/** Acciones del portal de clientes. Cada una comprueba la sesión del portal y la empresa del cliente. */

async function clienteParaAccion() {
  const u = await usuarioPortal();
  if (!u || u.clienteId === null) throw new ErrorAcceso("Tu sesión ha caducado. Vuelve a iniciar sesión.");
  return u as typeof u & { clienteId: number };
}

async function ejecutar<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
  try {
    const datos = await fn();
    // El portal y el panel muestran lo mismo: se refrescan los dos
    revalidatePath("/", "layout");
    after(() => enviarCorreosPendientes().catch((e) => console.error("Correo:", e)));
    return { ok: true, datos };
  } catch (e) {
    if (e instanceof ErrorValidacion || e instanceof ErrorAcceso) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "No se pudo completar la operación." };
  }
}

function listaValida(lista: unknown): ListaSlug {
  if (lista !== "expedientes" && lista !== "preacuerdos") throw new ErrorValidacion("Trabajo no válido.");
  return lista;
}

function idValido(id: unknown): number {
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) throw new ErrorValidacion("Identificador no válido.");
  return id;
}

const archivosDe = (fd: FormData) => fd.getAll("archivos").filter((a): a is File => a instanceof File && a.size > 0);

export async function subirDocumentosPortal(lista: ListaSlug, id: number, fd: FormData): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await clienteParaAccion();
    if (!(fd instanceof FormData)) throw new ErrorValidacion("Datos no válidos.");
    await portal.subirDocumentos(u, listaValida(lista), idValido(id), archivosDe(fd));
    return undefined;
  });
}

export async function eliminarDocumentoPortal(adjuntoId: number): Promise<Resultado> {
  return ejecutar(async () => {
    await portal.eliminarDocumento(await clienteParaAccion(), idValido(adjuntoId));
    return undefined;
  });
}

export async function enviarMensajePortal(lista: ListaSlug, id: number, texto: string): Promise<Resultado> {
  return ejecutar(async () => {
    const u = await clienteParaAccion();
    if (typeof texto !== "string") throw new ErrorValidacion("Escribe un mensaje.");
    await portal.enviarMensaje(u, listaValida(lista), idValido(id), texto);
    return undefined;
  });
}

export async function solicitarVerificacion(fd: FormData): Promise<Resultado<{ codigo: string }>> {
  return ejecutar(async () => {
    const u = await clienteParaAccion();
    if (!(fd instanceof FormData)) throw new ErrorValidacion("Datos no válidos.");
    const texto = (k: string) => String(fd.get(k) ?? "");
    const r = await portal.crearSolicitud(
      u,
      { tipoFicha: texto("tipoFicha"), ubicacion: texto("ubicacion"), descripcion: texto("descripcion"), fechaDeseada: texto("fechaDeseada") },
      archivosDe(fd),
    );
    return { codigo: r.codigo };
  });
}
