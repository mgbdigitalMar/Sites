import "server-only";
import { z } from "zod";
import { prisma } from "./prisma";
import { cifrarContrasena, comprobarContrasena, problemaContrasena } from "./auth/contrasena";
import { cerrarSesionesDe, crearSesion, type Ambito } from "./auth/sesion";
import { puedeAsignarRol } from "./permisos";
import { ErrorValidacion } from "./repositorio";
import type { Rol, UsuarioSesion } from "./tipos";

const INTENTOS_MAXIMOS = 5;
const BLOQUEO_MS = 15 * 60 * 1000;
const ERROR_GENERICO = "Correo o contraseña incorrectos.";

const esquemaEmail = z.string().trim().toLowerCase().email("Correo no válido").max(255);
const esquemaNombre = z.string().trim().min(2, "Indica el nombre").max(255);
const esquemaRol = z.enum(["admin", "coordinacion", "verificador", "revisor", "cliente"]);

function validar<T>(esquema: z.ZodType<T>, valor: unknown): T {
  const r = esquema.safeParse(valor);
  if (!r.success) throw new ErrorValidacion(r.error.issues[0]?.message ?? "Datos no válidos");
  return r.data;
}

function exigirContrasenaValida(contrasena: string) {
  const problema = problemaContrasena(contrasena);
  if (problema) throw new ErrorValidacion(problema);
}

// ─── Inicio de sesión ───────────────────────────────────────

/**
 * Comprueba las credenciales y abre la sesión del ámbito indicado.
 * Los empleados solo entran en el panel y los clientes solo en el portal.
 * Tras 5 intentos fallidos la cuenta se bloquea 15 minutos.
 */
export async function iniciarSesion(email: string, contrasena: string, ambito: Ambito): Promise<{ ok: true } | { ok: false; error: string }> {
  const correo = esquemaEmail.safeParse(email);
  const usuario = correo.success ? await prisma.usuario.findUnique({ where: { email: correo.data } }) : null;
  const valida = await comprobarContrasena(String(contrasena ?? ""), usuario?.hashContrasena ?? null);

  if (!usuario || !usuario.activo) return { ok: false, error: ERROR_GENERICO };
  if (usuario.bloqueadoHasta && usuario.bloqueadoHasta > new Date()) {
    return { ok: false, error: "Demasiados intentos fallidos. Vuelve a intentarlo dentro de unos minutos." };
  }
  if (!valida) {
    const intentos = usuario.intentosFallidos + 1;
    await prisma.usuario.update({
      where: { id: usuario.id },
      data: intentos >= INTENTOS_MAXIMOS ? { intentosFallidos: 0, bloqueadoHasta: new Date(Date.now() + BLOQUEO_MS) } : { intentosFallidos: intentos },
    });
    return { ok: false, error: ERROR_GENERICO };
  }
  const esCliente = usuario.rol === "cliente";
  if (ambito === "panel" && esCliente) return { ok: false, error: "Esta cuenta es de cliente: entra por el portal de clientes." };
  if (ambito === "portal" && !esCliente) return { ok: false, error: "Esta cuenta es de empleado: entra por el acceso de empleados." };
  if (esCliente && usuario.clienteId === null) return { ok: false, error: "Tu cuenta no tiene ninguna empresa asignada. Contacta con Margube." };

  await crearSesion(usuario.id, ambito);
  return { ok: true };
}

/** Si no hay ningún administrador activo con contraseña, el acceso ofrece crear el primero */
export async function hayAdministrador() {
  return (await prisma.usuario.count({ where: { rol: "admin", activo: true, hashContrasena: { not: null }, email: { not: null } } })) > 0;
}

export async function crearPrimerAdministrador(datos: { nombre: string; email: string; contrasena: string }) {
  const nombre = validar(esquemaNombre, datos.nombre);
  const email = validar(esquemaEmail, datos.email);
  exigirContrasenaValida(datos.contrasena);
  const hash = await cifrarContrasena(datos.contrasena);
  const id = await prisma.$transaction(async (tx) => {
    const hay = await tx.usuario.count({ where: { rol: "admin", activo: true, hashContrasena: { not: null }, email: { not: null } } });
    if (hay > 0) throw new ErrorValidacion("Ya existe un administrador. Inicia sesión.");
    const existente = await tx.usuario.findUnique({ where: { email } });
    const u = existente
      ? await tx.usuario.update({ where: { id: existente.id }, data: { nombre, rol: "admin", activo: true, hashContrasena: hash, clienteId: null } })
      : await tx.usuario.create({ data: { nombre, email, rol: "admin", hashContrasena: hash } });
    return u.id;
  });
  await crearSesion(id, "panel");
}

// ─── Usuarios ───────────────────────────────────────────────

export interface UsuarioListado {
  id: number;
  nombre: string;
  email: string | null;
  rol: Rol;
  activo: boolean;
  clienteId: number | null;
  cliente: string | null;
  tieneContrasena: boolean;
  bloqueado: boolean;
  ultimoAcceso: string | null;
}

export async function listarUsuarios(): Promise<UsuarioListado[]> {
  const filas = await prisma.usuario.findMany({ include: { cliente: { select: { nombre: true } } }, orderBy: [{ activo: "desc" }, { nombre: "asc" }] });
  return filas.map((u) => ({
    id: u.id,
    nombre: u.nombre,
    email: u.email,
    rol: u.rol,
    activo: u.activo,
    clienteId: u.clienteId,
    cliente: u.cliente?.nombre ?? null,
    tieneContrasena: !!u.hashContrasena,
    bloqueado: !!u.bloqueadoHasta && u.bloqueadoHasta > new Date(),
    ultimoAcceso: u.ultimoAcceso?.toISOString() ?? null,
  }));
}

export interface DatosUsuario {
  nombre: string;
  email: string;
  rol: Rol;
  clienteId: number | null;
  activo: boolean;
  /** Solo al crear o al restablecer */
  contrasena?: string;
}

async function comprobarCoherencia(datos: DatosUsuario, actor: UsuarioSesion) {
  if (!puedeAsignarRol(actor.rol, datos.rol)) throw new ErrorValidacion("Coordinación no puede crear ni modificar administradores.");
  if (datos.rol === "cliente") {
    if (!datos.clienteId) throw new ErrorValidacion("Elige la empresa del usuario de cliente.");
    if (!(await prisma.cliente.findUnique({ where: { id: datos.clienteId } }))) throw new ErrorValidacion("Cliente no válido.");
  }
}

export async function crearUsuario(entrada: DatosUsuario, actor: UsuarioSesion) {
  const datos = { ...entrada, nombre: validar(esquemaNombre, entrada.nombre), email: validar(esquemaEmail, entrada.email), rol: validar(esquemaRol, entrada.rol) };
  await comprobarCoherencia(datos, actor);
  if (datos.contrasena) exigirContrasenaValida(datos.contrasena);
  if (await prisma.usuario.findUnique({ where: { email: datos.email } })) throw new ErrorValidacion("Ya hay un usuario con ese correo.");
  await prisma.usuario.create({
    data: {
      nombre: datos.nombre,
      email: datos.email,
      rol: datos.rol,
      activo: datos.activo,
      clienteId: datos.rol === "cliente" ? datos.clienteId : null,
      hashContrasena: datos.contrasena ? await cifrarContrasena(datos.contrasena) : null,
    },
  });
}

export async function actualizarUsuario(id: number, entrada: DatosUsuario, actor: UsuarioSesion) {
  const actual = await prisma.usuario.findUnique({ where: { id } });
  if (!actual) throw new ErrorValidacion("El usuario ya no existe.");
  if (!puedeAsignarRol(actor.rol, actual.rol)) throw new ErrorValidacion("Coordinación no puede modificar administradores.");
  const datos = { ...entrada, nombre: validar(esquemaNombre, entrada.nombre), email: validar(esquemaEmail, entrada.email), rol: validar(esquemaRol, entrada.rol) };
  await comprobarCoherencia(datos, actor);
  if (id === actor.id && (!datos.activo || datos.rol !== actor.rol)) throw new ErrorValidacion("No puedes desactivarte ni cambiar tu propio rol.");
  if (actual.rol === "admin" && (datos.rol !== "admin" || !datos.activo)) {
    const otros = await prisma.usuario.count({ where: { rol: "admin", activo: true, id: { not: id } } });
    if (otros === 0) throw new ErrorValidacion("Debe quedar al menos un administrador activo.");
  }
  const otro = await prisma.usuario.findUnique({ where: { email: datos.email } });
  if (otro && otro.id !== id) throw new ErrorValidacion("Ya hay un usuario con ese correo.");
  await prisma.usuario.update({
    where: { id },
    data: { nombre: datos.nombre, email: datos.email, rol: datos.rol, activo: datos.activo, clienteId: datos.rol === "cliente" ? datos.clienteId : null },
  });
  // Un cambio de rol o una desactivación invalida las sesiones abiertas
  if (!datos.activo || datos.rol !== actual.rol || datos.clienteId !== actual.clienteId) await cerrarSesionesDe(id);
}

export async function restablecerContrasena(id: number, nueva: string, actor: UsuarioSesion) {
  const actual = await prisma.usuario.findUnique({ where: { id } });
  if (!actual) throw new ErrorValidacion("El usuario ya no existe.");
  if (!puedeAsignarRol(actor.rol, actual.rol)) throw new ErrorValidacion("Coordinación no puede modificar administradores.");
  if (!actual.email) throw new ErrorValidacion("Añade antes un correo a este usuario.");
  exigirContrasenaValida(nueva);
  await prisma.usuario.update({ where: { id }, data: { hashContrasena: await cifrarContrasena(nueva), intentosFallidos: 0, bloqueadoHasta: null } });
  await cerrarSesionesDe(id);
}

export async function cambiarMiContrasena(u: UsuarioSesion, actualTexto: string, nueva: string, token: string | undefined) {
  const actual = await prisma.usuario.findUnique({ where: { id: u.id } });
  if (!actual || !(await comprobarContrasena(actualTexto, actual.hashContrasena))) throw new ErrorValidacion("La contraseña actual no es correcta.");
  exigirContrasenaValida(nueva);
  await prisma.usuario.update({ where: { id: u.id }, data: { hashContrasena: await cifrarContrasena(nueva) } });
  await cerrarSesionesDe(u.id, token); // cierra las demás sesiones
}

// ─── Catálogo de clientes ───────────────────────────────────

export interface ClienteCatalogo {
  id: number;
  nombre: string;
  alias: string[];
  activo: boolean;
  usuariosPortal: number;
}

export async function listarClientes(): Promise<ClienteCatalogo[]> {
  const filas = await prisma.cliente.findMany({ include: { _count: { select: { usuarios: { where: { rol: "cliente", activo: true } } } } }, orderBy: { nombre: "asc" } });
  return filas.map((c) => ({ id: c.id, nombre: c.nombre, alias: c.alias, activo: c.activo, usuariosPortal: c._count.usuarios }));
}

const esquemaAlias = z.array(z.string().trim().min(1).max(255)).max(30);

export async function guardarCliente(id: number | null, entrada: { nombre: string; alias: string[]; activo: boolean }) {
  const nombre = validar(esquemaNombre, entrada.nombre);
  const alias = [...new Set(validar(esquemaAlias, entrada.alias))].filter((a) => a.toLowerCase() !== nombre.toLowerCase());
  const repetido = await prisma.cliente.findFirst({ where: { nombre: { equals: nombre, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) } });
  if (repetido) throw new ErrorValidacion(`Ya existe el cliente «${repetido.nombre}».`);
  if (id) await prisma.cliente.update({ where: { id }, data: { nombre, alias, activo: entrada.activo } });
  else await prisma.cliente.create({ data: { nombre, alias, activo: entrada.activo } });
}
