"use client";

import { Checkbox as RCheckbox, Select as RSelect, Switch as RSwitch } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

// ── Button ──────────────────────────────────────────────────

type Variante = "primario" | "secundario" | "fantasma" | "peligro";
type Tamano = "sm" | "md" | "lg";

const VARIANTES: Record<Variante, string> = {
  primario: "bg-brand text-on-brand shadow-[0_6px_16px_-8px_rgb(34_81_255/0.8)] hover:bg-brand-hover",
  secundario: "bg-surface text-ink border border-line-strong hover:bg-surface-2 hover:border-ink-3/40",
  fantasma: "text-ink-2 hover:bg-ink/[0.05] hover:text-ink dark:hover:bg-white/[0.06]",
  peligro: "bg-danger text-white hover:brightness-110 dark:text-black",
};
const TAMANOS: Record<Tamano, string> = {
  sm: "h-8 gap-1.5 px-2.5 text-xs",
  md: "h-9 gap-2 px-3.5 text-sm",
  lg: "h-11 gap-2 px-5 text-sm",
};
/* Forma de los botones de margube.com: píldora con la esquina inferior derecha ajustada */
const ESQUINAS: Record<Tamano, string> = {
  sm: "rounded-[16px_16px_5px_16px]",
  md: "rounded-[18px_18px_6px_18px]",
  lg: "rounded-[22px_22px_7px_22px]",
};

export interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  tamano?: Tamano;
  icono?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, BotonProps>(function Button(
  { variante = "secundario", tamano = "md", icono, className, children, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-md font-medium whitespace-nowrap select-none",
        "transition-[background-color,border-color,color,transform,filter] duration-150 ease-(--ease-out) active:scale-[0.97]",
        "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        VARIANTES[variante],
        TAMANOS[tamano],
        variante !== "fantasma" && ESQUINAS[tamano],
        className,
      )}
      {...props}
    >
      {icono}
      {children}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  etiqueta: string;
  tamano?: "sm" | "md" | "lg";
  variante?: "fantasma" | "secundario";
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { etiqueta, tamano = "md", variante = "fantasma", className, children, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={etiqueta}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-md text-ink-2",
        "transition-[background-color,color,transform] duration-150 ease-(--ease-out) active:scale-[0.94]",
        "hover:bg-ink/[0.06] hover:text-ink dark:hover:bg-white/[0.07] disabled:pointer-events-none disabled:opacity-40",
        variante === "secundario" && "border border-line-strong bg-surface",
        tamano === "sm" ? "size-8 [&_svg]:size-4" : tamano === "lg" ? "size-11 [&_svg]:size-5" : "size-9 [&_svg]:size-[18px]",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});

// ── Campos ──────────────────────────────────────────────────

const claseCampo =
  "w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-3 transition-[border-color,box-shadow] duration-150 outline-none focus:border-brand focus:ring-3 focus:ring-brand/15 aria-invalid:border-danger aria-invalid:ring-danger/15 disabled:opacity-60";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(claseCampo, "h-9", className)} {...p} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cn(claseCampo, "min-h-24 resize-y py-2 leading-relaxed", className)} {...p} />;
});

export function Campo({ etiqueta, htmlFor, error, ayuda, children, className }: { etiqueta: string; htmlFor?: string; error?: string; ayuda?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-xs font-medium text-ink-2">
        {etiqueta}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-danger">{error}</p>
      ) : ayuda ? (
        <p className="text-xs text-ink-3">{ayuda}</p>
      ) : null}
    </div>
  );
}

export interface OpcionSelect {
  valor: string;
  etiqueta: string;
  icono?: ReactNode;
}

export function Select({ id, valor, onCambio, opciones, placeholder = "Seleccionar", className, etiquetaAccesible }: {
  id?: string;
  valor: string;
  onCambio: (v: string) => void;
  opciones: OpcionSelect[];
  placeholder?: string;
  className?: string;
  etiquetaAccesible?: string;
}) {
  return (
    <RSelect.Root value={valor} onValueChange={onCambio}>
      <RSelect.Trigger
        id={id}
        aria-label={etiquetaAccesible}
        className={cn(claseCampo, "flex h-9 items-center justify-between gap-2 text-left data-placeholder:text-ink-3", className)}
      >
        <RSelect.Value placeholder={placeholder} />
        <RSelect.Icon>
          <ChevronDown className="size-4 text-ink-3" aria-hidden />
        </RSelect.Icon>
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content position="popper" sideOffset={6} className="emergente glass-strong z-(--z-popover) max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-lg p-1">
          <RSelect.Viewport>
            {opciones.map((o) => (
              <RSelect.Item
                key={o.valor}
                value={o.valor}
                className="relative flex cursor-default items-center gap-2 rounded-md py-1.5 pr-8 pl-2.5 text-sm text-ink outline-none select-none data-highlighted:bg-brand-soft data-highlighted:text-brand-ink"
              >
                {o.icono}
                <RSelect.ItemText>{o.etiqueta}</RSelect.ItemText>
                <RSelect.ItemIndicator className="absolute right-2">
                  <Check className="size-4" aria-hidden />
                </RSelect.ItemIndicator>
              </RSelect.Item>
            ))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  );
}

export function Checkbox({ marcado, onCambio, etiqueta, className }: { marcado: boolean | "indeterminate"; onCambio: (v: boolean) => void; etiqueta: string; className?: string }) {
  return (
    <RCheckbox.Root
      checked={marcado}
      onCheckedChange={(v) => onCambio(v === true)}
      aria-label={etiqueta}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border border-line-strong bg-surface transition-[background-color,border-color] duration-150",
        "data-[state=checked]:border-brand data-[state=checked]:bg-brand data-[state=indeterminate]:border-brand data-[state=indeterminate]:bg-brand",
        className,
      )}
    >
      <RCheckbox.Indicator className="text-on-brand">
        {marcado === "indeterminate" ? <span className="block h-0.5 w-2 rounded bg-current" /> : <Check className="size-3.5" strokeWidth={3} aria-hidden />}
      </RCheckbox.Indicator>
    </RCheckbox.Root>
  );
}

export function Switch({ activo, onCambio, etiqueta, id }: { activo: boolean; onCambio: (v: boolean) => void; etiqueta: string; id?: string }) {
  return (
    <RSwitch.Root
      id={id}
      checked={activo}
      onCheckedChange={onCambio}
      aria-label={etiqueta}
      className="relative h-6 w-10 shrink-0 rounded-full bg-line-strong transition-colors duration-200 data-[state=checked]:bg-brand"
    >
      <RSwitch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow-e1 transition-transform duration-200 ease-(--ease-out) data-[state=checked]:translate-x-[18px]" />
    </RSwitch.Root>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line-strong bg-surface-2 px-1 font-sans text-[11px] font-medium text-ink-3">
      {children}
    </kbd>
  );
}
