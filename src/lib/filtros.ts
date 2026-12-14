import { cerrada, UMBRAL_SUBSANAR, type Item } from "./dominio";
import { inicioSemana, sumarDias, type FechaISO } from "./fechas";
import type { ListaSlug } from "./listas";
import type { EstadoPlazo, Plazo } from "./plazos";

/** Filtros de las páginas de lista y calendario; viven en la URL para poder compartirlos */
export interface Filtros {
  q: string;
  progresos: string[];
  clientes: string[];
  prioridades: string[];
  responsables: string[];
  equipos: string[];
  verificadores: string[];
  revisores: string[];
  tiposFicha: string[];
  plazos: EstadoPlazo[];
  /** Campo de fecha sobre el que se aplica el rango */
  fechaCampo: CampoFecha;
  desde: FechaISO | null;
  hasta: FechaISO | null;
  rapida: VistaRapidaId | null;
}

export type CampoFecha = "entrada" | "inicio" | "vencimiento" | "finalizado";
export const CAMPOS_FECHA: { valor: CampoFecha; etiqueta: string }[] = [
  { valor: "entrada", etiqueta: "Fecha de entrada" },
  { valor: "inicio", etiqueta: "Fecha de inicio" },
  { valor: "vencimiento", etiqueta: "Fecha de vencimiento" },
  { valor: "finalizado", etiqueta: "Fecha de cierre" },
];

const lista = (p: URLSearchParams, k: string) => p.get(k)?.split("|").filter(Boolean) ?? [];
const fecha = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export function filtrosDeURL(p: URLSearchParams): Filtros {
  const campo = p.get("fcampo") as CampoFecha | null;
  const rapida = p.get("rapida") as VistaRapidaId | null;
  return {
    q: p.get("q") ?? "",
    progresos: lista(p, "progreso"),
    clientes: lista(p, "cliente"),
    prioridades: lista(p, "prioridad"),
    responsables: lista(p, "responsable"),
    equipos: lista(p, "equipo"),
    verificadores: lista(p, "verificador"),
    revisores: lista(p, "revisor"),
    tiposFicha: lista(p, "ficha"),
    plazos: lista(p, "plazo") as EstadoPlazo[],
    fechaCampo: CAMPOS_FECHA.some((c) => c.valor === campo) ? campo! : "entrada",
    desde: fecha(p.get("desde")),
    hasta: fecha(p.get("hasta")),
    rapida: VISTAS_RAPIDAS.some((v) => v.id === rapida) ? rapida : null,
  };
}

/** Las opciones pueden contener comas, así que se separan con | */
export const SEPARADOR = "|";

export function contarFiltros(f: Filtros) {
  return (
    f.progresos.length +
    f.clientes.length +
    f.prioridades.length +
    f.responsables.length +
    f.equipos.length +
    f.verificadores.length +
    f.revisores.length +
    f.tiposFicha.length +
    f.plazos.length +
    (f.desde || f.hasta ? 1 : 0) +
    (f.rapida ? 1 : 0)
  );
}

export const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const SIN = "__sin__";
export const SIN_VALOR = SIN;

// ─── Vistas rápidas ─────────────────────────────────────────

export type VistaRapidaId = "mios" | "vencen" | "subsanar" | "sin-factura" | "sin-expediente";

export interface ContextoFiltro {
  usuarioId: number;
  hoy: FechaISO;
  plazoDe: (it: Item) => Plazo;
  diasSubsanar: (it: Item) => number | null;
}

export const VISTAS_RAPIDAS: { id: VistaRapidaId; nombre: string; listas: ListaSlug[]; cumple: (it: Item, c: ContextoFiltro) => boolean }[] = [
  {
    id: "mios",
    nombre: "Mis elementos",
    listas: ["preacuerdos", "expedientes"],
    cumple: (it, c) => it.responsables.some((p) => p.id === c.usuarioId),
  },
  {
    id: "vencen",
    nombre: "Vencen esta semana o vencidos",
    listas: ["preacuerdos", "expedientes"],
    cumple: (it, c) => !cerrada(it.fase) && !!it.vencimiento && it.vencimiento <= sumarDias(inicioSemana(c.hoy), 6),
  },
  {
    id: "subsanar",
    nombre: `Pend. subsanar +${UMBRAL_SUBSANAR} días`,
    listas: ["preacuerdos", "expedientes"],
    cumple: (it, c) => (c.diasSubsanar(it) ?? -1) > UMBRAL_SUBSANAR,
  },
  {
    id: "sin-factura",
    nombre: "Dictamen enviado sin factura",
    listas: ["expedientes"],
    cumple: (it) => it.pendienteFactura,
  },
  {
    id: "sin-expediente",
    nombre: "Confirmados sin expediente",
    listas: ["preacuerdos"],
    cumple: (it) => it.confirmadoSinExpediente,
  },
];

export const vistasRapidasDe = (slug: ListaSlug) => VISTAS_RAPIDAS.filter((v) => v.listas.includes(slug));

const incluye = (valores: string[], v: string | null | undefined) => !valores.length || valores.includes(v ?? SIN);
const incluyeAlguno = (valores: string[], ids: number[]) =>
  !valores.length || (ids.length ? ids.some((id) => valores.includes(String(id))) : valores.includes(SIN));

export function aplicarFiltros(items: Item[], f: Filtros, c: ContextoFiltro, textoExtra: (it: Item) => string = () => "") {
  const q = normalizar(f.q.trim());
  const rapida = f.rapida ? VISTAS_RAPIDAS.find((v) => v.id === f.rapida) : null;
  return items.filter((it) => {
    if (rapida && !rapida.cumple(it, c)) return false;
    if (!incluye(f.progresos, it.progreso) || !incluye(f.clientes, it.clienteClave) || !incluye(f.prioridades, it.prioridad)) return false;
    if (!incluye(f.equipos, it.equipo) || !incluye(f.tiposFicha, it.tipoFicha)) return false;
    if (!incluyeAlguno(f.responsables, it.responsables.map((p) => p.id))) return false;
    if (!incluyeAlguno(f.verificadores, it.verificadores.map((p) => p.id))) return false;
    if (!incluyeAlguno(f.revisores, it.revisor ? [it.revisor.id] : [])) return false;
    if (f.plazos.length && !f.plazos.includes(c.plazoDe(it).estado)) return false;
    if (f.desde || f.hasta) {
      const v = it[f.fechaCampo];
      if (!v || (f.desde && v < f.desde) || (f.hasta && v > f.hasta)) return false;
    }
    if (!q) return true;
    // El código se busca también sin separadores («PRE_2024» → «pre2024»)
    const compacto = (t: string) => t.replace(/[\s_\-./]/g, "");
    const texto = normalizar(
      `${it.codigo} ${it.vinculo?.codigo ?? ""} ${it.tipoFicha ?? ""} ${it.descripcion ?? ""} ${it.cliente ?? ""} ${it.progreso ?? ""} ${it.equipo ?? ""} ${it.responsables.map((p) => p.nombre).join(" ")} ${textoExtra(it)}`,
    );
    return texto.includes(q) || compacto(texto).includes(compacto(q));
  });
}
