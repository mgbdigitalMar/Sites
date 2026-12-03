"use client";

import { createContext, startTransition, useContext, useMemo, useOptimistic, type ReactNode } from "react";
import * as servidor from "@/app/acciones";
import { aItem, cerrada, claveCliente, LISTA_CORTA, type Item } from "@/lib/dominio";
import { diferenciaDias, formato, type FechaISO } from "@/lib/fechas";
import { LISTAS, obtenerCampo, type ListaSlug } from "@/lib/listas";
import { calcularPlazo, type Plazo } from "@/lib/plazos";
import type { Elemento, PersonaRef, Resultado } from "@/lib/tipos";
import { toast } from "../ui/feedback";

/** Lo que el servidor envía al panel en cada carga o tras cada cambio */
export interface DatosPanel {
  hoy: FechaISO;
  /** Instante del servidor (ms): referencia estable para los «hace 3 horas» */
  ahora: number;
  elementos: Record<ListaSlug, Elemento[]>;
  personas: PersonaRef[];
  festivos: { fecha: FechaISO; nombre: string }[];
}

export interface ClienteResumen {
  clave: string;
  nombre: string;
  items: Item[];
  /** Opción exacta del cliente en cada lista (los nombres se escriben distinto en una y otra) */
  opciones: Partial<Record<ListaSlug, string>>;
}

/** Campo de cliente de cada lista */
export const CAMPO_CLIENTE: Record<ListaSlug, string> = { "seguimiento-verificacion": "clientes", "seguimiento-preacuerdo": "cliente" };

export type TipoAviso = "vencido" | "vence" | "subsanar" | "exceso" | "nuevo" | "cambio";

export interface Aviso {
  id: string;
  tipo: TipoAviso;
  fecha: string;
  titulo: string;
  texto: string;
  item: Item;
}

type Optimista =
  | { tipo: "progreso"; lista: ListaSlug; ids: number[]; progreso: string }
  | { tipo: "eliminar"; lista: ListaSlug; ids: number[] };

const claveItem = (lista: ListaSlug, id: number) => `${lista}:${id}`;

interface ValorContexto extends DatosPanel {
  items: Item[];
  porClave: Map<string, Item>;
  plazos: Map<string, Plazo>;
  plazoDe: (it: Item) => Plazo;
  festivosSet: ReadonlySet<FechaISO>;
  clientes: ClienteResumen[];
  avisos: Aviso[];
  acciones: typeof accionesBase;
}

const Contexto = createContext<ValorContexto | null>(null);

export function useDatos() {
  const v = useContext(Contexto);
  if (!v) throw new Error("useDatos debe usarse dentro de <ProveedorDatos>");
  return v;
}

/** Ejecuta una acción del servidor y avisa si falla */
async function llamar(promesa: Promise<Resultado<unknown>>, exito?: string) {
  const r = await promesa;
  if (!r.ok) toast(r.error, { tipo: "aviso" });
  else if (exito) toast(exito);
  return r.ok;
}

let aplicarOptimista: (o: Optimista) => void = () => {};

const accionesBase = {
  cambiarProgreso(lista: ListaSlug, ids: number[], progreso: string, opciones: { aviso?: string; deshacer?: () => void } = {}) {
    startTransition(async () => {
      aplicarOptimista({ tipo: "progreso", lista, ids, progreso });
      const ok = await llamar(servidor.cambiarProgreso(lista, ids, progreso));
      if (ok && opciones.aviso) toast(opciones.aviso, opciones.deshacer ? { accion: { etiqueta: "Deshacer", alPulsar: opciones.deshacer } } : {});
    });
  },
  eliminar(lista: ListaSlug, ids: number[]) {
    startTransition(async () => {
      aplicarOptimista({ tipo: "eliminar", lista, ids });
      await llamar(servidor.eliminarElementos(lista, ids), ids.length === 1 ? "Elemento eliminado" : `${ids.length} elementos eliminados`);
    });
  },
  asignar(lista: ListaSlug, ids: number[], persona: PersonaRef) {
    startTransition(async () => {
      await llamar(servidor.asignarPersona(lista, ids, persona.id), `${persona.nombre} asignad@ a ${ids.length === 1 ? "1 elemento" : `${ids.length} elementos`}`);
    });
  },
  cambiarDiasTrabajo(id: number, dias: number) {
    startTransition(async () => {
      await llamar(servidor.cambiarDiasTrabajo(id, dias));
    });
  },
  agregarFestivo(fecha: FechaISO, nombre: string) {
    startTransition(async () => {
      await llamar(servidor.agregarFestivo(fecha, nombre), `${formato.completa(fecha)} añadido como festivo`);
    });
  },
  quitarFestivo(fecha: FechaISO) {
    startTransition(async () => {
      await llamar(servidor.quitarFestivo(fecha), `${formato.completa(fecha)} ya no es festivo`);
    });
  },
};

function calcularAvisos(items: Item[], plazos: Map<string, Plazo>, hoy: FechaISO, ahora: number): Aviso[] {
  const avisos: Aviso[] = [];
  const hace = (dias: number) => new Date(ahora - dias * 86_400_000).toISOString();
  for (const it of items) {
    const p = plazos.get(claveItem(it.lista, it.id))!;
    const lista = LISTA_CORTA[it.lista].nombre;
    if (!cerrada(it.fase) && it.vencimiento) {
      const d = diferenciaDias(hoy, it.vencimiento);
      if (d < 0) avisos.push({ id: `venc:${it.codigo}:${it.vencimiento}`, tipo: "vencido", fecha: `${it.vencimiento}T08:00:00`, titulo: "Vencido", texto: `«${it.titulo}» (${lista}) venció ${formato.relativa(it.vencimiento, hoy)}.`, item: it });
      else if (d <= 3) avisos.push({ id: `vence:${it.codigo}:${it.vencimiento}`, tipo: "vence", fecha: hace(0), titulo: d === 0 ? "Vence hoy" : "Vence pronto", texto: `«${it.titulo}» (${lista}) vence ${formato.relativa(it.vencimiento, hoy)}.`, item: it });
    }
    if (it.fase === "subsanar") avisos.push({ id: `sub:${it.codigo}:${it.progreso}`, tipo: "subsanar", fecha: it.modificado, titulo: "Pendiente de subsanar", texto: `«${it.titulo}» está en «${it.progreso}».`, item: it });
    if (!cerrada(it.fase) && p.medible && p.restantes < 0) avisos.push({ id: `exc:${it.codigo}:${it.diasTrabajo}`, tipo: "exceso", fecha: it.modificado, titulo: "Días de trabajo superados", texto: `«${it.titulo}» lleva ${-p.restantes} días laborables por encima de lo previsto.`, item: it });
    const edad = (ahora - Date.parse(it.creado)) / 86_400_000;
    if (edad <= 3) avisos.push({ id: `nuevo:${it.codigo}`, tipo: "nuevo", fecha: it.creado, titulo: `Nuevo en ${lista}`, texto: `«${it.titulo}»${it.cliente ? ` para ${it.cliente}` : ""}.`, item: it });
    else if ((ahora - Date.parse(it.modificado)) / 86_400_000 <= 2) avisos.push({ id: `mod:${it.codigo}:${it.modificado}`, tipo: "cambio", fecha: it.modificado, titulo: "Actualizado", texto: `«${it.titulo}» (${lista})${it.progreso ? ` · ${it.progreso}` : ""}.`, item: it });
  }
  return avisos.sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 60);
}

export function ProveedorDatos({ datos, children }: { datos: DatosPanel; children: ReactNode }) {
  const [elementos, aplicar] = useOptimistic(datos.elementos, (estado: Record<ListaSlug, Elemento[]>, o: Optimista) => {
    const ids = new Set(o.ids);
    const lista = estado[o.lista];
    return {
      ...estado,
      [o.lista]:
        o.tipo === "eliminar"
          ? lista.filter((e) => !ids.has(e.id))
          : lista.map((e) => (ids.has(e.id) ? { ...e, valores: { ...e.valores, progreso: o.progreso } } : e)),
    };
  });
  aplicarOptimista = aplicar;

  const valor = useMemo<ValorContexto>(() => {
    const festivosSet = new Set(datos.festivos.map((f) => f.fecha));
    const items = (Object.keys(elementos) as ListaSlug[]).flatMap((l) => elementos[l].map((e) => aItem(l, e)));
    const porClave = new Map(items.map((it) => [claveItem(it.lista, it.id), it]));
    const plazos = new Map(items.map((it) => [claveItem(it.lista, it.id), calcularPlazo(it, datos.hoy, festivosSet)]));
    const plazoDe = (it: Item) => plazos.get(claveItem(it.lista, it.id)) ?? calcularPlazo(it, datos.hoy, festivosSet);

    // Catálogo de clientes: las opciones de las dos listas, unidas por nombre normalizado, más los que haya en los datos
    type Acumulado = { nombres: Map<string, number>; items: Item[]; opciones: Partial<Record<ListaSlug, string>> };
    const mapa = new Map<string, Acumulado>();
    const entrada = (clave: string) => {
      const c: Acumulado = mapa.get(clave) ?? { nombres: new Map(), items: [], opciones: {} };
      mapa.set(clave, c);
      return c;
    };
    for (const l of LISTAS)
      for (const o of obtenerCampo(l, CAMPO_CLIENTE[l.slug]).opciones ?? []) {
        const c = entrada(claveCliente(o));
        c.opciones[l.slug] ??= o;
        if (!c.nombres.has(o)) c.nombres.set(o, 0);
      }
    for (const it of items) {
      if (!it.clienteClave) continue;
      const c = entrada(it.clienteClave);
      c.nombres.set(it.cliente!, (c.nombres.get(it.cliente!) ?? 0) + 1);
      c.items.push(it);
    }
    const clientes = [...mapa.entries()]
      .map(([clave, c]) => ({ clave, nombre: [...c.nombres.entries()].sort((a, b) => b[1] - a[1])[0][0], items: c.items, opciones: c.opciones }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

    return {
      ...datos,
      elementos,
      items,
      porClave,
      plazos,
      plazoDe,
      festivosSet,
      clientes,
      avisos: calcularAvisos(items, plazos, datos.hoy, datos.ahora),
      acciones: accionesBase,
    };
  }, [datos, elementos]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export { claveItem };
