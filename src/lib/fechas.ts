/** Fechas de calendario AAAA-MM-DD (sin hora). Válido en servidor y navegador. */
export type FechaISO = string;

export const LOCALE = "es-ES";

/** Fecha de hoy (AAAA-MM-DD) en la zona horaria de la aplicación. */
export function hoyISO(zona = process.env.APP_TIMEZONE || "Europe/Madrid"): FechaISO {
  // en-CA formatea como AAAA-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

/** Date de Prisma (columna DATE, medianoche UTC) -> AAAA-MM-DD */
export function fechaAISO(fecha: Date | null): FechaISO | null {
  return fecha ? fecha.toISOString().slice(0, 10) : null;
}

/** AAAA-MM-DD -> Date para una columna DATE */
export function isoAFecha(iso: FechaISO): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

// ── Aritmética de calendario (en UTC para que no influya el horario de verano) ──

function aDate(iso: FechaISO) {
  return new Date(`${iso}T12:00:00.000Z`);
}
function deDate(d: Date): FechaISO {
  return d.toISOString().slice(0, 10);
}

export function sumarDias(iso: FechaISO, n: number): FechaISO {
  const d = aDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return deDate(d);
}

export function diferenciaDias(desde: FechaISO, hasta: FechaISO): number {
  return Math.round((aDate(hasta).getTime() - aDate(desde).getTime()) / 86_400_000);
}

/** 0 domingo … 6 sábado */
export function diaSemana(iso: FechaISO): number {
  return aDate(iso).getUTCDay();
}

/** Semanas de lunes a domingo */
export function inicioSemana(iso: FechaISO): FechaISO {
  const dia = diaSemana(iso);
  return sumarDias(iso, dia === 0 ? -6 : 1 - dia);
}

export function inicioMes(iso: FechaISO): FechaISO {
  return `${iso.slice(0, 8)}01`;
}

export function sumarMeses(iso: FechaISO, n: number): FechaISO {
  const d = aDate(inicioMes(iso));
  d.setUTCMonth(d.getUTCMonth() + n);
  return deDate(d);
}

export function mismoMes(a: FechaISO, b: FechaISO) {
  return a.slice(0, 7) === b.slice(0, 7);
}

export function rangoDias(desde: FechaISO, hasta: FechaISO): FechaISO[] {
  const dias: FechaISO[] = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) dias.push(d);
  return dias;
}

// ── Formato ──

const utc = { timeZone: "UTC" } as const;
const fmtCorta = new Intl.DateTimeFormat(LOCALE, { ...utc, day: "numeric", month: "short" });
const fmtLarga = new Intl.DateTimeFormat(LOCALE, { ...utc, weekday: "long", day: "numeric", month: "long" });
const fmtCompleta = new Intl.DateTimeFormat(LOCALE, { ...utc, day: "numeric", month: "short", year: "numeric" });
const fmtNumerica = new Intl.DateTimeFormat(LOCALE, { ...utc, day: "2-digit", month: "2-digit", year: "numeric" });
const fmtMes = new Intl.DateTimeFormat(LOCALE, { ...utc, month: "long", year: "numeric" });
const fmtDiaSemana = new Intl.DateTimeFormat(LOCALE, { ...utc, weekday: "short" });
const fmtFechaHora = new Intl.DateTimeFormat(LOCALE, { dateStyle: "short", timeStyle: "short", timeZone: process.env.APP_TIMEZONE || "Europe/Madrid" });
const relativo = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });
const limpiar = (s: string) => s.replace(".", "");

export const formato = {
  corta: (iso: FechaISO) => limpiar(fmtCorta.format(aDate(iso))),
  larga: (iso: FechaISO) => fmtLarga.format(aDate(iso)),
  completa: (iso: FechaISO) => limpiar(fmtCompleta.format(aDate(iso))),
  /** DD/MM/AAAA, como en las listas de SharePoint */
  numerica: (iso: FechaISO | null | undefined) => (iso ? fmtNumerica.format(aDate(iso)) : ""),
  mes: (iso: FechaISO) => fmtMes.format(aDate(iso)),
  diaSemana: (iso: FechaISO) => limpiar(fmtDiaSemana.format(aDate(iso))),
  fechaHora: (instante: string) => fmtFechaHora.format(new Date(instante)),
  /** "hoy", "mañana", "hace 3 días"… respecto a `hoy` */
  relativa: (iso: FechaISO, hoy: FechaISO) => relativo.format(diferenciaDias(hoy, iso), "day"),
  /** Para marcas de tiempo completas, respecto a `ahora` (ms) */
  hace: (instante: string, ahora: number) => {
    const seg = (new Date(instante).getTime() - ahora) / 1000;
    const abs = Math.abs(seg);
    if (abs < 60) return "ahora";
    if (abs < 3600) return relativo.format(Math.round(seg / 60), "minute");
    if (abs < 86_400) return relativo.format(Math.round(seg / 3600), "hour");
    return relativo.format(Math.round(seg / 86_400), "day");
  },
};

export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const numero = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 10 });
