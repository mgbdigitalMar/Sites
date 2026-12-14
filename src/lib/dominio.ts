/**
 * Vista común de preacuerdos y expedientes. Cada lista conserva sus propios campos
 * (src/lib/listas.ts); aquí se traduce cada elemento a un «item» con lo que
 * comparten (cliente, estado, responsables, fechas) para el inicio, el calendario,
 * los clientes, los plazos y el cuadro de mando.
 */
import { diaSemana, sumarDias, type FechaISO } from "./fechas";
import type { ListaSlug } from "./listas";
import type { Elemento, PersonaRef } from "./tipos";

/** Fase del flujo de trabajo a la que corresponde cada estado */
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

/** Fase de cada estado (por su etiqueta visible) */
export const FASE_DE_PROGRESO: Record<ListaSlug, Record<string, Fase>> = {
  preacuerdos: {
    "No iniciado": "pendiente",
    "En curso": "curso",
    "Pend. subsanar": "subsanar",
    Parado: "parado",
    "No continúa": "descartado",
    Finalizado: "finalizado",
  },
  expedientes: {
    "Pend. inicio": "pendiente",
    "Planificación técnica": "preparacion",
    "En verificación": "curso",
    "Pend. subsanar": "subsanar",
    Parado: "parado",
    Finalizado: "finalizado",
    "Dictamen enviado": "finalizado",
    "No se puede emitir dictamen": "descartado",
    Desestimado: "descartado",
  },
};

/** Estado que significa pausa, el que se usa al reanudar y el de cierre */
export const PROGRESO_PAUSA: Record<ListaSlug, { pausa: string; reanudar: string; finalizado: string }> = {
  preacuerdos: { pausa: "Parado", reanudar: "En curso", finalizado: "Finalizado" },
  expedientes: { pausa: "Parado", reanudar: "En verificación", finalizado: "Finalizado" },
};

export const ESTADO_SUBSANAR = "Pend. subsanar";

/** Nombre de cada fase para el cliente (portal y correos), sin la jerga interna de las listas */
export const FASE_CLIENTE: Record<Fase, string> = {
  pendiente: "Pendiente de inicio",
  preparacion: "En preparación",
  curso: "En curso",
  subsanar: "Pendiente de documentación",
  parado: "En pausa",
  finalizado: "Finalizado",
  descartado: "Cerrado sin continuar",
};

export const faseDe = (lista: ListaSlug, progreso: string | null | undefined): Fase =>
  (progreso && FASE_DE_PROGRESO[lista][progreso]) || "pendiente";

export const cerrada = (f: Fase) => f === "finalizado" || f === "descartado";

export const LISTA_CORTA: Record<ListaSlug, { nombre: string; singular: string; articulo: string }> = {
  preacuerdos: { nombre: "Preacuerdos", singular: "preacuerdo", articulo: "el preacuerdo" },
  expedientes: { nombre: "Expedientes", singular: "expediente", articulo: "el expediente" },
};

/** Nivel numérico de las opciones «Prioridad N» (0 = la más alta) */
export function nivelPrioridad(prioridad: string | null): number | null {
  if (!prioridad) return null;
  const m = prioridad.match(/prioridad\s*0*(\d)/i);
  return m ? Number(m[1]) : null;
}

/** Tipo de ficha (RES020, TRA050, TER040…) contenido en un código o número de expediente */
export function extraerTipoFicha(codigo: string | null | undefined): string | null {
  const m = (codigo ?? "").toUpperCase().match(/(?:^|[_\s-])([A-Z]{3}\d{3})(?=$|[_\s-])/);
  return m ? m[1] : null;
}

/** Número de expediente que corresponde a un código de preacuerdo (sin «PRE_») */
export function numeroDesdeCodigo(codigo: string): string {
  return codigo.trim().replace(/^PRE_/i, "");
}

/**
 * Días laborables completos que lleva un elemento en su estado actual.
 * Se cuentan desde el día siguiente al cambio hasta hoy.
 */
export function laborablesDesde(desdeISO: string, hoy: FechaISO, festivos: ReadonlySet<FechaISO>): number {
  let d = sumarDias(desdeISO.slice(0, 10) as FechaISO, 1);
  let n = 0;
  for (let guardia = 0; d <= hoy && guardia < 2000; guardia++, d = sumarDias(d, 1)) {
    const s = diaSemana(d);
    if (s !== 0 && s !== 6 && !festivos.has(d)) n++;
  }
  return n;
}

/** «Pend. subsanar» es un único estado: la interfaz indica si lleva más de 3 días laborables */
export const UMBRAL_SUBSANAR = 3;

export interface Vinculo {
  lista: ListaSlug;
  id: number;
  codigo: string;
}

export interface Item {
  lista: ListaSlug;
  id: number;
  /** Código del preacuerdo o número de expediente */
  codigo: string;
  titulo: string;
  descripcion: string | null;
  cliente: string | null;
  /** Id del cliente en el catálogo, como texto (clave de la ficha de cliente) */
  clienteClave: string | null;
  progreso: string | null;
  fase: Fase;
  estadoDesde: string;
  prioridad: string | null;
  nivel: number | null;
  responsables: PersonaRef[];
  verificadores: PersonaRef[];
  revisor: PersonaRef | null;
  equipo: string | null;
  tipoFicha: string | null;
  entrada: FechaISO | null;
  inicio: FechaISO | null;
  vencimiento: FechaISO | null;
  finalizado: FechaISO | null;
  diasTrabajo: number | null;
  diasPausados: number;
  fechaPausa: FechaISO | null;
  vinculo: Vinculo | null;
  /** Expediente con dictamen enviado que aún no tiene factura ni está marcado como no facturable */
  pendienteFactura: boolean;
  /** Preacuerdo con la verificación confirmada pero sin expediente vinculado */
  confirmadoSinExpediente: boolean;
  creado: string;
  modificado: string;
}

const s = (v: unknown) => (typeof v === "string" && v ? v : null);
const n = (v: unknown) => (typeof v === "number" ? v : null);
const ref = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as PersonaRef) : null);
const refs = (v: unknown) => (Array.isArray(v) ? (v as PersonaRef[]) : []);

export function aItem(lista: ListaSlug, el: Elemento): Item {
  const v = el.valores;
  const exp = lista === "expedientes";
  const verificadores = exp ? refs(v.verificadores) : [];
  const revisor = exp ? ref(v.revisorTecnico) : null;
  const responsables = exp
    ? [...verificadores, ...(revisor ? [revisor] : [])].filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i)
    : refs(v.asignados);
  const prioridad = s(v.prioridad);
  const codigo = (exp ? s(v.numeroExpediente) : s(v.codigo)) ?? `#${el.id}`;
  const enlace = ref(exp ? v.preacuerdo : v.expediente);
  const tipoFicha = exp ? s(v.tipoFicha) : null;
  return {
    lista,
    id: el.id,
    codigo,
    titulo: codigo,
    descripcion: exp ? [tipoFicha, s(v.equipo)].filter(Boolean).join(" · ") || null : s(v.descripcion),
    cliente: s(v.cliente),
    clienteClave: el.meta.clienteId === null ? null : String(el.meta.clienteId),
    progreso: s(v.progreso),
    fase: faseDe(lista, s(v.progreso)),
    estadoDesde: el.meta.estadoDesde,
    prioridad,
    nivel: nivelPrioridad(prioridad),
    responsables,
    verificadores,
    revisor,
    equipo: exp ? s(v.equipo) : null,
    tipoFicha,
    entrada: s(v.fechaEntrada),
    inicio: s(v.fechaInicio),
    vencimiento: s(v.fechaVencimiento),
    finalizado: exp ? (s(v.fechaFinalizado) ?? s(v.fechaEnvioDictamen)) : s(v.fechaOfertaFirmada),
    diasTrabajo: exp ? n(v.diasTrabajo) : null,
    diasPausados: exp ? (n(v.diasPausados) ?? 0) : 0,
    fechaPausa: exp ? s(v.fechaPausa) : null,
    vinculo: enlace ? { lista: exp ? "preacuerdos" : "expedientes", id: enlace.id, codigo: enlace.nombre } : null,
    pendienteFactura: exp && s(v.progreso) === "Dictamen enviado" && !s(v.nFactura) && v.noFacturable !== true,
    confirmadoSinExpediente: !exp && s(v.confirmacionVerificacion) === "Confirmado" && !enlace,
    creado: el.meta.creado,
    modificado: el.meta.modificado,
  };
}
