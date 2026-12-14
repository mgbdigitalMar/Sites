import { BarChart3, CalendarDays, ClipboardCheck, Gauge, Handshake, LayoutDashboard, Users, UsersRound, Workflow, type LucideIcon } from "lucide-react";
import type { ListaSlug } from "@/lib/listas";

export interface Seccion {
  ruta: string;
  nombre: string;
  icono: LucideIcon;
  /** Visible en la barra inferior del móvil */
  movil?: boolean;
  /** Separa visualmente un grupo en la barra lateral */
  grupo?: string;
  /** Solo para administración y coordinación */
  gestion?: boolean;
  /** Solo si el rol puede ver esta lista */
  lista?: ListaSlug;
}

export const SECCIONES: Seccion[] = [
  { ruta: "/", nombre: "Inicio", icono: LayoutDashboard, movil: true },
  { ruta: "/listas/expedientes", nombre: "Expedientes", icono: ClipboardCheck, movil: true, grupo: "Verificación", lista: "expedientes" },
  { ruta: "/listas/preacuerdos", nombre: "Preacuerdos", icono: Handshake, movil: true, lista: "preacuerdos" },
  { ruta: "/calendario", nombre: "Calendario", icono: CalendarDays, movil: true, grupo: "Seguimiento" },
  { ruta: "/plazos", nombre: "Plazos", icono: Gauge },
  { ruta: "/cuadro", nombre: "Cuadro de mando", icono: BarChart3, gestion: true },
  { ruta: "/clientes", nombre: "Clientes", icono: Users, gestion: true, grupo: "Ajustes" },
  { ruta: "/usuarios", nombre: "Usuarios", icono: UsersRound, gestion: true },
  { ruta: "/automatizaciones", nombre: "Automatizaciones", icono: Workflow, gestion: true },
];

/** Secciones visibles para el rol; los grupos se reasignan si su primera sección queda oculta */
export function seccionesPara(p: { gestion: boolean; verLista: (l: ListaSlug) => boolean }): Seccion[] {
  const out: Seccion[] = [];
  let grupoPendiente: string | undefined;
  for (const s of SECCIONES) {
    if (s.grupo) grupoPendiente = s.grupo;
    if ((s.gestion && !p.gestion) || (s.lista && !p.verLista(s.lista))) continue;
    out.push({ ...s, grupo: grupoPendiente });
    grupoPendiente = undefined;
  }
  return out;
}

export function seccionActiva(ruta: string) {
  return [...SECCIONES].reverse().find((s) => (s.ruta === "/" ? ruta === "/" : ruta === s.ruta || ruta.startsWith(`${s.ruta}/`)));
}

/** Lista abierta en la ruta actual, si la hay */
export function listaDeRuta(ruta: string): ListaSlug | undefined {
  const m = ruta.match(/^\/listas\/(expedientes|preacuerdos)/);
  return m?.[1] as ListaSlug | undefined;
}
