/**
 * Matriz de permisos por rol. La aplica el servidor (src/lib/repositorio.ts y
 * src/app/acciones.ts) en cada lectura y escritura; la interfaz la usa además para
 * no ofrecer lo que no se puede hacer.
 *
 *  - admin / coordinación: todo.
 *  - verificador: solo los expedientes en los que figura como verificador; edita el
 *    avance (estado, inicio, horas realizadas, notas).
 *  - revisor técnico: solo los expedientes en los que es revisor; edita la revisión
 *    técnica y el dictamen.
 *    (Si alguien es verificador y revisor de un mismo expediente, suma ambos permisos.)
 *  - cliente: solo el portal, en lectura, con lo suyo (estado, fechas y dictamen).
 */
import type { ListaSlug } from "./listas";
import type { Rol } from "./tipos";

export const ROLES: readonly Rol[] = ["admin", "coordinacion", "verificador", "revisor", "cliente"];
export const ROLES_EMPLEADO: readonly Rol[] = ["admin", "coordinacion", "verificador", "revisor"];

export const NOMBRE_ROL: Record<Rol, string> = {
  admin: "Administración",
  coordinacion: "Coordinación",
  verificador: "Verificador/a",
  revisor: "Revisor/a técnico/a",
  cliente: "Cliente",
};

export const esEmpleado = (rol: Rol) => rol !== "cliente";
export const esGestion = (rol: Rol) => rol === "admin" || rol === "coordinacion";

/** Relación de un usuario con un expediente concreto */
export interface Participacion {
  verificador: boolean;
  revisor: boolean;
}

const CAMPOS_VERIFICADOR = ["progreso", "fechaInicio", "horasRealizadas", "notasVerificador"] as const;
const CAMPOS_REVISOR = ["progreso", "revisionTecnica", "nDictamen", "fechaEnvioDictamen", "resultado"] as const;

/** Campos de facturación que solo ve gestión */
export const CAMPOS_FACTURACION = ["importe", "descuentoPct", "nFactura", "noFacturable"] as const;

export function puedeVerLista(rol: Rol, lista: ListaSlug): boolean {
  if (esGestion(rol)) return true;
  return lista === "expedientes" && (rol === "verificador" || rol === "revisor");
}

export const puedeCrear = (rol: Rol, _lista: ListaSlug) => esGestion(rol);
export const puedeEliminar = (rol: Rol, _lista: ListaSlug) => esGestion(rol);

/** Campos que puede modificar en un elemento: «todos» o un conjunto de claves */
export function camposEditables(rol: Rol, lista: ListaSlug, participacion?: Participacion): "todos" | ReadonlySet<string> {
  if (esGestion(rol)) return "todos";
  if (lista !== "expedientes" || !participacion) return new Set();
  const campos = new Set<string>();
  if (participacion.verificador) CAMPOS_VERIFICADOR.forEach((c) => campos.add(c));
  if (participacion.revisor) CAMPOS_REVISOR.forEach((c) => campos.add(c));
  return campos;
}

export function puedeEditarCampo(editables: "todos" | ReadonlySet<string>, clave: string) {
  return editables === "todos" || editables.has(clave);
}

/** Campos que el rol no puede ni ver */
export function camposOcultos(rol: Rol, lista: ListaSlug): ReadonlySet<string> {
  return lista === "expedientes" && !esGestion(rol) ? new Set(CAMPOS_FACTURACION) : new Set();
}

export const puedeGestionarUsuarios = esGestion;
export const puedeGestionarClientes = esGestion;
export const puedeGestionarFestivos = esGestion;
export const puedeVerCuadroDeMando = esGestion;
export const puedeVerAutomatizaciones = esGestion;
/** Coordinación no puede crear ni modificar administradores */
export const puedeAsignarRol = (actor: Rol, rol: Rol) => actor === "admin" || (actor === "coordinacion" && rol !== "admin");
/** Marcar un adjunto como visible en el portal del cliente */
export const puedePublicarAdjuntos = esGestion;
