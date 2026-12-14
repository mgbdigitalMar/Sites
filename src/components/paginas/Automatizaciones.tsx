"use client";

import {
  ArrowRight, BellRing, CalendarCheck, CalendarClock, CheckCircle2, CircleAlert, FilePlus2, Mail, PauseCircle, PlayCircle, PlugZap, RefreshCw, Send, Timer, UserPlus, Wrench,
} from "lucide-react";
import { useTransition, type ReactNode } from "react";
import { ejecutarTareasAhora, probarConexionOutlook, reintentarCorreos } from "@/app/acciones";
import { cn } from "@/lib/cn";
import { formato } from "@/lib/fechas";
import { Pagina } from "../shell/Pagina";
import { Button } from "../ui/base";
import { Badge, Card, CardHeader, EmptyState } from "../ui/display";
import { toast } from "../ui/feedback";

export interface DatosAutomatizaciones {
  canal: "outlook" | "smtp" | null;
  outlook: boolean;
  calendario: boolean;
  remitente: string | null;
  diasAviso: number[];
  minutosRecordatorio: number;
  eventos: number;
  erroresCalendario: string[];
  ultima: { recordatorios: number; correos: number; fecha: string; calendario: { creados: number; actualizados: number; borrados: number; errores: number } } | null;
  cuentas: Partial<Record<string, number>>;
  salida: { id: number; titulo: string; tipo: string; para: string; estado: string; error: string | null; creado: string; enviado: string | null }[];
}

interface Regla {
  nombre: string;
  icono: ReactNode;
  cuando: string;
  entonces: string;
}

const REGLAS: Regla[] = [
  {
    nombre: "Expediente automático",
    icono: <FilePlus2 />,
    cuando: "Un preacuerdo tiene la oferta «Firmada» y la confirmación «Confirmado»",
    entonces: "Se crea el expediente (nº = código sin «PRE_», tipo de ficha extraído, «Pend. inicio», entrada hoy), se vinculan y el preacuerdo pasa a «Finalizado». Si ya existe, no se duplica.",
  },
  {
    nombre: "Fecha de vencimiento",
    icono: <CalendarCheck />,
    cuando: "Cambia la fecha de inicio, los días de trabajo o los días pausados de un expediente",
    entonces: "Vencimiento = inicio + días de trabajo + días pausados, contando solo laborables (sin fines de semana ni festivos).",
  },
  {
    nombre: "Pausa",
    icono: <PauseCircle />,
    cuando: "El expediente pasa a «Parado» / sale de «Parado»",
    entonces: "Se guarda la fecha de pausa; al reanudar, los laborables parados se suman a «Días pausados» y se recalcula el vencimiento.",
  },
  {
    nombre: "Dictamen y cierre",
    icono: <CheckCircle2 />,
    cuando: "El expediente pasa a «Dictamen enviado» o «Finalizado»",
    entonces: "«Dictamen enviado» exige nº de dictamen, fecha de envío y resultado. «Finalizado» rellena la fecha de finalización.",
  },
  {
    nombre: "Pend. subsanar",
    icono: <Wrench />,
    cuando: "Un elemento lleva más de 3 días laborables en «Pend. subsanar»",
    entonces: "Aparece la etiqueta «+3 días», la vista rápida correspondiente y un aviso a sus responsables.",
  },
  {
    nombre: "Avisos de asignación",
    icono: <UserPlus />,
    cuando: "Se asigna un verificador, un revisor técnico o una persona a un preacuerdo",
    entonces: "Aviso en la web y por correo a esa persona, una sola vez por asignación.",
  },
  {
    nombre: "Avisos de cambios",
    icono: <BellRing />,
    cuando: "Cambia el estado o cualquier dato (fechas, prioridad, días, dictamen, cliente…)",
    entonces: "Aviso en la web y por correo a los responsables (salvo a quien hace el cambio), con el valor anterior y el nuevo. El cliente recibe los cambios de estado si tiene acceso al portal.",
  },
];

const ESTADO_CORREO: Record<string, { texto: string; tono: "exito" | "ambar" | "peligro" | "neutro" | "marca" }> = {
  enviado: { texto: "Enviado", tono: "exito" },
  pendiente: { texto: "En cola", tono: "marca" },
  error: { texto: "Error", tono: "peligro" },
  sin_smtp: { texto: "Sin configurar", tono: "ambar" },
};

export function Automatizaciones({ datos }: { datos: DatosAutomatizaciones }) {
  const [ocupado, iniciar] = useTransition();
  const pendientes = (datos.cuentas.error ?? 0) + (datos.cuentas.sin_smtp ?? 0);
  const textoAviso = datos.diasAviso.map((d) => (d === 0 ? "el mismo día" : d === 1 ? "1 día antes" : `${d} días antes`)).join(", ");
  const horaRecordatorio = (() => {
    const m = (24 * 60 - (datos.minutosRecordatorio % (24 * 60))) % (24 * 60);
    const dias = Math.ceil(datos.minutosRecordatorio / (24 * 60));
    return `${dias === 1 ? "el día anterior" : `${dias} días antes`} a las ${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  })();

  const ejecutarAhora = () =>
    iniciar(async () => {
      const r = await ejecutarTareasAhora();
      if (!r.ok) return toast(r.error, { tipo: "aviso" });
      const d = r.datos;
      toast(`${d.recordatorios} recordatorios nuevos · ${d.correos} correos enviados · Outlook: ${d.creados} creados, ${d.actualizados} actualizados, ${d.borrados} borrados${d.errores ? `, ${d.errores} errores` : ""}`, { duracion: 7000 });
    });
  const probar = () =>
    iniciar(async () => {
      const r = await probarConexionOutlook();
      toast(r.ok ? `Conexión correcta con ${r.datos}` : r.error, { tipo: r.ok ? "exito" : "aviso", duracion: 7000 });
    });
  const reintentar = () =>
    iniciar(async () => {
      const r = await reintentarCorreos();
      toast(r.ok ? `${r.datos.enviados} correos enviados` : r.error, { tipo: r.ok ? "exito" : "aviso" });
    });

  return (
    <Pagina
      titulo="Automatizaciones"
      descripcion="Reglas que el servidor aplica al guardar, avisos por correo y calendario de Outlook."
      ancho="max-w-5xl"
      acciones={
        <Button variante="primario" icono={<RefreshCw />} disabled={ocupado} onClick={ejecutarAhora}>
          {ocupado ? "Ejecutando…" : "Ejecutar ahora"}
        </Button>
      }
    >
      <div className="space-y-6">
        <section className="grid gap-4 md:grid-cols-3">
          <Estado
            icono={<Mail />}
            titulo="Correo de avisos"
            ok={!!datos.canal}
            texto={
              datos.canal === "outlook"
                ? `Outlook / Microsoft 365 desde ${datos.remitente}`
                : datos.canal === "smtp"
                  ? `SMTP desde ${datos.remitente}`
                  : "Sin configurar: los avisos se ven en la web y los correos quedan en cola."
            }
            accion={datos.outlook ? <Button tamano="sm" icono={<PlugZap />} disabled={ocupado} onClick={probar}>Probar conexión</Button> : undefined}
          />
          <Estado
            icono={<CalendarClock />}
            titulo="Calendario de Outlook"
            ok={datos.calendario}
            texto={
              datos.calendario
                ? `${datos.eventos} eventos sincronizados en los calendarios de los responsables. Recordatorio ${horaRecordatorio}.`
                : "Sin conexión directa. Cada usuario puede suscribirse a su calendario desde su menú → «Calendario de Outlook»."
            }
          />
          <Estado
            icono={<Timer />}
            titulo="Recordatorios de fin"
            ok
            texto={`Aviso a los responsables ${textoAviso} de la fecha de fin, y otro si se supera. Se revisa cada hora.`}
            pie={datos.ultima ? <span suppressHydrationWarning>Última ejecución: {formato.fechaHora(datos.ultima.fecha)}</span> : "Aún no se ha ejecutado desde que arrancó el servidor."}
          />
        </section>

        {datos.erroresCalendario.length > 0 && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>Algunos eventos no se pudieron escribir en Outlook: {datos.erroresCalendario[0]}</span>
          </p>
        )}

        {!datos.outlook && (
          <Card>
            <CardHeader titulo="Conectar con Outlook (Microsoft 365)" descripcion="Una vez, por quien administre Microsoft 365 en la empresa." />
            <ol className="list-decimal space-y-2 px-5 pb-5 pl-10 text-sm text-ink-2">
              <li>En <strong>Entra ID → Registros de aplicaciones</strong>, registra una aplicación (p. ej. «Web Margube»).</li>
              <li>En <strong>Permisos de API → Microsoft Graph → Permisos de aplicación</strong>, añade <code>Mail.Send</code> y <code>Calendars.ReadWrite</code> y concede el consentimiento de administrador.</li>
              <li>En <strong>Certificados y secretos</strong>, crea un secreto de cliente.</li>
              <li>
                En el <code>.env</code> del servidor pon <code>MS_TENANT_ID</code>, <code>MS_CLIENT_ID</code>, <code>MS_CLIENT_SECRET</code> y <code>MS_REMITENTE</code> (buzón que envía los avisos, p. ej. avisos@margube.com) y reinicia.
              </li>
              <li>Recomendado: limita el acceso de la aplicación a los buzones de la empresa con una <em>application access policy</em> de Exchange.</li>
            </ol>
          </Card>
        )}

        <Card>
          <CardHeader titulo="Reglas activas" descripcion="Se aplican en el servidor al guardar, sea desde la tabla, el tablero, el panel o la selección múltiple." />
          <ul className="divide-y divide-line border-t border-line">
            {REGLAS.map((r) => (
              <li key={r.nombre} className="grid gap-3 px-5 py-4 sm:grid-cols-[13rem_1fr]">
                <p className="flex items-center gap-2.5 text-sm font-semibold [&_svg]:size-4 [&_svg]:text-brand">
                  {r.icono}
                  {r.nombre}
                </p>
                <div className="grid gap-2 text-sm sm:grid-cols-[1fr_auto_1.4fr] sm:items-start">
                  <p className="text-ink-2"><span className="mr-1.5 text-2xs font-semibold text-ink-3 uppercase">Cuando</span>{r.cuando}</p>
                  <ArrowRight className="hidden size-4 text-ink-3 sm:block" aria-hidden />
                  <p><span className="mr-1.5 text-2xs font-semibold text-ink-3 uppercase">Entonces</span>{r.entonces}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader
            titulo="Bandeja de salida"
            descripcion={`${datos.cuentas.enviado ?? 0} enviados · ${datos.cuentas.pendiente ?? 0} en cola · ${pendientes} sin enviar`}
            accion={
              <Button tamano="sm" icono={<Send />} disabled={ocupado || pendientes === 0 || !datos.canal} onClick={reintentar}>
                Reintentar envío
              </Button>
            }
          />
          {datos.salida.length === 0 ? (
            <EmptyState icono={<Mail />} titulo="Todavía no hay correos" texto="Aquí aparecerán los avisos de asignación, cambios y recordatorios." />
          ) : (
            <div className="overflow-x-auto border-t border-line">
              <table className="w-full min-w-[40rem] text-sm">
                <thead className="bg-surface-2 text-left text-xs text-ink-3">
                  <tr>
                    <th scope="col" className="px-5 py-2 font-medium">Aviso</th>
                    <th scope="col" className="px-3 py-2 font-medium">Para</th>
                    <th scope="col" className="px-3 py-2 font-medium">Fecha</th>
                    <th scope="col" className="px-5 py-2 font-medium">Correo</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.salida.map((n) => {
                    const e = ESTADO_CORREO[n.estado] ?? { texto: n.estado, tono: "neutro" as const };
                    return (
                      <tr key={n.id} className="border-t border-line">
                        <td className="max-w-80 truncate px-5 py-2" title={n.titulo}>{n.titulo}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{n.para}</td>
                        <td className="tabular px-3 py-2 whitespace-nowrap text-ink-3" suppressHydrationWarning>{formato.fechaHora(n.creado)}</td>
                        <td className="px-5 py-2">
                          <span title={n.error ?? undefined}><Badge tono={e.tono}>{e.texto}</Badge></span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </Pagina>
  );
}

function Estado({ icono, titulo, ok, texto, accion, pie }: { icono: ReactNode; titulo: string; ok: boolean; texto: string; accion?: ReactNode; pie?: ReactNode }) {
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-center gap-2.5">
        <span className={cn("flex size-8 items-center justify-center rounded-full [&_svg]:size-4", ok ? "bg-success-soft text-success" : "bg-amber-soft text-amber")}>{icono}</span>
        <p className="flex-1 text-sm font-semibold">{titulo}</p>
        {ok ? <PlayCircle className="size-4 text-success" aria-label="Activo" /> : <PauseCircle className="size-4 text-amber" aria-label="Inactivo" />}
      </div>
      <p className="mt-3 flex-1 text-sm text-ink-2">{texto}</p>
      {pie && <p className="mt-3 text-2xs text-ink-3">{pie}</p>}
      {accion && <div className="mt-3">{accion}</div>}
    </Card>
  );
}
