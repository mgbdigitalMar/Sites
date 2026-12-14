"use client";

import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formato } from "@/lib/fechas";
import type { Item } from "@/lib/dominio";
import { obtenerCampo, type Campo, type Lista, type Vista } from "@/lib/listas";
import type { Elemento, Valor } from "@/lib/tipos";
import { useDatos } from "../estado/Datos";
import { ui$ } from "../estado/preferencias";
import { Checkbox } from "../ui/base";
import { EtiquetaOpcion, GrupoAvatares, PlazoBadge, PrioridadIndicador, ProgresoChip } from "../ui/display";
import { anchoColumna, Celda, compararValores, textoValor } from "./Celda";

interface Props {
  lista: Lista;
  vista: Vista;
  items: Item[];
  seleccion: Set<number>;
  /** Sin estas funciones la tabla no muestra la columna de selección */
  onAlternar?: (id: number) => void;
  onVarios?: (ids: number[], marcar: boolean) => void;
  orden: { campo: string; asc: boolean } | null;
  onOrden: (campo: string) => void;
}

interface Grupo {
  clave: string;
  filas: Elemento[];
}

/**
 * Vista con las columnas, la agrupación y el orden de la vista original de la lista.
 * Tabla en escritorio; en móvil, tarjetas con los datos esenciales.
 */
export function VistaSharePoint(p: Props) {
  const { elementos } = useDatos();
  const { lista, vista, items, orden } = p;
  const campoGrupo = vista.agruparPor ? obtenerCampo(lista, vista.agruparPor) : null;

  const grupos = useMemo<Grupo[]>(() => {
    const porId = new Map(elementos[lista.slug].map((e) => [e.id, e]));
    let filas = items.map((it) => porId.get(it.id)).filter((e): e is Elemento => !!e);
    const campoOrden = orden ? obtenerCampo(lista, orden.campo) : vista.ordenarPor ? obtenerCampo(lista, vista.ordenarPor) : null;
    if (campoOrden) {
      const signo = orden && !orden.asc ? -1 : 1;
      filas = [...filas].sort((a, b) => signo * compararValores(campoOrden, a.valores[campoOrden.clave], b.valores[campoOrden.clave]) || a.id - b.id);
    }
    if (!campoGrupo) return [{ clave: "", filas }];
    const mapa = new Map<string, Grupo>();
    for (const el of filas) {
      const clave = textoValor(campoGrupo, el.valores[campoGrupo.clave]);
      if (!mapa.has(clave)) mapa.set(clave, { clave, filas: [] });
      mapa.get(clave)!.filas.push(el);
    }
    // Grupos en el orden de las opciones del campo; el grupo vacío primero, como en la lista original
    const posicion = (clave: string) => (clave === "" ? -1 : (campoGrupo.opciones?.indexOf(clave) ?? 0));
    return [...mapa.values()].sort((a, b) => posicion(a.clave) - posicion(b.clave) || a.clave.localeCompare(b.clave, "es"));
  }, [elementos, items, lista, vista.ordenarPor, orden, campoGrupo]);

  const [plegados, setPlegados] = useState<Set<string>>(new Set());
  const alternarGrupo = (clave: string) =>
    setPlegados((prev) => {
      const sig = new Set(prev);
      if (sig.has(clave)) sig.delete(clave);
      else sig.add(clave);
      return sig;
    });

  const comun = { ...p, grupos, campoGrupo, plegados, alternarGrupo, setPlegados };
  return (
    <>
      <div className="hidden md:block">
        <Tabla {...comun} />
      </div>
      <div className="md:hidden">
        <Tarjetas {...comun} />
      </div>
    </>
  );
}

type Comun = Props & {
  grupos: Grupo[];
  campoGrupo: Campo | null;
  plegados: Set<string>;
  alternarGrupo: (clave: string) => void;
  setPlegados: (s: Set<string>) => void;
};

function EncabezadoGrupo({ campo, clave, total, plegado, onAlternar, lista }: { campo: Campo; clave: string; total: number; plegado: boolean; onAlternar: () => void; lista: Lista }) {
  return (
    <button type="button" onClick={onAlternar} aria-expanded={!plegado} className="flex items-center gap-2.5 rounded-md py-0.5 pr-2 text-left">
      <ChevronRight className={cn("size-4 text-ink-3 transition-transform duration-150", !plegado && "rotate-90")} aria-hidden />
      <span className="text-xs text-ink-3">{campo.etiqueta}</span>
      {clave === "" ? (
        <span className="text-sm text-ink-3 italic">(en blanco)</span>
      ) : campo.clave === "progreso" ? (
        <ProgresoChip lista={lista.slug} progreso={clave} className="text-sm text-ink" />
      ) : campo.tipo === "opcion" ? (
        <EtiquetaOpcion valor={clave} indice={campo.opciones?.indexOf(clave) ?? -1} />
      ) : (
        <span className="text-sm font-semibold">{clave}</span>
      )}
      <span className="tabular rounded-full bg-surface px-2 text-2xs font-semibold text-ink-3 ring-1 ring-line">{total}</span>
    </button>
  );
}

function Tabla(p: Comun) {
  const { hoy, porClave, diasSubsanar, permisos } = useDatos();
  const ocultos = permisos.ocultos(p.lista.slug);
  const columnas = p.vista.columnas.filter((c) => !ocultos.has(c)).map((c) => obtenerCampo(p.lista, c));
  const seleccionable = !!p.onAlternar && !!p.onVarios;
  const nCols = columnas.length + (seleccionable ? 1 : 0);
  const ids = p.grupos.flatMap((g) => g.filas.map((f) => f.id));
  const todas = ids.length > 0 && ids.every((id) => p.seleccion.has(id));
  const algunas = !todas && ids.some((id) => p.seleccion.has(id));
  const todosPlegados = p.campoGrupo && p.grupos.length > 0 && p.grupos.every((g) => p.plegados.has(g.clave));

  return (
    <div className="max-h-[calc(100dvh-15rem)] min-h-64 overflow-auto rounded-lg border border-line bg-surface">
      <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">
          {p.lista.titulo}, vista «{p.vista.nombre}», {ids.length} filas
        </caption>
        <thead className="sticky top-0 z-(--z-sticky) text-xs text-ink-3">
          <tr>
            {seleccionable && (
              <th scope="col" className="sticky left-0 z-1 w-11 border-b border-line bg-surface-2 py-2 pl-4">
                <Checkbox marcado={todas ? true : algunas ? "indeterminate" : false} onCambio={(v) => p.onVarios!(ids, v)} etiqueta="Seleccionar todas las filas" />
              </th>
            )}
            {columnas.map((c) => {
              const activo = p.orden?.campo === c.clave;
              return (
                <th
                  key={c.clave}
                  scope="col"
                  aria-sort={activo ? (p.orden!.asc ? "ascending" : "descending") : "none"}
                  className={cn("border-b border-line bg-surface-2 px-1.5 py-1 text-left font-medium whitespace-nowrap", anchoColumna(c))}
                >
                  <button
                    type="button"
                    onClick={() => p.onOrden(c.clave)}
                    className={cn("inline-flex h-8 items-center gap-1 rounded-md px-1.5 hover:bg-ink/[0.05] hover:text-ink dark:hover:bg-white/[0.06]", activo && "text-ink")}
                  >
                    {c.etiqueta}
                    {activo && (p.orden!.asc ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />)}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {p.campoGrupo && p.grupos.length > 1 && (
            <tr>
              <td colSpan={nCols} className="border-b border-line px-4 py-1.5">
                <button
                  type="button"
                  onClick={() => p.setPlegados(todosPlegados ? new Set() : new Set(p.grupos.map((g) => g.clave)))}
                  className="sticky left-4 text-xs font-medium text-brand hover:underline"
                >
                  {todosPlegados ? "Expandir todos los grupos" : "Contraer todos los grupos"}
                </button>
              </td>
            </tr>
          )}
          {p.grupos.map((g) => {
            const plegado = p.plegados.has(g.clave);
            return (
              <Fragment key={g.clave}>
                {p.campoGrupo && (
                  <tr>
                    <td colSpan={nCols} className="border-b border-line bg-sunken/60 px-3 py-1.5">
                      <div className="sticky left-3 w-max">
                        <EncabezadoGrupo campo={p.campoGrupo} clave={g.clave} total={g.filas.length} plegado={plegado} onAlternar={() => p.alternarGrupo(g.clave)} lista={p.lista} />
                      </div>
                    </td>
                  </tr>
                )}
                {!plegado &&
                  g.filas.map((el) => {
                    const sel = p.seleccion.has(el.id);
                    const titulo = String(el.valores[p.lista.campoTitulo] || "(sin código)");
                    const it = porClave.get(`${p.lista.slug}:${el.id}`);
                    return (
                      <tr key={el.id} className={cn("group transition-colors", sel ? "bg-brand-soft/60" : "hover:bg-surface-2")}>
                        {seleccionable && (
                          <td className={cn("sticky left-0 z-1 border-b border-line py-2 pl-4", sel ? "bg-brand-soft" : "bg-surface group-hover:bg-surface-2")}>
                            <Checkbox marcado={sel} onCambio={() => p.onAlternar!(el.id)} etiqueta={`Seleccionar ${titulo}`} />
                          </td>
                        )}
                        {columnas.map((c) => (
                          <td key={c.clave} className={cn("border-b border-line px-3 py-2", anchoColumna(c))}>
                            {c.clave === p.lista.campoTitulo ? (
                              <button type="button" onClick={() => ui$.abrir(p.lista.slug, el.id)} className="block max-w-full truncate text-left font-medium hover:text-brand hover:underline" title={titulo}>
                                {titulo}
                              </button>
                            ) : (
                              <Celda lista={p.lista.slug} campo={c} valor={el.valores[c.clave] as Valor} hoy={hoy} diasSubsanar={c.clave === "progreso" && it ? diasSubsanar(it) : undefined} />
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Tarjetas(p: Comun) {
  const { porClave, plazoDe, hoy, diasSubsanar } = useDatos();
  return (
    <div className="space-y-4">
      {p.grupos.map((g) => {
        const plegado = p.plegados.has(g.clave);
        return (
          <section key={g.clave} aria-label={p.campoGrupo ? `${p.campoGrupo.etiqueta}: ${g.clave || "(en blanco)"}` : undefined}>
            {p.campoGrupo && (
              <div className="mb-2">
                <EncabezadoGrupo campo={p.campoGrupo} clave={g.clave} total={g.filas.length} plegado={plegado} onAlternar={() => p.alternarGrupo(g.clave)} lista={p.lista} />
              </div>
            )}
            {!plegado && (
              <ul className="space-y-2">
                {g.filas.map((el) => {
                  const it = porClave.get(`${p.lista.slug}:${el.id}`);
                  if (!it) return null;
                  const sel = p.seleccion.has(el.id);
                  const plazo = plazoDe(it);
                  const venc = it.vencimiento;
                  return (
                    <li key={el.id} className={cn("relative rounded-lg border border-line bg-surface p-3.5", sel && "border-brand bg-brand-soft/50")}>
                      <div className="flex items-start gap-3">
                        {p.onAlternar && <Checkbox marcado={sel} onCambio={() => p.onAlternar!(el.id)} etiqueta={`Seleccionar ${it.titulo}`} className="relative z-1 mt-0.5" />}
                        <div className="min-w-0 flex-1">
                          <button type="button" onClick={() => ui$.abrir(p.lista.slug, el.id)} className="text-left text-sm font-medium after:absolute after:inset-0 after:rounded-lg">
                            {it.titulo}
                          </button>
                          <p className="mt-0.5 truncate text-xs text-ink-3">{[it.cliente, it.descripcion].filter(Boolean).join(" · ") || "—"}</p>
                        </div>
                        {it.responsables.length > 0 && <GrupoAvatares personas={it.responsables} tamano={24} max={2} />}
                      </div>
                      <div className={cn("mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs", p.onAlternar && "pl-[30px]")}>
                        <ProgresoChip lista={it.lista} progreso={it.progreso} diasSubsanar={diasSubsanar(it)} />
                        {it.prioridad && <PrioridadIndicador prioridad={it.prioridad} nivel={it.nivel} conTexto />}
                        {plazo.estado !== "cerrado" && plazo.estado !== "sin-plazo" && <PlazoBadge estado={plazo.estado} />}
                        {venc && (
                          <span className={cn("tabular ml-auto", venc === hoy ? "font-semibold text-danger" : "text-ink-3")}>Vence {venc === hoy ? "hoy" : formato.numerica(venc)}</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
