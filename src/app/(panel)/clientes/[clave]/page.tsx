import type { Metadata } from "next";
import { FichaCliente } from "@/components/paginas/Clientes";
import { exigirGestion } from "@/lib/auth/dal";
import { listarClientes } from "@/lib/usuarios";

interface Props {
  params: Promise<{ clave: string }>;
}

export const metadata: Metadata = { title: "Cliente" };

export default async function Pagina({ params }: Props) {
  await exigirGestion();
  const { clave } = await params;
  const catalogo = await listarClientes();
  const id = Number(decodeURIComponent(clave));
  return <FichaCliente clave={decodeURIComponent(clave)} usuariosPortal={catalogo.find((c) => c.id === id)?.usuariosPortal ?? 0} />;
}
