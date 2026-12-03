import type { DatosPanel } from "@/components/estado/Datos";
import { hoyISO } from "./fechas";
import { LISTAS, type ListaSlug } from "./listas";
import type { Elemento } from "./tipos";
import { prisma } from "./prisma";
import { listarElementos, listarFestivos } from "./repositorio";

/** Todo lo que necesitan el panel y el portal: las dos listas, las personas y los festivos */
export async function cargarDatosPanel(): Promise<DatosPanel> {
  const [listas, personas, festivos] = await Promise.all([
    Promise.all(LISTAS.map(async (l) => [l.slug, await listarElementos(l)] as const)),
    prisma.persona.findMany({ select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
    listarFestivos(),
  ]);
  return {
    hoy: hoyISO(),
    ahora: Date.now(),
    elementos: Object.fromEntries(listas) as Record<ListaSlug, Elemento[]>,
    personas,
    festivos,
  };
}
