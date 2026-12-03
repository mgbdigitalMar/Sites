import { cn } from "@/lib/cn";
import { formato, numero } from "@/lib/fechas";
import type { Campo, ListaSlug } from "@/lib/listas";
import type { PersonaRef, Valor } from "@/lib/tipos";
import { Avatar, EtiquetaOpcion, GrupoAvatares, PrioridadIndicador, ProgresoChip } from "../ui/display";
import { nivelPrioridad } from "@/lib/dominio";

/** Contenido de una celda según el tipo de campo, con los formatos de la lista original */
export function Celda({ lista, campo, valor, hoy }: { lista: ListaSlug; campo: Campo; valor: Valor; hoy: string }) {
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
      return <span className="tabular">{numero.format(valor as number)}</span>;
    case "sino":
      return (
        <span className={cn("inline-flex h-5 items-center rounded-sm px-1.5 text-2xs font-medium", valor ? "bg-success-soft text-success" : "bg-sunken text-ink-3")}>
          {valor ? "Sí" : "No"}
        </span>
      );
    case "opcion":
      if (campo.clave === "progreso") return <ProgresoChip lista={lista} progreso={valor as string} />;
      if (campo.clave === "prioridad") return <PrioridadIndicador prioridad={valor as string} nivel={nivelPrioridad(valor as string)} conTexto />;
      return <EtiquetaOpcion valor={valor as string} indice={campo.opciones?.indexOf(valor as string) ?? -1} />;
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
  if (campo.tipo === "persona") return (valor as PersonaRef).nombre;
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
      return "min-w-[9rem] max-w-[15rem]";
    case "fecha":
      return "min-w-[7.5rem]";
    case "numero":
    case "sino":
      return "min-w-[6rem]";
    default:
      return campo.clave === "title" ? "min-w-[14rem] max-w-[22rem]" : "min-w-[8.5rem] max-w-[16rem]";
  }
}
