import type { ReactNode } from "react";
import { FASE_INFO, faseDe, UMBRAL_SUBSANAR, type Fase } from "@/lib/dominio";
import type { ListaSlug } from "@/lib/listas";
import { PLAZO_INFO, type EstadoPlazo } from "@/lib/plazos";
import { cn, colorTono } from "@/lib/cn";

// ── Badge ───────────────────────────────────────────────────

export function Badge({ children, className, tono = "neutro" }: { children: ReactNode; className?: string; tono?: "neutro" | "marca" | "ambar" | "peligro" | "exito" | "violeta" }) {
  const tonos = {
    neutro: "bg-sunken text-ink-2",
    marca: "bg-brand-soft text-brand-ink",
    ambar: "bg-amber-soft text-amber",
    peligro: "bg-danger-soft text-danger",
    exito: "bg-success-soft text-success",
    violeta: "bg-violet-soft text-violet",
  };
  return <span className={cn("inline-flex h-5 items-center gap-1 rounded-sm px-1.5 text-2xs font-medium whitespace-nowrap", tonos[tono], className)}>{children}</span>;
}

// ── Glifo de fase: se rellena a medida que avanza el trabajo ──

export function GlifoFase({ fase, className }: { fase: Fase; className?: string }) {
  const info = FASE_INFO[fase];
  const r = 6;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0", info.texto, className)} aria-hidden>
      {fase === "pendiente" && <circle cx="8" cy="8" r={r} fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.4 2.2" />}
      {fase === "parado" && (
        <>
          <circle cx="8" cy="8" r={r} fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M6.4 5.6v4.8M9.6 5.6v4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {(fase === "preparacion" || fase === "curso" || fase === "subsanar") && (
        <>
          <circle cx="8" cy="8" r={r} fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="8" cy="8" r={r / 2} fill="none" stroke="currentColor" strokeWidth={r} strokeDasharray={`${(c / 2) * (info.paso / 4)} ${c}`} transform="rotate(-90 8 8)" />
        </>
      )}
      {fase === "finalizado" && (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path d="M5 8.2l2 2 4-4.2" fill="none" stroke="var(--surface)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {fase === "descartado" && (
        <>
          <circle cx="8" cy="8" r={r} fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M5.6 10.4l4.8-4.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/**
 * «Pend. subsanar» es un solo estado: esta insignia indica si lleva más o menos de
 * 3 días laborables en él (sustituye a las dos opciones manuales de SharePoint).
 */
export function InsigniaSubsanar({ dias }: { dias: number | null | undefined }) {
  if (dias === null || dias === undefined) return null;
  const mas = dias > UMBRAL_SUBSANAR;
  return (
    <span
      className={cn("inline-flex h-5 shrink-0 items-center rounded-sm px-1.5 text-2xs font-semibold tabular whitespace-nowrap", mas ? "bg-amber-soft text-amber" : "bg-sky-soft text-sky")}
      title={`${dias} ${dias === 1 ? "día laborable" : "días laborables"} en este estado`}
    >
      {mas ? "+3 días" : "−3 días"}
      <span className="sr-only"> ({dias} días laborables)</span>
    </span>
  );
}

/** Estado tal como está en la lista, con el glifo de su fase */
export function ProgresoChip({ lista, progreso, className, diasSubsanar }: { lista: ListaSlug; progreso: string | null; className?: string; diasSubsanar?: number | null }) {
  if (!progreso) return <span className={cn("text-xs text-ink-3", className)}>Sin estado</span>;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-ink-2", className)} title={progreso}>
      <GlifoFase fase={faseDe(lista, progreso)} />
      <span className="truncate">{progreso}</span>
      <InsigniaSubsanar dias={diasSubsanar} />
    </span>
  );
}

/** Prioridad como barras ascendentes (no depende solo del color). Nivel 0 = la más alta. */
export function PrioridadIndicador({ prioridad, nivel, conTexto = false }: { prioridad: string | null; nivel: number | null; conTexto?: boolean }) {
  if (!prioridad) return conTexto ? <span className="text-xs text-ink-3">—</span> : <span className="inline-block size-4" aria-hidden />;
  const peso = nivel === null ? 0 : Math.max(0, 4 - nivel); // 0→4 barras «urgente», 3→1
  const color = nivel === 0 ? "text-danger" : nivel === 1 ? "text-amber" : "text-ink-2";
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-xs font-medium", color)} title={prioridad}>
      {nivel === 0 ? (
        <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden>
          <rect x="1.5" y="1.5" width="13" height="13" rx="3.5" fill="currentColor" />
          <path d="M8 4.6v4.2" stroke="var(--surface)" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="8" cy="11.2" r="1" fill="var(--surface)" />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden>
          {[0, 1, 2].map((i) => (
            <rect key={i} x={2.5 + i * 4} y={10 - i * 3} width="3" height={4 + i * 3} rx="1" fill="currentColor" opacity={i < peso ? 1 : 0.25} />
          ))}
        </svg>
      )}
      {conTexto ? <span className="truncate">{prioridad}</span> : <span className="sr-only">{prioridad}</span>}
    </span>
  );
}

export function PlazoBadge({ estado }: { estado: EstadoPlazo }) {
  const info = PLAZO_INFO[estado];
  return <span className={cn("inline-flex h-5 items-center rounded-sm px-1.5 text-2xs font-semibold whitespace-nowrap", info.fondo, info.texto)}>{info.nombre}</span>;
}

/** Opción de una lista (equipo, resultado, cliente…): color estable según su posición */
export function EtiquetaOpcion({ valor, indice }: { valor: string; indice: number }) {
  const tono = ((indice < 0 ? 7 : indice) * 47 + 190) % 360;
  return (
    <span className="inline-flex h-6 max-w-full items-center rounded-full px-2.5 text-xs font-medium" style={colorTono(tono)} title={valor}>
      <span className="truncate">{valor}</span>
    </span>
  );
}

// ── Avatar ──────────────────────────────────────────────────

export function iniciales(nombre: string) {
  return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");
}

export function tonoDe(texto: string) {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 360;
}

export function Avatar({ nombre, tamano = 24, className, conNombre = false }: { nombre: string | undefined; tamano?: number; className?: string; conNombre?: boolean }) {
  if (!nombre) return null;
  const circulo = (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none", className)}
      style={{ ...colorTono(tonoDe(nombre)), width: tamano, height: tamano, fontSize: Math.round(tamano * 0.4) }}
      aria-hidden={conNombre}
      title={conNombre ? undefined : nombre}
    >
      {iniciales(nombre)}
    </span>
  );
  if (!conNombre) return circulo;
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-sm">
      {circulo}
      <span className="truncate">{nombre}</span>
    </span>
  );
}

export function GrupoAvatares({ personas, max = 3, tamano = 24 }: { personas: { id: number; nombre: string }[]; max?: number; tamano?: number }) {
  if (personas.length === 0) return <span className="text-xs text-ink-3">Sin asignar</span>;
  const resto = personas.length - max;
  return (
    <span className="flex -space-x-1.5" role="img" aria-label={personas.map((p) => p.nombre).join(", ")} title={personas.map((p) => p.nombre).join(", ")}>
      {personas.slice(0, max).map((p) => (
        <Avatar key={p.id} nombre={p.nombre} tamano={tamano} className="ring-2 ring-surface" />
      ))}
      {resto > 0 && (
        <span className="inline-flex items-center justify-center rounded-full bg-sunken text-2xs font-semibold text-ink-2 ring-2 ring-surface" style={{ width: tamano, height: tamano }}>
          +{resto}
        </span>
      )}
    </span>
  );
}

/** Monograma de cliente: tesela con su tono de identidad */
export function Monograma({ nombre, tamano = 32, className }: { nombre: string; tamano?: number; className?: string }) {
  return (
    <span
      className={cn("medida inline-flex shrink-0 items-center justify-center rounded-[28%] font-semibold", className)}
      style={{ ...colorTono(tonoDe(nombre.toLowerCase())), width: tamano, height: tamano, fontSize: Math.round(tamano * 0.4) }}
      aria-hidden
    >
      {iniciales(nombre.replace(/[()]/g, ""))}
    </span>
  );
}

// ── Card, Progress, Skeleton, EmptyState ─────────────────────

export function Card({ children, className, as: Tag = "section" }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" }) {
  return <Tag className={cn("rounded-lg border border-line bg-surface", className)}>{children}</Tag>;
}

export function CardHeader({ titulo, accion, descripcion }: { titulo: ReactNode; accion?: ReactNode; descripcion?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-ink">{titulo}</h2>
        {descripcion && <p className="mt-0.5 text-xs text-ink-3">{descripcion}</p>}
      </div>
      {accion}
    </div>
  );
}

export function Progress({ valor, className, tono = "marca", etiqueta }: { valor: number; className?: string; tono?: "marca" | "ambar" | "peligro" | "exito"; etiqueta: string }) {
  const color = { marca: "bg-brand", ambar: "bg-amber-fill", peligro: "bg-danger", exito: "bg-success" }[tono];
  const v = Math.max(0, Math.min(100, valor));
  return (
    <div role="progressbar" aria-label={etiqueta} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} className={cn("h-1.5 overflow-hidden rounded-full bg-sunken", className)}>
      <div className={cn("h-full origin-left rounded-full transition-transform duration-500 ease-(--ease-out)", color)} style={{ transform: `scaleX(${v / 100})` }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-ink/[0.06] motion-reduce:animate-none dark:bg-white/[0.06]", className)} />;
}

export function EmptyState({ icono, titulo, texto, accion, className }: { icono: ReactNode; titulo: string; texto: string; accion?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
      <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand [&_svg]:size-5">{icono}</span>
      <p className="text-sm font-semibold text-ink">{titulo}</p>
      <p className="mt-1 max-w-sm text-sm text-ink-3">{texto}</p>
      {accion && <div className="mt-5">{accion}</div>}
    </div>
  );
}
