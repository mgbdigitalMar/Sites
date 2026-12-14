"use client";

import { ArrowLeft, ClipboardCheck, Handshake, Inbox, KeyRound, Pencil, Plus, Search, Settings2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { guardarClienteCatalogo } from "@/app/acciones";
import type { ClienteCatalogo } from "@/lib/usuarios";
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
import { Button, Campo, Input, Switch } from "../ui/base";
import { toast } from "../ui/feedback";
import { Dialog } from "../ui/overlays";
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
    verificaciones: items.filter((it) => it.lista === "expedientes").length,
    preacuerdos: items.filter((it) => it.lista === "preacuerdos").length,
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

export function Clientes({ catalogo }: { catalogo: ClienteCatalogo[] }) {
  const [gestionar, setGestionar] = useState(false);
  return (
    <Pagina
      titulo="Clientes"
      descripcion="Catálogo único de clientes de preacuerdos y expedientes. Abre uno para ver su ficha."
      acciones={
        <Button icono={<Settings2 />} onClick={() => setGestionar(true)}>
          Gestionar catálogo
        </Button>
      }
    >
      <ListaClientes />
      <Catalogo abierto={gestionar} onCambio={setGestionar} catalogo={catalogo} />
    </Pagina>
  );
}

/** Alta y edición del catálogo: nombre, alias (otras formas de escribirlo, para importar sin duplicar) y activo */
function Catalogo({ abierto, onCambio, catalogo }: { abierto: boolean; onCambio: (v: boolean) => void; catalogo: ClienteCatalogo[] }) {
  const [editar, setEditar] = useState<ClienteCatalogo | "nuevo" | null>(null);
  const [q, setQ] = useState("");
  const consulta = normalizar(q.trim());
  const visibles = catalogo.filter((c) => !consulta || normalizar(`${c.nombre} ${c.alias.join(" ")}`).includes(consulta));
  return (
    <Dialog abierto={abierto} onCambio={onCambio} titulo="Catálogo de clientes" descripcion={`${catalogo.length} clientes. Los inactivos no se ofrecen al crear elementos.`} ancho="max-w-2xl">
      {editar ? (
        <EditarCliente key={editar === "nuevo" ? "nuevo" : editar.id} cliente={editar === "nuevo" ? null : editar} onCerrar={() => setEditar(null)} />
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2">
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar cliente o alias…" aria-label="Buscar cliente" />
            <Button variante="primario" icono={<Plus />} onClick={() => setEditar("nuevo")}>Nuevo</Button>
          </div>
          <ul className="max-h-[55dvh] divide-y divide-line overflow-y-auto rounded-lg border border-line">
            {visibles.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate font-medium", !c.activo && "text-ink-3 line-through")}>{c.nombre}</span>
                  {c.alias.length > 0 && <span className="block truncate text-2xs text-ink-3">También: {c.alias.join(", ")}</span>}
                </span>
                {c.usuariosPortal > 0 && (
                  <span className="flex items-center gap-1 text-2xs text-ink-3" title="Usuarios con acceso al portal">
                    <KeyRound className="size-3" aria-hidden /> {c.usuariosPortal}
                  </span>
                )}
                <Button tamano="sm" variante="fantasma" icono={<Pencil />} onClick={() => setEditar(c)}>Editar</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

function EditarCliente({ cliente, onCerrar }: { cliente: ClienteCatalogo | null; onCerrar: () => void }) {
  const [activo, setActivo] = useState(cliente?.activo ?? true);
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();
  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const alias = String(fd.get("alias") ?? "").split(/[,\n]/).map((a) => a.trim()).filter(Boolean);
    iniciar(async () => {
      const r = await guardarClienteCatalogo(cliente?.id ?? null, { nombre: String(fd.get("nombre") ?? ""), alias, activo });
      if (!r.ok) return setError(r.error);
      toast(cliente ? "Cliente actualizado" : "Cliente añadido");
      onCerrar();
    });
  };
  return (
    <form onSubmit={enviar} className="space-y-4">
      <Campo etiqueta="Nombre" htmlFor="cli-nombre">
        <Input id="cli-nombre" name="nombre" defaultValue={cliente?.nombre} required maxLength={255} autoComplete="off" />
      </Campo>
      <Campo etiqueta="Alias" htmlFor="cli-alias" ayuda="Otras formas en que aparece escrito (separadas por comas). Sirven para no duplicarlo al importar desde SharePoint.">
        <Input id="cli-alias" name="alias" defaultValue={cliente?.alias.join(", ")} autoComplete="off" />
      </Campo>
      <label className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5 text-sm">
        <span>Activo</span>
        <Switch activo={activo} onCambio={setActivo} etiqueta="Cliente activo" />
      </label>
      {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" onClick={onCerrar}>Volver</Button>
        <Button type="submit" variante="primario" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</Button>
      </div>
    </form>
  );
}

export function FichaCliente({ clave, usuariosPortal }: { clave: string; usuariosPortal: number }) {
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
        <Ficha cliente={c} plazoDe={plazoDe} ahora={ahora} usuariosPortal={usuariosPortal} />
      </div>
    </div>
  );
}

function Ficha({ cliente: c, plazoDe, ahora, usuariosPortal }: { cliente: ClienteResumen; plazoDe: (it: Item) => Plazo; ahora: number; usuariosPortal: number }) {
  const r = resumir(c.items, plazoDe);
  const g = ESTADO_GENERAL[r.estado];
  const verificaciones = c.items.filter((it) => it.lista === "expedientes");
  const preacuerdos = c.items.filter((it) => it.lista === "preacuerdos");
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
              {r.verificaciones} {r.verificaciones === 1 ? "expediente" : "expedientes"} · {r.preacuerdos} {r.preacuerdos === 1 ? "preacuerdo" : "preacuerdos"}
              {!c.activo && " · Inactivo"}
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Link
              href="/usuarios"
              className="inline-flex h-9 items-center gap-2 rounded-[18px_18px_6px_18px] border border-line-strong bg-surface px-3.5 text-sm font-medium hover:bg-surface-2 [&_svg]:size-4"
            >
              <KeyRound aria-hidden />
              {usuariosPortal === 0 ? "Dar acceso al portal" : `${usuariosPortal} ${usuariosPortal === 1 ? "acceso" : "accesos"} al portal`}
            </Link>
            <Dropdown
              titulo="Nuevo elemento para este cliente"
              disparador={
                <Button variante="primario" icono={<Plus />}>
                  Nuevo
                </Button>
              }
              elementos={[
                { etiqueta: "Nuevo expediente", icono: <ClipboardCheck />, alSeleccionar: () => crear("expedientes") },
                { etiqueta: "Nuevo preacuerdo", icono: <Handshake />, alSeleccionar: () => crear("preacuerdos") },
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
