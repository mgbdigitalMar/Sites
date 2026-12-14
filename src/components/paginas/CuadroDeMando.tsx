"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { faseDe, FASE_INFO } from "@/lib/dominio";
import { Pagina } from "../shell/Pagina";
import { Card, CardHeader, GlifoFase } from "../ui/display";
import { Tabs } from "../ui/feedback";

export interface DatosCuadro {
  totales: { expedientes: number; abiertos: number; preacuerdos: number; facturado: number; pendiente: number; sinFactura: number };
  estadosExpediente: { etiqueta: string; n: number }[];
  estadosPreacuerdo: { etiqueta: string; n: number }[];
  clientes: { nombre: string; facturado: number; pendiente: number }[];
  equipos: { nombre: string; facturado: number; pendiente: number; previstas: number; realizadas: number }[];
  tiempos: { etiqueta: string; dias: number | null; n: number }[];
  horas: { previstas: number; realizadas: number };
}

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const horas = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

/** Serie 1 = marca, serie 2 = naranja (validado: CVD ΔE ≥ 29 en claro y oscuro). El naranja no llega a 3:1 en claro: siempre va con su cifra al lado. */
const SERIE_1 = "bg-[#2251ff] dark:bg-[#7a96ff]";
const SERIE_2 = "bg-[#f47230] dark:bg-[#e76624]";

export function CuadroDeMando({ datos }: { datos: DatosCuadro }) {
  const [vista, setVista] = useState<"expedientes" | "preacuerdos">("expedientes");
  const t = datos.totales;
  const desviacion = datos.horas.previstas ? Math.round((datos.horas.realizadas / datos.horas.previstas) * 100) : null;
  return (
    <Pagina titulo="Cuadro de mando" descripcion="Estado del trabajo, facturación, tiempos y horas de todos los expedientes." ancho="max-w-6xl">
      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-4">
          <Cifra titulo="Expedientes abiertos" valor={String(t.abiertos)} detalle={`de ${t.expedientes} expedientes · ${t.preacuerdos} preacuerdos`} />
          <Cifra titulo="Importe facturado" valor={euros.format(t.facturado)} detalle="Con nº de factura, neto de descuento" />
          <Cifra titulo="Pendiente de facturar" valor={euros.format(t.pendiente)} detalle={`${t.sinFactura} con dictamen enviado y sin factura`} />
          <Cifra
            titulo="Horas realizadas / previstas"
            valor={desviacion === null ? "—" : `${desviacion} %`}
            detalle={`${horas.format(datos.horas.realizadas)} h de ${horas.format(datos.horas.previstas)} h`}
          />
        </dl>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader
              titulo={vista === "expedientes" ? "Expedientes por estado" : "Preacuerdos por estado"}
              accion={
                <Tabs
                  etiqueta="Lista"
                  compacto
                  valor={vista}
                  onCambio={setVista}
                  pestanas={[
                    { valor: "expedientes", etiqueta: "Expedientes" },
                    { valor: "preacuerdos", etiqueta: "Preacuerdos" },
                  ]}
                />
              }
            />
            <BarrasEstado filas={vista === "expedientes" ? datos.estadosExpediente : datos.estadosPreacuerdo} lista={vista} />
          </Card>

          <Card>
            <CardHeader titulo="Tiempo medio entre fases" descripcion="Días naturales, solo con las fechas registradas" />
            <ul className="divide-y divide-line border-t border-line">
              {datos.tiempos.map((x) => (
                <li key={x.etiqueta} className="flex items-baseline justify-between gap-4 px-5 py-4">
                  <span className="text-sm">{x.etiqueta}</span>
                  <span className="text-right">
                    <span className="medida tabular text-2xl font-semibold">{x.dias === null ? "—" : horas.format(x.dias)}</span>
                    <span className="ml-1 text-sm text-ink-3">{x.dias === null ? "" : "días"}</span>
                    <span className="block text-2xs text-ink-3">{x.n} {x.n === 1 ? "expediente" : "expedientes"}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <Card>
          <CardHeader titulo="Importe por cliente" descripcion="Facturado y pendiente de facturar (neto de descuento)" accion={<Leyenda a="Facturado" b="Pendiente" />} />
          <BarrasDobles filas={datos.clientes.map((c) => ({ nombre: c.nombre, a: c.facturado, b: c.pendiente }))} formato={(v) => euros.format(v)} apiladas />
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader titulo="Importe por equipo" accion={<Leyenda a="Facturado" b="Pendiente" />} />
            <BarrasDobles filas={datos.equipos.map((e) => ({ nombre: e.nombre, a: e.facturado, b: e.pendiente }))} formato={(v) => euros.format(v)} apiladas />
          </Card>
          <Card>
            <CardHeader titulo="Horas previstas y realizadas por equipo" accion={<Leyenda a="Previstas" b="Realizadas" />} />
            <BarrasDobles filas={datos.equipos.map((e) => ({ nombre: e.nombre, a: e.previstas, b: e.realizadas }))} formato={(v) => `${horas.format(v)} h`} />
          </Card>
        </div>
      </div>
    </Pagina>
  );
}

function Cifra({ titulo, valor, detalle }: { titulo: string; valor: string; detalle: string }) {
  return (
    <div className="bg-surface px-5 py-4">
      <dt className="text-xs text-ink-3">{titulo}</dt>
      <dd className="medida tabular mt-1 text-2xl font-semibold">{valor}</dd>
      <dd className="mt-0.5 text-2xs text-ink-3">{detalle}</dd>
    </div>
  );
}

function Leyenda({ a, b }: { a: string; b: string }) {
  return (
    <span className="flex items-center gap-3 text-xs text-ink-2">
      <span className="flex items-center gap-1.5"><span className={cn("size-2.5 rounded-sm", SERIE_1)} aria-hidden />{a}</span>
      <span className="flex items-center gap-1.5"><span className={cn("size-2.5 rounded-sm", SERIE_2)} aria-hidden />{b}</span>
    </span>
  );
}

/** Un solo valor por estado: barras de un color, con la cifra escrita al lado */
function BarrasEstado({ filas, lista }: { filas: { etiqueta: string; n: number }[]; lista: "expedientes" | "preacuerdos" }) {
  const max = Math.max(1, ...filas.map((f) => f.n));
  return (
    <ul className="space-y-2.5 border-t border-line px-5 py-4" aria-label="Recuento por estado">
      {filas.map((f) => {
        const fase = faseDe(lista, f.etiqueta);
        return (
          <li key={f.etiqueta} className="group grid grid-cols-[minmax(8rem,11rem)_1fr_2.5rem] items-center gap-3 text-sm" title={`${f.etiqueta}: ${f.n}`}>
            <span className="flex min-w-0 items-center gap-2">
              <GlifoFase fase={fase} />
              <span className="truncate">{f.etiqueta}</span>
            </span>
            <span className="h-3 rounded-r-[4px] bg-sunken">
              <span
                className={cn("block h-full rounded-r-[4px] transition-opacity group-hover:opacity-80", f.n ? SERIE_1 : "")}
                style={{ width: `${(f.n / max) * 100}%` }}
                aria-hidden
              />
            </span>
            <span className={cn("tabular text-right font-semibold", !f.n && "text-ink-3", FASE_INFO[fase] && "")}>{f.n}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Dos medidas por fila: apiladas (partes de un total) o una debajo de otra (comparación) */
function BarrasDobles({ filas, formato, apiladas = false }: { filas: { nombre: string; a: number; b: number }[]; formato: (v: number) => string; apiladas?: boolean }) {
  if (!filas.length) return <p className="border-t border-line px-5 py-8 text-center text-sm text-ink-3">Sin datos todavía.</p>;
  const max = Math.max(1, ...filas.map((f) => (apiladas ? f.a + f.b : Math.max(f.a, f.b))));
  return (
    <ul className="space-y-3 border-t border-line px-5 py-4">
      {filas.map((f) => (
        <li key={f.nombre} className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-[minmax(8rem,12rem)_1fr] sm:items-center sm:gap-3" title={`${f.nombre}: ${formato(f.a)} · ${formato(f.b)}`}>
          <span className="truncate font-medium">{f.nombre}</span>
          {apiladas ? (
            <span className="flex items-center gap-3">
              <span className="flex h-3 flex-1 gap-[2px]">
                {f.a > 0 && <span className={cn("h-full", f.b > 0 ? "rounded-l-[4px]" : "rounded-[4px]", SERIE_1)} style={{ width: `${(f.a / max) * 100}%` }} />}
                {f.b > 0 && <span className={cn("h-full", f.a > 0 ? "rounded-r-[4px]" : "rounded-[4px]", SERIE_2)} style={{ width: `${(f.b / max) * 100}%` }} />}
              </span>
              <span className="tabular w-44 shrink-0 text-right text-xs text-ink-2">
                {formato(f.a)} · <span className="text-ink-3">{formato(f.b)}</span>
              </span>
            </span>
          ) : (
            <span className="space-y-1">
              {[
                [f.a, SERIE_1],
                [f.b, SERIE_2],
              ].map(([v, clase], i) => (
                <span key={i} className="flex items-center gap-3">
                  <span className="h-2.5 flex-1">
                    <span className={cn("block h-full rounded-r-[4px]", clase as string)} style={{ width: `${((v as number) / max) * 100}%` }} />
                  </span>
                  <span className="tabular w-20 shrink-0 text-right text-xs text-ink-2">{formato(v as number)}</span>
                </span>
              ))}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
