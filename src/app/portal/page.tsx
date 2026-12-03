import type { Metadata } from "next";
import { Suspense } from "react";
import { Portal } from "@/components/paginas/Portal";

export const metadata: Metadata = { title: "Portal de clientes" };

export default function Pagina() {
  return (
    <Suspense>
      <Portal />
    </Suspense>
  );
}
