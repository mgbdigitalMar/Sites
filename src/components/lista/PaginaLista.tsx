"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CalendarDays, Columns3, GanttChart, ListFilter, Plus, Table2, Trash2, UserRound, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { faseDe, LISTA_CORTA } from "@/lib/dominio";
import { aplicarFiltros, contarFiltros } from "@/lib/filtros";
import { obtenerCampo, obtenerLista, type ListaSlug } from "@/lib/listas";
import { useDatos } from "../estado/Datos";
import { ui$ } from "../estado/preferencias";
import { Pagina } from "../shell/Pagina";
import { Button, IconButton, Select } from "../ui/base";
import { EmptyState, GlifoFase } from "../ui/display";
import { Tabs } from "../ui/feedback";
import { Confirmar, Dropdown } from "../ui/overlays";
import { Calendario } from "../vistas/Calendario";
import { Cronograma } from "../vistas/Cronograma";
import { Buscador, ChipsFiltros, PanelFiltros, useFiltros, useOpcionesFiltro, useParametros } from "../vistas/Filtros";
import { Tablero } from "../vistas/Tablero";
import { VistaSharePoint } from "./VistaSharePoint";

const VISTAS_EXTRA = [
  { valor: "tablero", etiqueta: "Tablero", icono: <Columns3 /> },
  { valor: "calendario", etiqueta: "Calendario", icono: <CalendarDays /> },
  { valor: "cronograma", etiqueta: "Cronograma", icono: <GanttChart /> },
] as const;

const DESCRIPCION: Record<ListaSlug, string> = {
  "seguimiento-verificacion": "Expedientes de verificación con sus plazos en días laborables.",
  "seguimiento-preacuerdo": "Peticiones de clientes, prioridades y ofertas antes de pasar a verificación.",
};

export function PaginaLista({ slug }: { slug: ListaSlug }) {
  const lista = obtenerLista(slug)!;
  const { items: todos, plazoDe } = useDatos();
  const { filtros, fijar, limpiar } = useFiltros();
  const { params } = useParametros();
  const parametros = { vista: params.get("vista") ?? "", orden: params.get("orden"), dir: params.get("dir") };
  const vistaId = parametros.vista;
  const vistaSP = lista.vistas.find((v) => v.id === vistaId) ?? lista.vistas.find((v) => v.porDefecto) ?? lista.vistas[0];
  const extra = VISTAS_EXTRA.find((v) => v.valor === vistaId)?.valor;

  const items = useMemo(() => todos.filter((it) => it.lista === slug), [todos, slug]);
  const visibles = useMemo(() => aplicarFiltros(items, filtros, plazoDe), [items, filtros, plazoDe]);
  const opciones = useOpcionesFiltro([slug], items);

  const [seleccion, setSeleccion] = useState<Set<number>>(new Set());
  const seleccionVisible = useMemo(() => new Set(visibles.filter((it) => seleccion.has(it.id)).map((it) => it.id)), [seleccion, visibles]);
  const alternar = (id: number) =>
    setSeleccion((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const varios = (ids: number[], marcar: boolean) =>
    setSeleccion((s) => {
      const n = new Set(s);
      for (const id of ids) {
        if (marcar) n.add(id);
        else n.delete(id);
      }
      return n;
    });

  const pestanas = [...lista.vistas.map((v) => ({ valor: v.id, etiqueta: v.nombre, icono: <Table2 /> })), ...VISTAS_EXTRA.map((v) => ({ ...v }))];
  const valorPestana = extra ?? vistaSP.id;
  const cambiarVista = (v: string) => {
    setSeleccion(new Set());
    fijar({ vista: v === lista.vistas.find((x) => x.porDefecto)?.id || v === lista.vistas[0].id ? null : v, orden: null, dir: null });
  };

  const orden = parametros.orden ? { campo: parametros.orden, asc: parametros.dir !== "desc" } : null;
  const alOrdenar = (campo: string) => {
    if (orden?.campo !== campo) fijar({ orden: campo, dir: null });
    else if (orden.asc) fijar({ dir: "desc" });
    else fijar({ orden: null, dir: null });
  };

  const hayFiltros = contarFiltros(filtros) > 0 || !!filtros.q;
  const quitarFiltros = () => limpiar(["vista"]);
  const alBuscar = useCallback((q: string) => fijar({ q: q || null }), [fijar]);

  return (
    <Pagina
      titulo={lista.titulo}
      descripcion={DESCRIPCION[slug]}
      acciones={
        <Button variante="primario" icono={<Plus />} onClick={() => ui$.crear(slug)}>
          Nuevo elemento
        </Button>
      }
    >
      <div className="mb-4">
        <Tabs etiqueta={`Vistas de ${lista.titulo}`} valor={valorPestana} onCambio={cambiarVista} pestanas={pestanas} className="max-md:hidden" />
        <Select etiquetaAccesible={`Vistas de ${lista.titulo}`} valor={valorPestana} onCambio={cambiarVista} opciones={pestanas.map((p) => ({ valor: p.valor, etiqueta: p.etiqueta }))} className="md:hidden" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Buscador valor={filtros.q} onCambio={alBuscar} placeholder={`Buscar en ${LISTA_CORTA[slug].nombre}…`} />
        <PanelFiltros filtros={filtros} opciones={opciones} onCambio={fijar} />
        <p className="ml-auto text-xs text-ink-3" aria-live="polite">
          <span className="tabular">{visibles.length}</span> de <span className="tabular">{items.length}</span> elementos
          {!extra && vistaSP.agruparPor && ` · agrupados por ${obtenerCampo(lista, vistaSP.agruparPor).etiqueta}`}
        </p>
      </div>

      <ChipsFiltros filtros={filtros} opciones={opciones} onCambio={fijar} onLimpiar={quitarFiltros} />

      {visibles.length === 0 && extra !== "calendario" ? (
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState
            icono={<ListFilter />}
            titulo={hayFiltros ? "Ningún elemento coincide" : "Todavía no hay elementos"}
            texto={hayFiltros ? "Pruebe con otra búsqueda o quite algún filtro." : `Cree el primer elemento de ${lista.titulo}.`}
            accion={
              hayFiltros ? (
                <Button onClick={quitarFiltros}>Quitar filtros</Button>
              ) : (
                <Button variante="primario" icono={<Plus />} onClick={() => ui$.crear(slug)}>
                  Nuevo elemento
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          {!extra && (
            <VistaSharePoint lista={lista} vista={vistaSP} items={visibles} seleccion={seleccionVisible} onAlternar={alternar} onVarios={varios} orden={orden} onOrden={alOrdenar} />
          )}
          {extra === "tablero" && <Tablero lista={lista} items={visibles} />}
          {extra === "calendario" && <Calendario items={visibles} />}
          {extra === "cronograma" && <Cronograma items={visibles} />}
        </>
      )}

      {!extra && <BarraSeleccion slug={slug} ids={[...seleccionVisible]} onLimpiar={() => setSeleccion(new Set())} />}
    </Pagina>
  );
}

// ── Acciones sobre la selección ──

function BarraSeleccion({ slug, ids, onLimpiar }: { slug: ListaSlug; ids: number[]; onLimpiar: () => void }) {
  const reducir = useReducedMotion();
  const { personas, acciones } = useDatos();
  const [confirmar, setConfirmar] = useState(false);
  const lista = obtenerLista(slug)!;
  const opciones = obtenerCampo(lista, "progreso").opciones ?? [];
  const texto = (n: number) => (n === 1 ? "1 elemento" : `${n} elementos`);
  return (
    <AnimatePresence>
      {ids.length > 0 && (
        <motion.div
          initial={reducir ? { opacity: 0 } : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducir ? { opacity: 0 } : { opacity: 0, y: 24 }}
          transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
          className="glass-strong fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-(--z-shell) mx-auto flex max-w-2xl flex-wrap items-center gap-2 rounded-xl px-3 py-2 md:bottom-6"
          role="region"
          aria-label="Acciones sobre la selección"
        >
          <span className="tabular px-1 text-sm font-semibold">{ids.length === 1 ? "1 seleccionado" : `${ids.length} seleccionados`}</span>
          <div className="flex-1" />
          <Dropdown
            titulo="Cambiar progreso a"
            disparador={
              <Button tamano="sm" icono={<GlifoFase fase="curso" />}>
                Progreso
              </Button>
            }
            elementos={opciones.map((o) => ({
              etiqueta: o,
              icono: <GlifoFase fase={faseDe(slug, o)} />,
              alSeleccionar: () => acciones.cambiarProgreso(slug, ids, o, { aviso: `${texto(ids.length)} en «${o}»` }),
            }))}
          />
          <Dropdown
            titulo={slug === "seguimiento-verificacion" ? "Añadir verificador/a" : "Asignar a"}
            disparador={
              <Button tamano="sm" icono={<UserRound />} disabled={personas.length === 0}>
                Asignar
              </Button>
            }
            elementos={personas.map((p) => ({ etiqueta: p.nombre, alSeleccionar: () => acciones.asignar(slug, ids, p) }))}
          />
          <Button tamano="sm" variante="fantasma" icono={<Trash2 />} className="text-danger hover:bg-danger-soft hover:text-danger" onClick={() => setConfirmar(true)}>
            Eliminar
          </Button>
          <IconButton etiqueta="Quitar selección" tamano="sm" onClick={onLimpiar}>
            <X />
          </IconButton>
          <Confirmar
            abierto={confirmar}
            onCambio={setConfirmar}
            titulo={`¿Eliminar ${texto(ids.length)}?`}
            texto="Se eliminarán también sus datos adjuntos y comentarios. Esta acción no se puede deshacer."
            accion="Eliminar"
            onConfirmar={() => {
              acciones.eliminar(slug, ids);
              onLimpiar();
            }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
