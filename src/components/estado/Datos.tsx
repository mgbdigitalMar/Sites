"use client";

import { createContext, startTransition, useContext, useMemo, useOptimistic, type ReactNode } from "react";
import * as servidor from "@/app/acciones";
import { aItem, cerrada, ESTADO_SUBSANAR, laborablesDesde, LISTA_CORTA, UMBRAL_SUBSANAR, type Item } from "@/lib/dominio";
import { diferenciaDias, formato, type FechaISO } from "@/lib/fechas";
import { type ListaSlug } from "@/lib/listas";
import { camposEditables, camposOcultos, esGestion, puedeCrear, puedeEliminar, puedeVerLista } from "@/lib/permisos";
import { calcularPlazo, type Plazo } from "@/lib/plazos";
import type { Elemento, PersonaRef, Resultado, UsuarioSesion } from "@/lib/tipos";
import { toast } from "../ui/feedback";

export interface NotificacionPanel {
  id: number;
  tipo: string;
  lista: ListaSlug;
  elementoId: number;
  titulo: string;
  texto: string;
  leida: boolean;
  creado: string;
}

/** Lo que el servidor envía al panel en cada carga o tras cada cambio (ya filtrado por permisos) */
export interface DatosPanel {
  hoy: FechaISO;
  /** Instante del servidor (ms): referencia estable para los «hace 3 horas» */
  ahora: number;
  usuario: UsuarioSesion;
  elementos: Record<ListaSlug, Elemento[]>;
  /** Empleados activos (para asignar) */
  personas: PersonaRef[];
  catalogoClientes: { id: number; nombre: string; activo: boolean }[];
  festivos: { fecha: FechaISO; nombre: string }[];
  notificaciones: NotificacionPanel[];
}

export interface ClienteResumen {
  /** Id del cliente como texto (ruta /clientes/[clave]) */
  clave: string;
  nombre: string;
  activo: boolean;
  items: Item[];
  /** Valor del campo «Cliente» en cada lista (el nombre del catálogo) */
  opciones: Partial<Record<ListaSlug, string>>;
}

/** Campo de cliente de cada lista */
export const CAMPO_CLIENTE: Record<ListaSlug, string> = { preacuerdos: "cliente", expedientes: "cliente" };

export type TipoAviso = "vencido" | "vence" | "subsanar" | "exceso" | "asignacion" | "estado" | "creado" | "cambio" | "mensaje" | "documento";

export interface Aviso {
  id: string;
  tipo: TipoAviso;
  fecha: string;
  titulo: string;
  texto: string;
  item: Item;
  /** Notificación guardada en la base de datos (su lectura se guarda en el servidor) */
  notificacion?: { id: number; leida: boolean };
}

type Optimista =
  | { tipo: "progreso"; lista: ListaSlug; ids: number[]; progreso: string }
  | { tipo: "eliminar"; lista: ListaSlug; ids: number[] };

const claveItem = (lista: ListaSlug, id: number) => `${lista}:${id}`;

interface Permisos {
  gestion: boolean;
  verLista: (l: ListaSlug) => boolean;
  crear: (l: ListaSlug) => boolean;
  eliminar: (l: ListaSlug) => boolean;
  /** Campos que puede editar en un elemento concreto (null = nuevo) */
  editables: (l: ListaSlug, it: Item | null) => "todos" | ReadonlySet<string>;
  ocultos: (l: ListaSlug) => ReadonlySet<string>;
}

interface ValorContexto extends DatosPanel {
  items: Item[];
  porClave: Map<string, Item>;
  plazos: Map<string, Plazo>;
  plazoDe: (it: Item) => Plazo;
  festivosSet: ReadonlySet<FechaISO>;
  clientes: ClienteResumen[];
  avisos: Aviso[];
  acciones: typeof accionesBase;
  permisos: Permisos;
  /** Días laborables que lleva en «Pend. subsanar» (null si no está en ese estado) */
  diasSubsanar: (it: Item) => number | null;
}

const Contexto = createContext<ValorContexto | null>(null);

export function useDatos() {
  const v = useContext(Contexto);
  if (!v) throw new Error("useDatos debe usarse dentro de <ProveedorDatos>");
  return v;
}

/** Ejecuta una acción del servidor y avisa si falla */
async function llamar<T>(promesa: Promise<Resultado<T>>, exito?: string): Promise<Resultado<T>> {
  const r = await promesa;
  if (!r.ok) toast(r.error, { tipo: "aviso" });
  else if (exito) toast(exito);
  return r;
}

let aplicarOptimista: (o: Optimista) => void = () => {};

const accionesBase = {
  cambiarProgreso(lista: ListaSlug, ids: number[], progreso: string, opciones: { aviso?: string; deshacer?: () => void } = {}) {
    startTransition(async () => {
      aplicarOptimista({ tipo: "progreso", lista, ids, progreso });
      const r = await llamar(servidor.cambiarProgreso(lista, ids, progreso));
      if (!r.ok) return;
      if (opciones.aviso) toast(opciones.aviso, opciones.deshacer ? { accion: { etiqueta: "Deshacer", alPulsar: opciones.deshacer } } : {});
      for (const a of r.datos.avisos) toast(a, { tipo: "exito" });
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
  marcarNotificaciones(ids: number[] | "todas") {
    if (Array.isArray(ids) && ids.length === 0) return;
    startTransition(async () => {
      await llamar(servidor.marcarNotificaciones(ids));
    });
  },
};

const TIPO_NOTIFICACION: Record<string, TipoAviso> = {
  asignacion: "asignacion",
  estado: "estado",
  "expediente-creado": "creado",
  cambio: "cambio",
  recordatorio: "vence",
  vencido: "vencido",
  "mensaje-cliente": "mensaje",
  "documento-cliente": "documento",
  solicitud: "creado",
};

function calcularAvisos(items: Item[], porClave: Map<string, Item>, plazos: Map<string, Plazo>, notificaciones: NotificacionPanel[], hoy: FechaISO, diasSubsanar: (it: Item) => number | null): Aviso[] {
  const avisos: Aviso[] = [];
  for (const n of notificaciones) {
    const item = porClave.get(claveItem(n.lista, n.elementoId));
    if (!item) continue;
    avisos.push({ id: `n:${n.id}`, tipo: TIPO_NOTIFICACION[n.tipo] ?? "estado", fecha: n.creado, titulo: n.titulo, texto: n.texto, item, notificacion: { id: n.id, leida: n.leida } });
  }
  // Los recordatorios de vencimiento que ya llegaron por correo no se duplican con los calculados
  const conRecordatorio = new Set(notificaciones.filter((n) => n.tipo === "recordatorio" || n.tipo === "vencido").map((n) => claveItem(n.lista, n.elementoId)));
  for (const it of items) {
    const p = plazos.get(claveItem(it.lista, it.id))!;
    const lista = LISTA_CORTA[it.lista].singular;
    if (!cerrada(it.fase) && it.vencimiento && !conRecordatorio.has(claveItem(it.lista, it.id))) {
      const d = diferenciaDias(hoy, it.vencimiento);
      if (d < 0) avisos.push({ id: `venc:${it.lista}:${it.id}:${it.vencimiento}`, tipo: "vencido", fecha: `${it.vencimiento}T08:00:00`, titulo: "Vencido", texto: `El ${lista} ${it.codigo} venció ${formato.relativa(it.vencimiento, hoy)}.`, item: it });
      else if (d <= 3) avisos.push({ id: `vence:${it.lista}:${it.id}:${it.vencimiento}`, tipo: "vence", fecha: `${hoy}T07:00:00`, titulo: d === 0 ? "Vence hoy" : "Vence pronto", texto: `El ${lista} ${it.codigo} vence ${formato.relativa(it.vencimiento, hoy)}.`, item: it });
    }
    const sub = diasSubsanar(it);
    if (sub !== null && sub > UMBRAL_SUBSANAR)
      avisos.push({ id: `sub:${it.lista}:${it.id}:${it.estadoDesde}`, tipo: "subsanar", fecha: it.estadoDesde, titulo: "Pend. subsanar +3 días", texto: `El ${lista} ${it.codigo} lleva ${sub} días laborables pendiente de subsanar.`, item: it });
    if (!cerrada(it.fase) && p.medible && p.restantes < 0) avisos.push({ id: `exc:${it.lista}:${it.id}:${it.diasTrabajo}`, tipo: "exceso", fecha: it.modificado, titulo: "Días de trabajo superados", texto: `El ${lista} ${it.codigo} lleva ${-p.restantes} días laborables por encima de lo previsto.`, item: it });
  }
  return avisos.sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 80);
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
          : lista.map((e) => (ids.has(e.id) ? { ...e, valores: { ...e.valores, progreso: o.progreso }, meta: { ...e.meta, estadoDesde: new Date().toISOString() } } : e)),
    };
  });
  aplicarOptimista = aplicar;

  const valor = useMemo<ValorContexto>(() => {
    const festivosSet = new Set(datos.festivos.map((f) => f.fecha));
    const items = (Object.keys(elementos) as ListaSlug[]).flatMap((l) => elementos[l].map((e) => aItem(l, e)));
    const porClave = new Map(items.map((it) => [claveItem(it.lista, it.id), it]));
    const plazos = new Map(items.map((it) => [claveItem(it.lista, it.id), calcularPlazo(it, datos.hoy, festivosSet)]));
    const plazoDe = (it: Item) => plazos.get(claveItem(it.lista, it.id)) ?? calcularPlazo(it, datos.hoy, festivosSet);
    const diasSubsanar = (it: Item) => (it.progreso === ESTADO_SUBSANAR ? laborablesDesde(it.estadoDesde, datos.hoy, festivosSet) : null);

    // Catálogo de clientes de la base de datos, con sus elementos
    const porCliente = new Map<string, Item[]>();
    for (const it of items) if (it.clienteClave) porCliente.set(it.clienteClave, [...(porCliente.get(it.clienteClave) ?? []), it]);
    const clientes: ClienteResumen[] = datos.catalogoClientes.map((c) => ({
      clave: String(c.id),
      nombre: c.nombre,
      activo: c.activo,
      items: porCliente.get(String(c.id)) ?? [],
      opciones: { preacuerdos: c.nombre, expedientes: c.nombre },
    }));

    const u = datos.usuario;
    const permisos: Permisos = {
      gestion: esGestion(u.rol),
      verLista: (l) => puedeVerLista(u.rol, l),
      crear: (l) => puedeCrear(u.rol, l),
      eliminar: (l) => puedeEliminar(u.rol, l),
      editables: (l, it) =>
        camposEditables(u.rol, l, it ? { verificador: it.verificadores.some((p) => p.id === u.id), revisor: it.revisor?.id === u.id } : undefined),
      ocultos: (l) => camposOcultos(u.rol, l),
    };

    return {
      ...datos,
      elementos,
      items,
      porClave,
      plazos,
      plazoDe,
      festivosSet,
      clientes,
      avisos: calcularAvisos(items, porClave, plazos, datos.notificaciones, datos.hoy, diasSubsanar),
      acciones: accionesBase,
      permisos,
      diasSubsanar,
    };
  }, [datos, elementos]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export { claveItem };
