import type { Metadata } from "next";
import { connection } from "next/server";
import { Pagina } from "@/components/shell/Pagina";
import { Card, CardHeader } from "@/components/ui/display";
import { prisma } from "@/lib/prisma";
import { Directorio, FormularioPersona } from "./FormularioPersona";

export const metadata: Metadata = { title: "Personas" };

export default async function PaginaPersonas() {
  await connection();
  const personas = await prisma.persona.findMany({ orderBy: { nombre: "asc" }, select: { id: true, nombre: true, email: true } });

  return (
    <Pagina titulo="Personas" descripcion="Disponibles en los campos «Verificador@», «Revisor@ Técnic@» y «Asignado a»." ancho="max-w-4xl">
      <div className="space-y-5">
        <Card>
          <CardHeader titulo="Agregar persona" />
          <div className="px-5 pb-5">
            <FormularioPersona />
          </div>
        </Card>
        <Directorio personas={personas} />
      </div>
    </Pagina>
  );
}
