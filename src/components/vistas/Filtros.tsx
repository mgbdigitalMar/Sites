"use client";

import { ListFilter, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { faseDe, nivelPrioridad, type Item } from "@/lib/dominio";
import { formato } from "@/lib/fechas";
import { CAMPOS_FECHA, contarFiltros, filtrosDeURL, SEPARADOR, SIN_VALOR, type Filtros } from "@/lib/filtros";
import { obtenerCampo, obtenerLista, type ListaSlug } from "@/lib/listas";
import { PLAZO_INFO, type EstadoPlazo } from "@/lib/plazos";
import { useDatos } from "../estado/Datos";
import { Button, Checkbox, Input, Kbd, Select } from "../ui/base";
import { GlifoFase, PrioridadIndicador } from "../ui/display";
import { Popover } from "../ui/overlays";

/** Lee y escribe los parámetros de la URL sin añadir entradas al historial */
export function useParametros() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const fijar = (cambios: Record<string, string | string[] | null>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(cambios)) {
      const valor = Array.isArray(v) ? v.join(SEPARADOR) : v;
      if (valor) p.set(k, valor);
      else p.delete(k);
    }
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const limpiar = (conservar: string[] = []) => {
    const p = new URLSearchParams();
    for (const k of conservar) {
      const v = params.get(k);
      if (v) p.set(k, v);
    }
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  return { params, fijar, limpiar };
}

export function useFiltros() {
  const { params, fijar, limpiar } = useParametros();
  const filtros = useMemo(() => filtrosDeURL(new URLSearchParams(params.toString())), [params]);
  return { filtros, fijar, limpiar };
}

/** Caja de búsqueda con la tecla «/» para enfocarla; escribe en la URL de forma diferida */
export function Buscador({ valor, onCambio, placeholder }: { valor: string; onCambio: (q: string) => void; placeholder: string }) {
  const [texto, setTexto] = useState(valor);
  const diferido = useDeferredValue(texto);
  const ref = useRef<HTMLInputElement>(null);
  const ultimo = useRef(valor);

  useEffect(() => {
    if (diferido !== ultimo.current) {
      ultimo.current = diferido;
      onCambio(diferido);
    }
  }, [diferido, onCambio]);

  // Si la URL cambia desde fuera (p. ej. «Quitar todos»), se sincroniza
  useEffect(() => {
    if (valor !== ultimo.current) {
      ultimo.current = valor;
      setTexto(valor);
    }
  }, [valor]);

  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target as HTMLElement).closest("input, textarea, [role=dialog], [contenteditable]")) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, []);

  return (
    <div className="relative min-w-0 basis-full sm:max-w-xs sm:flex-1 sm:basis-auto">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
      <input
        ref={ref}
        type="search"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        name="q"
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        aria-label={placeholder.replace("…", "")}
        className="h-9 w-full rounded-md border border-line-strong bg-surface pr-10 pl-9 text-sm outline-none placeholder:text-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/15"
      />
      <span className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 sm:block">
        <Kbd>/</Kbd>
      </span>
    </div>
  );
}

interface Opcion {
  valor: string;
  etiqueta: string;
  icono?: ReactNode;
}

function GrupoFiltro({ titulo, opciones, valores, onCambio }: { titulo: string; opciones: Opcion[]; valores: string[]; onCambio: (v: string[]) => void }) {
  if (!opciones.length) return null;
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-2xs font-medium text-ink-3">{titulo}</legend>
      <div className="max-h-56 space-y-0.5 overflow-y-auto">
        {opciones.map((o) => {
          const marcado = valores.includes(o.valor);
          return (
            <label key={o.valor} className="flex cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1 text-sm hover:bg-ink/[0.04] dark:hover:bg-white/[0.05]">
              <Checkbox marcado={marcado} etiqueta={`${titulo}: ${o.etiqueta}`} onCambio={(v) => onCambio(v ? [...valores, o.valor] : valores.filter((x) => x !== o.valor))} />
              {o.icono}
              <span className="truncate" title={o.etiqueta}>{o.etiqueta}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Opciones de filtro a partir de las listas visibles y de los elementos cargados */
export function useOpcionesFiltro(listas: ListaSlug[], items: Item[]) {
  const { personas } = useDatos();
  return useMemo(() => {
    const progresos: Opcion[] = [];
    const prioridades: Opcion[] = [];
    for (const slug of listas) {
      const lista = obtenerLista(slug)!;
      for (const o of obtenerCampo(lista, "progreso").opciones ?? [])
        if (!progresos.some((p) => p.valor === o)) progresos.push({ valor: o, etiqueta: o, icono: <GlifoFase fase={faseDe(slug, o)} /> });
      for (const o of obtenerCampo(lista, "prioridad").opciones ?? [])
        if (!prioridades.some((p) => p.valor === o)) prioridades.push({ valor: o, etiqueta: o, icono: <PrioridadIndicador prioridad={o} nivel={nivelPrioridad(o)} /> });
    }
    progresos.push({ valor: SIN_VALOR, etiqueta: "(en blanco)" });
    prioridades.push({ valor: SIN_VALOR, etiqueta: "(en blanco)" });
    const clientes = new Map<string, string>();
    const fichas = new Set<string>();
    const equipos = new Set<string>();
    const verificadores = new Map<number, string>();
    const revisores = new Map<number, string>();
    for (const it of items) {
      if (it.clienteClave && !clientes.has(it.clienteClave)) clientes.set(it.clienteClave, it.cliente!);
      if (it.tipoFicha) fichas.add(it.tipoFicha);
      if (it.equipo) equipos.add(it.equipo);
      for (const p of it.verificadores) verificadores.set(p.id, p.nombre);
      if (it.revisor) revisores.set(it.revisor.id, it.revisor.nombre);
    }
    const ordenar = (m: Map<number, string>) => [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "es")).map(([id, nombre]) => ({ valor: String(id), etiqueta: nombre }));
    const conExpedientes = listas.includes("expedientes");
    const equiposLista = conExpedientes ? (obtenerCampo(obtenerLista("expedientes")!, "equipo").opciones ?? []) : [];
    return {
      progresos,
      prioridades,
      clientes: [...[...clientes.entries()].sort((a, b) => a[1].localeCompare(b[1], "es")).map(([valor, etiqueta]) => ({ valor, etiqueta })), { valor: SIN_VALOR, etiqueta: "Sin cliente" }],
      responsables: [...personas.map((p) => ({ valor: String(p.id), etiqueta: p.nombre })), { valor: SIN_VALOR, etiqueta: "Sin asignar" }],
      equipos: conExpedientes ? [...new Set([...equiposLista, ...equipos])].map((e) => ({ valor: e, etiqueta: e })).concat({ valor: SIN_VALOR, etiqueta: "Sin equipo" }) : [],
      verificadores: conExpedientes ? [...ordenar(verificadores), { valor: SIN_VALOR, etiqueta: "Sin verificador" }] : [],
      revisores: conExpedientes ? [...ordenar(revisores), { valor: SIN_VALOR, etiqueta: "Sin revisor" }] : [],
      tiposFicha: conExpedientes ? [...[...fichas].sort().map((f) => ({ valor: f, etiqueta: f })), { valor: SIN_VALOR, etiqueta: "Sin tipo" }] : [],
      plazos: (Object.keys(PLAZO_INFO) as EstadoPlazo[]).map((e) => ({ valor: e, etiqueta: PLAZO_INFO[e].nombre })),
      soloExpedientes: listas.length === 1 && conExpedientes,
    };
  }, [listas, items, personas]);
}

type Opciones = ReturnType<typeof useOpcionesFiltro>;

function RangoFechas({ filtros, onCambio }: { filtros: Filtros; onCambio: (c: Record<string, string | null>) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-2xs font-medium text-ink-3">Rango de fechas</legend>
      <div className="space-y-2">
        <Select
          etiquetaAccesible="Campo de fecha"
          valor={filtros.fechaCampo}
          onCambio={(v) => onCambio({ fcampo: v === "entrada" ? null : v })}
          opciones={CAMPOS_FECHA.map((c) => ({ valor: c.valor, etiqueta: c.etiqueta }))}
          className="w-full"
        />
        <div className="grid grid-cols-2 gap-2">
          <label className="text-2xs text-ink-3">
            Desde
            <Input type="date" value={filtros.desde ?? ""} max={filtros.hasta ?? undefined} onChange={(e) => onCambio({ desde: e.target.value || null })} className="mt-1 w-full" />
          </label>
          <label className="text-2xs text-ink-3">
            Hasta
            <Input type="date" value={filtros.hasta ?? ""} min={filtros.desde ?? undefined} onChange={(e) => onCambio({ hasta: e.target.value || null })} className="mt-1 w-full" />
          </label>
        </div>
      </div>
    </fieldset>
  );
}

export function PanelFiltros({ filtros, opciones, onCambio }: { filtros: Filtros; opciones: Opciones; onCambio: (c: Record<string, string[] | string | null>) => void }) {
  const n = contarFiltros(filtros) - (filtros.rapida ? 1 : 0);
  return (
    <Popover
      align="start"
      className="max-h-[75dvh] w-[min(52rem,calc(100vw-1.5rem))] overflow-y-auto p-4"
      disparador={
        <Button icono={<ListFilter />} className={cn(n > 0 && "border-brand text-brand-ink")}>
          Filtros{n > 0 && <span className="tabular rounded-sm bg-brand-soft px-1.5 text-2xs font-semibold">{n}</span>}
        </Button>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <GrupoFiltro titulo="Estado" valores={filtros.progresos} onCambio={(v) => onCambio({ progreso: v })} opciones={opciones.progresos} />
        <GrupoFiltro titulo="Cliente" valores={filtros.clientes} onCambio={(v) => onCambio({ cliente: v })} opciones={opciones.clientes} />
        {opciones.soloExpedientes ? (
          <>
            <GrupoFiltro titulo="Verificador/a" valores={filtros.verificadores} onCambio={(v) => onCambio({ verificador: v })} opciones={opciones.verificadores} />
            <GrupoFiltro titulo="Revisor/a técnico" valores={filtros.revisores} onCambio={(v) => onCambio({ revisor: v })} opciones={opciones.revisores} />
            <GrupoFiltro titulo="Equipo" valores={filtros.equipos} onCambio={(v) => onCambio({ equipo: v })} opciones={opciones.equipos} />
            <GrupoFiltro titulo="Tipo de ficha" valores={filtros.tiposFicha} onCambio={(v) => onCambio({ ficha: v })} opciones={opciones.tiposFicha} />
          </>
        ) : (
          <GrupoFiltro titulo="Asignado a" valores={filtros.responsables} onCambio={(v) => onCambio({ responsable: v })} opciones={opciones.responsables} />
        )}
        <GrupoFiltro titulo="Prioridad" valores={filtros.prioridades} onCambio={(v) => onCambio({ prioridad: v })} opciones={opciones.prioridades} />
        <GrupoFiltro titulo="Plazo" valores={filtros.plazos} onCambio={(v) => onCambio({ plazo: v })} opciones={opciones.plazos} />
        <RangoFechas filtros={filtros} onCambio={onCambio} />
      </div>
    </Popover>
  );
}

export function ChipsFiltros({ filtros, opciones, onCambio, onLimpiar }: { filtros: Filtros; opciones: Opciones; onCambio: (c: Record<string, string[] | string | null>) => void; onLimpiar: () => void }) {
  const nombre = (lista: Opcion[], v: string) => lista.find((o) => o.valor === v)?.etiqueta ?? v;
  const grupo = (clave: keyof Filtros & string, param: string, lista: Opcion[], prefijo = "") =>
    (filtros[clave] as string[]).map((v) => ({
      clave: `${param}-${v}`,
      texto: `${prefijo}${nombre(lista, v)}`,
      quitar: () => onCambio({ [param]: (filtros[clave] as string[]).filter((x) => x !== v) }),
    }));
  const campoFecha = CAMPOS_FECHA.find((c) => c.valor === filtros.fechaCampo)!.etiqueta;
  const chips = [
    ...grupo("progresos", "progreso", opciones.progresos),
    ...grupo("clientes", "cliente", opciones.clientes),
    ...grupo("prioridades", "prioridad", opciones.prioridades),
    ...grupo("responsables", "responsable", opciones.responsables),
    ...grupo("verificadores", "verificador", opciones.verificadores, "Verif.: "),
    ...grupo("revisores", "revisor", opciones.revisores, "Revisor: "),
    ...grupo("equipos", "equipo", opciones.equipos, "Equipo: "),
    ...grupo("tiposFicha", "ficha", opciones.tiposFicha, "Ficha: "),
    ...grupo("plazos", "plazo", opciones.plazos, "Plazo: "),
    ...(filtros.desde || filtros.hasta
      ? [{
          clave: "fechas",
          texto: `${campoFecha}: ${filtros.desde ? formato.corta(filtros.desde) : "…"} – ${filtros.hasta ? formato.corta(filtros.hasta) : "…"}`,
          quitar: () => onCambio({ desde: null, hasta: null, fcampo: null }),
        }]
      : []),
  ];
  if (!chips.length) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-1.5">
      {chips.map((c) => (
        <span key={c.clave} className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-line-strong bg-surface pr-1 pl-2.5 text-xs">
          <span className="truncate">{c.texto}</span>
          <button type="button" onClick={c.quitar} aria-label={`Quitar filtro ${c.texto}`} className="rounded-full p-0.5 text-ink-3 hover:bg-ink/5 hover:text-ink">
            <X className="size-3.5" />
          </button>
        </span>
      ))}
      <button type="button" onClick={onLimpiar} className="ml-1 text-xs font-medium text-brand hover:underline">
        Quitar todos
      </button>
    </div>
  );
}
