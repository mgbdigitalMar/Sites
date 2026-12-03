import { Compass } from "lucide-react";
import Link from "next/link";

export default function NoEncontrada() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-24 text-center">
      <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand [&_svg]:size-5">
        <Compass aria-hidden />
      </span>
      <h1 className="medida text-xl font-semibold">Esta página no existe</h1>
      <p className="mt-1 max-w-sm text-sm text-ink-3">Puede que el enlace esté mal escrito o que la página se haya movido.</p>
      <Link href="/" className="mt-5 inline-flex h-9 items-center rounded-md bg-brand px-3.5 text-sm font-medium text-on-brand hover:bg-brand-hover">
        Volver al inicio
      </Link>
    </main>
  );
}
