/* eslint-disable @next/next/no-img-element -- logotipos pequeños de public/marca */
import { cn } from "@/lib/cn";
import { MARCA } from "@/lib/marca";

/**
 * Marca de la intranet.
 * - `soloSimbolo`: la hoja de Margube sobre azul.
 * - `tono`: "blanco" sobre fondos marino; "auto" usa el logotipo a color en tema claro y el blanco en oscuro.
 */
export function Logo({
  soloSimbolo = false,
  tono = "auto",
  subtitulo = true,
  className,
}: {
  soloSimbolo?: boolean;
  tono?: "auto" | "blanco";
  subtitulo?: boolean;
  className?: string;
}) {
  if (soloSimbolo) {
    return (
      <span translate="no" className={cn("inline-flex", className)}>
        <img src={MARCA.logo.simbolo} alt="" width={32} height={32} className="size-8 shrink-0 rounded-[10px_10px_4px_10px]" />
      </span>
    );
  }
  return (
    <span translate="no" className={cn("inline-flex flex-col items-start gap-1", className)}>
      {tono === "blanco" ? (
        <img src={MARCA.logo.blanco} alt={MARCA.nombre} width={351} height={69} className="h-[22px] w-auto" />
      ) : (
        <>
          <img src={MARCA.logo.color} alt={MARCA.nombre} width={1616} height={374} className="h-[24px] w-auto dark:hidden" />
          <img src={MARCA.logo.blanco} alt={MARCA.nombre} width={351} height={69} className="hidden h-[22px] w-auto dark:block" />
        </>
      )}
      {subtitulo && <span className="text-[10px] leading-none font-semibold tracking-[0.18em] text-ink-3 uppercase">{MARCA.subtitulo}</span>}
    </span>
  );
}
