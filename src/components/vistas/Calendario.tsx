"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CalendarCheck, ChevronLeft, ChevronRight, Flag, Play } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { cerrada, type Item } from "@/lib/dominio";
import { diaSemana, formato, inicioMes, inicioSemana, mismoMes, rangoDias, sumarDias, sumarMeses, type FechaISO } from "@/lib/fechas";
import type { Plazo } from "@/lib/plazos";
import { useDatos } from "../estado/Datos";
import { ui$ } from "../estado/preferencias";
import { Button, IconButton } from "../ui/base";
import { diasDeRejilla } from "../ui/DatePicker";
import { GrupoAvatares, PlazoBadge, ProgresoChip } from "../ui/display";
import { Tabs } from "../ui/feedback";
import { useMediaQuery } from "../ui/overlays";

type Modo = "mes" | "semana" | "dia";
type TipoEvento = "vence" | "inicio" | "fin";
interface Evento {
  item: Item;
  tipo: TipoEvento;
}

const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const TIPO: Record<TipoEvento, { nombre: string; icono: ReactNode }> = {
  vence: { nombre: "Vencimiento", icono: <Flag className="size-2.5 shrink-0" aria-hidden /> },
  inicio: { nombre: "Inicio", icono: <Play className="size-2.5 shrink-0" aria-hidden /> },
  fin: { nombre: "Fin previsto", icono: <CalendarCheck className="size-2.5 shrink-0" aria-hidden /> },
};

function tonoPlazo(p: Plazo) {
  switch (p.estado) {
    case "vencido":
      return "border-danger/30 bg-danger-soft text-danger";
    case "ajustado":
    case "pausado":
      return "border-amber/30 bg-amber-soft text-amber";
    case "cerrado":
      return "border-line bg-sunken text-ink-3 line-through decoration-ink-3/50";
    default:
      return "border-brand/25 bg-brand-soft text-brand-ink";
  }
}

function puntoPlazo(p: Plazo) {
  return p.estado === "vencido" ? "bg-danger" : p.estado === "ajustado" || p.estado === "pausado" ? "bg-amber-fill" : p.estado === "cerrado" ? "bg-line-strong" : "bg-brand";
}

/** Fechas de cada elemento: vencimiento, inicio y (en verificación) fin previsto si difiere del vencimiento */
function indexar(items: Item[], plazoDe: (it: Item) => Plazo) {
  const porDia = new Map<FechaISO, Evento[]>();
  const poner = (d: FechaISO | null, e: Evento) => d && porDia.set(d, [...(porDia.get(d) ?? []), e]);
  for (const it of items) {
    poner(it.vencimiento, { item: it, tipo: "vence" });
    poner(it.inicio, { item: it, tipo: "inicio" });
    const fin = plazoDe(it).finPrevista;
    if (fin && fin !== it.vencimiento && !cerrada(it.fase)) poner(fin, { item: it, tipo: "fin" });
  }
  const orden: Record<TipoEvento, number> = { vence: 0, fin: 1, inicio: 2 };
  for (const lista of porDia.values()) lista.sort((a, b) => orden[a.tipo] - orden[b.tipo]);
  return porDia;
}

export function Calendario({ items, filtros }: { items: Item[]; filtros?: ReactNode }) {
  const { hoy, festivosSet: festivos, festivos: listaFestivos, plazoDe } = useDatos();
  const nombresFestivos = useMemo(() => new Map(listaFestivos.map((f) => [f.fecha, f.nombre])), [listaFestivos]);
  const reducir = useReducedMotion();
  const ancho = useMediaQuery("(min-width: 48rem)");
  const [modo, setModo] = useState<Modo>("mes");
  const [fecha, setFecha] = useState<FechaISO>(hoy);
  const [direccion, setDireccion] = useState(0);
  const indice = useMemo(() => indexar(items, plazoDe), [items, plazoDe]);

  const desplazar = (n: number) => {
    setDireccion(n);
    setFecha((f) => (modo === "mes" ? sumarMeses(f, n) : sumarDias(f, modo === "semana" ? 7 * n : n)));
  };
  const irA = (d: FechaISO, m: Modo = modo) => {
    setDireccion(d > fecha ? 1 : -1);
    setFecha(d);
    setModo(m);
  };

  const titulo =
    modo === "mes"
      ? formato.mes(fecha)
      : modo === "semana"
        ? `${formato.corta(inicioSemana(fecha))} – ${formato.completa(sumarDias(inicioSemana(fecha), 6))}`
        : formato.larga(fecha);
  const clave = modo === "mes" ? inicioMes(fecha) : modo === "semana" ? inicioSemana(fecha) : fecha;
  const comun = { hoy, festivos, nombresFestivos, indice, plazoDe };

  return (
    <div className="rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-1">
          <IconButton etiqueta={modo === "mes" ? "Mes anterior" : modo === "semana" ? "Semana anterior" : "Día anterior"} onClick={() => desplazar(-1)}>
            <ChevronLeft />
          </IconButton>
          <IconButton etiqueta={modo === "mes" ? "Mes siguiente" : modo === "semana" ? "Semana siguiente" : "Día siguiente"} onClick={() => desplazar(1)}>
            <ChevronRight />
          </IconButton>
        </div>
        <h2 className="medida min-w-0 flex-1 truncate text-base font-semibold first-letter:uppercase sm:text-lg" aria-live="polite">
          {titulo}
        </h2>
        <Button tamano="sm" onClick={() => irA(hoy)} disabled={fecha === hoy}>
          Hoy
        </Button>
        <Tabs
          compacto
          className="max-sm:w-full max-sm:[&>button]:flex-1 max-sm:[&>button]:justify-center"
          etiqueta="Escala del calendario"
          valor={modo}
          onCambio={(m) => setModo(m)}
          pestanas={[
            { valor: "mes", etiqueta: "Mes" },
            { valor: "semana", etiqueta: "Semana" },
            { valor: "dia", etiqueta: "Día" },
          ]}
        />
      </div>
      {filtros && <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5 sm:px-4">{filtros}</div>}

      <div className="overflow-clip">
        <AnimatePresence mode="popLayout" initial={false} custom={direccion}>
          <motion.div
            key={`${modo}-${clave}`}
            custom={direccion}
            initial={reducir ? { opacity: 0 } : { opacity: 0, x: direccion * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reducir ? { opacity: 0 } : { opacity: 0, x: direccion * -24 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          >
            {modo === "mes" &&
              (ancho ? <Mes fecha={fecha} {...comun} onDia={(d) => irA(d, "dia")} /> : <MesMovil fecha={fecha} {...comun} onElegir={setFecha} />)}
            {modo === "semana" && <Semana fecha={fecha} {...comun} onDia={(d) => irA(d, "dia")} />}
            {modo === "dia" && <Dia fecha={fecha} items={items} {...comun} />}
          </motion.div>
        </AnimatePresence>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-xs text-ink-3" aria-label="Leyenda">
        <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-brand" />En plazo</li>
        <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-amber-fill" />Ajustado o en pausa</li>
        <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-danger" />Vencido</li>
        <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-line-strong" />Cerrado</li>
        {(Object.keys(TIPO) as TipoEvento[]).map((t) => (
          <li key={t} className="flex items-center gap-1.5">{TIPO[t].icono}{TIPO[t].nombre}</li>
        ))}
      </ul>
    </div>
  );
}

interface PropsVista {
  hoy: FechaISO;
  festivos: ReadonlySet<FechaISO>;
  nombresFestivos: Map<FechaISO, string>;
  indice: Map<FechaISO, Evento[]>;
  plazoDe: (it: Item) => Plazo;
}

function Chip({ evento, plazo }: { evento: Evento; plazo: Plazo }) {
  const { item, tipo } = evento;
  return (
    <button
      type="button"
      onClick={() => ui$.abrir(item.lista, item.id)}
      title={`${TIPO[tipo].nombre}: ${item.titulo} (${item.codigo})`}
      className={cn(
        "flex w-full min-w-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 text-left text-[11px] leading-tight font-medium transition-[filter] hover:brightness-95 dark:hover:brightness-125",
        tipo === "inicio" ? "border-dashed border-line-strong bg-transparent text-ink-2" : tonoPlazo(plazo),
      )}
    >
      {TIPO[tipo].icono}
      <span className="sr-only">{TIPO[tipo].nombre}:</span>
      <span className="truncate">{item.titulo}</span>
    </button>
  );
}

function CabeceraDias() {
  return (
    <div className="grid grid-cols-7 border-b border-line text-center text-2xs font-medium text-ink-3" aria-hidden>
      {DIAS_SEMANA.map((d) => (
        <div key={d} className="py-2">{d}</div>
      ))}
    </div>
  );
}

function Mes({ fecha, hoy, festivos, nombresFestivos, indice, plazoDe, onDia }: PropsVista & { fecha: FechaISO; onDia: (d: FechaISO) => void }) {
  const dias = diasDeRejilla(fecha);
  return (
    <div>
      <CabeceraDias />
      <div className="grid grid-cols-7">
        {dias.map((d, i) => {
          const eventos = indice.get(d) ?? [];
          const visibles = eventos.slice(0, 3);
          const fin = diaSemana(d) === 0 || diaSemana(d) === 6;
          const festivo = festivos.has(d);
          return (
            <div
              key={d}
              className={cn(
                "flex min-h-28 min-w-0 flex-col gap-1 border-line p-1.5",
                i % 7 !== 6 && "border-r",
                i < dias.length - 7 && "border-b",
                (fin || festivo) && "bg-sunken/60",
                !mismoMes(d, fecha) && "opacity-45",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => onDia(d)}
                  aria-label={`Ver ${formato.larga(d)}${eventos.length ? `, ${eventos.length} fechas` : ""}`}
                  className={cn(
                    "medida flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium hover:bg-ink/[0.06] dark:hover:bg-white/[0.08]",
                    d === hoy && "bg-brand text-on-brand hover:bg-brand-hover",
                  )}
                >
                  {Number(d.slice(8))}
                </button>
                {festivo && <span className="truncate text-[10px] font-medium text-amber" title={nombresFestivos.get(d)}>{nombresFestivos.get(d) || "Festivo"}</span>}
              </div>
              {visibles.map((e) => (
                <Chip key={`${e.item.lista}-${e.item.id}-${e.tipo}`} evento={e} plazo={plazoDe(e.item)} />
              ))}
              {eventos.length > 3 && (
                <button type="button" onClick={() => onDia(d)} className="px-1.5 text-left text-[11px] font-medium text-ink-3 hover:text-ink">
                  {eventos.length - 3} más
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** En pantallas estrechas: rejilla con puntos y agenda del día elegido debajo */
function MesMovil({ fecha, hoy, festivos, nombresFestivos, indice, plazoDe, onElegir }: PropsVista & { fecha: FechaISO; onElegir: (d: FechaISO) => void }) {
  const dias = diasDeRejilla(fecha);
  const eventos = indice.get(fecha) ?? [];
  return (
    <div>
      <CabeceraDias />
      <div className="grid grid-cols-7 gap-y-1 p-1.5">
        {dias.map((d) => {
          const n = indice.get(d) ?? [];
          const elegido = d === fecha;
          return (
            <button
              key={d}
              type="button"
              onClick={() => onElegir(d)}
              aria-pressed={elegido}
              aria-label={`${formato.larga(d)}${n.length ? `, ${n.length} fechas` : ""}`}
              className={cn(
                "flex h-12 flex-col items-center justify-center gap-1 rounded-md text-sm",
                !mismoMes(d, fecha) && "text-ink-3/60",
                festivos.has(d) && "text-amber",
                elegido ? "bg-brand text-on-brand" : d === hoy && "font-semibold text-brand ring-1 ring-brand/40 ring-inset",
              )}
            >
              <span className="medida">{Number(d.slice(8))}</span>
              <span className="flex h-1.5 gap-0.5">
                {n.slice(0, 3).map((e) => (
                  <span key={`${e.item.lista}-${e.item.id}-${e.tipo}`} className={cn("size-1.5 rounded-full", elegido ? "bg-on-brand" : puntoPlazo(plazoDe(e.item)))} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="border-t border-line px-3 py-3">
        <p className="mb-2 text-xs font-medium text-ink-3 first-letter:uppercase">
          {formato.larga(fecha)}
          {festivos.has(fecha) && ` · ${nombresFestivos.get(fecha) || "festivo"}`}
        </p>
        {eventos.length === 0 ? (
          <p className="py-3 text-sm text-ink-3">Sin fechas este día.</p>
        ) : (
          <ul className="space-y-1.5">
            {eventos.map((e) => (
              <FilaAgenda key={`${e.item.lista}-${e.item.id}-${e.tipo}`} item={e.item} plazo={plazoDe(e.item)} tipo={TIPO[e.tipo].nombre} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Semana({ fecha, hoy, festivos, nombresFestivos, indice, plazoDe, onDia }: PropsVista & { fecha: FechaISO; onDia: (d: FechaISO) => void }) {
  const dias = rangoDias(inicioSemana(fecha), sumarDias(inicioSemana(fecha), 6));
  return (
    <div className="grid md:grid-cols-7">
      {dias.map((d, i) => {
        const eventos = indice.get(d) ?? [];
        const libre = diaSemana(d) === 0 || diaSemana(d) === 6 || festivos.has(d);
        return (
          <section key={d} aria-label={formato.larga(d)} className={cn("flex min-h-24 min-w-0 flex-col border-line md:min-h-[26rem]", i < 6 && "border-b md:border-r md:border-b-0", libre && "bg-sunken/60")}>
            <button type="button" onClick={() => onDia(d)} className="flex items-baseline gap-2 px-3 pt-2.5 pb-2 text-left hover:text-brand md:flex-col md:items-start md:gap-0">
              <span className="text-2xs font-medium text-ink-3 uppercase">{formato.diaSemana(d)}</span>
              <span className={cn("medida text-lg font-semibold", d === hoy && "text-brand")}>{Number(d.slice(8))}</span>
              {festivos.has(d) && <span className="text-[10px] font-medium text-amber">{nombresFestivos.get(d) || "Festivo"}</span>}
            </button>
            <div className="flex flex-col gap-1 px-2 pb-2">
              {eventos.map((e) => (
                <Chip key={`${e.item.lista}-${e.item.id}-${e.tipo}`} evento={e} plazo={plazoDe(e.item)} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Dia({ fecha, items, festivos, nombresFestivos, indice, plazoDe }: PropsVista & { fecha: FechaISO; items: Item[] }) {
  const eventos = indice.get(fecha) ?? [];
  const enCurso = items.filter((it) => !cerrada(it.fase) && it.inicio && it.inicio < fecha && (plazoDe(it).finPrevista ?? it.vencimiento ?? "") > fecha);
  const libre = diaSemana(fecha) === 0 || diaSemana(fecha) === 6 || festivos.has(fecha);
  const bloques: { titulo: string; filas: { item: Item; tipo: string }[] }[] = [
    { titulo: "Vencimientos y fin previsto", filas: eventos.filter((e) => e.tipo !== "inicio").map((e) => ({ item: e.item, tipo: TIPO[e.tipo].nombre })) },
    { titulo: "Inicios", filas: eventos.filter((e) => e.tipo === "inicio").map((e) => ({ item: e.item, tipo: "Inicio" })) },
    { titulo: "En curso", filas: enCurso.map((it) => ({ item: it, tipo: "En curso" })) },
  ];
  return (
    <div className="p-3 sm:p-4">
      {libre && (
        <p className="mb-3 rounded-md bg-amber-soft px-3 py-2 text-xs font-medium text-amber">
          {festivos.has(fecha) ? `Festivo${nombresFestivos.get(fecha) ? ` (${nombresFestivos.get(fecha)})` : ""}` : "Fin de semana"}: no cuenta como día laborable.
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        {bloques.map((b) => (
          <section key={b.titulo}>
            <h3 className="mb-2 text-xs font-semibold text-ink-2">
              {b.titulo} <span className="tabular font-normal text-ink-3">{b.filas.length}</span>
            </h3>
            {b.filas.length === 0 ? (
              <p className="rounded-md border border-dashed border-line-strong px-3 py-4 text-center text-xs text-ink-3">Nada este día</p>
            ) : (
              <ul className="space-y-1.5">
                {b.filas.map((f) => (
                  <FilaAgenda key={`${f.item.lista}-${f.item.id}-${f.tipo}`} item={f.item} plazo={plazoDe(f.item)} tipo={f.tipo} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function FilaAgenda({ item, plazo, tipo }: { item: Item; plazo: Plazo; tipo: string }) {
  return (
    <li>
      <button type="button" onClick={() => ui$.abrir(item.lista, item.id)} className="flex w-full items-center gap-3 rounded-md border border-line px-3 py-2.5 text-left transition-colors hover:bg-surface-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{item.titulo}</span>
          <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-3">
            <span>{tipo}</span>
            <span aria-hidden>·</span>
            <span className="tabular">{item.codigo}</span>
            {item.cliente && <span className="truncate">{item.cliente}</span>}
            <ProgresoChip lista={item.lista} progreso={item.progreso} />
          </span>
        </span>
        <PlazoBadge estado={plazo.estado} />
        {item.responsables.length > 0 && <GrupoAvatares personas={item.responsables} tamano={24} max={2} />}
      </button>
    </li>
  );
}
