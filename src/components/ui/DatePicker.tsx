"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { formato, inicioMes, inicioSemana, mismoMes, rangoDias, sumarDias, sumarMeses, type FechaISO } from "@/lib/fechas";
import { esLaborable } from "@/lib/plazos";
import { useDatos } from "../estado/Datos";
import { IconButton } from "./base";
import { Popover } from "./overlays";

const DIAS = ["L", "M", "X", "J", "V", "S", "D"];

/** Rejilla de un mes (6 semanas, de lunes a domingo) */
export function diasDeRejilla(mes: FechaISO): FechaISO[] {
  const desde = inicioSemana(inicioMes(mes));
  return rangoDias(desde, sumarDias(desde, 41));
}

export function MiniCalendario({ valor, onElegir, festivos }: { valor: FechaISO | null; onElegir: (f: FechaISO) => void; festivos: ReadonlySet<FechaISO> }) {
  const { hoy } = useDatos();
  const [mes, setMes] = useState(inicioMes(valor ?? hoy));
  const [foco, setFoco] = useState<FechaISO>(valor ?? hoy);

  const alTeclado = (e: React.KeyboardEvent) => {
    const saltos: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in saltos) {
      e.preventDefault();
      const nuevo = sumarDias(foco, saltos[e.key]);
      setFoco(nuevo);
      if (!mismoMes(nuevo, mes)) setMes(inicioMes(nuevo));
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-dia="${nuevo}"]`)?.focus());
    }
  };

  return (
    <div className="w-[17.5rem] p-3">
      <div className="mb-2 flex items-center justify-between">
        <IconButton etiqueta="Mes anterior" tamano="sm" onClick={() => setMes(sumarMeses(mes, -1))}>
          <ChevronLeft />
        </IconButton>
        <p className="text-sm font-semibold first-letter:uppercase" aria-live="polite">{formato.mes(mes)}</p>
        <IconButton etiqueta="Mes siguiente" tamano="sm" onClick={() => setMes(sumarMeses(mes, 1))}>
          <ChevronRight />
        </IconButton>
      </div>
      <div role="grid" aria-label={formato.mes(mes)} className="grid grid-cols-7 gap-0.5 text-center" onKeyDown={alTeclado}>
        {DIAS.map((d) => (
          <span key={d} role="columnheader" className="py-1 text-2xs font-medium text-ink-3">{d}</span>
        ))}
        {diasDeRejilla(mes).map((d) => {
          const seleccionado = d === valor;
          const laborable = esLaborable(d, festivos);
          return (
            <button
              key={d}
              type="button"
              role="gridcell"
              data-dia={d}
              tabIndex={d === foco ? 0 : -1}
              aria-selected={seleccionado}
              aria-current={d === hoy ? "date" : undefined}
              aria-label={`${formato.larga(d)}${laborable ? "" : ", no laborable"}`}
              onClick={() => onElegir(d)}
              className={cn(
                "tabular relative h-8 rounded-md text-xs transition-colors duration-100",
                !mismoMes(d, mes) && "text-ink-3/50",
                mismoMes(d, mes) && !laborable && "text-ink-3",
                mismoMes(d, mes) && laborable && "text-ink",
                seleccionado ? "bg-brand font-semibold text-on-brand" : "hover:bg-brand-soft",
                d === hoy && !seleccionado && "font-semibold text-brand",
              )}
            >
              {Number(d.slice(8))}
              {festivos.has(d) && <span className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-amber-fill" aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Selector de fecha. Con `vaciable`, el valor puede quedar en blanco (como en las listas). */
export function DatePicker({ id, valor, onCambio, invalido, vaciable = false }: { id?: string; valor: FechaISO | null; onCambio: (f: FechaISO | null) => void; invalido?: boolean; vaciable?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const { festivosSet } = useDatos();
  return (
    <Popover
      abierto={abierto}
      onCambio={setAbierto}
      align="start"
      disparador={
        <button
          id={id}
          type="button"
          aria-invalid={invalido || undefined}
          className="flex h-9 w-full items-center gap-2 rounded-md border border-line-strong bg-surface px-3 text-left text-sm text-ink transition-[border-color,box-shadow] outline-none focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-brand/15 aria-invalid:border-danger"
        >
          <CalendarDays className="size-4 text-ink-3" aria-hidden />
          <span className={valor ? "tabular" : "text-ink-3"}>{valor ? formato.completa(valor) : "Sin fecha"}</span>
        </button>
      }
    >
      <MiniCalendario
        valor={valor}
        festivos={festivosSet}
        onElegir={(f) => {
          onCambio(f);
          setAbierto(false);
        }}
      />
      {vaciable && valor && (
        <div className="border-t border-line px-3 py-2">
          <button type="button" className="text-xs font-medium text-ink-3 hover:text-danger" onClick={() => { onCambio(null); setAbierto(false); }}>
            Quitar fecha
          </button>
        </div>
      )}
    </Popover>
  );
}
