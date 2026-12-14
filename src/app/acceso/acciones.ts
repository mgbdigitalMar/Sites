"use server";

import { redirect } from "next/navigation";
import { usuarioPanel, usuarioPortal } from "@/lib/auth/dal";
import { cerrarSesion, tokenActual, type Ambito } from "@/lib/auth/sesion";
import { ErrorValidacion } from "@/lib/repositorio";
import type { Resultado } from "@/lib/tipos";
import { cambiarMiContrasena, crearPrimerAdministrador, iniciarSesion } from "@/lib/usuarios";

export interface EstadoAcceso {
  error?: string;
  email?: string;
}

/** Solo rutas internas: evita redirecciones abiertas a otros sitios */
function destinoSeguro(valor: FormDataEntryValue | null, porDefecto: string) {
  const s = typeof valor === "string" ? valor : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : porDefecto;
}

async function acceder(ambito: Ambito, fd: FormData): Promise<EstadoAcceso> {
  const email = String(fd.get("email") ?? "");
  const r = await iniciarSesion(email, String(fd.get("contrasena") ?? ""), ambito);
  if (!r.ok) return { error: r.error, email };
  const destino = destinoSeguro(fd.get("siguiente"), ambito === "panel" ? "/" : "/portal");
  // Un cliente solo vuelve a páginas del portal
  redirect(ambito === "portal" && !/^\/portal(?:[/?]|$)/.test(destino) ? "/portal" : destino);
}

export async function accederPanel(_: EstadoAcceso, fd: FormData) {
  return acceder("panel", fd);
}

export async function accederPortal(_: EstadoAcceso, fd: FormData) {
  return acceder("portal", fd);
}

export async function crearAdministrador(_: EstadoAcceso, fd: FormData): Promise<EstadoAcceso> {
  const email = String(fd.get("email") ?? "");
  const contrasena = String(fd.get("contrasena") ?? "");
  if (contrasena !== String(fd.get("repetir") ?? "")) return { error: "Las contraseñas no coinciden.", email };
  try {
    await crearPrimerAdministrador({ nombre: String(fd.get("nombre") ?? ""), email, contrasena });
  } catch (e) {
    if (e instanceof ErrorValidacion) return { error: e.message, email };
    throw e;
  }
  redirect("/");
}

export async function salirPanel() {
  await cerrarSesion("panel");
  redirect("/acceso");
}

export async function salirPortal() {
  await cerrarSesion("portal");
  redirect("/portal/acceso");
}

export async function cambiarContrasena(ambito: Ambito, actual: string, nueva: string): Promise<Resultado> {
  const u = ambito === "panel" ? await usuarioPanel() : await usuarioPortal();
  if (!u) return { ok: false, error: "Tu sesión ha caducado. Vuelve a iniciar sesión." };
  try {
    await cambiarMiContrasena(u, String(actual ?? ""), String(nueva ?? ""), await tokenActual(ambito));
    return { ok: true, datos: undefined };
  } catch (e) {
    if (e instanceof ErrorValidacion) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "No se pudo cambiar la contraseña." };
  }
}
