import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { FormularioAcceso } from "@/components/acceso/FormularioAcceso";
import { PantallaAcceso } from "@/components/acceso/PantallaAcceso";
import { accederPortal } from "@/app/acceso/acciones";
import { usuarioPortal } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Portal de clientes" };

export default async function AccesoPortal({ searchParams }: { searchParams: Promise<{ siguiente?: string }> }) {
  await connection();
  const { siguiente } = await searchParams;
  const vuelta = typeof siguiente === "string" && /^\/portal\?trabajo=(expedientes|preacuerdos)-\d+$/.test(siguiente) ? siguiente : undefined;
  if (await usuarioPortal()) redirect(vuelta ?? "/portal");
  return (
    <PantallaAcceso
      titulo="Portal de clientes"
      subtitulo="Sigue tus verificaciones paso a paso, envía documentación, habla con tu equipo en Margube y solicita trabajos nuevos."
      lema="El estado de tus verificaciones, siempre a mano."
      pie={
        <>
          ¿Trabajas en Margube?{" "}
          <Link href="/acceso" className="font-medium text-brand hover:underline">
            Acceso de empleados
          </Link>
          <p className="mt-2 text-xs">¿No tienes acceso o has olvidado la contraseña? Escribe a tu contacto en Margube.</p>
        </>
      }
    >
      <FormularioAcceso accion={accederPortal} siguiente={vuelta} />
    </PantallaAcceso>
  );
}
