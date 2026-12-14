"use client";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { MoreHorizontal, Plus } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { cerrada, faseDe, type Item } from "@/lib/dominio";
import { formato } from "@/lib/fechas";
import { obtenerCampo, type Lista } from "@/lib/listas";
import { useDatos } from "../estado/Datos";
import { ui$ } from "../estado/preferencias";
import { IconButton } from "../ui/base";
import { GlifoFase, GrupoAvatares, InsigniaSubsanar, PlazoBadge, PrioridadIndicador } from "../ui/display";
import { puedeEditarCampo } from "@/lib/permisos";
import { Dropdown, type ElementoMenu } from "../ui/overlays";

const PREFIJO = "col:";
const SIN = "__sin__";
/** Evita que el clic que cierra un arrastre abra el detalle */
let finArrastre = 0;

/** Tras cambiar de columna la tarjeta se vuelve a montar: devuelve el foco a ella */
function enfocarTarjeta(id: string) {
  window.setTimeout(() => document.querySelector<HTMLElement>(`[data-tarjeta="${id}"]`)?.focus(), 80);
}

/** Orden dentro de cada columna: primero lo que vence antes; luego la prioridad */
function ordenColumna(a: Item, b: Item) {
  return (a.vencimiento ?? "9999").localeCompare(b.vencimiento ?? "9999") || (a.nivel ?? 9) - (b.nivel ?? 9) || a.id - b.id;
}

/** Tablero por «Progreso»: una columna por cada opción de la lista. Arrastrar o usar el menú cambia el progreso. */
export function Tablero({ lista, items }: { lista: Lista; items: Item[] }) {
  const { acciones } = useDatos();
  const opciones = obtenerCampo(lista, "progreso").opciones ?? [];
  const columnas = useMemo(() => {
    const hayVacios = items.some((it) => !it.progreso);
    return [...(hayVacios ? [SIN] : []), ...opciones];
  }, [items, opciones]);
  const porColumna = useMemo(() => {
    const m = new Map<string, Item[]>(columnas.map((c) => [c, []]));
    for (const it of items) m.get(it.progreso && m.has(it.progreso) ? it.progreso : SIN)?.push(it);
    for (const l of m.values()) l.sort(ordenColumna);
    return m;
  }, [items, columnas]);
  const porId = useMemo(() => new Map(items.map((it) => [String(it.id), it])), [items]);
  const [activa, setActiva] = useState<Item | null>(null);
  // Id estable para que los textos de accesibilidad de dnd-kit coincidan entre servidor y cliente
  const idDnd = useId();

  const columnasRef = useRef(columnas);
  columnasRef.current = columnas;

  /** ← y → saltan a la columna vecina (se omite la de «Sin progreso», que no admite tarjetas) */
  const coordenadas: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
    const dir = event.code === "ArrowRight" ? 1 : event.code === "ArrowLeft" ? -1 : 0;
    const { active, collisionRect, droppableRects, over } = context;
    if (!active || !collisionRect) return currentCoordinates;
    event.preventDefault();
    if (!dir) return currentCoordinates;
    const cols = columnasRef.current.filter((c) => c !== SIN);
    const actual = over ? cols.indexOf(String(over.id).slice(PREFIJO.length)) : cols.indexOf(porId.get(String(active.id))?.progreso ?? "");
    const siguiente = cols[Math.max(0, Math.min(cols.length - 1, actual + dir))];
    const rect = siguiente && droppableRects.get(PREFIJO + siguiente);
    if (!rect) return currentCoordinates;
    return { x: rect.left + (rect.width - collisionRect.width) / 2, y: rect.top + 8 };
  };

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: coordenadas, keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] } }),
  );

  const mover = (it: Item, progreso: string) => {
    if (progreso === it.progreso || progreso === SIN) return;
    const anterior = it.progreso;
    acciones.cambiarProgreso(it.lista, [it.id], progreso, {
      aviso: `«${it.titulo}» movido a ${progreso}`,
      deshacer: anterior ? () => acciones.cambiarProgreso(it.lista, [it.id], anterior) : undefined,
    });
    enfocarTarjeta(String(it.id));
  };

  const alEmpezar = ({ active }: DragStartEvent) => setActiva(porId.get(String(active.id)) ?? null);
  const alSoltar = ({ active, over }: DragEndEvent) => {
    finArrastre = Date.now();
    setActiva(null);
    enfocarTarjeta(String(active.id));
    const it = porId.get(String(active.id));
    if (!over || !it) return;
    mover(it, String(over.id).slice(PREFIJO.length));
  };

  const titulo = (id: UniqueIdentifier) => `«${porId.get(String(id))?.titulo ?? "elemento"}»`;
  const nombreCol = (id: UniqueIdentifier | undefined) => (id === undefined ? "fuera del tablero" : String(id).slice(PREFIJO.length));
  const anuncios: Announcements = {
    onDragStart: ({ active }) => `Ha tomado ${titulo(active.id)}. Use las flechas izquierda y derecha para cambiar de columna y Espacio para soltarlo.`,
    onDragOver: ({ active, over }) => (over ? `${titulo(active.id)} está sobre ${nombreCol(over.id)}.` : `${titulo(active.id)} no está sobre ninguna columna.`),
    onDragEnd: ({ active, over }) => (over ? `${titulo(active.id)} se ha soltado en ${nombreCol(over.id)}.` : `${titulo(active.id)} se ha soltado sin moverse.`),
    onDragCancel: ({ active }) => `Movimiento cancelado. ${titulo(active.id)} vuelve a su columna.`,
  };

  return (
    <DndContext
      id={idDnd}
      sensors={sensores}
      collisionDetection={closestCorners}
      onDragStart={alEmpezar}
      onDragEnd={alSoltar}
      onDragCancel={() => {
        finArrastre = Date.now();
        setActiva(null);
      }}
      accessibility={{
        announcements: anuncios,
        screenReaderInstructions: {
          draggable: "Pulse Espacio para tomar la tarjeta, las flechas izquierda y derecha para moverla y Espacio de nuevo para soltarla. Escape cancela. Intro abre el detalle.",
        },
      }}
    >
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:snap-none lg:px-0">
        {columnas.map((c) => (
          <Columna key={c} lista={lista} progreso={c} items={porColumna.get(c) ?? []} arrastrando={!!activa} opciones={opciones} onMover={mover} />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 200, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }}>
        {activa && <ContenidoTarjeta item={activa} className="rotate-[1.2deg] cursor-grabbing shadow-e3 ring-1 ring-brand/30" />}
      </DragOverlay>
    </DndContext>
  );
}

function Columna({ lista, progreso, items, arrastrando, opciones, onMover }: {
  lista: Lista;
  progreso: string;
  items: Item[];
  arrastrando: boolean;
  opciones: readonly string[];
  onMover: (it: Item, progreso: string) => void;
}) {
  const sin = progreso === SIN;
  const { setNodeRef, isOver } = useDroppable({ id: PREFIJO + progreso, disabled: sin });
  const fase = faseDe(lista.slug, sin ? null : progreso);
  const nombre = sin ? "Sin progreso" : progreso;
  const id = `columna-${lista.slug}-${opciones.indexOf(progreso)}`;
  return (
    <section aria-labelledby={id} className={cn("flex w-[min(82vw,17rem)] shrink-0 snap-start flex-col rounded-lg bg-ink/[0.035] dark:bg-white/[0.04]", cerrada(fase) && !sin && "opacity-90")}>
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        <GlifoFase fase={fase} />
        <h2 id={id} className="min-w-0 truncate text-sm font-semibold" title={nombre}>
          {nombre}
        </h2>
        <span className="tabular text-xs text-ink-3">{items.length}</span>
        {!sin && (
          <IconButton etiqueta={`Nuevo elemento en ${nombre}`} tamano="sm" className="ml-auto" onClick={() => ui$.crear(lista.slug, { progreso })}>
            <Plus />
          </IconButton>
        )}
      </header>
      <ul ref={setNodeRef} className={cn("flex min-h-28 flex-1 flex-col gap-2 rounded-b-lg px-2 pb-2 transition-colors duration-150", isOver && "bg-brand-soft/60")}>
        {items.map((it) => (
          <Tarjeta key={it.id} item={it} opciones={opciones} onMover={onMover} />
        ))}
        {items.length === 0 && (
          <li className="flex flex-1 items-center justify-center rounded-md border border-dashed border-line-strong px-3 py-6 text-center text-xs text-ink-3">
            {arrastrando && !sin ? "Suelte aquí" : "Sin elementos"}
          </li>
        )}
      </ul>
    </section>
  );
}

function Tarjeta({ item: it, opciones, onMover }: { item: Item; opciones: readonly string[]; onMover: (it: Item, progreso: string) => void }) {
  const { permisos } = useDatos();
  const movible = puedeEditarCampo(permisos.editables(it.lista, it), "progreso");
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: String(it.id), disabled: !movible });
  const menu: ElementoMenu[] = opciones
    .filter((o) => o !== it.progreso)
    .map((o) => ({ etiqueta: o, icono: <GlifoFase fase={faseDe(it.lista, o)} />, alSeleccionar: () => onMover(it, o) }));
  return (
    <li className="relative">
      <div
        ref={setNodeRef}
        style={{ transform: CSS.Translate.toString(transform) }}
        {...attributes}
        {...listeners}
        data-tarjeta={it.id}
        aria-roledescription="tarjeta arrastrable"
        aria-label={`${it.titulo}, ${it.progreso ?? "sin progreso"}`}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !isDragging) {
            ui$.abrir(it.lista, it.id);
            return;
          }
          listeners?.onKeyDown?.(e);
        }}
        onClick={() => Date.now() - finArrastre > 250 && ui$.abrir(it.lista, it.id)}
        className={cn("touch-manipulation rounded-md outline-offset-2", isDragging && "opacity-40")}
      >
        <ContenidoTarjeta item={it} className={movible ? "cursor-grab" : "cursor-pointer"} />
      </div>
      {movible && (
      <div className="absolute top-1.5 right-1.5">
        <Dropdown
          titulo="Mover a"
          elementos={menu}
          disparador={
            <IconButton etiqueta={`Mover ${it.titulo}`} tamano="sm" className="size-7 text-ink-3">
              <MoreHorizontal />
            </IconButton>
          }
        />
      </div>
      )}
    </li>
  );
}

function ContenidoTarjeta({ item: it, className }: { item: Item; className?: string }) {
  const { plazoDe, hoy, diasSubsanar } = useDatos();
  const p = plazoDe(it);
  const subsanar = diasSubsanar(it);
  const avance = p.medible && p.contratados ? Math.min(100, (p.consumidos / p.contratados) * 100) : null;
  return (
    <div className={cn("rounded-md border border-line bg-surface p-3 pr-9 shadow-e1 transition-[border-color,box-shadow] duration-150 hover:border-line-strong", className)}>
      <div className="flex items-center gap-1.5 text-[11px] text-ink-3">
        {it.prioridad && <PrioridadIndicador prioridad={it.prioridad} nivel={it.nivel} />}
        {it.tipoFicha && <span className="tabular">{it.tipoFicha}</span>}
        {it.equipo && <span className="truncate">· {it.equipo}</span>}
        {it.vinculo && <span className="truncate" title={`Vinculado con ${it.vinculo.codigo}`}>· ↔ {it.vinculo.lista === "expedientes" ? "Exp." : "Pre."}</span>}
      </div>
      <p className="mt-1.5 line-clamp-2 text-sm leading-snug font-medium break-all" title={it.titulo}>{it.titulo}</p>
      {it.cliente && <p className="mt-1 truncate text-xs text-ink-3">{it.cliente}</p>}
      {avance !== null && !cerrada(it.fase) && (
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-sunken" aria-hidden>
          <div className={cn("h-full rounded-full", p.restantes < 0 ? "bg-danger" : "bg-brand")} style={{ width: `${avance}%` }} />
        </div>
      )}
      <div className="mt-2.5 flex items-center gap-2 text-xs">
        {subsanar !== null && <InsigniaSubsanar dias={subsanar} />}
        {p.estado !== "en-plazo" && p.estado !== "cerrado" && p.estado !== "sin-plazo" && <PlazoBadge estado={p.estado} />}
        {it.vencimiento && (
          <span className={cn("tabular whitespace-nowrap", cerrada(it.fase) ? "text-ink-3" : it.vencimiento < hoy ? "text-danger" : it.vencimiento === hoy ? "font-semibold text-danger" : "text-ink-2")}>
            {formato.corta(it.vencimiento)}
          </span>
        )}
        {it.responsables.length > 0 && (
          <span className="ml-auto">
            <GrupoAvatares personas={it.responsables} tamano={22} max={2} />
          </span>
        )}
      </div>
    </div>
  );
}
