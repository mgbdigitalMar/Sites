import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Pagina({ titulo, descripcion, acciones, children, className, ancho = "max-w-[1440px]", antes }: {
  titulo: ReactNode;
  descripcion?: ReactNode;
  acciones?: ReactNode;
  children: ReactNode;
  className?: string;
  ancho?: string;
  /** Contenido sobre el título (migas, enlace de vuelta) */
  antes?: ReactNode;
}) {
  return (
    <div className={cn("mx-auto w-full px-4 py-6 sm:px-6 lg:px-8 lg:py-8", ancho, className)}>
      {antes}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="medida text-xl font-semibold tracking-tight text-balance sm:text-2xl">{titulo}</h1>
          {descripcion && <p className="mt-1 max-w-2xl text-sm text-pretty text-ink-3">{descripcion}</p>}
        </div>
        {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
      </div>
      {children}
    </div>
  );
}
