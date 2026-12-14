"use client";

import { Check, ChevronDown, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { Campo } from "@/lib/listas";
import type { PersonaRef, ValorFormulario } from "@/lib/tipos";
import { Input, Select, Switch, Textarea } from "../ui/base";
import { DatePicker } from "../ui/DatePicker";
import { Avatar } from "../ui/display";
import { Popover } from "../ui/overlays";

const VACIO = "__vacio__";

/** Campos que ocupan las dos columnas del formulario */
export const campoAncho = (c: Campo) =>
  c.tipo === "textoLargo" || c.tipo === "personas" || c.tipo === "etiquetas" || c.clave === "codigo" || c.clave === "numeroExpediente";

export interface ClienteOpcion {
  nombre: string;
  activo: boolean;
}

export function CampoFormulario({ campo, valor, personas, clientes, onCambio, error, deshabilitado = false }: {
  campo: Campo;
  valor: ValorFormulario;
  personas: PersonaRef[];
  clientes: ClienteOpcion[];
  onCambio: (valor: ValorFormulario) => void;
  error?: string;
  /** El rol del usuario no permite editarlo */
  deshabilitado?: boolean;
}) {
  const id = `campo-${campo.clave}`;
  const idAyuda = campo.ayuda ? `${id}-ayuda` : undefined;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", campoAncho(campo) && "sm:col-span-2")}>
      <label htmlFor={id} className="text-xs font-medium text-ink-2">
        {campo.etiqueta}
        {campo.obligatorio && !deshabilitado && <span className="text-danger" aria-hidden> *</span>}
      </label>
      <fieldset disabled={deshabilitado} className="contents" aria-describedby={idAyuda}>
        <Entrada id={id} campo={campo} valor={valor} personas={personas} clientes={clientes} onCambio={onCambio} invalido={!!error} />
      </fieldset>
      {error ? (
        <p role="alert" className="text-xs text-danger">{error}</p>
      ) : (
        campo.ayuda && !deshabilitado && <p id={idAyuda} className="text-2xs text-ink-3">{campo.ayuda}</p>
      )}
    </div>
  );
}

function Entrada({ id, campo, valor, personas, clientes, onCambio, invalido }: {
  id: string;
  campo: Campo;
  valor: ValorFormulario;
  personas: PersonaRef[];
  clientes: ClienteOpcion[];
  onCambio: (valor: ValorFormulario) => void;
  invalido: boolean;
}) {
  switch (campo.tipo) {
    case "texto":
      return (
        <Input
          id={id}
          name={campo.clave}
          maxLength={255}
          autoComplete="off"
          aria-invalid={invalido || undefined}
          aria-required={campo.obligatorio}
          value={(valor as string) ?? ""}
          onChange={(e) => onCambio(e.target.value)}
        />
      );
    case "textoLargo":
      return <Textarea id={id} name={campo.clave} rows={4} value={(valor as string) ?? ""} onChange={(e) => onCambio(e.target.value)} />;
    case "numero":
      return (
        <Input
          id={id}
          name={campo.clave}
          type="number"
          step={campo.entero ? 1 : "any"}
          min={0}
          max={campo.formato === "porcentaje" ? 100 : undefined}
          inputMode={campo.entero ? "numeric" : "decimal"}
          className="tabular"
          value={valor === null || valor === undefined ? "" : String(valor)}
          onChange={(e) => onCambio(e.target.value)}
        />
      );
    case "fecha":
      return <DatePicker id={id} vaciable valor={(valor as string) || null} onCambio={(f) => onCambio(f)} />;
    case "sino":
      return (
        <span className="flex h-9 items-center gap-2.5 text-sm">
          <Switch id={id} activo={valor === true} onCambio={onCambio} etiqueta={campo.etiqueta} />
          {valor === true ? "Sí" : "No"}
        </span>
      );
    case "opcion":
      return (
        <Select
          id={id}
          valor={(valor as string) || VACIO}
          onCambio={(v) => onCambio(v === VACIO ? null : v)}
          opciones={[{ valor: VACIO, etiqueta: "(en blanco)" }, ...(campo.opciones ?? []).map((o) => ({ valor: o, etiqueta: o }))]}
        />
      );
    case "cliente": {
      // Activos más el actual, aunque se haya dado de baja
      const lista = clientes.filter((c) => c.activo || c.nombre === valor);
      return (
        <Select
          id={id}
          valor={(valor as string) || VACIO}
          onCambio={(v) => onCambio(v === VACIO ? null : v)}
          opciones={[{ valor: VACIO, etiqueta: "(sin cliente)" }, ...lista.map((c) => ({ valor: c.nombre, etiqueta: c.nombre }))]}
        />
      );
    }
    case "etiquetas": {
      const elegidas = (valor as string[] | null) ?? [];
      return (
        <div id={id} role="group" aria-label={campo.etiqueta} className="flex flex-wrap gap-1.5">
          {(campo.opciones ?? []).map((o) => {
            const activa = elegidas.includes(o);
            return (
              <button
                key={o}
                type="button"
                aria-pressed={activa}
                onClick={() => onCambio(activa ? elegidas.filter((x) => x !== o) : [...elegidas, o])}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors disabled:opacity-60",
                  activa ? "border-brand bg-brand-soft text-brand-ink" : "border-line-strong bg-surface text-ink-2 hover:border-ink-3/50",
                )}
              >
                {activa && <Check className="size-3.5" aria-hidden />}
                {o}
              </button>
            );
          })}
        </div>
      );
    }
    case "vinculo":
      return null;
    case "persona":
      return (
        <Select
          id={id}
          valor={valor ? String(valor) : VACIO}
          onCambio={(v) => onCambio(v === VACIO ? null : Number(v))}
          opciones={[{ valor: VACIO, etiqueta: "Sin asignar" }, ...personas.map((p) => ({ valor: String(p.id), etiqueta: p.nombre }))]}
        />
      );
    case "personas":
      return <SelectorPersonas id={id} seleccion={(valor as number[] | null) ?? []} personas={personas} onCambio={onCambio} etiqueta={campo.etiqueta} />;
  }
}

function SelectorPersonas({ id, seleccion, personas, onCambio, etiqueta }: { id: string; seleccion: number[]; personas: PersonaRef[]; onCambio: (v: number[]) => void; etiqueta: string }) {
  const [q, setQ] = useState("");
  const elegidas = seleccion.map((pid) => personas.find((p) => p.id === pid)).filter((p): p is PersonaRef => !!p);
  const filtradas = personas.filter((p) => p.nombre.toLowerCase().includes(q.trim().toLowerCase()));
  const alternar = (pid: number) => onCambio(seleccion.includes(pid) ? seleccion.filter((x) => x !== pid) : [...seleccion, pid]);
  return (
    <div className="space-y-2">
      {elegidas.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${etiqueta} seleccionadas`}>
          {elegidas.map((p) => (
            <li key={p.id} className="flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface-2 pr-1 pl-0.5 text-sm">
              <Avatar nombre={p.nombre} tamano={22} />
              {p.nombre}
              <button type="button" onClick={() => alternar(p.id)} aria-label={`Quitar a ${p.nombre}`} className="rounded-full p-0.5 text-ink-3 hover:bg-ink/5 hover:text-ink">
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Popover
        align="start"
        className="w-[min(20rem,calc(100vw-2rem))] p-2"
        disparador={
          <button
            id={id}
            type="button"
            className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-line-strong bg-surface px-3 text-left text-sm text-ink-3 transition-[border-color,box-shadow] outline-none focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-brand/15"
          >
            {personas.length === 0 ? "No hay personas dadas de alta" : "Añadir o quitar personas"}
            <ChevronDown className="size-4" aria-hidden />
          </button>
        }
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar persona…"
          aria-label="Buscar persona"
          autoComplete="off"
          className="mb-1 h-8 w-full rounded-md border border-line-strong bg-surface px-2.5 text-sm outline-none focus:border-brand"
        />
        <ul className="max-h-64 overflow-y-auto" role="listbox" aria-multiselectable aria-label={etiqueta}>
          {filtradas.map((p) => {
            const marcada = seleccion.includes(p.id);
            return (
              <li key={p.id} role="option" aria-selected={marcada}>
                <button type="button" onClick={() => alternar(p.id)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-brand-soft">
                  <Avatar nombre={p.nombre} tamano={22} />
                  <span className="flex-1 truncate">{p.nombre}</span>
                  {marcada && <Check className="size-4 text-brand" aria-hidden />}
                </button>
              </li>
            );
          })}
          {filtradas.length === 0 && <li className="px-2 py-3 text-center text-xs text-ink-3">Nadie coincide.</li>}
        </ul>
      </Popover>
    </div>
  );
}
