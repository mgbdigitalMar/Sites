import type { Metadata } from "next";
import { Suspense } from "react";
import { Calendario } from "@/components/paginas/Calendario";

export const metadata: Metadata = { title: "Calendario" };

export default function Pagina() {
  return (
    <Suspense>
      <Calendario />
    </Suspense>
  );
}
