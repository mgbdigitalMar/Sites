import { CalendarDays, ClipboardCheck, Gauge, Handshake, LayoutDashboard, Users, UsersRound, Workflow, type LucideIcon } from "lucide-react";
import type { ListaSlug } from "@/lib/listas";

export interface Seccion {
  ruta: string;
  nombre: string;
  icono: LucideIcon;
  /** Visible en la barra inferior del móvil */
  movil?: boolean;
  /** Separa visualmente un grupo en la barra lateral */
  grupo?: string;
}

export const SECCIONES: Seccion[] = [
  { ruta: "/", nombre: "Inicio", icono: LayoutDashboard, movil: true },
  { ruta: "/listas/seguimiento-verificacion", nombre: "Verificación", icono: ClipboardCheck, movil: true, grupo: "Listas" },
  { ruta: "/listas/seguimiento-preacuerdo", nombre: "Preacuerdo", icono: Handshake, movil: true },
  { ruta: "/calendario", nombre: "Calendario", icono: CalendarDays, movil: true, grupo: "Seguimiento" },
  { ruta: "/clientes", nombre: "Clientes", icono: Users },
  { ruta: "/plazos", nombre: "Plazos", icono: Gauge },
  { ruta: "/automatizaciones", nombre: "Automatizaciones", icono: Workflow, grupo: "Ajustes" },
  { ruta: "/personas", nombre: "Personas", icono: UsersRound },
];

export function seccionActiva(ruta: string) {
  return [...SECCIONES].reverse().find((s) => (s.ruta === "/" ? ruta === "/" : ruta === s.ruta || ruta.startsWith(`${s.ruta}/`)));
}

/** Lista abierta en la ruta actual, si la hay */
export function listaDeRuta(ruta: string): ListaSlug | undefined {
  const m = ruta.match(/^\/listas\/(seguimiento-verificacion|seguimiento-preacuerdo)/);
  return m?.[1] as ListaSlug | undefined;
}
