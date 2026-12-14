import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "../prisma";
import type { UsuarioSesion } from "../tipos";

/**
 * Sesiones en base de datos. El navegador guarda un token aleatorio en una cookie
 * httpOnly; la tabla `sesion` guarda solo su SHA-256, así que una copia de la base
 * de datos no sirve para suplantar a nadie.
 *
 * Hay dos ámbitos con cookies distintas: el panel de empleados y el portal de clientes.
 * Una cuenta de cliente nunca obtiene sesión de panel, ni al revés.
 */
export type Ambito = "panel" | "portal";

export const COOKIE_SESION: Record<Ambito, string> = { panel: "mg_panel", portal: "mg_portal" };
const DURACION_MS = 7 * 24 * 60 * 60 * 1000;

const huella = (token: string) => createHash("sha256").update(token).digest("hex");

/** Cookie segura si la aplicación se sirve por HTTPS (APP_URL) o, si no se indica, en producción */
function cookieSegura() {
  const url = process.env.APP_URL;
  return url ? url.startsWith("https://") : process.env.NODE_ENV === "production";
}

export async function crearSesion(usuarioId: number, ambito: Ambito) {
  const token = randomBytes(32).toString("base64url");
  const expira = new Date(Date.now() + DURACION_MS);
  await prisma.$transaction([
    prisma.sesion.deleteMany({ where: { usuarioId, expira: { lt: new Date() } } }),
    prisma.sesion.create({ data: { id: huella(token), usuarioId, ambito, expira } }),
    prisma.usuario.update({ where: { id: usuarioId }, data: { ultimoAcceso: new Date(), intentosFallidos: 0, bloqueadoHasta: null } }),
  ]);
  (await cookies()).set(COOKIE_SESION[ambito], token, {
    httpOnly: true,
    secure: cookieSegura(),
    sameSite: "lax",
    path: "/",
    expires: expira,
  });
}

export async function leerSesion(ambito: Ambito): Promise<UsuarioSesion | null> {
  const token = (await cookies()).get(COOKIE_SESION[ambito])?.value;
  if (!token || token.length > 100) return null;
  const sesion = await prisma.sesion.findUnique({
    where: { id: huella(token) },
    include: { usuario: { select: { id: true, nombre: true, email: true, rol: true, clienteId: true, activo: true } } },
  });
  if (!sesion || sesion.ambito !== ambito || sesion.expira < new Date()) return null;
  const u = sesion.usuario;
  if (!u.activo || !u.email) return null;
  // El ámbito debe corresponder al rol: los clientes solo en el portal, y con empresa asignada
  if (ambito === "panel" ? u.rol === "cliente" : u.rol !== "cliente" || u.clienteId === null) return null;
  return { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, clienteId: u.clienteId };
}

export async function cerrarSesion(ambito: Ambito) {
  const almacen = await cookies();
  const token = almacen.get(COOKIE_SESION[ambito])?.value;
  if (token) await prisma.sesion.deleteMany({ where: { id: huella(token) } });
  almacen.delete(COOKIE_SESION[ambito]);
}

/** Cierra todas las sesiones de un usuario (al desactivarlo o cambiar su contraseña) */
export async function cerrarSesionesDe(usuarioId: number, excepto?: string) {
  await prisma.sesion.deleteMany({ where: { usuarioId, ...(excepto ? { id: { not: huella(excepto) } } : {}) } });
}

export async function tokenActual(ambito: Ambito) {
  return (await cookies()).get(COOKIE_SESION[ambito])?.value;
}
