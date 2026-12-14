import type { Metadata } from "next";
import { Automatizaciones, type DatosAutomatizaciones } from "@/components/paginas/Automatizaciones";
import { exigirGestion } from "@/lib/auth/dal";
import { canalCorreo } from "@/lib/correo";
import { calendarioOutlookActivo, outlookConfigurado } from "@/lib/outlook";
import { prisma } from "@/lib/prisma";
import { diasAviso, ultimaEjecucion } from "@/lib/tareas";

export const metadata: Metadata = { title: "Automatizaciones" };

export default async function Pagina() {
  await exigirGestion();
  const [salida, porEstado, eventos, eventosError] = await Promise.all([
    prisma.notificacion.findMany({
      where: { correo: { not: "no_aplica" } },
      include: { usuario: { select: { nombre: true } } },
      orderBy: { id: "desc" },
      take: 60,
    }),
    prisma.notificacion.groupBy({ by: ["correo"], _count: { _all: true } }),
    prisma.eventoOutlook.count({ where: { error: null } }),
    prisma.eventoOutlook.findMany({ where: { error: { not: null } }, select: { error: true }, take: 3 }),
  ]);
  const datos: DatosAutomatizaciones = {
    canal: canalCorreo(),
    outlook: outlookConfigurado(),
    calendario: calendarioOutlookActivo(),
    remitente: outlookConfigurado() ? (process.env.MS_REMITENTE ?? null) : (process.env.SMTP_FROM ?? null),
    diasAviso: diasAviso(),
    minutosRecordatorio: Number(process.env.OUTLOOK_RECORDATORIO_MINUTOS || 900),
    eventos,
    erroresCalendario: eventosError.map((e) => e.error!),
    ultima: ultimaEjecucion(),
    cuentas: Object.fromEntries(porEstado.map((g) => [g.correo, g._count._all])),
    salida: salida.map((n) => ({
      id: n.id,
      titulo: n.titulo,
      tipo: n.tipo,
      para: n.usuario.nombre,
      estado: n.correo,
      error: n.correoError,
      creado: n.creado.toISOString(),
      enviado: n.correoFecha?.toISOString() ?? null,
    })),
  };
  return <Automatizaciones datos={datos} />;
}
