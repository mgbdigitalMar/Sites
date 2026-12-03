"use client";

import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "motion/react";
import { AlertDialog, Dialog as RDialog, DropdownMenu, Popover as RPopover, Tooltip as RTooltip } from "radix-ui";
import { X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button, IconButton } from "./base";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const EASE_DRAWER = [0.32, 0.72, 0, 1] as const;

export function useMediaQuery(consulta: string) {
  // Empieza en false en servidor y cliente (evita diferencias de hidratación) y se ajusta al montar
  const [coincide, setCoincide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(consulta);
    const alCambiar = () => setCoincide(mq.matches);
    alCambiar();
    mq.addEventListener("change", alCambiar);
    return () => mq.removeEventListener("change", alCambiar);
  }, [consulta]);
  return coincide;
}

function Velo() {
  return (
    <RDialog.Overlay asChild forceMount>
      <motion.div
        className="fixed inset-0 z-(--z-overlay) bg-(--overlay)"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
      />
    </RDialog.Overlay>
  );
}

// ── Dialog (centrado; en móvil se comporta como hoja inferior) ──

export function Dialog({ abierto, onCambio, titulo, descripcion, children, pie, ancho = "max-w-lg" }: {
  abierto: boolean;
  onCambio: (v: boolean) => void;
  titulo: string;
  descripcion?: string;
  children: ReactNode;
  pie?: ReactNode;
  ancho?: string;
}) {
  const reducir = useReducedMotion();
  const movil = !useMediaQuery("(min-width: 48rem)");
  return (
    <RDialog.Root open={abierto} onOpenChange={onCambio}>
      <AnimatePresence>
        {abierto && (
          <RDialog.Portal forceMount>
            <Velo />
            <RDialog.Content asChild forceMount aria-describedby={descripcion ? undefined : undefined}>
              <motion.div
                className={cn(
                  "glass-strong fixed z-(--z-overlay) flex flex-col outline-none",
                  movil
                    ? "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-xl pb-seguro"
                    : cn("top-1/2 left-1/2 max-h-[86dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl", ancho),
                )}
                initial={reducir ? { opacity: 0 } : movil ? { y: "100%" } : { opacity: 0, scale: 0.96 }}
                animate={movil ? { y: 0, opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={reducir ? { opacity: 0 } : movil ? { y: "100%" } : { opacity: 0, scale: 0.97 }}
                transition={{ duration: movil ? 0.32 : 0.22, ease: movil ? EASE_DRAWER : EASE_OUT }}
              >
                <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3">
                  <div>
                    <RDialog.Title className="text-lg font-semibold">{titulo}</RDialog.Title>
                    {descripcion ? <RDialog.Description className="mt-1 text-sm text-ink-3">{descripcion}</RDialog.Description> : <RDialog.Description className="sr-only">{titulo}</RDialog.Description>}
                  </div>
                  <RDialog.Close asChild>
                    <IconButton etiqueta="Cerrar" tamano="sm">
                      <X />
                    </IconButton>
                  </RDialog.Close>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">{children}</div>
                {pie && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{pie}</div>}
              </motion.div>
            </RDialog.Content>
          </RDialog.Portal>
        )}
      </AnimatePresence>
    </RDialog.Root>
  );
}

// ── Drawer: panel lateral en escritorio, hoja inferior arrastrable en móvil ──

export function Drawer({ abierto, onCambio, titulo, children, cabecera, pie, ancho = "md:w-[560px]" }: {
  abierto: boolean;
  onCambio: (v: boolean) => void;
  titulo: string;
  children: ReactNode;
  cabecera?: ReactNode;
  pie?: ReactNode;
  ancho?: string;
}) {
  const reducir = useReducedMotion();
  const movil = !useMediaQuery("(min-width: 48rem)");
  const alSoltar = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) onCambio(false);
  };
  return (
    <RDialog.Root open={abierto} onOpenChange={onCambio}>
      <AnimatePresence>
        {abierto && (
          <RDialog.Portal forceMount>
            <Velo />
            <RDialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.aside
                className={cn(
                  "glass-strong fixed z-(--z-overlay) flex flex-col outline-none",
                  movil ? "inset-x-0 bottom-0 h-[90dvh] rounded-t-xl" : cn("top-2 right-2 bottom-2 rounded-xl", ancho),
                )}
                initial={reducir ? { opacity: 0 } : movil ? { y: "100%" } : { x: "calc(100% + 16px)" }}
                animate={movil ? { y: 0, opacity: 1 } : { x: 0, opacity: 1 }}
                exit={reducir ? { opacity: 0 } : movil ? { y: "100%" } : { x: "calc(100% + 16px)" }}
                transition={{ duration: 0.34, ease: EASE_DRAWER }}
                drag={movil && !reducir ? "y" : false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.6 }}
                onDragEnd={alSoltar}
              >
                {movil && <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong" aria-hidden />}
                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 pt-4 pb-3">
                  <div className="min-w-0 flex-1">
                    <RDialog.Title className="sr-only">{titulo}</RDialog.Title>
                    {cabecera}
                  </div>
                  <RDialog.Close asChild>
                    <IconButton etiqueta="Cerrar panel" tamano="sm">
                      <X />
                    </IconButton>
                  </RDialog.Close>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" onPointerDownCapture={(e) => e.stopPropagation()}>
                  {children}
                </div>
                {pie && <div className="pb-seguro flex shrink-0 flex-wrap items-center gap-2 border-t border-line px-5 py-3">{pie}</div>}
              </motion.aside>
            </RDialog.Content>
          </RDialog.Portal>
        )}
      </AnimatePresence>
    </RDialog.Root>
  );
}

// ── Confirmación de acciones destructivas ──

export function Confirmar({ abierto, onCambio, titulo, texto, accion, onConfirmar }: {
  abierto: boolean;
  onCambio: (v: boolean) => void;
  titulo: string;
  texto: string;
  accion: string;
  onConfirmar: () => void;
}) {
  return (
    <AlertDialog.Root open={abierto} onOpenChange={onCambio}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-(--z-overlay) animate-aparecer bg-(--overlay)" />
        <AlertDialog.Content className="emergente-centro glass-strong fixed top-1/2 left-1/2 z-(--z-overlay) w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl p-6">
          <AlertDialog.Title className="text-lg font-semibold">{titulo}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-ink-2">{texto}</AlertDialog.Description>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button>Cancelar</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variante="peligro" onClick={onConfirmar}>
                {accion}
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

// ── Popover, Tooltip, Dropdown ──

export function Popover({ disparador, children, abierto, onCambio, align = "end", className }: {
  disparador: ReactNode;
  children: ReactNode;
  abierto?: boolean;
  onCambio?: (v: boolean) => void;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  return (
    <RPopover.Root open={abierto} onOpenChange={onCambio}>
      <RPopover.Trigger asChild>{disparador}</RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content
          align={align}
          sideOffset={8}
          collisionPadding={12}
          className={cn("emergente glass-strong z-(--z-popover) rounded-xl outline-none", className)}
        >
          {children}
        </RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}

export function Tooltip({ texto, children, lado = "top", atajo }: { texto: string; children: ReactNode; lado?: "top" | "right" | "bottom" | "left"; atajo?: string }) {
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content
          side={lado}
          sideOffset={6}
          className="emergente z-(--z-toast) flex items-center gap-2 rounded-md bg-ink px-2 py-1 text-xs font-medium text-canvas shadow-e2"
        >
          {texto}
          {atajo && <span className="opacity-60">{atajo}</span>}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

export const TooltipProvider = RTooltip.Provider;

export interface ElementoMenu {
  etiqueta: string;
  icono?: ReactNode;
  alSeleccionar: () => void;
  peligro?: boolean;
  separadorAntes?: boolean;
  deshabilitado?: boolean;
}

export function Dropdown({ disparador, elementos, align = "end", titulo }: { disparador: ReactNode; elementos: ElementoMenu[]; align?: "start" | "end"; titulo?: string }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{disparador}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} sideOffset={6} collisionPadding={12} className="emergente glass-strong z-(--z-popover) min-w-52 rounded-lg p-1">
          {titulo && <DropdownMenu.Label className="px-2.5 pt-1.5 pb-1 text-2xs font-medium text-ink-3">{titulo}</DropdownMenu.Label>}
          {elementos.map((e) => (
            <div key={e.etiqueta}>
              {e.separadorAntes && <DropdownMenu.Separator className="my-1 h-px bg-line" />}
              <DropdownMenu.Item
                disabled={e.deshabilitado}
                onSelect={e.alSeleccionar}
                className={cn(
                  "flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm outline-none select-none data-disabled:opacity-40 [&_svg]:size-4",
                  e.peligro ? "text-danger data-highlighted:bg-danger-soft" : "text-ink data-highlighted:bg-brand-soft data-highlighted:text-brand-ink",
                )}
              >
                {e.icono}
                {e.etiqueta}
              </DropdownMenu.Item>
            </div>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
