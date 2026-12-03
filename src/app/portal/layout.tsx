import { connection } from "next/server";
import { ProveedorDatos } from "@/components/estado/Datos";
import { cargarDatosPanel } from "@/lib/datosPanel";

/** Portal de cliente (demostración): mismos datos, sin la navegación interna */
export default async function LayoutPortal({ children }: { children: React.ReactNode }) {
  await connection();
  const datos = await cargarDatosPanel();
  return <ProveedorDatos datos={datos}>{children}</ProveedorDatos>;
}
