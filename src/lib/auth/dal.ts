import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { esGestion } from "../permisos";
import type { UsuarioSesion } from "../tipos";
import { leerSesion } from "./sesion";

/**
 * Capa de acceso: toda página, acción y descarga pasa por aquí antes de tocar datos.
 * `cache` evita repetir la consulta de sesión dentro de una misma petición.
 */
export const usuarioPanel = cache(() => leerSesion("panel"));
export const usuarioPortal = cache(() => leerSesion("portal"));

/** Para páginas del panel: redirige al acceso de empleados si no hay sesión */
export async function exigirEmpleado(): Promise<UsuarioSesion> {
  const u = await usuarioPanel();
  if (!u) redirect("/acceso");
  return u;
}

/** Para páginas solo de administración y coordinación */
export async function exigirGestion(): Promise<UsuarioSesion> {
  const u = await exigirEmpleado();
  if (!esGestion(u.rol)) redirect("/");
  return u;
}

/** Para el portal: redirige al acceso de clientes si no hay sesión */
export async function exigirCliente(): Promise<UsuarioSesion & { clienteId: number }> {
  const u = await usuarioPortal();
  if (!u || u.clienteId === null) redirect("/portal/acceso");
  return u as UsuarioSesion & { clienteId: number };
}

/** Error que las acciones devuelven como mensaje cuando no hay permiso o la sesión caducó */
export class ErrorAcceso extends Error {}

/** Para acciones del servidor: lanza ErrorAcceso en lugar de redirigir */
export async function empleadoParaAccion(): Promise<UsuarioSesion> {
  const u = await usuarioPanel();
  if (!u) throw new ErrorAcceso("Tu sesión ha caducado. Vuelve a iniciar sesión.");
  return u;
}

export async function gestionParaAccion(): Promise<UsuarioSesion> {
  const u = await empleadoParaAccion();
  if (!esGestion(u.rol)) throw new ErrorAcceso("No tienes permiso para hacer esto.");
  return u;
}
