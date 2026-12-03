import type { Item } from "./dominio";
import type { EstadoPlazo, Plazo } from "./plazos";

/** Filtros de las páginas de lista y calendario; viven en la URL para poder compartirlos */
export interface Filtros {
  q: string;
  progresos: string[];
  clientes: string[];
  prioridades: string[];
  responsables: string[];
  plazos: EstadoPlazo[];
}

const lista = (p: URLSearchParams, k: string) => p.get(k)?.split("|").filter(Boolean) ?? [];

export function filtrosDeURL(p: URLSearchParams): Filtros {
  return {
    q: p.get("q") ?? "",
    progresos: lista(p, "progreso"),
    clientes: lista(p, "cliente"),
    prioridades: lista(p, "prioridad"),
    responsables: lista(p, "responsable"),
    plazos: lista(p, "plazo") as EstadoPlazo[],
  };
}

/** Las opciones pueden contener comas («En preparación, pendiente…»), así que se separan con | */
export const SEPARADOR = "|";

export function contarFiltros(f: Filtros) {
  return f.progresos.length + f.clientes.length + f.prioridades.length + f.responsables.length + f.plazos.length;
}

export const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const SIN = "__sin__";
export const SIN_VALOR = SIN;

export function aplicarFiltros(items: Item[], f: Filtros, plazoDe: (it: Item) => Plazo, textoExtra: (it: Item) => string = () => "") {
  const q = normalizar(f.q.trim());
  return items.filter(
    (it) =>
      (!f.progresos.length || f.progresos.includes(it.progreso ?? SIN)) &&
      (!f.clientes.length || f.clientes.includes(it.clienteClave ?? SIN)) &&
      (!f.prioridades.length || f.prioridades.includes(it.prioridad ?? SIN)) &&
      (!f.responsables.length || (it.responsables.length ? it.responsables.some((p) => f.responsables.includes(String(p.id))) : f.responsables.includes(SIN))) &&
      (!f.plazos.length || f.plazos.includes(plazoDe(it).estado)) &&
      (!q ||
        normalizar(
          `${it.titulo} ${it.codigo} ${it.descripcion ?? ""} ${it.cliente ?? ""} ${it.expediente ?? ""} ${it.progreso ?? ""} ${it.responsables.map((p) => p.nombre).join(" ")} ${textoExtra(it)}`,
        ).includes(q)),
  );
}
