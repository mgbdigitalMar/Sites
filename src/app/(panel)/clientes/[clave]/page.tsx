import type { Metadata } from "next";
import { FichaCliente } from "@/components/paginas/Clientes";

interface Props {
  params: Promise<{ clave: string }>;
}

export const metadata: Metadata = { title: "Cliente" };

export default async function Pagina({ params }: Props) {
  const { clave } = await params;
  return <FichaCliente clave={decodeURIComponent(clave)} />;
}
