import type { Metadata } from "next";
import { Clientes } from "@/components/paginas/Clientes";

export const metadata: Metadata = { title: "Clientes" };

export default function Pagina() {
  return <Clientes />;
}
