"use client";

import { CalendarPlus, Minus, Pause, Play, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { cerrada, PROGRESO_PAUSA, type Item } from "@/lib/dominio";
import { diaSemana, formato, mayuscula } from "@/lib/fechas";
import { PLAZO_INFO, type EstadoPlazo, type Plazo } from "@/lib/plazos";
import { puedeEditarCampo } from "@/lib/permisos";
import { useDatos } from "../estado/Datos";
import { ui$ } from "../estado/preferencias";
import { LeyendaRegla, ReglaPlazo } from "../ReglaPlazo";
import { Pagina } from "../shell/Pagina";
import { Button, IconButton, Input } from "../ui/base";
import { DatePicker } from "../ui/DatePicker";
import { Card, CardHeader, EmptyState, GrupoAvatares, PlazoBadge, ProgresoChip } from "../ui/display";
import { Tabs } from "../ui/feedback";

type Filtro = "abiertos" | EstadoPlazo;
const ORDEN_RIESGO: Record<EstadoPlazo, number> = { vencido: 0, ajustado: 1, pausado: 2, "en-plazo": 3, "sin-plazo": 4, cerrado: 5 };

export function Plazos() {
  const { items, plazoDe } = useDatos();
  const [filtro, setFiltro] = useState<Filtro>("abiertos");
  const verificaciones = useMemo(() => items.filter((it) => it.lista === "expedientes"), [items]);

  const cuenta = useMemo(() => {
    const c = Object.fromEntries((Object.keys(PLAZO_INFO) as EstadoPlazo[]).map((e) => [e, 0])) as Record<EstadoPlazo, number>;
    verificaciones.forEach((it) => c[plazoDe(it).estado]++);
    return c;
  }, [verificaciones, plazoDe]);

  const visibles = useMemo(
    () =>
      verificaciones
        .filter((it) => {
          const e = plazoDe(it).estado;
          return filtro === "abiertos" ? e !== "cerrado" : e === filtro;
        })
        .sort((a, b) => {
          const pa = plazoDe(a);
          const pb = plazoDe(b);
          return ORDEN_RIESGO[pa.estado] - ORDEN_RIESGO[pb.estado] || pa.restantes - pb.restantes || a.id - b.id;
        }),
    [verificaciones, plazoDe, filtro],
  );

  return (
    <Pagina
      titulo="Plazos"
      descripcion="Días laborables de trabajo de cada verificación: consumidos, en pausa y restantes. Pausar y reanudar actualiza el estado, la fecha de pausa, los días pausados y el vencimiento."
    >
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="plazos-verificacion">
            <h2 id="plazos-verificacion" className="sr-only">Plazos de Seguimiento Verificación</h2>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <Tabs
                etiqueta="Filtrar por estado del plazo"
                valor={filtro}
                onCambio={setFiltro}
                pestanas={[
                  { valor: "abiertos", etiqueta: "Abiertos", contador: verificaciones.length - cuenta.cerrado },
                  { valor: "vencido", etiqueta: PLAZO_INFO.vencido.nombre, contador: cuenta.vencido },
                  { valor: "ajustado", etiqueta: PLAZO_INFO.ajustado.nombre, contador: cuenta.ajustado },
                  { valor: "pausado", etiqueta: PLAZO_INFO.pausado.nombre, contador: cuenta.pausado },
                  { valor: "en-plazo", etiqueta: PLAZO_INFO["en-plazo"].nombre, contador: cuenta["en-plazo"] },
                  { valor: "sin-plazo", etiqueta: PLAZO_INFO["sin-plazo"].nombre, contador: cuenta["sin-plazo"] },
                  { valor: "cerrado", etiqueta: "Cerrados", contador: cuenta.cerrado },
                ]}
              />
              <LeyendaRegla />
            </div>
            {visibles.length === 0 ? (
              <Card>
                <EmptyState icono={<Play />} titulo="Nada en este grupo" texto="Ninguna verificación tiene ahora este estado de plazo." />
              </Card>
            ) : (
              <ul className="space-y-3">
                {visibles.map((it) => (
                  <FilaPlazo key={it.id} item={it} plazo={plazoDe(it)} />
                ))}
              </ul>
            )}
          </section>

          <VencimientosPreacuerdo />
        </div>

        <aside className="space-y-5">
          <ComoSeCalcula />
          <FestivosSegunRol />
        </aside>
      </div>
    </Pagina>
  );
}

/** Solo administración y coordinación modifican los festivos; el resto los consulta */
function FestivosSegunRol() {
  const { permisos, festivos, hoy } = useDatos();
  if (permisos.gestion) return <Festivos />;
  const proximos = festivos.filter((f) => f.fecha >= hoy).slice(0, 8);
  return (
    <Card>
      <CardHeader titulo="Próximos festivos" descripcion="No cuentan como días laborables." />
      <ul className="space-y-1.5 px-5 pb-5 text-sm">
        {proximos.length === 0 && <li className="text-ink-3">No hay festivos próximos registrados.</li>}
        {proximos.map((f) => (
          <li key={f.fecha} className="flex gap-3">
            <span className="tabular w-24 shrink-0 font-medium">{formato.corta(f.fecha)}</span>
            <span className="truncate text-ink-2">{f.nombre || mayuscula(formato.diaSemana(f.fecha))}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Dato({ titulo, children, className }: { titulo: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-2xs text-ink-3">{titulo}</dt>
      <dd className="medida mt-0.5 text-sm font-semibold">{children}</dd>
    </div>
  );
}

/** Selector de días de trabajo: agrupa los clics y guarda al dejar de pulsar */
function DiasTrabajo({ item }: { item: Item }) {
  const { acciones, permisos } = useDatos();
  const [valor, setValor] = useState(item.diasTrabajo ?? 0);
  const temporizador = useRef<number | undefined>(undefined);
  useEffect(() => setValor(item.diasTrabajo ?? 0), [item.diasTrabajo]);
  useEffect(() => () => window.clearTimeout(temporizador.current), []);
  const cambiar = (n: number) => {
    const dias = Math.max(1, Math.min(500, valor + n));
    if (dias === valor) return;
    setValor(dias);
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => acciones.cambiarDiasTrabajo(item.id, dias), 600);
  };
  const id = `dias-${item.id}`;
  return (
    <div>
      <dt className="text-2xs text-ink-3" id={id}>
        Días de trabajo
      </dt>
      <dd className="mt-0.5">
        <span role="group" aria-labelledby={id} className="inline-flex items-center rounded-md border border-line-strong">
          <IconButton etiqueta="Un día de trabajo menos" tamano="sm" className="size-7 rounded-r-none" onClick={() => cambiar(-1)} disabled={valor <= 1}>
            <Minus />
          </IconButton>
          <span className="medida w-9 text-center text-sm font-semibold" aria-live="polite">
            {valor}
          </span>
          <IconButton etiqueta="Un día de trabajo más" tamano="sm" className="size-7 rounded-l-none" onClick={() => cambiar(1)}>
            <Plus />
          </IconButton>
        </span>
      </dd>
    </div>
  );
}

function FilaPlazo({ item: it, plazo }: { item: Item; plazo: Plazo }) {
  const { acciones, permisos } = useDatos();
  const cerrado = cerrada(it.fase);
  const { pausa, reanudar } = PROGRESO_PAUSA[it.lista];
  return (
    <li className="rounded-lg border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => ui$.abrir(it.lista, it.id)} className="max-w-full truncate text-left text-sm font-semibold hover:text-brand">
            {it.titulo}
          </button>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-ink-3">
            {it.tipoFicha && <span className="tabular">{it.tipoFicha}</span>}
            {it.vinculo && <span>· Pre. {it.vinculo.codigo}</span>}
            {it.cliente && <span className="truncate">· {it.cliente}</span>}
          </p>
        </div>
        <ProgresoChip lista={it.lista} progreso={it.progreso} />
        <PlazoBadge estado={plazo.estado} />
      </div>

      {plazo.medible ? (
        <>
          <ReglaPlazo plazo={plazo} className="mt-4" />
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-6">
            <Dato titulo="Fecha de inicio">{formato.corta(it.inicio!)}</Dato>
            {cerrado || !puedeEditarCampo(permisos.editables(it.lista, it), "diasTrabajo") ? <Dato titulo="Días de trabajo">{it.diasTrabajo}</Dato> : <DiasTrabajo item={it} />}
            <Dato titulo="Consumidos">{plazo.consumidos}</Dato>
            <Dato titulo="Días pausados">
              <span className={cn(plazo.pausados > 0 && "text-amber")}>{plazo.pausados}</span>
              {plazo.pausaAbierta > 0 && <span className="block text-2xs font-normal text-ink-3">{plazo.pausaAbierta} de la pausa actual</span>}
            </Dato>
            <Dato titulo="Restantes">
              <span className={cn(plazo.restantes < 0 ? "text-danger" : plazo.restantes <= 3 && !cerrado && "text-amber")}>{plazo.restantes}</span>
            </Dato>
            <Dato titulo={cerrado ? "Finalizado" : "Fin previsto · vencimiento"}>
              {cerrado ? (
                it.finalizado ? formato.corta(it.finalizado) : "—"
              ) : (
                <span>
                  <span className={cn(plazo.superaVencimiento && "text-danger")}>{plazo.finPrevista ? formato.corta(plazo.finPrevista) : "—"}</span>
                  <span className="font-normal text-ink-3"> · {it.vencimiento ? formato.corta(it.vencimiento) : "sin fecha"}</span>
                </span>
              )}
            </Dato>
          </dl>
        </>
      ) : (
        <p className="mt-3 rounded-md bg-sunken px-3 py-2 text-xs text-ink-2">
          Para medir el plazo, completa la <span className="font-medium">fecha de inicio</span> y los <span className="font-medium">días de trabajo</span> en el elemento.
        </p>
      )}

      {!cerrado && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {it.fase === "parado" && it.fechaPausa && <span className="text-xs text-amber">En pausa desde el {formato.corta(it.fechaPausa)}</span>}
          <div className="flex-1" />
          {!plazo.medible && (
            <Button tamano="sm" variante="fantasma" onClick={() => ui$.abrir(it.lista, it.id)}>
              Completar datos
            </Button>
          )}
          {!puedeEditarCampo(permisos.editables(it.lista, it), "progreso") ? null : it.fase === "parado" ? (
            <Button tamano="sm" icono={<Play />} onClick={() => acciones.cambiarProgreso(it.lista, [it.id], reanudar, { aviso: `«${it.titulo}» reanudado («${reanudar}»)` })}>
              Reanudar hoy
            </Button>
          ) : (
            <Button
              tamano="sm"
              icono={<Pause />}
              onClick={() =>
                acciones.cambiarProgreso(it.lista, [it.id], pausa, {
                  aviso: `«${it.titulo}» en pausa desde hoy`,
                  deshacer: it.progreso ? () => acciones.cambiarProgreso(it.lista, [it.id], it.progreso!) : undefined,
                })
              }
            >
              Pausar hoy
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function VencimientosPreacuerdo() {
  const { items, hoy, plazoDe } = useDatos();
  const lista = useMemo(
    () =>
      items
        .filter((it) => it.lista === "preacuerdos" && !cerrada(it.fase) && it.vencimiento)
        .sort((a, b) => a.vencimiento!.localeCompare(b.vencimiento!))
        .slice(0, 12),
    [items],
  );
  return (
    <Card as="section">
      <CardHeader
        titulo="Preacuerdo · próximos vencimientos"
        descripcion="Peticiones abiertas por fecha de vencimiento (esta lista no lleva días de trabajo)"
        accion={
          <Link href="/listas/preacuerdos?vista=calendario" className="text-xs font-medium text-brand hover:underline">
            Ver en calendario
          </Link>
        }
      />
      {lista.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-ink-3">No hay peticiones abiertas con fecha de vencimiento.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {lista.map((it) => {
            const p = plazoDe(it);
            return (
              <li key={it.id}>
                <button type="button" onClick={() => ui$.abrir(it.lista, it.id)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-left transition-colors hover:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{it.titulo}</span>
                    <span className="block truncate text-xs text-ink-3">
                      {it.codigo}
                      {it.cliente && ` · ${it.cliente}`}
                    </span>
                  </span>
                  <ProgresoChip lista={it.lista} progreso={it.progreso} />
                  <PlazoBadge estado={p.estado} />
                  <span className={cn("medida w-28 text-right text-xs", it.vencimiento! < hoy ? "font-semibold text-danger" : "text-ink-2")}>
                    {formato.corta(it.vencimiento!)} · {formato.relativa(it.vencimiento!, hoy)}
                  </span>
                  {it.responsables.length > 0 && <GrupoAvatares personas={it.responsables} tamano={22} max={2} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function ComoSeCalcula() {
  return (
    <Card>
      <CardHeader titulo="Cómo se calcula" />
      <ol className="space-y-3 px-5 pb-5 text-sm text-ink-2">
        {[
          ["Días laborables", "De lunes a viernes, sin los festivos de la lista de abajo."],
          ["Consumidos", "Laborables desde la «Fecha de inicio» hasta hoy (o hasta la fecha de finalizado), menos los días en pausa."],
          ["Pausas", "Al pasar a «Parado» se guarda la fecha de pausa. Al reanudar, sus laborables se suman a «Días pausados»."],
          ["Vencimiento", "El laborable en que se agotan los días de trabajo contando desde el inicio, desplazado por los días en pausa. Se recalcula al guardar."],
          ["Estado", "Vencido si se pasó el vencimiento o los días de trabajo; ajustado si quedan 3 días o menos o el fin previsto supera el vencimiento."],
        ].map(([t, d], i) => (
          <li key={t} className="flex gap-3">
            <span className="medida flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-2xs font-semibold text-brand-ink">{i + 1}</span>
            <p>
              <span className="font-medium text-ink">{t}.</span> {d}
            </p>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Festivos() {
  const { festivos, hoy, acciones } = useDatos();
  const [fecha, setFecha] = useState<string | null>(hoy);
  const [nombre, setNombre] = useState("");
  const anio = hoy.slice(0, 4);
  const [verAnio, setVerAnio] = useState(anio);
  const anios = useMemo(() => [...new Set([anio, ...festivos.map((f) => f.fecha.slice(0, 4))])].sort(), [festivos, anio]);
  const delAnio = festivos.filter((f) => f.fecha.startsWith(verAnio));
  const finDeSemana = !!fecha && (diaSemana(fecha) === 0 || diaSemana(fecha) === 6);
  const repetido = !!fecha && festivos.some((f) => f.fecha === fecha);

  return (
    <Card>
      <CardHeader titulo="Festivos" descripcion="Se guardan en la base de datos y se aplican a todos los cálculos. Añada los autonómicos y locales." />
      <form
        className="px-5 pb-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!fecha || repetido || finDeSemana) return;
          acciones.agregarFestivo(fecha, nombre.trim());
          setVerAnio(fecha.slice(0, 4));
          setNombre("");
        }}
      >
        <div className="space-y-2">
          <DatePicker id="festivo-fecha" valor={fecha} onCambio={setFecha} />
          <div className="flex gap-2">
            <Input name="festivo-nombre" placeholder="Nombre (opcional)…" aria-label="Nombre del festivo" autoComplete="off" maxLength={255} value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <Button type="submit" icono={<CalendarPlus />} disabled={!fecha || repetido || finDeSemana}>
              Añadir
            </Button>
          </div>
        </div>
        <p className="mt-1.5 min-h-4 text-xs text-ink-3" aria-live="polite">
          {repetido ? "Esa fecha ya es festivo." : finDeSemana ? "Los fines de semana ya no son laborables." : " "}
        </p>

        <div className="mt-3">
          <Tabs compacto etiqueta="Año" valor={verAnio} onCambio={setVerAnio} pestanas={anios.map((y) => ({ valor: y, etiqueta: y, contador: festivos.filter((f) => f.fecha.startsWith(y)).length }))} />
        </div>
        {delAnio.length === 0 ? (
          <p className="py-4 text-sm text-ink-3">Sin festivos en {verAnio}.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {delAnio.map((f) => (
              <li key={f.fecha} className="flex items-center gap-3 py-1.5 text-sm">
                <span className="medida w-14 shrink-0 text-ink-3">{formato.corta(f.fecha)}</span>
                <span className="min-w-0 flex-1 truncate text-ink-2" title={f.nombre}>
                  {mayuscula(formato.diaSemana(f.fecha))}
                  {f.nombre && <span className="text-ink-3"> · {f.nombre}</span>}
                </span>
                <IconButton etiqueta={`Quitar festivo del ${formato.completa(f.fecha)}`} tamano="sm" onClick={() => acciones.quitarFestivo(f.fecha)}>
                  <Trash2 />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </form>
    </Card>
  );
}
