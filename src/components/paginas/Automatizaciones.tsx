"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight, Bell, CalendarCheck, CalendarClock, CheckCircle2, Database, FlaskConical, Globe, Mail, PauseCircle, PlayCircle, Shuffle, Trash2, UserRoundPlus, Zap,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { cerrada, PROGRESO_PAUSA } from "@/lib/dominio";
import { formato } from "@/lib/fechas";
import { useDatos } from "../estado/Datos";
import { preferencias, usePreferencia } from "../estado/preferencias";
import { Pagina } from "../shell/Pagina";
import { Button, Switch } from "../ui/base";
import { Badge, Card, CardHeader, EmptyState } from "../ui/display";
import { toast } from "../ui/feedback";

interface Paso {
  titulo: "Cuando" | "Si" | "Entonces";
  texto: string;
  icono: ReactNode;
}

const PAUSA = PROGRESO_PAUSA["seguimiento-verificacion"];

/** Reglas que el servidor aplica de verdad al guardar en «Seguimiento Verificación» (sustituyen a los flujos de SharePoint) */
const REGLAS_DATOS: { id: string; nombre: string; descripcion: string; pasos: Paso[] }[] = [
  {
    id: "pausa",
    nombre: "Registrar la pausa",
    descripcion: "Guarda el día en que una verificación se detiene.",
    pasos: [
      { titulo: "Cuando", texto: `«Progreso» pasa a «${PAUSA.pausa}»`, icono: <PauseCircle /> },
      { titulo: "Si", texto: "«FechaPausa» está vacía", icono: <CheckCircle2 /> },
      { titulo: "Entonces", texto: "«FechaPausa» = hoy", icono: <Database /> },
    ],
  },
  {
    id: "reanudar",
    nombre: "Acumular los días en pausa",
    descripcion: "Al reanudar, los laborables de la pausa se suman a «DiasPausados».",
    pasos: [
      { titulo: "Cuando", texto: `«Progreso» deja de ser «${PAUSA.pausa}»`, icono: <PlayCircle /> },
      { titulo: "Si", texto: "Hay «FechaPausa»", icono: <CheckCircle2 /> },
      { titulo: "Entonces", texto: "«DiasPausados» += laborables desde «FechaPausa» hasta ayer; vacía «FechaPausa»", icono: <Database /> },
    ],
  },
  {
    id: "fin-prevista",
    nombre: "Calcular el fin previsto",
    descripcion: "Mantiene «FechaFinPrevista» al día con los días de trabajo, las pausas y los festivos.",
    pasos: [
      { titulo: "Cuando", texto: "Se guarda el elemento o cambia su «Progreso»", icono: <Shuffle /> },
      { titulo: "Si", texto: "Tiene «Fecha de inicio» y «DiasTrabajo»", icono: <CheckCircle2 /> },
      { titulo: "Entonces", texto: "«FechaFinPrevista» = laborable nº (DiasTrabajo + DiasPausados) desde el inicio", icono: <CalendarCheck /> },
    ],
  },
  {
    id: "finalizado",
    nombre: "Fechar el final",
    descripcion: "Anota cuándo terminó la verificación.",
    pasos: [
      { titulo: "Cuando", texto: `«Progreso» pasa a «${PAUSA.finalizado}»`, icono: <Shuffle /> },
      { titulo: "Si", texto: "«Fecha FINALIZADO (verificación)» está vacía", icono: <CheckCircle2 /> },
      { titulo: "Entonces", texto: "«Fecha FINALIZADO (verificación)» = hoy", icono: <Database /> },
    ],
  },
];

/** Avisos que en SharePoint enviaban los flujos (AsignadoNotificado, ProgresoNotificado). Aquí solo se simulan. */
const REGLAS_AVISO: { id: string; nombre: string; descripcion: string; canal: "notificacion" | "correo" | "portal"; pasos: Paso[] }[] = [
  {
    id: "aviso-asignacion",
    nombre: "Avisar al verificador asignado",
    descripcion: "Equivale al flujo que rellenaba «AsignadoNotificado».",
    canal: "correo",
    pasos: [
      { titulo: "Cuando", texto: "Se añade una persona en «Verificador@» o «Asignado a»", icono: <UserRoundPlus /> },
      { titulo: "Si", texto: "Esa persona no había sido avisada", icono: <CheckCircle2 /> },
      { titulo: "Entonces", texto: "Enviar un correo con el elemento y su plazo (simulado)", icono: <Mail /> },
    ],
  },
  {
    id: "aviso-progreso",
    nombre: "Avisar del cambio de progreso",
    descripcion: "Equivale al flujo que rellenaba «ProgresoNotificado».",
    canal: "notificacion",
    pasos: [
      { titulo: "Cuando", texto: "Cambia «Progreso»", icono: <Shuffle /> },
      { titulo: "Si", texto: "El nuevo valor no se había notificado", icono: <CheckCircle2 /> },
      { titulo: "Entonces", texto: "Aviso interno a las personas del elemento", icono: <Bell /> },
    ],
  },
  {
    id: "aviso-vencimiento",
    nombre: "Recordatorio de vencimiento",
    descripcion: "Avisa con tres días de margen antes de la fecha de vencimiento.",
    canal: "notificacion",
    pasos: [
      { titulo: "Cuando", texto: "Faltan 3 días o menos para «Fecha de vencimiento»", icono: <CalendarClock /> },
      { titulo: "Si", texto: "El elemento sigue abierto", icono: <CheckCircle2 /> },
      { titulo: "Entonces", texto: "Aviso interno a las personas del elemento", icono: <Bell /> },
    ],
  },
  {
    id: "portal-cliente",
    nombre: "Publicar en el portal del cliente",
    descripcion: "Mostraría al cliente los cambios de sus elementos.",
    canal: "portal",
    pasos: [
      { titulo: "Cuando", texto: "Un elemento pasa a una fase cerrada", icono: <Shuffle /> },
      { titulo: "Si", texto: "El elemento tiene cliente", icono: <CheckCircle2 /> },
      { titulo: "Entonces", texto: "Publicar el cambio en su portal (simulado)", icono: <Globe /> },
    ],
  },
];

export function Automatizaciones() {
  const ejecuciones = usePreferencia((p) => p.ejecuciones);
  const { ahora } = useDatos();
  const nombres = new Map(REGLAS_AVISO.map((r) => [r.id, r.nombre]));

  return (
    <Pagina titulo="Automatizaciones" descripcion="Las reglas que mantienen al día los campos de plazo de las listas, y los avisos que enviaban los flujos de SharePoint.">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="reglas-datos" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="reglas-datos" className="text-base font-semibold">Reglas de datos</h2>
              <Badge tono="exito">Siempre activas · en el servidor</Badge>
            </div>
            <p className="text-sm text-ink-3">Se aplican al guardar en «Seguimiento Verificación», desde el formulario, el tablero, la selección múltiple o la página de plazos.</p>
            {REGLAS_DATOS.map((r) => (
              <Card key={r.id} as="article">
                <div className="px-5 pt-4">
                  <h3 className="text-base font-semibold">{r.nombre}</h3>
                  <p className="mt-0.5 text-sm text-ink-3">{r.descripcion}</p>
                </div>
                <Flujo pasos={r.pasos} encendido={-1} />
              </Card>
            ))}
            <EstadoReglas />
          </section>

          <section aria-labelledby="reglas-aviso" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="reglas-aviso" className="text-base font-semibold">Avisos</h2>
              <Badge tono="violeta">Simulación local</Badge>
            </div>
            <div role="note" className="flex gap-3 rounded-lg border border-violet/25 bg-violet-soft px-4 py-3 text-sm">
              <FlaskConical className="mt-0.5 size-4 shrink-0 text-violet" aria-hidden />
              <p className="text-ink-2">
                <span className="font-semibold text-ink">No envían nada.</span> Esta aplicación no está conectada a correo, Teams ni SharePoint. Activar o probar una regla solo
                cambia este navegador y deja una entrada en el registro.
              </p>
            </div>
            {REGLAS_AVISO.map((r) => (
              <TarjetaAviso key={r.id} regla={r} />
            ))}
          </section>
        </div>

        <Card className="self-start xl:sticky xl:top-20">
          <CardHeader
            titulo="Registro de pruebas"
            descripcion="Guardado en este navegador"
            accion={
              ejecuciones.length > 0 && (
                <Button tamano="sm" variante="fantasma" icono={<Trash2 />} onClick={() => preferencias({ ejecuciones: [] })}>
                  Vaciar
                </Button>
              )
            }
          />
          {ejecuciones.length === 0 ? (
            <EmptyState icono={<Zap />} titulo="Sin pruebas" texto="Pulse «Probar simulación» en un aviso para ver qué habría hecho con un elemento real." />
          ) : (
            <ol className="max-h-[32rem] space-y-0.5 overflow-y-auto px-2 pb-3">
              <AnimatePresence initial={false}>
                {ejecuciones.slice(0, 40).map((x) => (
                  <motion.li
                    key={x.id}
                    layout="position"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                    className="rounded-md px-3 py-2"
                  >
                    <p className="flex items-center gap-2 text-xs text-ink-3">
                      <span className="rounded-sm bg-violet-soft px-1.5 py-px text-[10px] font-semibold text-violet">Prueba</span>
                      <span className="truncate">{nombres.get(x.reglaId)}</span>
                      <time dateTime={x.fecha} className="ml-auto shrink-0" suppressHydrationWarning>
                        {formato.hace(x.fecha, Math.max(ahora, Date.now()))}
                      </time>
                    </p>
                    <p className="mt-1 text-sm text-ink-2">{x.resumen}</p>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          )}
        </Card>
      </div>
    </Pagina>
  );
}

/** Cifras actuales de los campos que mantienen las reglas */
function EstadoReglas() {
  const { items, plazoDe } = useDatos();
  const ver = items.filter((it) => it.lista === "seguimiento-verificacion");
  const enPausa = ver.filter((it) => it.fase === "parado").length;
  const conPausas = ver.filter((it) => it.diasPausados > 0).length;
  const conFin = ver.filter((it) => it.finPrevista).length;
  const medibles = ver.filter((it) => plazoDe(it).medible && !cerrada(it.fase)).length;
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
      {[
        ["En pausa ahora", enPausa],
        ["Con días pausados", conPausas],
        ["Con fin previsto", conFin],
        ["Plazos medibles abiertos", medibles],
      ].map(([t, v]) => (
        <div key={t} className="bg-surface px-4 py-3">
          <dt className="text-2xs text-ink-3">{t}</dt>
          <dd className="medida mt-0.5 text-xl font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function TarjetaAviso({ regla }: { regla: (typeof REGLAS_AVISO)[number] }) {
  const { items, hoy } = useDatos();
  const inactivas = usePreferencia((p) => p.reglasInactivas);
  const ejecuciones = usePreferencia((p) => p.ejecuciones.filter((x) => x.reglaId === regla.id).length);
  const activa = !inactivas.includes(regla.id);
  const reducir = useReducedMotion();
  const [paso, setPaso] = useState(-1);
  const temporizadores = useRef<number[]>([]);
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  /** Describe lo que habría ocurrido con un elemento real */
  const resumen = () => {
    const abiertos = items.filter((it) => !cerrada(it.fase));
    switch (regla.id) {
      case "aviso-asignacion": {
        const it = abiertos.find((x) => x.responsables.length);
        return it ? `Se habría enviado un correo a ${it.responsables[0].nombre} por «${it.titulo}» (${it.codigo}). No se ha enviado nada.` : "Ningún elemento abierto tiene personas asignadas.";
      }
      case "aviso-progreso": {
        const it = [...items].sort((a, b) => b.modificado.localeCompare(a.modificado))[0];
        return it ? `«${it.titulo}» está en «${it.progreso ?? "sin progreso"}»: se habría avisado a ${it.responsables.map((p) => p.nombre).join(", ") || "nadie (sin personas)"}.` : "No hay elementos.";
      }
      case "aviso-vencimiento": {
        const it = abiertos.filter((x) => x.vencimiento && x.vencimiento >= hoy).sort((a, b) => a.vencimiento!.localeCompare(b.vencimiento!))[0];
        return it ? `«${it.titulo}» vence ${formato.relativa(it.vencimiento!, hoy)}: se habría enviado el recordatorio${it.responsables.length ? ` a ${it.responsables[0].nombre}` : ""}.` : "Ningún elemento abierto tiene vencimiento próximo.";
      }
      default: {
        const it = items.find((x) => cerrada(x.fase) && x.cliente);
        return it ? `${it.cliente} habría visto en su portal que «${it.titulo}» está en «${it.progreso}».` : "Ningún elemento cerrado tiene cliente.";
      }
    }
  };

  const probar = () => {
    const ritmo = reducir ? 0 : 420;
    setPaso(0);
    temporizadores.current = [
      window.setTimeout(() => setPaso(1), ritmo),
      window.setTimeout(() => setPaso(2), ritmo * 2),
      window.setTimeout(() => {
        setPaso(3);
        preferencias((p) => ({ ejecuciones: [{ id: `${Date.now()}`, reglaId: regla.id, fecha: new Date().toISOString(), resumen: resumen() }, ...p.ejecuciones].slice(0, 60) }));
        toast("Prueba registrada (no se ha enviado nada)", { tipo: "exito" });
      }, ritmo * 3),
      window.setTimeout(() => setPaso(-1), ritmo * 3 + 1600),
    ];
  };
  const probando = paso >= 0 && paso < 3;

  return (
    <Card as="article" className={cn("transition-opacity duration-200", !activa && "opacity-80")}>
      <div className="flex flex-wrap items-start gap-3 px-5 pt-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold">{regla.nombre}</h3>
          <p className="mt-0.5 text-sm text-ink-3">{regla.descripcion}</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink-2">
          {activa ? "Activa (simulada)" : "Inactiva"}
          <Switch
            activo={activa}
            onCambio={(v) => {
              preferencias((p) => ({ reglasInactivas: v ? p.reglasInactivas.filter((x) => x !== regla.id) : [...p.reglasInactivas, regla.id] }));
              toast(v ? `«${regla.nombre}» activada en este navegador` : `«${regla.nombre}» desactivada`);
            }}
            etiqueta={`Activar «${regla.nombre}»`}
          />
        </label>
      </div>
      <Flujo pasos={regla.pasos} encendido={paso} />
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3">
        <p className="text-xs text-ink-3">
          {ejecuciones} {ejecuciones === 1 ? "prueba registrada" : "pruebas registradas"}
          {regla.canal === "correo" && " · el envío de correo no está conectado"}
          {regla.canal === "portal" && " · el portal es una vista de demostración"}
        </p>
        <Button tamano="sm" icono={<FlaskConical />} className="ml-auto" onClick={probar} disabled={probando || !activa}>
          {probando ? "Probando…" : paso === 3 ? "Prueba registrada" : "Probar simulación"}
        </Button>
      </div>
    </Card>
  );
}

function Flujo({ pasos, encendido }: { pasos: Paso[]; encendido: number }) {
  return (
    <ol className="grid gap-2 px-5 py-4 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-stretch" aria-label="Flujo de la regla">
      {pasos.map((p, i) => (
        <FlujoPaso key={p.titulo} {...p} encendido={encendido >= i} ultimo={i === pasos.length - 1} />
      ))}
    </ol>
  );
}

function FlujoPaso({ titulo, texto, icono, encendido, ultimo }: Paso & { encendido: boolean; ultimo: boolean }) {
  return (
    <>
      <li className={cn("flex gap-3 rounded-md border px-3 py-2.5 transition-[background-color,border-color] duration-300 ease-(--ease-out)", encendido ? "border-brand/40 bg-brand-soft" : "border-line bg-surface-2")}>
        <span className={cn("mt-0.5 shrink-0 transition-colors duration-300 [&_svg]:size-4", encendido ? "text-brand" : "text-ink-3")} aria-hidden>
          {icono}
        </span>
        <span className="min-w-0">
          <span className="block text-2xs font-semibold tracking-wide text-ink-3 uppercase">{titulo}</span>
          <span className="block text-sm text-ink">{texto}</span>
        </span>
      </li>
      {!ultimo && (
        <li aria-hidden className="flex items-center justify-center text-ink-3 max-md:hidden">
          <ArrowRight className="size-4" />
        </li>
      )}
    </>
  );
}
