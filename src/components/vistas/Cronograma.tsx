"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { cerrada, type Item } from "@/lib/dominio";
import { diaSemana, diferenciaDias, formato, inicioMes, inicioSemana, mayuscula, rangoDias, sumarDias, type FechaISO } from "@/lib/fechas";
import type { Plazo } from "@/lib/plazos";
import { useDatos } from "../estado/Datos";
import { ui$ } from "../estado/preferencias";
import { Monograma } from "../ui/display";
import { Tabs } from "../ui/feedback";

type Escala = "semanas" | "meses";
const PX: Record<Escala, number> = { semanas: 24, meses: 8 };
const FILA = 44;

function colorBarra(it: Item, p: Plazo) {
  if (cerrada(it.fase)) return "bg-line-strong";
  if (p.estado === "vencido") return "bg-danger";
  if (p.estado === "ajustado" || p.estado === "pausado") return "bg-amber-fill";
  return "bg-brand";
}

interface Barra {
  item: Item;
  plazo: Plazo;
  desde: FechaISO;
  hasta: FechaISO;
}

/** Cronograma: una barra por elemento desde su inicio (o entrada) hasta el fin previsto o el vencimiento, agrupadas por cliente */
export function Cronograma({ items }: { items: Item[] }) {
  const { hoy, plazoDe } = useDatos();
  const [escala, setEscala] = useState<Escala>("semanas");
  const lienzo = useRef<HTMLDivElement>(null);
  const px = PX[escala];

  const { desde, dias, grupos, sinFechas } = useMemo(() => {
    const barras: Barra[] = [];
    let sinFechas = 0;
    for (const it of items) {
      const plazo = plazoDe(it);
      const inicio = it.inicio ?? it.entrada;
      const fin = (cerrada(it.fase) ? it.finalizado : null) ?? plazo.finPrevista ?? it.vencimiento;
      if (!inicio || !fin) {
        sinFechas++;
        continue;
      }
      barras.push({ item: it, plazo, desde: inicio, hasta: fin < inicio ? inicio : fin });
    }
    const min = barras.reduce((m, b) => (b.desde < m ? b.desde : m), hoy);
    const max = barras.reduce((m, b) => {
      const mayor = b.item.vencimiento && b.item.vencimiento > b.hasta ? b.item.vencimiento : b.hasta;
      return mayor > m ? mayor : m;
    }, hoy);
    const desde = inicioSemana(sumarDias(min, -3));
    const hasta = sumarDias(max, 10);
    const porCliente = new Map<string, { nombre: string; barras: Barra[] }>();
    [...barras]
      .sort((a, b) => a.desde.localeCompare(b.desde))
      .forEach((b) => {
        const clave = b.item.clienteClave ?? "";
        const g = porCliente.get(clave) ?? { nombre: b.item.cliente ?? "Sin cliente", barras: [] };
        g.barras.push(b);
        porCliente.set(clave, g);
      });
    const grupos = [...porCliente.entries()].sort((a, b) => (a[0] === "" ? 1 : b[0] === "" ? -1 : a[1].nombre.localeCompare(b[1].nombre, "es")));
    return { desde, dias: Math.min(diferenciaDias(desde, hasta) + 1, 1500), grupos, sinFechas };
  }, [items, plazoDe, hoy]);

  const x = (iso: string) => diferenciaDias(desde, iso) * px;
  const ancho = dias * px;
  const marcas = useMemo(() => {
    const todos = rangoDias(desde, sumarDias(desde, dias - 1));
    return escala === "semanas" ? todos.filter((d) => diaSemana(d) === 1) : todos.filter((d) => d === inicioMes(d));
  }, [desde, dias, escala]);

  // Al abrir o cambiar de escala, centra el día de hoy
  useEffect(() => {
    const el = lienzo.current;
    if (el) el.scrollLeft = Math.max(0, diferenciaDias(desde, hoy) * px - el.clientWidth / 2 + 120);
  }, [escala, desde, hoy, px]);

  return (
    <div className="rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <p className="text-xs text-ink-3">
          Barra: del inicio al fin previsto (o al vencimiento). Muesca: fecha de vencimiento. Rayado: pausa en curso.
          {sinFechas > 0 && ` ${sinFechas} ${sinFechas === 1 ? "elemento no tiene" : "elementos no tienen"} fechas suficientes y no se muestra${sinFechas === 1 ? "" : "n"}.`}
        </p>
        <Tabs
          compacto
          etiqueta="Escala del cronograma"
          valor={escala}
          onCambio={setEscala}
          pestanas={[
            { valor: "semanas", etiqueta: "Semanas" },
            { valor: "meses", etiqueta: "Meses" },
          ]}
        />
      </div>
      {grupos.length === 0 ? (
        <p className="px-4 py-12 text-center text-sm text-ink-3">Ningún elemento tiene fecha de inicio (o de entrada) y de fin o vencimiento.</p>
      ) : (
        <div ref={lienzo} className="relative overflow-x-auto overscroll-x-contain">
          <div className="relative" style={{ width: `calc(var(--nombres) + ${ancho}px)`, ["--nombres" as string]: "clamp(9rem, 32vw, 17rem)" }}>
            <div className="sticky top-0 z-[2] flex h-9 border-b border-line bg-surface">
              <div className="sticky left-0 z-[3] w-(--nombres) shrink-0 border-r border-line bg-surface" />
              <div className="relative flex-1">
                {marcas.map((d) => (
                  <span key={d} className="medida absolute top-0 flex h-full items-center border-l border-line pl-1.5 text-[11px] whitespace-nowrap text-ink-3" style={{ left: x(d) }}>
                    {escala === "semanas" ? formato.corta(d) : mayuscula(formato.mes(d))}
                  </span>
                ))}
                <span className="absolute top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2 rounded-sm bg-brand px-1.5 py-px text-[10px] font-semibold text-on-brand" style={{ left: x(hoy) + px / 2 }}>
                  Hoy
                </span>
              </div>
            </div>

            {grupos.map(([clave, g]) => (
              <section key={clave || "sin-cliente"} aria-label={g.nombre}>
                <div className="flex h-8 border-b border-line bg-surface-2">
                  <div className="sticky left-0 z-[1] flex w-(--nombres) shrink-0 items-center gap-2 border-r border-line bg-surface-2 px-3">
                    {clave && <Monograma nombre={g.nombre} tamano={18} />}
                    <span className={cn("truncate text-xs font-semibold", !clave && "text-ink-3")}>{g.nombre}</span>
                  </div>
                  <div className="flex-1" />
                </div>
                {g.barras.map(({ item: it, plazo: p, desde: ini, hasta: fin }) => {
                  const izquierda = x(ini);
                  const anchoBarra = Math.max(px, x(fin) - izquierda + px);
                  const avance = p.medible && p.contratados ? Math.min(100, (p.consumidos / p.contratados) * 100) : 0;
                  return (
                    <div key={`${it.lista}-${it.id}`} className="group flex border-b border-line last:border-b-0" style={{ height: FILA }}>
                      <button
                        type="button"
                        onClick={() => ui$.abrir(it.lista, it.id)}
                        className="sticky left-0 z-[1] flex w-(--nombres) shrink-0 flex-col justify-center border-r border-line bg-surface px-3 text-left group-hover:bg-surface-2"
                      >
                        <span className="truncate text-xs font-medium">{it.titulo}</span>
                        <span className="truncate text-[11px] text-ink-3">
                          {it.codigo}
                          {it.progreso && ` · ${it.progreso}`}
                        </span>
                      </button>
                      <div className="relative flex-1 group-hover:bg-surface-2/60">
                        <button
                          type="button"
                          tabIndex={-1}
                          aria-hidden
                          onClick={() => ui$.abrir(it.lista, it.id)}
                          className={cn("absolute top-1/2 h-5 -translate-y-1/2 overflow-hidden rounded-[5px] transition-[filter] hover:brightness-110", colorBarra(it, p))}
                          style={{ left: izquierda, width: anchoBarra }}
                          title={`${formato.completa(ini)} → ${formato.completa(fin)}`}
                        >
                          {it.fase === "parado" && it.fechaPausa && (
                            <span
                              className="absolute inset-y-0 bg-[repeating-linear-gradient(135deg,transparent_0_3px,rgb(0_0_0/0.22)_3px_6px)]"
                              style={{ left: Math.max(0, x(it.fechaPausa) - izquierda), width: Math.max(px, x(hoy) - x(it.fechaPausa) + px) }}
                            />
                          )}
                          {!cerrada(it.fase) && avance > 0 && <span className="absolute inset-y-0 left-0 bg-white/25" style={{ width: `${avance}%` }} />}
                        </button>
                        {it.vencimiento && (
                          <span
                            aria-hidden
                            className={cn("absolute top-1 bottom-1 w-0.5 rounded-full", p.superaVencimiento && !cerrada(it.fase) ? "bg-danger" : "bg-ink-2")}
                            style={{ left: x(it.vencimiento) + px - 1 }}
                            title={`Vence ${formato.completa(it.vencimiento)}`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </section>
            ))}

            <div aria-hidden className="pointer-events-none absolute top-9 bottom-0 w-px bg-brand" style={{ left: `calc(var(--nombres) + ${x(hoy) + px / 2}px)` }} />
          </div>
        </div>
      )}
    </div>
  );
}
