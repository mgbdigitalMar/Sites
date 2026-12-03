import { connection } from "next/server";
import { ProveedorDatos } from "@/components/estado/Datos";
import { Shell } from "@/components/shell/Shell";
import { cargarDatosPanel } from "@/lib/datosPanel";

/** Panel interno: carga las dos listas una vez y las comparte con todas las páginas */
export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  await connection();
  const datos = await cargarDatosPanel();
  return (
    <ProveedorDatos datos={datos}>
      <Shell>{children}</Shell>
    </ProveedorDatos>
  );
}
