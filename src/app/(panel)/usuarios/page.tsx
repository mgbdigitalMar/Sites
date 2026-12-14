import type { Metadata } from "next";
import { GestionUsuarios } from "@/components/paginas/Usuarios";
import { exigirGestion } from "@/lib/auth/dal";
import { listarClientes, listarUsuarios } from "@/lib/usuarios";

export const metadata: Metadata = { title: "Usuarios" };

export default async function PaginaUsuarios() {
  const actor = await exigirGestion();
  const [usuarios, clientes] = await Promise.all([listarUsuarios(), listarClientes()]);
  return <GestionUsuarios usuarios={usuarios} clientes={clientes} actorId={actor.id} actorRol={actor.rol} />;
}
