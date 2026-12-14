"use client";

import { motion } from "motion/react";
import { CalendarDays, Columns3, Gauge, Inbox, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { cn } from "@/lib/cn";
import { cerrada, FASE_INFO, FASES, LISTA_CORTA, type Fase, type Item } from "@/lib/dominio";
import { formato, inicioSemana, sumarDias } from "@/lib/fechas";
import { LISTAS, obtenerCampo, type ListaSlug } from "@/lib/listas";
import type { Plazo } from "@/lib/plazos";
import { useDatos } from "../estado/Datos";
import { ui$ } from "../estado/preferencias";
import { ReglaPlazo } from "../ReglaPlazo";
import { Button } from "../ui/base";
import { Avatar, Card, CardHeader, EmptyState, GlifoFase, GrupoAvatares, PlazoBadge, PrioridadIndicador, ProgresoChip } from "../ui/display";

const claseEnlace = "inline-flex h-9 items-center gap-2 rounded-[18px_18px_6px_18px] border border-line-strong bg-surface px-3.5 text-sm font-medium hover:bg-surface-2 [&_svg]:size-4";

function saludo(ahora: number) {
  const h = Number(new Intl.DateTimeFormat("es-ES", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Madrid" }).format(ahora));
  return h < 13 ? "Buenos días" : h < 21 ? "Buenas tardes" : "Buenas noches";
}

/** Urgencia para ordenar: vencidos y ajustados primero, luego lo que vence antes */
function urgencia(p: Plazo) {
  const peso = { vencido: 0, ajustado: 1, pausado: 2, "en-plazo": 3, "sin-plazo": 4, cerrado: 9 }[p.estado];
  return peso * 10_000 + (p.medible ? p.restantes : (p.diasHastaVencimiento ?? 5000));
}

export function Inicio() {
  const { items, hoy, ahora, plazoDe, permisos } = useDatos();
  const abiertos = useMemo(() => items.filter((it) => !cerrada(it.fase)), [items]);
  const porLista = (l: ListaSlug) => abiertos.filter((it) => it.lista === l).length;
  const finSemana = sumarDias(inicioSemana(hoy), 6);
  const estaSemana = abiertos.filter((it) => it.vencimiento && it.vencimiento >= hoy && it.vencimiento <= finSemana).length;
  const vencidos = abiertos.filter((it) => plazoDe(it).estado === "vencido").length;
  const venceHoy = abiertos.filter((it) => it.vencimiento === hoy).length;

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <section className="zona-marca esquina-margube relative mb-8 flex flex-wrap items-end justify-between gap-6 overflow-hidden px-5 py-7 sm:px-8 sm:py-9">
        {/* Aspa de la identidad Margube */}
        <div className="patron-aspa pointer-events-none absolute inset-y-0 right-0 w-2/3 max-w-xl [mask-image:linear-gradient(to_left,black,transparent)]" aria-hidden />
        <div className="relative max-w-2xl">
          <p className="text-sm text-ink-3 first-letter:uppercase">{formato.larga(hoy)}</p>
          <h1 className="medida mt-1 text-2xl font-semibold tracking-tight sm:text-[2.5rem] sm:leading-[1.15]" suppressHydrationWarning>
            {saludo(ahora)}
          </h1>
          {items.length > 0 ? (
            <p className="mt-2 text-base text-pretty text-ink-2">
              Hay <span className="font-semibold text-ink">{abiertos.length} elementos abiertos</span>:{" "}
              <Link href="/listas/expedientes" className="font-medium text-ink underline decoration-line-strong hover:decoration-brand">
                {porLista("expedientes")} expedientes
              </Link>{" "}
              y{" "}
              <Link href="/listas/preacuerdos" className="font-medium text-ink underline decoration-line-strong hover:decoration-brand">
                {porLista("preacuerdos")} preacuerdos
              </Link>
              . {venceHoy > 0 && <>{venceHoy === 1 ? "Uno vence hoy" : `${venceHoy} vencen hoy`}, </>}
              {estaSemana} {estaSemana === 1 ? "vence" : "vencen"} esta semana
              {vencidos > 0 ? (
                <>
                  {" "}y{" "}
                  <Link href="/plazos" className="font-semibold text-danger underline decoration-danger/30 hover:decoration-danger">
                    {vencidos} {vencidos === 1 ? "va con retraso" : "van con retraso"}
                  </Link>
                  .
                </>
              ) : (
                "."
              )}
            </p>
          ) : (
            <p className="mt-2 text-base text-ink-2">No hay expedientes ni preacuerdos todavía.</p>
          )}
        </div>
        <div className="relative flex flex-wrap gap-2">
          {permisos.gestion && (
            <Button variante="primario" icono={<Plus />} onClick={() => ui$.nuevo()}>
              Nuevo elemento
            </Button>
          )}
          <Link href="/listas/expedientes?vista=tablero" className={claseEnlace}>
            <Columns3 aria-hidden />
            Tablero
          </Link>
          <Link href="/calendario" className={claseEnlace}>
            <CalendarDays aria-hidden />
            Calendario
          </Link>
          <Link href="/plazos" className={claseEnlace}>
            <Gauge aria-hidden />
            Plazos
          </Link>
        </div>
      </section>

      {items.length === 0 ? (
        <Card>
          <EmptyState
            icono={<Inbox />}
            titulo="Todavía no hay elementos"
            texto="Cuando haya expedientes o preacuerdos, aquí verás sus plazos, la carga del equipo y lo que vence."
            accion={
              permisos.gestion ? (
                <Button variante="primario" icono={<Plus />} onClick={() => ui$.nuevo()}>
                  Nuevo elemento
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <PlazosEnJuego abiertos={abiertos} className="lg:col-span-8" />
          <EstadoListas className="lg:col-span-4" />
          <CargaPersonas abiertos={abiertos} className="lg:col-span-7" />
          <FinalizadosPorSemana items={items} hoy={hoy} className="lg:col-span-5" />
          <Prioridades abiertos={abiertos} className="lg:col-span-5" />
          <CambiosRecientes items={items} ahora={ahora} className="lg:col-span-7" />
        </div>
      )}
    </div>
  );
}

function PlazosEnJuego({ abiertos, className }: { abiertos: Item[]; className?: string }) {
  const { plazoDe, hoy } = useDatos();
  const lista = useMemo(
    () =>
      abiertos
        .filter((it) => it.lista === "expedientes" && plazoDe(it).medible)
        .sort((a, b) => urgencia(plazoDe(a)) - urgencia(plazoDe(b)))
        .slice(0, 6),
    [abiertos, plazoDe],
  );
  return (
    <Card className={className}>
      <CardHeader
        titulo="Plazos en juego"
        descripcion="Verificaciones abiertas más cerca de agotar sus días de trabajo"
        accion={
          <Link href="/plazos" className="text-xs font-medium text-brand hover:underline">
            Ver todos
          </Link>
        }
      />
      {lista.length === 0 ? (
        <EmptyState icono={<Gauge />} titulo="Sin plazos que medir" texto="Las verificaciones abiertas con «Fecha de inicio» y «DiasTrabajo» aparecerán aquí." />
      ) : (
        <ul className="divide-y divide-line">
          {lista.map((it) => {
            const p = plazoDe(it);
            return (
              <li key={it.id}>
                <button
                  type="button"
                  onClick={() => ui$.abrir(it.lista, it.id)}
                  className="grid w-full grid-cols-1 gap-x-6 gap-y-2 px-5 py-3.5 text-left transition-colors hover:bg-surface-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <GlifoFase fase={it.fase} />
                      <span className="truncate text-sm font-medium">{it.titulo}</span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 pl-6 text-xs text-ink-3">
                      {it.cliente && <span className="truncate">{it.cliente}</span>}
                      {it.vencimiento && (
                        <>
                          <span aria-hidden>·</span>
                          <span className="shrink-0">vence {formato.relativa(it.vencimiento, hoy)}</span>
                        </>
                      )}
                      <PlazoBadge estado={p.estado} />
                    </span>
                  </span>
                  <ReglaPlazo plazo={p} animar />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function EstadoListas({ className }: { className?: string }) {
  const { items } = useDatos();
  return (
    <Card className={className}>
      <CardHeader titulo="Progreso por lista" descripcion="Cuántos elementos hay en cada fase" />
      <div className="space-y-6 px-5 pb-5">
        {LISTAS.map((l) => {
          const propios = items.filter((it) => it.lista === l.slug);
          const cuenta = Object.fromEntries(FASES.map((f) => [f, 0])) as Record<Fase, number>;
          propios.forEach((it) => cuenta[it.fase]++);
          const total = propios.length || 1;
          const opciones = obtenerCampo(l, "progreso").opciones ?? [];
          const porOpcion = opciones.map((o) => ({ o, n: propios.filter((it) => it.progreso === o).length })).filter((x) => x.n > 0);
          return (
            <section key={l.slug} aria-label={l.titulo}>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <Link href={`/listas/${l.slug}`} className="text-sm font-semibold hover:text-brand">
                  {LISTA_CORTA[l.slug].nombre}
                </Link>
                <span className="tabular text-xs text-ink-3">{propios.length} elementos</span>
              </div>
              <div className="flex h-2.5 gap-[3px] overflow-hidden rounded-full bg-sunken" role="img" aria-label={FASES.filter((f) => cuenta[f]).map((f) => `${FASE_INFO[f].nombre}: ${cuenta[f]}`).join(", ") || "Sin elementos"}>
                {FASES.filter((f) => cuenta[f] > 0).map((f) => (
                  <motion.span
                    key={f}
                    className={cn("h-full first:rounded-l-full last:rounded-r-full", FASE_INFO[f].barra)}
                    initial={false}
                    animate={{ flexGrow: cuenta[f] / total }}
                    transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
                    style={{ flexBasis: 0 }}
                  />
                ))}
              </div>
              <ul className="mt-3 space-y-0.5">
                {porOpcion.map(({ o, n }) => (
                  <li key={o}>
                    <Link href={`/listas/${l.slug}?progreso=${encodeURIComponent(o)}`} className="flex items-center gap-3 rounded-md px-2 py-1 text-sm transition-colors hover:bg-surface-2">
                      <ProgresoChip lista={l.slug} progreso={o} className="flex-1 text-sm font-normal text-ink-2" />
                      <span className="medida font-semibold">{n}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

function CargaPersonas({ abiertos, className }: { abiertos: Item[]; className?: string }) {
  const { personas, plazoDe } = useDatos();
  const filas = useMemo(
    () =>
      personas
        .map((p) => {
          const suyos = abiertos.filter((it) => it.responsables.some((r) => r.id === p.id));
          const dias = suyos.reduce((s, it) => s + Math.max(0, plazoDe(it).medible ? plazoDe(it).restantes : 0), 0);
          const enRiesgo = suyos.filter((it) => ["vencido", "ajustado"].includes(plazoDe(it).estado)).length;
          return { persona: p, n: suyos.length, dias, enRiesgo };
        })
        .filter((f) => f.n > 0)
        .sort((a, b) => b.n - a.n || b.dias - a.dias)
        .slice(0, 8),
    [personas, abiertos, plazoDe],
  );
  const maximo = Math.max(1, ...filas.map((f) => f.n));
  return (
    <Card className={className}>
      <CardHeader titulo="Carga por persona" descripcion="Elementos abiertos asignados (verificadores, revisores y asignados) y días laborables pendientes" />
      {filas.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-ink-3">Ningún elemento abierto tiene personas asignadas.</p>
      ) : (
        <ul className="space-y-3 px-5 pb-5">
          {filas.map((f) => (
            <li key={f.persona.id} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-4">
              <Avatar nombre={f.persona.nombre} conNombre />
              <div className="h-2 overflow-hidden rounded-full bg-sunken">
                <motion.div className="h-full origin-left rounded-full bg-brand" initial={false} animate={{ scaleX: f.n / maximo }} transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }} />
              </div>
              <span className="medida w-32 text-right text-xs text-ink-3">
                <span className="font-semibold text-ink">{f.n} abiertos</span>
                {f.dias > 0 && ` · ${f.dias} días`}
                {f.enRiesgo > 0 && <span className="block text-amber">{f.enRiesgo} en riesgo</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function FinalizadosPorSemana({ items, hoy, className }: { items: Item[]; hoy: string; className?: string }) {
  const semanas = useMemo(() => {
    const lunes = inicioSemana(hoy);
    return Array.from({ length: 8 }, (_, i) => {
      const desde = sumarDias(lunes, -7 * (7 - i));
      const hasta = sumarDias(desde, 6);
      return { desde, n: items.filter((it) => it.fase === "finalizado" && it.finalizado && it.finalizado >= desde && it.finalizado <= hasta).length };
    });
  }, [items, hoy]);
  const maximo = Math.max(2, ...semanas.map((s) => s.n));
  const total = semanas.reduce((s, x) => s + x.n, 0);
  return (
    <Card className={className}>
      <CardHeader titulo="Finalizados por semana" descripcion={`${total} en las últimas 8 semanas (fecha de finalizado u oferta firmada)`} />
      <div className="px-5 pb-5">
        <div className="flex h-36 items-end gap-2 border-b border-line" role="img" aria-label={semanas.map((s) => `Semana del ${formato.corta(s.desde)}: ${s.n}`).join(", ")}>
          {semanas.map((s, i) => (
            <div key={s.desde} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              {s.n > 0 && <span className="medida text-2xs font-semibold text-ink-2">{s.n}</span>}
              <div className={cn("w-full max-w-9 rounded-t-[4px]", i === semanas.length - 1 ? "bg-brand" : "bg-brand/35")} style={{ height: `${Math.max(2, (s.n / maximo) * 100)}%` }} />
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex gap-2" aria-hidden>
          {semanas.map((s) => (
            <span key={s.desde} className="medida flex-1 text-center text-[11px] text-ink-3">
              {formato.corta(s.desde)}
            </span>
          ))}
        </div>
        {total === 0 && <p className="mt-3 text-xs text-ink-3">No se ha finalizado ningún elemento en este periodo.</p>}
      </div>
    </Card>
  );
}

function Prioridades({ abiertos, className }: { abiertos: Item[]; className?: string }) {
  const { hoy } = useDatos();
  const lista = useMemo(
    () =>
      abiertos
        .filter((it) => it.nivel !== null && it.nivel <= 1)
        .sort((a, b) => (a.nivel ?? 9) - (b.nivel ?? 9) || (a.vencimiento ?? "9999").localeCompare(b.vencimiento ?? "9999"))
        .slice(0, 7),
    [abiertos],
  );
  return (
    <Card className={className}>
      <CardHeader titulo="Prioridades" descripcion="Incidencias y prioridad 1 abiertas, por vencimiento" />
      {lista.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-ink-3">No hay incidencias ni elementos de prioridad 1 abiertos.</p>
      ) : (
        <ul className="px-2 pb-3">
          {lista.map((it) => (
            <li key={`${it.lista}-${it.id}`}>
              <button type="button" onClick={() => ui$.abrir(it.lista, it.id)} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-surface-2">
                <PrioridadIndicador prioridad={it.prioridad} nivel={it.nivel} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{it.titulo}</span>
                  <span className="block truncate text-xs text-ink-3">
                    {LISTA_CORTA[it.lista].nombre}
                    {it.cliente && ` · ${it.cliente}`}
                  </span>
                </span>
                {it.vencimiento && <span className={cn("medida shrink-0 text-xs", it.vencimiento < hoy ? "font-semibold text-danger" : "text-ink-3")}>{formato.corta(it.vencimiento)}</span>}
                {it.responsables.length > 0 && <GrupoAvatares personas={it.responsables} tamano={22} max={2} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function CambiosRecientes({ items, ahora, className }: { items: Item[]; ahora: number; className?: string }) {
  const recientes = useMemo(() => [...items].sort((a, b) => b.modificado.localeCompare(a.modificado)).slice(0, 7), [items]);
  return (
    <Card className={className}>
      <CardHeader titulo="Cambios recientes" descripcion="Últimos elementos creados o modificados en las dos listas" />
      <ol className="px-5 pb-4">
        {recientes.map((it, i, arr) => {
          const nuevo = Math.abs(Date.parse(it.modificado) - Date.parse(it.creado)) < 60_000;
          return (
            <li key={`${it.lista}-${it.id}`} className="relative flex gap-3 pb-4">
              {i < arr.length - 1 && <span className="absolute top-7 bottom-0 left-[11px] w-px bg-line" aria-hidden />}
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-2 ring-1 ring-line">
                <GlifoFase fase={it.fase} className="size-3.5" />
              </span>
              <div className="min-w-0 text-sm">
                <p>
                  <span className="text-ink-3">{nuevo ? "Creado" : "Actualizado"} en {LISTA_CORTA[it.lista].nombre}: </span>
                  <button type="button" onClick={() => ui$.abrir(it.lista, it.id)} className="text-left font-medium hover:text-brand hover:underline">
                    {it.titulo}
                  </button>
                </p>
                <p className="mt-0.5 text-xs text-ink-3" suppressHydrationWarning>
                  {formato.hace(it.modificado, ahora)}
                  {it.progreso && ` · ${it.progreso}`}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
