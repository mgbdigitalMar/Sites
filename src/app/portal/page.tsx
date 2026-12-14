import type { Metadata } from "next";
import { connection } from "next/server";
import { Portal } from "@/components/paginas/Portal";
import { exigirCliente } from "@/lib/auth/dal";
import { cargarDatosPortal } from "@/lib/datosPortal";

export const metadata: Metadata = { title: "Portal de clientes" };

/** Portal de un cliente: lo suyo (estado, pasos, documentos y mensajes con Margube) */
export default async function Pagina({ searchParams }: { searchParams: Promise<{ trabajo?: string | string[] }> }) {
  await connection();
  const usuario = await exigirCliente();
  const [datos, { trabajo }] = await Promise.all([cargarDatosPortal(usuario), searchParams]);
  const inicial = typeof trabajo === "string" && /^(expedientes|preacuerdos)-\d+$/.test(trabajo) ? trabajo : undefined;
  return <Portal datos={datos} trabajoInicial={inicial} />;
}
