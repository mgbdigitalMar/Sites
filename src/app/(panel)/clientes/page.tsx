import type { Metadata } from "next";
import { Clientes } from "@/components/paginas/Clientes";
import { exigirGestion } from "@/lib/auth/dal";
import { listarClientes } from "@/lib/usuarios";

export const metadata: Metadata = { title: "Clientes" };

export default async function Pagina() {
  await exigirGestion();
  return <Clientes catalogo={await listarClientes()} />;
}
