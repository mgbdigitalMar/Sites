export interface PersonaRef {
  id: number;
  nombre: string;
}

/** Valor de un campo tal como llega a la interfaz (fechas en formato AAAA-MM-DD). */
export type Valor = string | number | boolean | null | PersonaRef | PersonaRef[];

export interface Elemento {
  id: number;
  valores: Record<string, Valor>;
  /** Fechas de creación y última modificación (ISO completo) */
  meta: { creado: string; modificado: string };
}

/** Valores que envía el formulario: personas como id o lista de ids. */
export type ValorFormulario = string | number | boolean | null | number[];

export interface AdjuntoInfo {
  id: number;
  nombre: string;
  tamano: number;
  creado: string;
}

export interface ComentarioInfo {
  id: number;
  texto: string;
  autor: string;
  creado: string;
}

export type Resultado<T = undefined> = { ok: true; datos: T } | { ok: false; error: string };
