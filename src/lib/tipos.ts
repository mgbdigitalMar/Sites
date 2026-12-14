export interface PersonaRef {
  id: number;
  nombre: string;
}

/**
 * Valor de un campo tal como llega a la interfaz: fechas en formato AAAA-MM-DD,
 * opciones con su etiqueta, personas y vínculos como { id, nombre }.
 */
export type Valor = string | number | boolean | null | string[] | PersonaRef | PersonaRef[];

export interface Elemento {
  id: number;
  valores: Record<string, Valor>;
  meta: {
    /** Fechas de creación y última modificación (ISO completo) */
    creado: string;
    modificado: string;
    /** Desde cuándo está en el estado actual (ISO completo) */
    estadoDesde: string;
    clienteId: number | null;
  };
}

/** Valores que envía el formulario: personas como id o lista de ids, etiquetas como lista. */
export type ValorFormulario = string | number | boolean | null | number[] | string[];

export interface AdjuntoInfo {
  id: number;
  nombre: string;
  tamano: number;
  creado: string;
  visibleCliente: boolean;
  subidoPor: string | null;
  /** Lo subió el propio cliente desde su portal */
  deCliente: boolean;
}

export interface ComentarioInfo {
  id: number;
  texto: string;
  autor: string;
  autorId: number | null;
  creado: string;
  /** Mensaje de la conversación con el cliente (visible en su portal) */
  publico: boolean;
  /** Lo escribió el cliente desde su portal */
  deCliente: boolean;
}

export interface CambioEstado {
  id: number;
  anterior: string | null;
  nuevo: string;
  usuario: string;
  fecha: string;
}

export interface DetalleElemento {
  adjuntos: AdjuntoInfo[];
  comentarios: ComentarioInfo[];
  historial: CambioEstado[];
}

export type Rol = "admin" | "coordinacion" | "verificador" | "revisor" | "cliente";

export interface UsuarioSesion {
  id: number;
  nombre: string;
  email: string;
  rol: Rol;
  clienteId: number | null;
}

export type Resultado<T = undefined> = { ok: true; datos: T } | { ok: false; error: string };
