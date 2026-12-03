/**
 * Cálculo de plazos en días laborables (lunes a viernes, sin festivos).
 * Se usa en el servidor (para guardar FechaFinPrevista y DiasPausados) y en la
 * interfaz (para mostrar consumidos, restantes y el estado del plazo).
 */
import { cerrada, type Item } from "./dominio";
import { diaSemana, sumarDias, type FechaISO } from "./fechas";

export function esLaborable(iso: FechaISO, festivos: ReadonlySet<FechaISO>): boolean {
  const d = diaSemana(iso);
  return d !== 0 && d !== 6 && !festivos.has(iso);
}

/** Laborables entre dos fechas, ambas incluidas */
export function contarLaborables(desde: FechaISO, hasta: FechaISO, festivos: ReadonlySet<FechaISO>): number {
  let n = 0;
  let guardia = 0;
  for (let d = desde; d <= hasta && guardia++ < 5000; d = sumarDias(d, 1)) if (esLaborable(d, festivos)) n++;
  return n;
}

/** El n-ésimo día laborable contando desde `inicio` (incluido) */
export function enesimoLaborable(inicio: FechaISO, n: number, festivos: ReadonlySet<FechaISO>): FechaISO {
  let d = inicio;
  let cuenta = 0;
  let guardia = 0;
  while (guardia++ < 5000) {
    if (esLaborable(d, festivos) && ++cuenta >= Math.max(1, n)) return d;
    d = sumarDias(d, 1);
  }
  return d;
}

export type EstadoPlazo = "en-plazo" | "ajustado" | "vencido" | "pausado" | "cerrado" | "sin-plazo";

export const PLAZO_INFO: Record<EstadoPlazo, { nombre: string; texto: string; fondo: string }> = {
  "en-plazo": { nombre: "En plazo", texto: "text-success", fondo: "bg-success-soft" },
  ajustado: { nombre: "Ajustado", texto: "text-amber", fondo: "bg-amber-soft" },
  vencido: { nombre: "Vencido", texto: "text-danger", fondo: "bg-danger-soft" },
  pausado: { nombre: "En pausa", texto: "text-amber", fondo: "bg-amber-soft" },
  cerrado: { nombre: "Cerrado", texto: "text-ink-3", fondo: "bg-sunken" },
  "sin-plazo": { nombre: "Sin fecha", texto: "text-ink-3", fondo: "bg-sunken" },
};

export interface Plazo {
  /** true si el elemento tiene fecha de inicio y días de trabajo */
  medible: boolean;
  contratados: number;
  consumidos: number;
  restantes: number;
  /** Laborables en pausa: acumulados + la pausa abierta hasta hoy */
  pausados: number;
  pausaAbierta: number;
  finPrevista: FechaISO | null;
  estado: EstadoPlazo;
  superaVencimiento: boolean;
  /** Días naturales hasta el vencimiento (negativo si ya pasó) */
  diasHastaVencimiento: number | null;
}

/** Laborables de la pausa abierta: desde FechaPausa hasta hoy */
export function laborablesPausaAbierta(fechaPausa: FechaISO | null, hoy: FechaISO, festivos: ReadonlySet<FechaISO>) {
  return fechaPausa && fechaPausa <= hoy ? contarLaborables(fechaPausa, hoy, festivos) : 0;
}

export function calcularPlazo(it: Item, hoy: FechaISO, festivos: ReadonlySet<FechaISO>): Plazo {
  const diasHastaVencimiento = it.vencimiento ? Math.round((Date.parse(it.vencimiento) - Date.parse(hoy)) / 86_400_000) : null;
  const pausaAbierta = it.fase === "parado" ? laborablesPausaAbierta(it.fechaPausa, hoy, festivos) : 0;
  const pausados = it.diasPausados + pausaAbierta;
  const medible = !!it.inicio && !!it.diasTrabajo && it.diasTrabajo > 0;

  let contratados = 0;
  let consumidos = 0;
  let finPrevista: FechaISO | null = it.finPrevista;
  if (medible) {
    contratados = it.diasTrabajo!;
    const corte = cerrada(it.fase) && it.finalizado ? it.finalizado : hoy;
    const transcurridos = it.inicio! <= corte ? contarLaborables(it.inicio!, corte, festivos) : 0;
    consumidos = Math.max(0, transcurridos - pausados);
    finPrevista = enesimoLaborable(it.inicio!, contratados + pausados, festivos);
  }
  const restantes = contratados - consumidos;
  const superaVencimiento = !!finPrevista && !!it.vencimiento && finPrevista > it.vencimiento;

  let estado: EstadoPlazo;
  if (cerrada(it.fase)) estado = "cerrado";
  else if (it.fase === "parado") estado = "pausado";
  else if (!medible && diasHastaVencimiento === null) estado = "sin-plazo";
  else if ((medible && restantes < 0) || (diasHastaVencimiento !== null && diasHastaVencimiento < 0)) estado = "vencido";
  else if ((medible && restantes <= 3) || (diasHastaVencimiento !== null && diasHastaVencimiento <= 3) || superaVencimiento) estado = "ajustado";
  else estado = "en-plazo";

  return { medible, contratados, consumidos, restantes, pausados, pausaAbierta, finPrevista, estado, superaVencimiento, diasHastaVencimiento };
}

/** Marca por día laborable para la regla de plazos */
export type MarcaRegla = "consumido" | "pausa" | "pendiente" | "exceso";

export function marcasRegla(p: Plazo): MarcaRegla[] {
  if (!p.medible) return [];
  const marcas: MarcaRegla[] = [];
  for (let i = 0; i < Math.min(p.consumidos, p.contratados); i++) marcas.push("consumido");
  for (let i = 0; i < Math.min(p.pausados, 200); i++) marcas.push("pausa");
  for (let i = 0; i < Math.max(0, p.restantes); i++) marcas.push("pendiente");
  for (let i = 0; i < Math.min(-p.restantes, 200); i++) marcas.push("exceso");
  return marcas;
}
