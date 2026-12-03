"use client";

import { ArrowLeft, ClipboardCheck, Eye, Handshake, Inbox, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { cerrada, LISTA_CORTA, type Item } from "@/lib/dominio";
import { formato } from "@/lib/fechas";
import { normalizar } from "@/lib/filtros";
import type { ListaSlug } from "@/lib/listas";
import type { Plazo } from "@/lib/plazos";
import { CAMPO_CLIENTE, useDatos, type ClienteResumen } from "../estado/Datos";
import { ui$ } from "../estado/preferencias";
import { ReglaPlazo } from "../ReglaPlazo";
import { Pagina } from "../shell/Pagina";
import { Button } from "../ui/base";
import { Avatar, Card, CardHeader, EmptyState, Monograma, PlazoBadge, ProgresoChip } from "../ui/display";
import { Dropdown } from "../ui/overlays";

/** Estado general de un cliente según el peor plazo de sus elementos abiertos */
export function resumir(items: Item[], plazoDe: (it: Item) => Plazo) {
  const abiertos = items.filter((it) => !cerrada(it.fase));
  const estados = abiertos.map((it) => plazoDe(it).estado);
  const vencidos = estados.filter((e) => e === "vencido").length;
  const atencion = estados.filter((e) => e === "ajustado" || e === "pausado").length;
  const estado: keyof typeof ESTADO_GENERAL = items.length === 0 ? "sin" : vencidos ? "retraso" : atencion ? "atencion" : "bien";
  return {
    abiertos: abiertos.length,
    cerrados: items.length - abiertos.length,
    verificaciones: items.filter((it) => it.lista === "seguimiento-verificacion").length,
    preacuerdos: items.filter((it) => it.lista === "seguimiento-preacuerdo").length,
    vencidos,
    atencion,
    estado,
  };
}

export const ESTADO_GENERAL = {
  bien: { nombre: "Al día", punto: "bg-success", fondo: "bg-success-soft", texto: "text-success" },
  atencion: { nombre: "Requiere atención", punto: "bg-amber-fill", fondo: "bg-amber-soft", texto: "text-amber" },
  retraso: { nombre: "Con retrasos", punto: "bg-danger", fondo: "bg-danger-soft", texto: "text-danger" },
  sin: { nombre: "Sin elementos", punto: "bg-line-strong", fondo: "bg-sunken", texto: "text-ink-3" },
} as const;

function ListaClientes({ activo, compacta = false }: { activo?: string; compacta?: boolean }) {
  const { clientes, plazoDe } = useDatos();
  const [q, setQ] = useState("");
  const [todos, setTodos] = useState(false);
  const consulta = normalizar(q.trim());
  const conElementos = clientes.filter((c) => c.items.length > 0).length;
  const filtrados = clientes.filter((c) => (todos || c.items.length > 0 || c.clave === activo || consulta) && normalizar(c.nombre).includes(consulta));
  return (
    <nav aria-label="Clientes" className={cn(compacta && "lg:sticky lg:top-20")}>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          name="cliente"
          autoComplete="off"
          spellCheck={false}
          placeholder="Buscar cliente…"
          aria-label="Buscar cliente"
          className="h-9 w-full rounded-md border border-line-strong bg-surface pr-3 pl-9 text-sm outline-none placeholder:text-ink-3 focus:border-brand focus:ring-3 focus:ring-brand/15"
        />
      </div>
      {!consulta && clientes.length > conElementos && (
        <button type="button" onClick={() => setTodos((v) => !v)} className="mb-2 px-1 text-xs font-medium text-brand hover:underline" aria-pressed={todos}>
          {todos ? `Mostrar solo los ${conElementos} con elementos` : `Mostrar los ${clientes.length} clientes de las listas`}
        </button>
      )}
      {filtrados.length === 0 ? (
        <p className="px-2 py-6 text-center text-sm text-ink-3">{consulta ? `Ningún cliente coincide con «${q}».` : "Ningún cliente tiene elementos todavía."}</p>
      ) : (
        <ul className={cn(compacta ? "max-h-[calc(100dvh-14rem)] space-y-1 overflow-y-auto max-lg:hidden" : "grid gap-2 sm:grid-cols-2 xl:grid-cols-3")}>
          {filtrados.map((c) => (
            <FilaCliente key={c.clave} cliente={c} activo={c.clave === activo} compacta={compacta} plazoDe={plazoDe} />
          ))}
        </ul>
      )}
    </nav>
  );
}

function FilaCliente({ cliente: c, activo, compacta, plazoDe }: { cliente: ClienteResumen; activo: boolean; compacta: boolean; plazoDe: (it: Item) => Plazo }) {
  const r = resumir(c.items, plazoDe);
  const g = ESTADO_GENERAL[r.estado];
  return (
    <li>
      <Link
        href={`/clientes/${encodeURIComponent(c.clave)}`}
        aria-current={activo ? "page" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
          activo ? "border-brand/30 bg-brand-soft" : compacta ? "border-transparent hover:bg-surface" : "border-line bg-surface hover:border-line-strong",
        )}
      >
        <Monograma nombre={c.nombre} tamano={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{c.nombre}</span>
          <span className="block truncate text-xs text-ink-3">
            {c.items.length === 0 ? "Sin elementos" : `${r.abiertos} abiertos · ${r.verificaciones} VER · ${r.preacuerdos} PRE`}
          </span>
        </span>
        <span className={cn("size-2 shrink-0 rounded-full", g.punto)} title={g.nombre} />
        <span className="sr-only">{g.nombre}</span>
      </Link>
    </li>
  );
}

export function Clientes() {
  return (
    <Pagina titulo="Clientes" descripcion="Los clientes de las dos listas, unidos aunque se escriban distinto en cada una. Abra uno para ver su ficha.">
      <ListaClientes />
    </Pagina>
  );
}

export function FichaCliente({ clave }: { clave: string }) {
  const { clientes, plazoDe, ahora } = useDatos();
  const c = clientes.find((x) => x.clave === clave);
  if (!c) {
    return (
      <Pagina titulo="Cliente no encontrado">
        <Card>
          <EmptyState
            icono={<Inbox />}
            titulo="Este cliente no existe"
            texto="No aparece en las opciones de las listas ni en ningún elemento."
            accion={
              <Link href="/clientes" className="text-sm font-medium text-brand hover:underline">
                Ver todos los clientes
              </Link>
            }
          />
        </Card>
      </Pagina>
    );
  }
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="max-lg:hidden">
          <ListaClientes activo={clave} compacta />
        </div>
        <Ficha cliente={c} plazoDe={plazoDe} ahora={ahora} />
      </div>
    </div>
  );
}

function Ficha({ cliente: c, plazoDe, ahora }: { cliente: ClienteResumen; plazoDe: (it: Item) => Plazo; ahora: number }) {
  const r = resumir(c.items, plazoDe);
  const g = ESTADO_GENERAL[r.estado];
  const verificaciones = c.items.filter((it) => it.lista === "seguimiento-verificacion");
  const preacuerdos = c.items.filter((it) => it.lista === "seguimiento-preacuerdo");
  const responsables = useMemo(() => {
    const cuenta = new Map<number, { nombre: string; n: number }>();
    c.items
      .filter((it) => !cerrada(it.fase))
      .forEach((it) => it.responsables.forEach((p) => cuenta.set(p.id, { nombre: p.nombre, n: (cuenta.get(p.id)?.n ?? 0) + 1 })));
    return [...cuenta.entries()].sort((a, b) => b[1].n - a[1].n);
  }, [c.items]);
  const recientes = [...c.items].sort((a, b) => b.modificado.localeCompare(a.modificado)).slice(0, 6);
  const crear = (l: ListaSlug) => ui$.crear(l, c.opciones[l] ? { [CAMPO_CLIENTE[l]]: c.opciones[l]! } : undefined);

  return (
    <article aria-labelledby="ficha-titulo" className="min-w-0 space-y-5">
      <Link href="/clientes" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-3 hover:text-ink lg:hidden">
        <ArrowLeft className="size-4" aria-hidden /> Todos los clientes
      </Link>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-start gap-4 p-5 sm:p-6">
          <Monograma nombre={c.nombre} tamano={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 id="ficha-titulo" className="medida text-xl font-semibold tracking-tight">
                {c.nombre}
              </h1>
              <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium", g.fondo, g.texto)}>
                <span className={cn("size-1.5 rounded-full", g.punto)} />
                {g.nombre}
              </span>
            </div>
            <p className="mt-1 text-sm text-ink-3">
              {(Object.entries(c.opciones) as [ListaSlug, string][]).map(([l, o], i) => (
                <span key={l}>
                  {i > 0 && " · "}
                  {LISTA_CORTA[l].nombre}: «{o}»
                </span>
              ))}
              {Object.keys(c.opciones).length === 0 && "Escrito a mano en algún elemento (no es una opción de las listas)"}
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Link
              href={`/portal?cliente=${encodeURIComponent(c.clave)}`}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong bg-surface px-3.5 text-sm font-medium hover:bg-surface-2 [&_svg]:size-4"
            >
              <Eye aria-hidden />
              Ver su portal
            </Link>
            <Dropdown
              titulo="Nuevo elemento para este cliente"
              disparador={
                <Button variante="primario" icono={<Plus />}>
                  Nuevo
                </Button>
              }
              elementos={[
                { etiqueta: "En Seguimiento Verificación", icono: <ClipboardCheck />, alSeleccionar: () => crear("seguimiento-verificacion") },
                { etiqueta: "En Seguimiento preacuerdo", icono: <Handshake />, alSeleccionar: () => crear("seguimiento-preacuerdo") },
              ]}
            />
          </div>
        </div>
        <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-4">
          {[
            { t: "Abiertos", v: r.abiertos, s: `${r.cerrados} cerrados` },
            { t: "Verificaciones", v: verificaciones.length, s: `${verificaciones.filter((it) => !cerrada(it.fase)).length} abiertas` },
            { t: "Preacuerdos", v: preacuerdos.length, s: `${preacuerdos.filter((it) => !cerrada(it.fase)).length} abiertos` },
            { t: "Con retraso", v: r.vencidos, s: r.atencion ? `${r.atencion} requieren atención` : "en elementos abiertos" },
          ].map((k, i) => (
            <div key={k.t} className={cn("border-line px-5 py-4", i % 2 === 1 && "border-l", i >= 2 && "max-sm:border-t sm:border-l")}>
              <dt className="text-xs text-ink-3">{k.t}</dt>
              <dd className={cn("medida mt-1 text-2xl font-semibold", k.t === "Con retraso" && r.vencidos > 0 && "text-danger")}>{k.v}</dd>
              <dd className="text-xs text-ink-3">{k.s}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          <BloqueLista titulo="Seguimiento Verificación" items={verificaciones} plazoDe={plazoDe} conRegla />
          <BloqueLista titulo="Seguimiento preacuerdo" items={preacuerdos} plazoDe={plazoDe} />
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader titulo="Personas" descripcion="Con elementos abiertos de este cliente" />
            {responsables.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-ink-3">Nadie tiene trabajo abierto con este cliente.</p>
            ) : (
              <ul className="space-y-2.5 px-5 pb-5">
                {responsables.map(([id, p]) => (
                  <li key={id} className="flex items-center gap-2.5">
                    <Avatar nombre={p.nombre} tamano={28} />
                    <span className="min-w-0 flex-1 truncate text-sm">{p.nombre}</span>
                    <span className="medida text-xs text-ink-3">{p.n} abiertos</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader titulo="Cambios recientes" />
            {recientes.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-ink-3">Sin cambios.</p>
            ) : (
              <ol className="px-5 pb-4">
                {recientes.map((it) => (
                  <li key={`${it.lista}-${it.id}`} className="pb-3 text-sm">
                    <button type="button" onClick={() => ui$.abrir(it.lista, it.id)} className="text-left font-medium hover:text-brand hover:underline">
                      {it.titulo}
                    </button>
                    <p className="text-xs text-ink-3" suppressHydrationWarning>
                      {LISTA_CORTA[it.lista].nombre} · {formato.hace(it.modificado, ahora)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </article>
  );
}

function BloqueLista({ titulo, items, plazoDe, conRegla = false }: { titulo: string; items: Item[]; plazoDe: (it: Item) => Plazo; conRegla?: boolean }) {
  const ordenados = [...items].sort((a, b) => Number(cerrada(a.fase)) - Number(cerrada(b.fase)) || (a.vencimiento ?? "9999").localeCompare(b.vencimiento ?? "9999"));
  return (
    <Card as="section">
      <CardHeader titulo={titulo} descripcion={`${items.length} ${items.length === 1 ? "elemento" : "elementos"}`} />
      {items.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-ink-3">Ningún elemento para este cliente.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {ordenados.map((it) => {
            const p = plazoDe(it);
            return (
              <li key={it.id}>
                <button
                  type="button"
                  onClick={() => ui$.abrir(it.lista, it.id)}
                  className={cn("grid w-full gap-x-5 gap-y-2 px-5 py-3 text-left transition-colors hover:bg-surface-2", conRegla && p.medible && "md:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]")}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{it.titulo}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                      <span className="tabular">{it.codigo}</span>
                      <ProgresoChip lista={it.lista} progreso={it.progreso} />
                      {p.estado !== "sin-plazo" && <PlazoBadge estado={p.estado} />}
                      {it.vencimiento && <span>vence {formato.corta(it.vencimiento)}</span>}
                    </span>
                  </span>
                  {conRegla && p.medible && <ReglaPlazo plazo={p} variante="compacta" className="self-center" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
