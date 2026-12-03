/**
 * Vista común de los elementos de las dos listas. Cada lista conserva sus propios
 * campos y opciones (src/lib/listas.ts); aquí se traduce cada elemento a un
 * "item" con la información que comparten (cliente, progreso, responsables,
 * fechas) para el inicio, el calendario, los clientes y los plazos.
 */
import type { FechaISO } from "./fechas";
import type { ListaSlug } from "./listas";
import type { Elemento, PersonaRef } from "./tipos";

/** Fase del flujo de trabajo a la que corresponde cada opción de «Progreso» */
export type Fase = "pendiente" | "preparacion" | "curso" | "subsanar" | "parado" | "finalizado" | "descartado";

export const FASES: readonly Fase[] = ["pendiente", "preparacion", "curso", "subsanar", "parado", "finalizado", "descartado"];

export const FASE_INFO: Record<Fase, { nombre: string; texto: string; fondo: string; barra: string; paso: number }> = {
  pendiente: { nombre: "Pendiente", texto: "text-ink-3", fondo: "bg-sunken", barra: "bg-line-strong", paso: 0 },
  preparacion: { nombre: "En preparación", texto: "text-violet", fondo: "bg-violet-soft", barra: "bg-violet", paso: 1 },
  curso: { nombre: "En curso", texto: "text-brand", fondo: "bg-brand-soft", barra: "bg-brand", paso: 2 },
  subsanar: { nombre: "Pendiente de subsanar", texto: "text-sky", fondo: "bg-sky-soft", barra: "bg-sky", paso: 3 },
  parado: { nombre: "Parado", texto: "text-amber", fondo: "bg-amber-soft", barra: "bg-amber-fill", paso: 2 },
  finalizado: { nombre: "Finalizado", texto: "text-success", fondo: "bg-success-soft", barra: "bg-success", paso: 4 },
  descartado: { nombre: "Descartado", texto: "text-ink-3", fondo: "bg-sunken", barra: "bg-ink-3", paso: 4 },
};

export const FASE_DE_PROGRESO: Record<ListaSlug, Record<string, Fase>> = {
  "seguimiento-verificacion": {
    "Pendnt. Inicio": "pendiente",
    "Planificación técnica": "preparacion",
    "Pend. Subsanar (-3 días)": "subsanar",
    "Pend. Subsanar (+3 días)": "subsanar",
    "En verificación": "curso",
    Finalizado: "finalizado",
    Parado: "parado",
    Desestimado: "descartado",
    "Dictamen Enviado": "finalizado",
    "No se puede emitir dictamen": "descartado",
  },
  "seguimiento-preacuerdo": {
    "No iniciado": "pendiente",
    "En curso": "curso",
    "No continua": "descartado",
    "Pend. Subsanar": "subsanar",
    Finalizado: "finalizado",
    PARADO: "parado",
  },
};

/** Opción de «Progreso» que significa pausa y la que se usa al reanudar */
export const PROGRESO_PAUSA: Record<ListaSlug, { pausa: string; reanudar: string; finalizado: string }> = {
  "seguimiento-verificacion": { pausa: "Parado", reanudar: "En verificación", finalizado: "Finalizado" },
  "seguimiento-preacuerdo": { pausa: "PARADO", reanudar: "En curso", finalizado: "Finalizado" },
};

export const faseDe = (lista: ListaSlug, progreso: string | null | undefined): Fase =>
  (progreso && FASE_DE_PROGRESO[lista][progreso]) || "pendiente";

export const cerrada = (f: Fase) => f === "finalizado" || f === "descartado";

export const LISTA_CORTA: Record<ListaSlug, { nombre: string; prefijo: string; singular: string }> = {
  "seguimiento-verificacion": { nombre: "Verificación", prefijo: "VER", singular: "verificación" },
  "seguimiento-preacuerdo": { nombre: "Preacuerdo", prefijo: "PRE", singular: "preacuerdo" },
};

/** Clave estable de cliente: las dos listas escriben los nombres con mayúsculas distintas */
export function claveCliente(nombre: string): string {
  return nombre.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Nivel numérico de las opciones «prioridad N» (0 = la más alta) */
export function nivelPrioridad(prioridad: string | null): number | null {
  if (!prioridad) return null;
  if (/incidencias/i.test(prioridad)) return 0;
  const m = prioridad.match(/prioridad\s*0*(\d)/i);
  return m ? Number(m[1]) : null;
}

export interface Item {
  lista: ListaSlug;
  id: number;
  /** Referencia corta: VER-12, PRE-7 */
  codigo: string;
  titulo: string;
  descripcion: string | null;
  cliente: string | null;
  clienteClave: string | null;
  progreso: string | null;
  fase: Fase;
  prioridad: string | null;
  nivel: number | null;
  responsables: PersonaRef[];
  entrada: FechaISO | null;
  inicio: FechaISO | null;
  vencimiento: FechaISO | null;
  finPrevista: FechaISO | null;
  finalizado: FechaISO | null;
  diasTrabajo: number | null;
  diasPausados: number;
  fechaPausa: FechaISO | null;
  expediente: string | null;
  compartido: boolean;
  creado: string;
  modificado: string;
}

const s = (v: unknown) => (typeof v === "string" && v ? v : null);
const n = (v: unknown) => (typeof v === "number" ? v : null);

export function aItem(lista: ListaSlug, el: Elemento): Item {
  const v = el.valores;
  const ver = lista === "seguimiento-verificacion";
  const cliente = s(ver ? v.clientes : v.cliente);
  const responsables = ver
    ? [...((v.verificadores as PersonaRef[]) ?? []), ...(v.revisorTecnico ? [v.revisorTecnico as PersonaRef] : [])].filter(
        (p, i, arr) => arr.findIndex((x) => x.id === p.id) === i,
      )
    : ((v.asignadoA as PersonaRef[]) ?? []);
  const prioridad = s(v.prioridad);
  return {
    lista,
    id: el.id,
    codigo: `${LISTA_CORTA[lista].prefijo}-${el.id}`,
    titulo: s(v.title) ?? "(sin título)",
    descripcion: ver ? s(v.tipoFicha) : s(v.descripcion),
    cliente,
    clienteClave: cliente ? claveCliente(cliente) : null,
    progreso: s(v.progreso),
    fase: faseDe(lista, s(v.progreso)),
    prioridad,
    nivel: nivelPrioridad(prioridad),
    responsables,
    entrada: s(v.fechaEntrada),
    inicio: s(v.fechaInicio),
    vencimiento: s(v.fechaVencimiento),
    finPrevista: ver ? s(v.fechaFinPrevista) : null,
    finalizado: ver ? (s(v.fechaFinalizadoVerificacion) ?? s(v.fechaEnvio)) : s(v.fechaOfertaFirmada),
    diasTrabajo: ver ? n(v.diasTrabajo) : null,
    diasPausados: ver ? (n(v.diasPausados) ?? 0) : 0,
    fechaPausa: ver ? s(v.fechaPausa) : null,
    expediente: ver ? s(v.numeroExpediente) : s(v.presupuestoCrmExpediente),
    compartido: ver ? !!s(v.clienteCompartidoId) : false,
    creado: el.meta.creado,
    modificado: el.meta.modificado,
  };
}
