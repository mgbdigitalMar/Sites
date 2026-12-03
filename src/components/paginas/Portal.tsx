"use client";

import { ArrowLeft, ChevronDown, Download, FileText, Info, Moon, Paperclip, Sun } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { cargarDetalle } from "@/app/acciones";
import { cn } from "@/lib/cn";
import { cerrada, FASE_INFO, type Item } from "@/lib/dominio";
import { formato } from "@/lib/fechas";
import type { AdjuntoInfo } from "@/lib/tipos";
import { useDatos, type ClienteResumen } from "../estado/Datos";
import { preferencias } from "../estado/preferencias";
import { Logo } from "../shell/Logo";
import { useOscuro } from "../shell/useOscuro";
import { IconButton, Select } from "../ui/base";
import { Card, EmptyState, GlifoFase, Monograma, Progress } from "../ui/display";
import { Tooltip } from "../ui/overlays";
import { useParametros } from "../vistas/Filtros";

/** Texto para el cliente: la fase, sin la jerga interna de cada lista */
const FASE_CLIENTE = {
  pendiente: "Pendiente de inicio",
  preparacion: "En preparación",
  curso: "En curso",
  subsanar: "Pendiente de documentación",
  parado: "En pausa",
  finalizado: "Finalizado",
  descartado: "Cerrado sin continuar",
} as const;

export function Portal() {
  const { clientes } = useDatos();
  const { params, fijar } = useParametros();
  const conElementos = useMemo(() => clientes.filter((c) => c.items.length > 0), [clientes]);
  const clave = params.get("cliente");
  const cliente = clientes.find((c) => c.clave === clave) ?? conElementos[0];

  useEffect(() => {
    document.title = cliente ? `${cliente.nombre} · Portal de clientes` : "Portal de clientes";
  }, [cliente]);

  const opciones = cliente && !conElementos.includes(cliente) ? [cliente, ...conElementos] : conElementos;

  return (
    <div className="min-h-dvh">
      <a href="#portal" className="sr-only z-(--z-toast) rounded-md bg-brand px-3 py-2 text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Saltar al contenido
      </a>
      <Cabecera clientes={opciones} actual={cliente?.clave ?? ""} onCambio={(v) => fijar({ cliente: v })} />
      <main id="portal" className="pb-seguro mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-10">
        {cliente ? (
          <Contenido key={cliente.clave} cliente={cliente} />
        ) : (
          <Card>
            <EmptyState icono={<Info />} titulo="Ningún cliente tiene elementos" texto="Cuando haya elementos con cliente en las listas, podrá ver aquí su portal." />
          </Card>
        )}
      </main>
    </div>
  );
}

function Cabecera({ clientes, actual, onCambio }: { clientes: ClienteResumen[]; actual: string; onCambio: (v: string) => void }) {
  const oscuro = useOscuro();
  return (
    <header className="glass pt-seguro sticky top-0 z-(--z-shell) border-x-0 border-t-0">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4 sm:px-6">
        <Logo soloSimbolo className="sm:hidden" />
        <Logo className="max-sm:hidden" />
        <span className="hidden h-5 w-px bg-line-strong sm:block" aria-hidden />
        <span className="hidden text-sm text-ink-3 md:block">Portal de clientes</span>
        <div className="flex-1" />
        {clientes.length > 0 && (
          <Select etiquetaAccesible="Cliente de demostración" valor={actual} onCambio={onCambio} opciones={clientes.map((c) => ({ valor: c.clave, etiqueta: c.nombre }))} className="w-40 sm:w-56" />
        )}
        <Tooltip texto={oscuro ? "Tema claro" : "Tema oscuro"}>
          <IconButton etiqueta={oscuro ? "Cambiar a tema claro" : "Cambiar a tema oscuro"} onClick={() => preferencias({ tema: oscuro ? "claro" : "oscuro" })}>
            {oscuro ? <Sun /> : <Moon />}
          </IconButton>
        </Tooltip>
        <Tooltip texto="Volver al panel interno">
          <Link
            href={actual ? `/clientes/${encodeURIComponent(actual)}` : "/"}
            aria-label="Volver al panel interno"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-line-strong bg-surface px-3.5 text-sm font-medium hover:bg-surface-2 max-sm:w-9 max-sm:justify-center max-sm:px-0 [&_svg]:size-4"
          >
            <ArrowLeft aria-hidden />
            <span className="max-sm:hidden">Panel interno</span>
          </Link>
        </Tooltip>
      </div>
    </header>
  );
}

function Contenido({ cliente: c }: { cliente: ClienteResumen }) {
  const { hoy, plazoDe } = useDatos();
  const ordenados = useMemo(
    () => [...c.items].sort((a, b) => Number(cerrada(a.fase)) - Number(cerrada(b.fase)) || (a.vencimiento ?? "9999").localeCompare(b.vencimiento ?? "9999")),
    [c.items],
  );
  const abiertos = ordenados.filter((it) => !cerrada(it.fase));
  const cerrados = ordenados.length - abiertos.length;
  const proxima = abiertos.find((it) => it.vencimiento && it.vencimiento >= hoy);
  const enPausa = abiertos.filter((it) => it.fase === "parado").length;
  const pendientesDoc = abiertos.filter((it) => it.fase === "subsanar").length;

  return (
    <div className="space-y-8">
      <p role="note" className="flex items-start gap-2 rounded-md bg-violet-soft px-3 py-2 text-xs text-ink-2">
        <Info className="mt-px size-3.5 shrink-0 text-violet" aria-hidden />
        Vista de demostración del portal, en solo lectura. El selector de cliente simula a quién se muestra; no es un inicio de sesión.
      </p>

      <section className="flex flex-wrap items-center gap-5">
        <Monograma nombre={c.nombre} tamano={64} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink-3">Bienvenido a su portal</p>
          <h1 className="medida text-2xl font-semibold tracking-tight sm:text-3xl">{c.nombre}</h1>
          <p className="mt-1.5 max-w-xl text-sm text-pretty text-ink-2">
            {abiertos.length > 0 ? (
              <>
                Tenemos{" "}
                <strong className="font-semibold">
                  {abiertos.length} {abiertos.length === 1 ? "trabajo en curso" : "trabajos en curso"}
                </strong>{" "}
                para ustedes
                {proxima && (
                  <>
                    {" "}
                    y la próxima fecha prevista es el <strong className="font-semibold">{formato.larga(proxima.vencimiento!)}</strong>
                  </>
                )}
                .{pendientesDoc > 0 && <> {pendientesDoc === 1 ? "Uno necesita" : `${pendientesDoc} necesitan`} documentación de su parte.</>}
              </>
            ) : (
              <>Todos los trabajos están cerrados.</>
            )}
          </p>
        </div>
      </section>

      <dl className="grid grid-cols-3 divide-x divide-line rounded-lg border border-line bg-surface">
        {[
          ["En curso", abiertos.length],
          ["En pausa", enPausa],
          ["Finalizados", cerrados],
        ].map(([t, v]) => (
          <div key={t} className="px-4 py-4 sm:px-6">
            <dt className="text-xs text-ink-3">{t}</dt>
            <dd className="medida mt-1 text-2xl font-semibold">{v}</dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="trabajos-t" className="space-y-3">
        <h2 id="trabajos-t" className="text-base font-semibold">
          Sus trabajos
        </h2>
        {ordenados.length === 0 ? (
          <Card>
            <EmptyState icono={<FileText />} titulo="Sin trabajos" texto="Todavía no hay trabajos registrados para este cliente." />
          </Card>
        ) : (
          <ul className="space-y-3">
            {ordenados.map((it) => (
              <Trabajo key={`${it.lista}-${it.id}`} item={it} avance={avanceDe(it, plazoDe)} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function avanceDe(it: Item, plazoDe: ReturnType<typeof useDatos>["plazoDe"]) {
  if (cerrada(it.fase)) return 100;
  const p = plazoDe(it);
  if (p.medible && p.contratados) return Math.min(95, Math.round((p.consumidos / p.contratados) * 100));
  return FASE_INFO[it.fase].paso * 20;
}

function Trabajo({ item: it, avance }: { item: Item; avance: number }) {
  const { hoy } = useDatos();
  const reducir = useReducedMotion();
  const [abierto, setAbierto] = useState(false);
  const [adjuntos, setAdjuntos] = useState<AdjuntoInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = `trabajo-${it.lista}-${it.id}`;

  const alternar = async () => {
    const abrir = !abierto;
    setAbierto(abrir);
    if (abrir && adjuntos === null) {
      const r = await cargarDetalle(it.lista, it.id);
      if (r.ok) setAdjuntos(r.datos.adjuntos);
      else setError(r.error);
    }
  };

  const fechaFin = cerrada(it.fase) ? it.finalizado : (it.finPrevista ?? it.vencimiento);
  return (
    <li className="rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-start gap-3 p-4 sm:p-5">
        <GlifoFase fase={it.fase} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-balance">{it.titulo}</h3>
          <p className="mt-0.5 text-xs text-ink-3">
            {it.lista === "seguimiento-verificacion" ? "Verificación" : "Preacuerdo"}
            {it.expediente && ` · Expediente ${it.expediente}`}
          </p>
        </div>
        <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium", FASE_INFO[it.fase].fondo, FASE_INFO[it.fase].texto)}>{FASE_CLIENTE[it.fase]}</span>
      </div>
      <div className="grid gap-3 px-4 pb-4 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-6 sm:px-5">
        <Progress valor={avance} etiqueta={`Avance de ${it.titulo}`} tono={cerrada(it.fase) ? "exito" : it.fase === "parado" ? "ambar" : "marca"} />
        <p className="medida text-xs text-ink-3">
          {it.entrada && <>Recibido el {formato.corta(it.entrada)}</>}
          {fechaFin && (
            <>
              {it.entrada && " · "}
              {cerrada(it.fase) ? "Finalizado el " : "Previsto para el "}
              <span className={cn("font-semibold", !cerrada(it.fase) && fechaFin < hoy ? "text-danger" : "text-ink")}>{formato.corta(fechaFin)}</span>
            </>
          )}
        </p>
      </div>
      <div className="border-t border-line">
        <button type="button" onClick={alternar} aria-expanded={abierto} aria-controls={id} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-xs font-medium text-ink-2 hover:text-ink sm:px-5">
          <Paperclip className="size-3.5" aria-hidden />
          Documentos
          <ChevronDown className={cn("ml-auto size-4 transition-transform duration-200", abierto && "rotate-180")} aria-hidden />
        </button>
        <AnimatePresence initial={false}>
          {abierto && (
            <motion.div
              id={id}
              initial={reducir ? { opacity: 0 } : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={reducir ? { opacity: 0 } : { height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="overflow-hidden"
            >
              <div className="px-4 pb-4 sm:px-5">
                {error ? (
                  <p role="alert" className="text-sm text-danger">{error}</p>
                ) : adjuntos === null ? (
                  <p className="text-sm text-ink-3">Cargando…</p>
                ) : adjuntos.length === 0 ? (
                  <p className="text-sm text-ink-3">No hay documentos compartidos en este trabajo.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {adjuntos.map((a) => (
                      <li key={a.id}>
                        <a href={`/adjuntos/${a.id}`} className="flex items-center gap-3 rounded-md border border-line px-3 py-2 text-sm hover:bg-surface-2">
                          <FileText className="size-4 shrink-0 text-ink-3" aria-hidden />
                          <span className="min-w-0 flex-1 truncate font-medium">{a.nombre}</span>
                          <span className="medida shrink-0 text-xs text-ink-3">{formato.corta(a.creado.slice(0, 10))}</span>
                          <Download className="size-4 shrink-0 text-ink-3" aria-hidden />
                          <span className="sr-only">Descargar</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </li>
  );
}
