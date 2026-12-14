import { connection } from "next/server";
import { ProveedorDatos } from "@/components/estado/Datos";
import { Shell } from "@/components/shell/Shell";
import { exigirEmpleado } from "@/lib/auth/dal";
import { cargarDatosPanel } from "@/lib/datosPanel";

/**
 * Panel interno de empleados. Exige sesión de empleado y carga una sola vez lo que
 * ese usuario puede ver (filtrado por rol en el servidor) para todas las páginas.
 */
export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  await connection();
  const usuario = await exigirEmpleado();
  const datos = await cargarDatosPanel(usuario);
  return (
    <ProveedorDatos datos={datos}>
      <Shell>{children}</Shell>
    </ProveedorDatos>
  );
}
