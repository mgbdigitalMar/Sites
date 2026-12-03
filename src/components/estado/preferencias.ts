"use client";

import { useSyncExternalStore } from "react";
import type { ListaSlug } from "@/lib/listas";
import type { ValorFormulario } from "@/lib/tipos";
import { CLAVE_PREFERENCIAS as CLAVE } from "@/lib/tema";

/**
 * Preferencias guardadas en este navegador: tema, barra lateral, avisos leídos y
 * el estado del centro de automatizaciones (que es una simulación local).
 */
export type Tema = "claro" | "oscuro" | "sistema";

export interface EjecucionSimulada {
  id: string;
  reglaId: string;
  fecha: string;
  resumen: string;
}

export interface Preferencias {
  tema: Tema;
  barraColapsada: boolean;
  leidas: string[];
  reglasInactivas: string[];
  ejecuciones: EjecucionSimulada[];
}

const INICIALES: Preferencias = { tema: "sistema", barraColapsada: false, leidas: [], reglasInactivas: ["portal-cliente"], ejecuciones: [] };

let actual: Preferencias = INICIALES;
let cargado = false;
const oyentes = new Set<() => void>();

function cargar() {
  if (cargado || typeof window === "undefined") return;
  cargado = true;
  try {
    actual = { ...INICIALES, ...JSON.parse(localStorage.getItem(CLAVE) ?? "{}") };
  } catch {
    actual = INICIALES;
  }
}

export function preferencias(cambios: Partial<Preferencias> | ((p: Preferencias) => Partial<Preferencias>)) {
  cargar();
  actual = { ...actual, ...(typeof cambios === "function" ? cambios(actual) : cambios) };
  try {
    localStorage.setItem(CLAVE, JSON.stringify(actual));
  } catch {
    /* almacenamiento no disponible: el cambio dura hasta recargar */
  }
  oyentes.forEach((o) => o());
}

export function usePreferencia<T>(selector: (p: Preferencias) => T): T {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => {
      cargar();
      return selector(actual);
    },
    () => selector(INICIALES),
  );
}


// ── Estado de interfaz compartido (panel abierto, creación, paleta) ──

export interface EstadoUI {
  abierto: { lista: ListaSlug; id: number } | null;
  crear: { lista: ListaSlug; inicial?: Record<string, ValorFormulario> } | null;
  paleta: boolean;
  /** Diálogo «¿En qué lista?» al crear sin lista concreta */
  elegirLista: boolean;
}

let ui: EstadoUI = { abierto: null, crear: null, paleta: false, elegirLista: false };
const UI_INICIAL = ui;
const oyentesUI = new Set<() => void>();
const fijar = (cambios: Partial<EstadoUI>) => {
  ui = { ...ui, ...cambios };
  oyentesUI.forEach((o) => o());
};

export function useUI<T>(selector: (u: EstadoUI) => T): T {
  return useSyncExternalStore(
    (o) => {
      oyentesUI.add(o);
      return () => oyentesUI.delete(o);
    },
    () => selector(ui),
    () => selector(UI_INICIAL),
  );
}

export const ui$ = {
  abrir: (lista: ListaSlug, id: number) => fijar({ abierto: { lista, id }, crear: null }),
  cerrar: () => fijar({ abierto: null }),
  crear: (lista: ListaSlug, inicial?: Record<string, ValorFormulario>) => fijar({ crear: { lista, inicial }, abierto: null, elegirLista: false }),
  /** Crear en una lista concreta o preguntar en cuál */
  nuevo: (lista?: ListaSlug) => (lista ? fijar({ crear: { lista }, abierto: null }) : fijar({ elegirLista: true })),
  elegirLista: (abierto: boolean) => fijar({ elegirLista: abierto }),
  cerrarCrear: () => fijar({ crear: null }),
  paleta: (abierta: boolean) => fijar({ paleta: abierta }),
};
