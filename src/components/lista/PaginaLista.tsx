"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CalendarDays, Columns3, Download, FileSpreadsheet, FileText, GanttChart, ListFilter, Plus, Table2, Trash2, UserRound, X, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { faseDe, LISTA_CORTA } from "@/lib/dominio";
import { aplicarFiltros, contarFiltros, vistasRapidasDe, type ContextoFiltro } from "@/lib/filtros";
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
  "expedientes": "Expedientes de verificación de ahorro energético, con plazos en días laborables.",
  "preacuerdos": "Peticiones de clientes y ofertas. Con la oferta firmada y la verificación confirmada se crea el expediente.",
};

export function PaginaLista({ slug }: { slug: ListaSlug }) {
  const lista = obtenerLista(slug)!;
  const { items: todos, plazoDe, hoy, usuario, diasSubsanar, permisos } = useDatos();
  const { filtros, fijar, limpiar } = useFiltros();
  const { params } = useParametros();
  const contexto: ContextoFiltro = useMemo(() => ({ usuarioId: usuario.id, hoy, plazoDe, diasSubsanar }), [usuario.id, hoy, plazoDe, diasSubsanar]);
  const rapidas = vistasRapidasDe(slug);

  // Enlaces directos a un elemento (p. ej. desde un correo): ?elemento=ID
  const elementoURL = params.get("elemento");
  const abiertoDesdeURL = useRef<string | null>(null);
  useEffect(() => {
    if (!elementoURL || abiertoDesdeURL.current === elementoURL) return;
    abiertoDesdeURL.current = elementoURL;
    const id = Number(elementoURL);
    if (Number.isInteger(id) && todos.some((it) => it.lista === slug && it.id === id)) ui$.abrir(slug, id);
    fijar({ elemento: null });
  }, [elementoURL, todos, slug, fijar]);
  const parametros = { vista: params.get("vista") ?? "", orden: params.get("orden"), dir: params.get("dir") };
  const vistaId = parametros.vista;
  const vistaSP = lista.vistas.find((v) => v.id === vistaId) ?? lista.vistas.find((v) => v.porDefecto) ?? lista.vistas[0];
  const extra = VISTAS_EXTRA.find((v) => v.valor === vistaId)?.valor;

  const items = useMemo(() => todos.filter((it) => it.lista === slug), [todos, slug]);
  const visibles = useMemo(() => aplicarFiltros(items, filtros, contexto), [items, filtros, contexto]);
  const cuentaRapida = useMemo(
    () => Object.fromEntries(rapidas.map((v) => [v.id, items.filter((it) => v.cumple(it, contexto)).length])),
    [rapidas, items, contexto],
  );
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
  const puedeCrear = permisos.crear(slug);
  const nombreMios = slug === "expedientes" ? "Mis expedientes" : "Mis preacuerdos";
  const alBuscar = useCallback((q: string) => fijar({ q: q || null }), [fijar]);

  return (
    <Pagina
      titulo={lista.titulo}
      descripcion={DESCRIPCION[slug]}
      ancho="max-w-none"
      acciones={
        <>
          <Exportar slug={slug} ids={visibles.map((it) => it.id)} filtrado={visibles.length !== items.length} />
          {puedeCrear && (
            <Button variante="primario" icono={<Plus />} onClick={() => ui$.crear(slug)}>
              Nuevo {LISTA_CORTA[slug].singular}
            </Button>
          )}
        </>
      }
    >
      <div className="mb-4">
        <Tabs etiqueta={`Vistas de ${lista.titulo}`} valor={valorPestana} onCambio={cambiarVista} pestanas={pestanas} className="max-md:hidden" />
        <Select etiquetaAccesible={`Vistas de ${lista.titulo}`} valor={valorPestana} onCambio={cambiarVista} opciones={pestanas.map((p) => ({ valor: p.valor, etiqueta: p.etiqueta }))} className="md:hidden" />
      </div>

      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Vistas rápidas">
        <Zap className="mt-1.5 size-4 shrink-0 text-ink-3" aria-hidden />
        {rapidas.map((v) => {
          const activa = filtros.rapida === v.id;
          return (
            <button
              key={v.id}
              type="button"
              aria-pressed={activa}
              onClick={() => fijar({ rapida: activa ? null : v.id })}
              className={cn(
                "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                activa ? "border-brand bg-brand text-white" : "border-line-strong bg-surface text-ink-2 hover:border-brand hover:text-brand",
              )}
            >
              {v.id === "mios" ? nombreMios : v.nombre}
              <span className={cn("tabular rounded-full px-1.5 text-2xs", activa ? "bg-white/20" : "bg-sunken text-ink-3")}>{cuentaRapida[v.id]}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Buscador valor={filtros.q} onCambio={alBuscar} placeholder={slug === "expedientes" ? "Buscar por nº de expediente, ficha, cliente…" : "Buscar por código, cliente, descripción…"} />
        <PanelFiltros filtros={filtros} opciones={opciones} onCambio={fijar} />
        <p className="ml-auto text-xs text-ink-3" aria-live="polite">
          <span className="tabular">{visibles.length}</span> de <span className="tabular">{items.length}</span> {LISTA_CORTA[slug].nombre}
          {!extra && vistaSP.agruparPor && ` · agrupados por ${obtenerCampo(lista, vistaSP.agruparPor).etiqueta}`}
        </p>
      </div>

      <ChipsFiltros filtros={filtros} opciones={opciones} onCambio={fijar} onLimpiar={quitarFiltros} />

      {visibles.length === 0 && extra !== "calendario" ? (
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState
            icono={<ListFilter />}
            titulo={hayFiltros ? "Ningún elemento coincide" : `Todavía no hay ${LISTA_CORTA[slug].nombre}`}
            texto={hayFiltros ? "Prueba con otra búsqueda o quita algún filtro." : puedeCrear ? `Crea el primer ${LISTA_CORTA[slug].singular}.` : "Cuando te asignen trabajo aparecerá aquí."}
            accion={
              hayFiltros ? (
                <Button onClick={quitarFiltros}>Quitar filtros</Button>
              ) : (
                puedeCrear && (
                  <Button variante="primario" icono={<Plus />} onClick={() => ui$.crear(slug)}>
                    Nuevo {LISTA_CORTA[slug].singular}
                  </Button>
                )
              )
            }
          />
        </div>
      ) : (
        <>
          {!extra && (
            <VistaSharePoint
              lista={lista}
              vista={vistaSP}
              items={visibles}
              seleccion={seleccionVisible}
              onAlternar={permisos.gestion ? alternar : undefined}
              onVarios={permisos.gestion ? varios : undefined}
              orden={orden}
              onOrden={alOrdenar}
            />
          )}
          {extra === "tablero" && <Tablero lista={lista} items={visibles} />}
          {extra === "calendario" && <Calendario items={visibles} />}
          {extra === "cronograma" && <Cronograma items={visibles} />}
        </>
      )}

      {!extra && permisos.gestion && <BarraSeleccion slug={slug} ids={[...seleccionVisible]} onLimpiar={() => setSeleccion(new Set())} />}
    </Pagina>
  );
}

// ── Exportación (CSV / Excel) de los elementos que se ven con los filtros actuales ──

function Exportar({ slug, ids, filtrado }: { slug: ListaSlug; ids: number[]; filtrado: boolean }) {
  const formulario = useRef<HTMLFormElement>(null);
  const formatoRef = useRef<HTMLInputElement>(null);
  const descargar = (formato: "xlsx" | "csv") => {
    formatoRef.current!.value = formato;
    formulario.current!.requestSubmit();
  };
  return (
    <>
      <form ref={formulario} method="post" action={`/exportar/${slug}`} className="hidden">
        <input ref={formatoRef} type="hidden" name="formato" defaultValue="xlsx" />
        {filtrado && <input type="hidden" name="ids" value={ids.join(",")} readOnly />}
      </form>
      <Dropdown
        titulo={filtrado ? `Exportar ${ids.length} filtrados` : "Exportar todos"}
        disparador={<Button icono={<Download />} disabled={ids.length === 0}>Exportar</Button>}
        elementos={[
          { etiqueta: "Excel (.xlsx)", icono: <FileSpreadsheet />, alSeleccionar: () => descargar("xlsx") },
          { etiqueta: "CSV (.csv)", icono: <FileText />, alSeleccionar: () => descargar("csv") },
        ]}
      />
    </>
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
            titulo={slug === "expedientes" ? "Añadir verificador/a" : "Asignar a"}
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
            texto="Se eliminarán también sus adjuntos, comentarios e historial. Esta acción no se puede deshacer."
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
