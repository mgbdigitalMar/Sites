"use client";

import { memo } from "react";
import { cn } from "@/lib/cn";
import { formato } from "@/lib/fechas";
import { marcasRegla, type Plazo } from "@/lib/plazos";

const COLOR = {
  consumido: "bg-brand",
  pausa: "bg-amber-fill",
  pendiente: "bg-line-strong",
  exceso: "bg-danger",
} as const;

/**
 * Regla de plazos: una marca por día laborable de trabajo.
 * Relleno = consumido · ámbar = días en pausa · rojo = días por encima de lo previsto.
 */
export const ReglaPlazo = memo(function ReglaPlazo({ plazo, variante = "normal", animar = false, className }: {
  plazo: Plazo;
  variante?: "normal" | "compacta";
  animar?: boolean;
  className?: string;
}) {
  if (!plazo.medible) return <p className={cn("text-xs text-ink-3", className)}>Sin fecha de inicio o días de trabajo</p>;
  const marcas = marcasRegla(plazo);
  const compacta = variante === "compacta";
  const resumen =
    `${plazo.consumidos} de ${plazo.contratados} días laborables consumidos` +
    (plazo.pausados ? `, ${plazo.pausados} en pausa` : "") +
    (plazo.finPrevista ? `, fin previsto ${formato.larga(plazo.finPrevista)}` : "") +
    (plazo.superaVencimiento ? ", después del vencimiento" : "");

  return (
    <div className={cn("min-w-0", className)}>
      <div
        role="img"
        aria-label={resumen}
        className={cn("flex items-end", compacta ? "h-3 gap-[2px]" : "h-4 gap-[3px]", animar && "motion-safe:animate-revelar")}
      >
        {marcas.map((m, i) => (
          <span key={i} className={cn("min-w-[2px] flex-1 rounded-[1.5px]", COLOR[m], compacta ? "h-full" : m === "pendiente" ? "h-[10px]" : "h-[14px]")} />
        ))}
      </div>
      {!compacta && (
        <div className="medida mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-ink-3">
          <span>
            <span className="font-semibold text-ink">{plazo.consumidos}</span>/{plazo.contratados} días
            {plazo.pausados > 0 && <span className="text-amber"> · {plazo.pausados} en pausa</span>}
          </span>
          {plazo.finPrevista && (
            <span className={cn(plazo.superaVencimiento && plazo.estado !== "cerrado" && "font-semibold text-danger")}>
              {plazo.estado === "cerrado" ? "Cerrado" : `Fin previsto ${formato.corta(plazo.finPrevista)}`}
            </span>
          )}
        </div>
      )}
    </div>
  );
});

export function LeyendaRegla() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-2xs text-ink-3">
      {[
        ["bg-brand", "Consumido"],
        ["bg-line-strong", "Pendiente"],
        ["bg-amber-fill", "En pausa"],
        ["bg-danger", "Por encima de lo previsto"],
      ].map(([c, t]) => (
        <span key={t} className="inline-flex items-center gap-1.5">
          <span className={cn("h-2.5 w-1 rounded-[1px]", c)} aria-hidden />
          {t}
        </span>
      ))}
    </div>
  );
}
