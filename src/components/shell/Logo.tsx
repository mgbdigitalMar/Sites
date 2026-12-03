import { cn } from "@/lib/cn";
import { MARCA } from "@/lib/marca";

/** Marca de la intranet. Si `MARCA.logo` apunta a un archivo de public/, se usa ese logotipo. */
export function Logo({ soloSimbolo = false, className }: { soloSimbolo?: boolean; className?: string }) {
  return (
    <span translate="no" className={cn("inline-flex items-center gap-2.5", className)}>
      {MARCA.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={MARCA.logo} alt="" className="size-8 shrink-0 rounded-[9px] object-contain" />
      ) : (
        <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
          <rect width="32" height="32" rx="9" fill="var(--brand)" />
          <path d="M8 22V10l8 7 8-7v12" fill="none" stroke="var(--on-brand)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {!soloSimbolo && (
        <span className="leading-none">
          <span className="medida block text-[15px] font-semibold tracking-tight text-ink">{MARCA.nombre}</span>
          <span className="mt-0.5 block text-2xs text-ink-3">{MARCA.subtitulo}</span>
        </span>
      )}
    </span>
  );
}
