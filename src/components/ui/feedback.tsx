"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { useId, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// ── Tabs con indicador animado (segmentado) ──

export interface Pestana<T extends string> {
  valor: T;
  etiqueta: string;
  icono?: ReactNode;
  contador?: number;
}

export function Tabs<T extends string>({ pestanas, valor, onCambio, etiqueta, className, compacto = false }: {
  pestanas: Pestana<T>[];
  valor: T;
  onCambio: (v: T) => void;
  etiqueta: string;
  className?: string;
  compacto?: boolean;
}) {
  const id = useId();
  const reducir = useReducedMotion();
  const mover = (dir: number) => {
    const i = pestanas.findIndex((p) => p.valor === valor);
    const siguiente = pestanas[(i + dir + pestanas.length) % pestanas.length];
    onCambio(siguiente.valor);
    document.getElementById(`${id}-${siguiente.valor}`)?.focus();
  };
  return (
    <div role="tablist" aria-label={etiqueta} className={cn("inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-ink/[0.05] p-0.5 dark:bg-white/[0.06]", className)}>
      {pestanas.map((p) => {
        const activa = p.valor === valor;
        return (
          <button
            key={p.valor}
            id={`${id}-${p.valor}`}
            role="tab"
            type="button"
            aria-selected={activa}
            tabIndex={activa ? 0 : -1}
            onClick={() => onCambio(p.valor)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") mover(1);
              if (e.key === "ArrowLeft") mover(-1);
            }}
            className={cn(
              "relative flex shrink-0 items-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors duration-150 [&_svg]:size-4",
              compacto ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-sm",
              activa ? "text-ink" : "text-ink-3 hover:text-ink",
            )}
          >
            {activa && (
              <motion.span
                layoutId={`${id}-indicador`}
                className="absolute inset-0 rounded-md bg-surface shadow-e1 dark:bg-surface-2"
                transition={reducir ? { duration: 0 } : { type: "spring", duration: 0.32, bounce: 0.12 }}
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {p.icono}
              {p.etiqueta}
              {p.contador !== undefined && <span className="tabular text-2xs text-ink-3">{p.contador}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ── Toasts ──

type TipoToast = "exito" | "info" | "aviso";
interface Toast {
  id: number;
  texto: string;
  tipo: TipoToast;
  accion?: { etiqueta: string; alPulsar: () => void };
}

let toasts: Toast[] = [];
const SIN_TOASTS: Toast[] = [];
let siguienteId = 1;
const oyentes = new Set<() => void>();
const emitir = () => oyentes.forEach((o) => o());

export function toast(texto: string, opciones: { tipo?: TipoToast; accion?: Toast["accion"]; duracion?: number } = {}) {
  const t: Toast = { id: siguienteId++, texto, tipo: opciones.tipo ?? "exito", accion: opciones.accion };
  toasts = [...toasts.slice(-2), t];
  emitir();
  window.setTimeout(() => cerrarToast(t.id), opciones.duracion ?? (opciones.accion ? 6000 : 3800));
}

function cerrarToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emitir();
}

const ICONOS: Record<TipoToast, ReactNode> = {
  exito: <CheckCircle2 className="text-success" />,
  info: <Info className="text-brand" />,
  aviso: <TriangleAlert className="text-amber" />,
};

export function Toaster() {
  const lista = useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => toasts,
    () => SIN_TOASTS,
  );
  const reducir = useReducedMotion();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-(--z-toast) flex flex-col items-center gap-2 px-4 md:right-5 md:bottom-5 md:left-auto md:items-end"
    >
      <AnimatePresence initial={false}>
        {lista.map((t) => (
          <motion.div
            key={t.id}
            layout={!reducir}
            initial={reducir ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducir ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.26, ease: [0.23, 1, 0.32, 1] }}
            className="glass-strong pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl py-2.5 pr-2 pl-3.5 text-sm [&_svg]:size-[18px] [&_svg]:shrink-0"
            role="status"
          >
            {ICONOS[t.tipo]}
            <span className="min-w-0 flex-1 text-ink">{t.texto}</span>
            {t.accion && (
              <button
                type="button"
                onClick={() => {
                  t.accion!.alPulsar();
                  cerrarToast(t.id);
                }}
                className="rounded-md px-2 py-1 text-sm font-semibold text-brand hover:bg-brand-soft"
              >
                {t.accion.etiqueta}
              </button>
            )}
            <button type="button" onClick={() => cerrarToast(t.id)} aria-label="Cerrar aviso" className="rounded-md p-1 text-ink-3 hover:bg-ink/5 hover:text-ink">
              <X />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
