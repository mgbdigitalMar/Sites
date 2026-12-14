import type { ReactNode } from "react";
import { Logo } from "../shell/Logo";

/** Marco de las pantallas de acceso: identidad Margube a un lado, formulario al otro */
export function PantallaAcceso({ titulo, subtitulo, lema, children, pie }: { titulo: string; subtitulo: string; lema: string; children: ReactNode; pie?: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="zona-marca relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="patron-aspa pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_top_right,black,transparent_70%)]" aria-hidden />
        <Logo tono="blanco" subtitulo={false} className="relative [&_img]:h-8" />
        <div className="relative max-w-md">
          <p className="text-sm font-semibold tracking-[0.18em] text-ink-3 uppercase">Verificación de Ahorro Energético</p>
          <p className="medida mt-4 text-[2.5rem] leading-[1.1] font-semibold text-balance">{lema}</p>
        </div>
        <p className="relative text-xs text-ink-3">Consultoría y formación · Margube</p>
      </aside>
      <main className="flex flex-col items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm">
          <Logo subtitulo={false} className="mb-10 lg:hidden" />
          <h1 className="medida text-2xl font-semibold tracking-tight">{titulo}</h1>
          <p className="mt-1.5 text-sm text-ink-3">{subtitulo}</p>
          <div className="mt-8">{children}</div>
          {pie && <div className="mt-8 border-t border-line pt-5 text-sm text-ink-3">{pie}</div>}
        </div>
      </main>
    </div>
  );
}
