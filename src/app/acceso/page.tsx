import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FormularioAcceso, FormularioPrimerAdmin } from "@/components/acceso/FormularioAcceso";
import { PantallaAcceso } from "@/components/acceso/PantallaAcceso";
import { usuarioPanel } from "@/lib/auth/dal";
import { hayAdministrador } from "@/lib/usuarios";
import { accederPanel, crearAdministrador } from "./acciones";

export const metadata: Metadata = { title: "Acceso de empleados" };

export default async function Acceso({ searchParams }: { searchParams: Promise<{ siguiente?: string }> }) {
  await connection();
  if (await usuarioPanel()) redirect("/");
  const { siguiente } = await searchParams;

  if (!(await hayAdministrador())) {
    return (
      <PantallaAcceso
        titulo="Primer acceso"
        subtitulo="Todavía no hay ningún administrador. Crea la cuenta con la que gestionarás usuarios, clientes y permisos."
        lema="Configura el acceso de tu equipo."
      >
        <FormularioPrimerAdmin accion={crearAdministrador} />
      </PantallaAcceso>
    );
  }

  return (
    <PantallaAcceso
      titulo="Acceso de empleados"
      subtitulo="Entra con tu correo de Margube y tu contraseña."
      lema="Preacuerdos, expedientes y dictámenes en un solo sitio."
      pie={
        <>
          ¿Eres cliente?{" "}
          <Link href="/portal/acceso" className="font-medium text-brand hover:underline">
            Entra en el portal de clientes
          </Link>
          <p className="mt-2 text-xs">Si no puedes entrar, pide a administración que te restablezca la contraseña.</p>
        </>
      }
    >
      <FormularioAcceso accion={accederPanel} siguiente={siguiente} />
    </PantallaAcceso>
  );
}
