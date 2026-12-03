import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PaginaLista } from "@/components/lista/PaginaLista";
import { obtenerLista } from "@/lib/listas";

interface Props {
  params: Promise<{ lista: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lista = obtenerLista((await params).lista);
  return { title: lista?.titulo ?? "Lista" };
}

export default async function Pagina({ params }: Props) {
  const lista = obtenerLista((await params).lista);
  if (!lista) notFound();
  // Los datos ya los cargó el layout del panel; la vista y los filtros se leen de la URL
  return (
    <Suspense>
      <PaginaLista slug={lista.slug} />
    </Suspense>
  );
}
