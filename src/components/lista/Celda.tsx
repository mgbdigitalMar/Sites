"use client";

import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { formato, numero } from "@/lib/fechas";
import type { Campo, ListaSlug } from "@/lib/listas";
import type { PersonaRef, Valor } from "@/lib/tipos";
import { Avatar, EtiquetaOpcion, GrupoAvatares, PrioridadIndicador, ProgresoChip } from "../ui/display";
import { nivelPrioridad } from "@/lib/dominio";
import { ui$ } from "../estado/preferencias";

const moneda = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

/** Número con el formato del campo (importe en euros, porcentaje…) */
export function formatoNumero(campo: Campo, n: number) {
  if (campo.formato === "moneda") return moneda.format(n);
  if (campo.formato === "porcentaje") return `${numero.format(n)} %`;
  return numero.format(n);
}

/** Contenido de una celda según el tipo de campo, con los formatos de la lista original */
export function Celda({ lista, campo, valor, hoy, diasSubsanar }: { lista: ListaSlug; campo: Campo; valor: Valor; hoy: string; diasSubsanar?: number | null }) {
  if (campo.formato === "venceHoy") {
    // Formato de la vista original: resaltado si la fecha es hoy
    const esHoy = valor === hoy;
    return (
      <span
        className={cn(
          "tabular inline-flex h-6 min-w-[6.5rem] items-center justify-center rounded-md px-2 text-xs",
          esHoy ? "bg-[#ff7f50] font-semibold text-white dark:text-black" : "bg-sunken text-ink-2",
        )}
        title={esHoy ? "Vence hoy" : undefined}
      >
        {formato.numerica(valor as string | null)}
        {esHoy && <span className="sr-only"> (vence hoy)</span>}
      </span>
    );
  }

  if (valor === null || valor === undefined || valor === "" || (Array.isArray(valor) && valor.length === 0)) return <span className="text-ink-3" aria-label="Vacío">—</span>;

  switch (campo.tipo) {
    case "fecha":
      return <span className="tabular whitespace-nowrap text-ink-2">{formato.numerica(valor as string)}</span>;
    case "numero":
      return <span className="tabular whitespace-nowrap">{formatoNumero(campo, valor as number)}</span>;
    case "sino":
      return (
        <span className={cn("inline-flex h-5 items-center rounded-sm px-1.5 text-2xs font-medium", valor ? "bg-success-soft text-success" : "bg-sunken text-ink-3")}>
          {valor ? "Sí" : "No"}
        </span>
      );
    case "opcion":
      if (campo.clave === "progreso") return <ProgresoChip lista={lista} progreso={valor as string} diasSubsanar={diasSubsanar} />;
      if (campo.clave === "prioridad") return <PrioridadIndicador prioridad={valor as string} nivel={nivelPrioridad(valor as string)} conTexto />;
      return <EtiquetaOpcion valor={valor as string} indice={campo.opciones?.indexOf(valor as string) ?? -1} />;
    case "cliente":
      return <span className="block truncate font-medium" title={String(valor)}>{String(valor)}</span>;
    case "etiquetas":
      return (
        <span className="flex flex-wrap gap-1">
          {(valor as string[]).map((e) => (
            <span key={e} className={cn("inline-flex h-5 items-center rounded-sm px-1.5 text-2xs font-semibold whitespace-nowrap", /incidencia/i.test(e) ? "bg-danger-soft text-danger" : "bg-violet-soft text-violet")}>
              {e}
            </span>
          ))}
        </span>
      );
    case "vinculo": {
      const v = valor as PersonaRef;
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (campo.destino) ui$.abrir(campo.destino, v.id);
          }}
          className="inline-flex max-w-full items-center gap-1 rounded-sm text-xs font-medium text-brand hover:underline"
          title={`Abrir ${v.nombre}`}
        >
          <span className="truncate">{v.nombre}</span>
          <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
        </button>
      );
    }
    case "persona":
      return <Avatar nombre={(valor as PersonaRef).nombre} conNombre tamano={22} />;
    case "personas": {
      const personas = valor as PersonaRef[];
      if (personas.length === 1) return <Avatar nombre={personas[0].nombre} conNombre tamano={22} />;
      return (
        <span className="flex min-w-0 items-center gap-2" title={personas.map((p) => p.nombre).join(", ")}>
          <GrupoAvatares personas={personas} tamano={22} />
          <span className="truncate text-xs text-ink-3">{personas.map((p) => p.nombre.split(" ")[0]).join(", ")}</span>
        </span>
      );
    }
    case "textoLargo":
      return (
        <span className="line-clamp-2 whitespace-pre-line text-ink-2" title={valor as string}>
          {valor as string}
        </span>
      );
    default:
      return <span className="block truncate" title={String(valor)}>{String(valor)}</span>;
  }
}

/** Texto plano de un valor (para ordenar, agrupar y buscar) */
export function textoValor(campo: Campo, valor: Valor): string {
  if (valor === null || valor === undefined) return "";
  if (campo.tipo === "personas") return (valor as PersonaRef[]).map((p) => p.nombre).join("; ");
  if (campo.tipo === "persona" || campo.tipo === "vinculo") return (valor as PersonaRef).nombre;
  if (campo.tipo === "etiquetas") return (valor as string[]).join("; ");
  if (campo.tipo === "sino") return valor ? "Sí" : "No";
  return String(valor);
}

/** Orden como en SharePoint: los vacíos primero */
export function compararValores(campo: Campo, a: Valor, b: Valor): number {
  const vacioA = a === null || a === undefined || a === "" || (Array.isArray(a) && a.length === 0);
  const vacioB = b === null || b === undefined || b === "" || (Array.isArray(b) && b.length === 0);
  if (vacioA || vacioB) return vacioA === vacioB ? 0 : vacioA ? -1 : 1;
  if (campo.tipo === "numero") return (a as number) - (b as number);
  if (campo.tipo === "sino") return Number(a) - Number(b);
  return textoValor(campo, a).localeCompare(textoValor(campo, b), "es", { sensitivity: "base", numeric: true });
}

export function anchoColumna(campo: Campo): string {
  switch (campo.tipo) {
    case "textoLargo":
      return "min-w-[16rem] max-w-[20rem]";
    case "personas":
    case "persona":
      return "min-w-[11rem] max-w-[15rem]";
    case "opcion":
      return campo.clave === "progreso" ? "min-w-[12rem] max-w-[17rem]" : "min-w-[9rem] max-w-[15rem]";
    case "cliente":
    case "etiquetas":
    case "vinculo":
      return "min-w-[10rem] max-w-[18rem]";
    case "fecha":
      return "min-w-[7.5rem]";
    case "numero":
    case "sino":
      return "min-w-[6rem]";
    default:
      return campo.clave === "codigo" || campo.clave === "numeroExpediente" ? "min-w-[16rem] max-w-[24rem]" : "min-w-[8.5rem] max-w-[16rem]";
  }
}
