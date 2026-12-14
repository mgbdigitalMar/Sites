"use client";

import {
  Bell, CalendarClock, Check, ChevronDown, CircleAlert, Download, FilePlus2, FileCheck2, FileText, History, Info, KeyRound, LogOut,
  Mail, MessageSquare, Moon, Search, Send, Sun, Trash2, Upload, UserRound,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { cambiarContrasena, salirPortal } from "@/app/acceso/acciones";
import { marcarNovedadesPortal } from "@/app/acciones";
import { eliminarDocumentoPortal, enviarMensajePortal, solicitarVerificacion, subirDocumentosPortal } from "@/app/portal/acciones";
import { cn } from "@/lib/cn";
import { cerrada, FASE_CLIENTE, FASE_INFO } from "@/lib/dominio";
import type { DatosPortal, DocumentoPortal, PasoPortal, TrabajoPortal } from "@/lib/datosPortal";
import { diferenciaDias, formato } from "@/lib/fechas";
import { preferencias } from "../estado/preferencias";
import { Logo } from "../shell/Logo";
import { useOscuro, useTemaAplicado } from "../shell/useOscuro";
import { Button, Campo, IconButton, Input, Textarea } from "../ui/base";
import { Avatar, Badge, Card, EmptyState, GlifoFase, Monograma } from "../ui/display";
import { Tabs, toast } from "../ui/feedback";
import { Confirmar, Dialog, Popover, Tooltip } from "../ui/overlays";

type Filtro = "abiertos" | "documentacion" | "dictamen" | "cerrados" | "todos";
type Seccion = "seguimiento" | "documentos" | "mensajes";

const clave = (t: { lista: string; id: number }) => `${t.lista}-${t.id}`;
const tamanoLegible = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const ACEPTA = ".pdf,.jpg,.jpeg,.png,.webp,.heic,.tif,.tiff,.doc,.docx,.odt,.rtf,.txt,.xls,.xlsx,.ods,.csv,.ppt,.pptx,.zip,.7z,.rar,.xml,.dwg,.dxf,.msg,.eml";

const cumple: Record<Filtro, (t: TrabajoPortal) => boolean> = {
  abiertos: (t) => !cerrada(t.fase),
  documentacion: (t) => t.abierto && t.fase === "subsanar",
  dictamen: (t) => !!(t.dictamen?.numero || t.dictamen?.fecha),
  cerrados: (t) => cerrada(t.fase),
  todos: () => true,
};

export function Portal({ datos, trabajoInicial }: { datos: DatosPortal; trabajoInicial?: string }) {
  useTemaAplicado();
  const [filtro, setFiltro] = useState<Filtro>("abiertos");
  const [q, setQ] = useState("");
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const [solicitar, setSolicitar] = useState(false);
  const { trabajos, hoy, cliente } = datos;
  const enCurso = trabajos.filter(cumple.abiertos);
  const cuenta = (f: Filtro) => trabajos.filter(cumple[f]).length;
  const pendientesDoc = cuenta("documentacion");
  const proxima = enCurso
    .filter((t) => t.vencimiento && t.vencimiento >= hoy)
    .sort((a, b) => a.vencimiento!.localeCompare(b.vencimiento!))[0];

  const visibles = useMemo(() => {
    const texto = q.trim().toLowerCase();
    return trabajos
      .filter(cumple[filtro])
      .filter((t) => !texto || `${t.codigo} ${t.tipoFicha ?? ""} ${t.estado}`.toLowerCase().includes(texto))
      .sort((a, b) => Number(cerrada(a.fase)) - Number(cerrada(b.fase)) || (a.vencimiento ?? "9999").localeCompare(b.vencimiento ?? "9999"));
  }, [trabajos, filtro, q]);

  /** Abre un trabajo (desde una novedad o un enlace del correo) y lo lleva a la vista */
  const irA = (ref: string) => {
    const [lista, id] = [ref.split("-")[0], Number(ref.split("-")[1])];
    const t = trabajos.find((x) => (x.lista === lista && x.id === id) || (lista === "preacuerdos" && x.preacuerdoId === id));
    if (!t) return;
    const k = clave(t);
    if (!cumple[filtro](t)) setFiltro("todos");
    setQ("");
    setAbiertos((s) => new Set(s).add(k));
    requestAnimationFrame(() => document.getElementById(`t-${k}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const router = useRouter();
  const inicial = useRef(trabajoInicial);
  useEffect(() => {
    if (!inicial.current) return;
    irA(inicial.current);
    inicial.current = undefined;
    router.replace("/portal", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const alternar = (k: string) => setAbiertos((s) => {
    const n = new Set(s);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    return n;
  });

  return (
    <div className="min-h-dvh">
      <a href="#portal" className="sr-only z-(--z-toast) rounded-md bg-brand px-3 py-2 text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Saltar al contenido
      </a>
      <Cabecera datos={datos} onAbrir={irA} />
      <main id="portal" className="pb-seguro mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-10">
        <div className="space-y-8">
          <section className="zona-marca esquina-margube relative overflow-hidden px-5 py-6 sm:px-8 sm:py-7">
            <div className="patron-aspa pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-60 [mask-image:linear-gradient(to_left,black,transparent)]" aria-hidden />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
                <Monograma nombre={cliente.nombre} tamano={56} className="max-sm:hidden" />
                <div className="min-w-0">
                  <h1 className="medida text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{cliente.nombre}</h1>
                  <p className="mt-1.5 max-w-xl text-sm text-pretty text-ink-2">
                    Hola, {datos.usuario.nombre.split(" ")[0]}.{" "}
                    {enCurso.length > 0 ? (
                      <>
                        Tenemos <strong className="font-semibold text-ink">{enCurso.length} {enCurso.length === 1 ? "verificación en curso" : "verificaciones en curso"}</strong>
                        {proxima && <> y la próxima fecha prevista es el <strong className="font-semibold text-ink">{formato.larga(proxima.vencimiento!)}</strong></>}.
                      </>
                    ) : (
                      "No hay verificaciones en curso en este momento."
                    )}
                  </p>
                </div>
              </div>
              <Button variante="primario" icono={<FilePlus2 />} onClick={() => setSolicitar(true)} className="max-sm:w-full">Solicitar verificación</Button>
            </div>
            {pendientesDoc > 0 && (
              <button
                type="button"
                onClick={() => setFiltro("documentacion")}
                className="relative mt-5 flex w-full items-center gap-2.5 rounded-md bg-white/10 px-3 py-2.5 text-left text-sm transition-colors hover:bg-white/15"
              >
                <CircleAlert className="size-4 shrink-0 text-amber" aria-hidden />
                <span className="min-w-0 flex-1">{pendientesDoc === 1 ? "Una verificación necesita" : `${pendientesDoc} verificaciones necesitan`} documentación de vuestra parte.</span>
                <span className="shrink-0 font-medium">Ver</span>
              </button>
            )}
          </section>

          <section aria-labelledby="trabajos-t" className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <h2 id="trabajos-t" className="mr-auto text-base font-semibold">Vuestras verificaciones</h2>
              <div className="relative max-sm:w-full">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
                <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por código o ficha…" aria-label="Buscar" className="w-full pl-9 sm:w-64" />
              </div>
            </div>
            <Tabs<Filtro>
              etiqueta="Filtrar verificaciones"
              valor={filtro}
              onCambio={setFiltro}
              className="w-full [scrollbar-width:none] sm:w-auto"
              pestanas={(
                [
                  ["abiertos", "En curso"],
                  ["documentacion", "Pend. documentación"],
                  ["dictamen", "Con dictamen"],
                  ["cerrados", "Cerrados"],
                  ["todos", "Todos"],
                ] as const
              )
                .filter(([f]) => f === filtro || !["documentacion", "dictamen"].includes(f) || cuenta(f) > 0)
                .map(([valor, etiqueta]) => ({ valor, etiqueta, contador: cuenta(valor) }))}
            />
            {visibles.length === 0 ? (
              <Card>
                <EmptyState icono={<Info />} titulo="No hay nada que mostrar" texto={q ? "Ningún trabajo coincide con la búsqueda." : "No hay trabajos en este apartado."} />
              </Card>
            ) : (
              <ul className="space-y-2">
                {visibles.map((t) => (
                  <Trabajo key={clave(t)} t={t} hoy={hoy} abierto={abiertos.has(clave(t))} onAlternar={() => alternar(clave(t))} />
                ))}
              </ul>
            )}
          </section>

          <p className="flex max-w-prose items-start gap-2 text-xs text-ink-3">
            <Info className="mt-px size-3.5 shrink-0" aria-hidden />
            Abre un trabajo para ver en qué paso está, descargar o enviar documentación y escribir a vuestro equipo en Margube. Os avisaremos por correo de cada novedad.
          </p>
        </div>
      </main>
      <DialogoSolicitud abierto={solicitar} onCambio={setSolicitar} onCreado={() => setFiltro("abiertos")} />
    </div>
  );
}

// ─── Cabecera, novedades y cuenta ───────────────────────────

function Cabecera({ datos, onAbrir }: { datos: DatosPortal; onAbrir: (trabajo: string) => void }) {
  const oscuro = useOscuro();
  const [contrasena, setContrasena] = useState(false);
  const [saliendo, iniciar] = useTransition();
  return (
    <header className="glass pt-seguro sticky top-0 z-(--z-shell) border-x-0 border-t-0">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 px-4 sm:px-6">
        <Logo soloSimbolo className="sm:hidden" />
        <Logo subtitulo={false} className="max-sm:hidden" />
        <span className="hidden h-5 w-px bg-line-strong sm:block" aria-hidden />
        <span className="hidden text-sm text-ink-3 md:block">Portal de clientes</span>
        <div className="flex-1" />
        <Novedades novedades={datos.novedades} onAbrir={onAbrir} />
        <Tooltip texto={oscuro ? "Tema claro" : "Tema oscuro"}>
          <IconButton etiqueta={oscuro ? "Cambiar a tema claro" : "Cambiar a tema oscuro"} onClick={() => preferencias({ tema: oscuro ? "claro" : "oscuro" })}>
            {oscuro ? <Sun /> : <Moon />}
          </IconButton>
        </Tooltip>
        <Popover
          className="w-72 p-1"
          disparador={
            <button type="button" className="flex items-center gap-2 rounded-lg p-1 text-left hover:bg-ink/5" aria-label={`Cuenta de ${datos.usuario.nombre}`}>
              <Monograma nombre={datos.usuario.nombre} tamano={30} />
            </button>
          }
        >
          <div className="p-3">
            <p className="truncate text-sm font-semibold">{datos.usuario.nombre}</p>
            <p className="truncate text-xs text-ink-3">{datos.usuario.email}</p>
            <p className="mt-0.5 truncate text-2xs font-medium text-brand">{datos.cliente.nombre}</p>
            <div className="my-3 h-px bg-line" />
            <button type="button" onClick={() => setContrasena(true)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-brand-soft">
              <KeyRound className="size-4 text-ink-3" aria-hidden /> Cambiar contraseña
            </button>
            <button
              type="button"
              disabled={saliendo}
              onClick={() => iniciar(() => salirPortal())}
              className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm text-danger hover:bg-danger-soft disabled:opacity-60"
            >
              <LogOut className="size-4" aria-hidden /> {saliendo ? "Cerrando sesión…" : "Cerrar sesión"}
            </button>
          </div>
        </Popover>
      </div>
      <DialogoContrasena abierto={contrasena} onCambio={setContrasena} />
    </header>
  );
}

function Novedades({ novedades, onAbrir }: { novedades: DatosPortal["novedades"]; onAbrir: (trabajo: string) => void }) {
  const sinLeer = novedades.filter((n) => !n.leida).length;
  const [abierto, setAbierto] = useState(false);
  const [, iniciar] = useTransition();
  const cambiar = (v: boolean) => {
    setAbierto(v);
    if (!v && sinLeer) iniciar(async () => void (await marcarNovedadesPortal()));
  };
  return (
    <Popover
      abierto={abierto}
      className="w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden"
      onCambio={cambiar}
      disparador={
        <IconButton etiqueta={sinLeer ? `Novedades, ${sinLeer} sin leer` : "Novedades"}>
          <Bell />
          {sinLeer > 0 && (
            <span className="tabular absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-none font-bold text-white ring-2 ring-canvas">
              {sinLeer > 9 ? "9+" : sinLeer}
            </span>
          )}
        </IconButton>
      }
    >
      <p className="border-b border-line px-4 py-3 text-sm font-semibold">Novedades</p>
      <ul className="max-h-[60dvh] overflow-y-auto p-2">
        {novedades.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-3">Sin novedades por ahora.</li>}
        {novedades.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => {
                cambiar(false);
                onAbrir(n.trabajo);
              }}
              className="w-full rounded-lg px-2.5 py-2.5 text-left hover:bg-ink/[0.04] dark:hover:bg-white/[0.05]"
            >
              <span className={cn("block text-sm", n.leida ? "text-ink-2" : "font-semibold")}>{n.titulo}</span>
              <span className="mt-0.5 line-clamp-3 block text-xs whitespace-pre-line text-ink-3">{n.texto}</span>
              <span className="mt-1 block text-2xs text-ink-3" suppressHydrationWarning>{formato.fechaHora(n.creado)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Popover>
  );
}

// ─── Trabajo ────────────────────────────────────────────────

function Trabajo({ t, hoy, abierto, onAlternar }: { t: TrabajoPortal; hoy: string; abierto: boolean; onAlternar: () => void }) {
  const [seccion, setSeccion] = useState<Seccion>("seguimiento");
  const reducir = useReducedMotion();
  const fase = FASE_INFO[t.fase];
  const dias = t.vencimiento && !cerrada(t.fase) ? diferenciaDias(hoy, t.vencimiento) : null;
  const panel = `trabajo-${clave(t)}`;
  const mensajesEquipo = t.mensajes.filter((m) => !m.deCliente).length;
  const pideDocumentacion = t.abierto && t.fase === "subsanar";
  return (
    <li id={`t-${clave(t)}`} className={cn("scroll-mt-20 overflow-hidden rounded-lg border bg-surface", pideDocumentacion ? "border-amber/60" : "border-line")}>
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={abierto}
        aria-controls={panel}
        className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-surface-2 sm:flex sm:gap-x-4 sm:px-5"
      >
        <GlifoFase fase={t.fase} />
        <span className="min-w-0 sm:flex-1">
          <span className="block text-sm font-semibold sm:truncate">
            <span aria-hidden><Codigo texto={t.codigo} /></span>
            <span className="sr-only">{t.codigo}</span>
          </span>
          <span className="block text-xs text-ink-3">
            {t.solicitud ? "Solicitud enviada, pendiente de revisar" : t.lista === "expedientes" ? "Expediente" : "Solicitud en preparación"}
            {t.tipoFicha && ` · Ficha ${t.tipoFicha}`}
          </span>
        </span>
        <span className="order-4 col-span-2 col-start-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:order-none sm:shrink-0">
          <ReglaPasos pasos={t.pasos} />
          {t.mensajes.length > 0 && (
            <span className="flex items-center gap-1 text-xs text-ink-3" title={`${t.mensajes.length} mensajes`}>
              <MessageSquare className="size-3.5" aria-hidden />
              <span className="tabular">{t.mensajes.length}</span>
              <span className="sr-only">mensajes</span>
            </span>
          )}
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", fase.fondo, fase.texto)}>{FASE_CLIENTE[t.fase]}</span>
          {t.dictamen?.fecha && <Badge tono="exito"><FileCheck2 className="size-3" aria-hidden /> Dictamen enviado</Badge>}
          {dias !== null && (
            <span className={cn("tabular text-xs", dias < 0 ? "font-semibold text-danger" : dias <= 5 ? "text-amber" : "text-ink-3")}>
              {dias < 0 ? "Fecha prevista superada" : dias === 0 ? "Fecha prevista: hoy" : `Prevista: ${formato.corta(t.vencimiento!)}`}
            </span>
          )}
        </span>
        <ChevronDown className={cn("size-4 text-ink-3 transition-transform duration-200", abierto && "rotate-180")} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {abierto && (
          <motion.div
            id={panel}
            initial={reducir ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reducir ? { opacity: 1 } : { height: "auto", opacity: 1 }}
            exit={reducir ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          >
            <div className="space-y-4 border-t border-line px-4 py-4 sm:px-5">
              {pideDocumentacion && (
                <div className="flex flex-wrap items-center gap-3 rounded-md bg-amber-soft px-3 py-2.5 text-sm">
                  <CircleAlert className="size-4 shrink-0 text-amber" aria-hidden />
                  <span className="min-w-0 flex-1">Necesitamos documentación para continuar. Revisa los mensajes de tu equipo y súbela aquí.</span>
                  <Button tamano="sm" icono={<Upload />} onClick={() => setSeccion("documentos")}>Subir documentación</Button>
                </div>
              )}
              <Tabs<Seccion>
                etiqueta={`Secciones de ${t.codigo}`}
                compacto
                className="[scrollbar-width:none]"
                valor={seccion}
                onCambio={setSeccion}
                pestanas={[
                  { valor: "seguimiento", etiqueta: "Seguimiento", icono: <History className="max-sm:hidden" /> },
                  { valor: "documentos", etiqueta: "Documentos", icono: <FileText className="max-sm:hidden" />, contador: t.documentos.length },
                  { valor: "mensajes", etiqueta: "Mensajes", icono: <MessageSquare className="max-sm:hidden" />, contador: t.mensajes.length || undefined },
                ]}
              />
              <div role="tabpanel" aria-label={seccion}>
                {seccion === "seguimiento" && <Seguimiento t={t} />}
                {seccion === "documentos" && <Documentos t={t} />}
                {seccion === "mensajes" && <Mensajes t={t} />}
              </div>
              {seccion !== "mensajes" && mensajesEquipo > 0 && (
                <button type="button" onClick={() => setSeccion("mensajes")} className="flex items-center gap-1.5 text-xs font-medium text-brand hover:underline">
                  <MessageSquare className="size-3.5" aria-hidden /> Ver la conversación con Margube ({t.mensajes.length})
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

/** Código largo (PRE_20261209_RES020_N808_(NATURGY)): en móvil solo se parte tras los guiones bajos */
function Codigo({ texto }: { texto: string }) {
  const partes = texto.split("_");
  return (
    <>
      {partes.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          {i < partes.length - 1 ? `${p}_` : p}
        </Fragment>
      ))}
    </>
  );
}

/** Regla compacta de pasos para la fila: una marca por paso, como la regla de plazos */
function ReglaPasos({ pasos }: { pasos: PasoPortal[] }) {
  const hechos = pasos.filter((p) => p.estado === "hecho").length;
  const actual = pasos.find((p) => p.estado === "actual");
  return (
    <span className="flex items-center gap-0.5" title={actual ? `Paso ${hechos + 1} de ${pasos.length}: ${actual.nombre}` : `${hechos} de ${pasos.length} pasos`}>
      {pasos.map((p) => (
        <span
          key={p.nombre}
          className={cn(
            "h-1.5 w-3 rounded-full",
            p.estado === "hecho" && "bg-brand",
            p.estado === "actual" && (p.espera ? "bg-amber-fill" : "bg-brand/40"),
            (p.estado === "pendiente" || p.estado === "omitido") && "bg-line-strong",
          )}
          aria-hidden
        />
      ))}
      <span className="sr-only">{actual ? `Paso ${hechos + 1} de ${pasos.length}: ${actual.nombre}` : `${hechos} de ${pasos.length} pasos completados`}</span>
    </span>
  );
}

function Pasos({ pasos }: { pasos: PasoPortal[] }) {
  return (
    <ol className="grid gap-3 sm:auto-cols-fr sm:grid-flow-col sm:gap-0" aria-label="Pasos del trabajo">
      {pasos.map((p, i) => (
        <li key={p.nombre} className="relative flex items-start gap-3 sm:flex-col sm:items-center sm:gap-2 sm:text-center">
          {i > 0 && (
            <span className={cn("absolute top-3.5 right-1/2 hidden h-0.5 w-full -translate-y-1/2 sm:block", p.estado === "hecho" ? "bg-brand" : "bg-line")} aria-hidden />
          )}
          <span
            className={cn(
              "relative flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-4 ring-surface",
              p.estado === "hecho" && "bg-brand text-on-brand",
              p.estado === "actual" && "border-2 border-brand bg-surface text-brand",
              p.estado === "pendiente" && "border border-line-strong bg-surface text-ink-3",
              p.estado === "omitido" && "border border-dashed border-line-strong bg-surface text-ink-3 opacity-60",
            )}
          >
            {p.estado === "hecho" ? <Check className="size-4" aria-hidden /> : i + 1}
          </span>
          <span className="min-w-0 sm:px-1">
            <span className={cn("block text-sm", p.estado === "actual" ? "font-semibold text-ink" : p.estado === "hecho" ? "text-ink" : "text-ink-3")}>
              {p.nombre}
              <span className="sr-only">: {p.estado === "hecho" ? "completado" : p.estado === "actual" ? "en este paso" : p.estado === "omitido" ? "no se realizará" : "pendiente"}</span>
            </span>
            {p.fecha && <span className="tabular block text-xs text-ink-3">{formato.corta(p.fecha)}</span>}
            {p.nota && <span className={cn("block text-xs font-medium", p.espera ? "text-amber" : "text-brand")}>{p.nota}</span>}
            {!p.fecha && !p.nota && p.estado === "actual" && <span className="block text-xs text-brand">En este paso</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Seguimiento({ t }: { t: TrabajoPortal }) {
  return (
    <div className="space-y-6">
      <Pasos pasos={t.pasos} />
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {[
              ["Entrada", t.entrada],
              ["Inicio", t.inicio],
              ["Fecha prevista", t.vencimiento],
              [t.lista === "expedientes" ? "Cierre" : "Oferta firmada", t.cierre],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-ink-3">{k}</dt>
                <dd className="tabular">{v ? formato.corta(v) : "—"}</dd>
              </div>
            ))}
          </dl>
          {t.dictamen && (
            <div className="rounded-md bg-success-soft/60 p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-success"><FileCheck2 className="size-3.5" aria-hidden /> Dictamen</p>
              <p className="mt-1 text-sm">
                {t.dictamen.numero ? `Nº ${t.dictamen.numero}` : "Número pendiente"}
                {t.dictamen.fecha && ` · enviado el ${formato.corta(t.dictamen.fecha)}`}
                {t.dictamen.resultado && <span className="block font-medium">Resultado: {t.dictamen.resultado}</span>}
              </p>
            </div>
          )}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-3"><UserRound className="size-3.5" aria-hidden /> Vuestro equipo en Margube</p>
            {t.equipo.length === 0 ? (
              <p className="text-sm text-ink-3">Os asignaremos un equipo en cuanto se tramite.</p>
            ) : (
              <ul className="space-y-2">
                {t.equipo.map((p) => (
                  <li key={`${p.papel}-${p.nombre}`} className="flex items-center gap-2.5 text-sm">
                    <Avatar nombre={p.nombre} tamano={28} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.nombre}</span>
                      <span className="block text-xs text-ink-3">{p.papel}</span>
                    </span>
                    {p.email && (
                      <a href={`mailto:${p.email}?subject=${encodeURIComponent(t.codigo)}`} className="rounded-md p-1.5 text-ink-3 hover:bg-ink/5 hover:text-brand" aria-label={`Escribir a ${p.nombre}`}>
                        <Mail className="size-4" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-3"><History className="size-3.5" aria-hidden /> Historial</p>
          {t.historial.length === 0 ? (
            <p className="text-sm text-ink-3">Sin cambios registrados.</p>
          ) : (
            <ol className="relative space-y-3 border-l border-line pl-4">
              {t.historial.map((h, i) => (
                <li key={`${h.fecha}-${i}`} className="relative text-sm">
                  <span className={cn("absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-4 ring-surface", i === 0 ? "bg-brand" : "bg-line-strong")} aria-hidden />
                  <span className={cn(i === 0 && "font-medium")}>{h.texto}</span>
                  <time dateTime={h.fecha} className="block text-xs text-ink-3" suppressHydrationWarning>{formato.fechaHora(h.fecha)}</time>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-4 flex items-center gap-1.5 text-2xs text-ink-3" suppressHydrationWarning>
            <CalendarClock className="size-3.5" aria-hidden /> Actualizado {formato.fechaHora(t.modificado)}
          </p>
        </div>
      </div>
    </div>
  );
}

function Documentos({ t }: { t: TrabajoPortal }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [subiendo, iniciar] = useTransition();
  const [arrastrando, setArrastrando] = useState(false);
  const [borrar, setBorrar] = useState<DocumentoPortal | null>(null);
  const deMargube = t.documentos.filter((d) => !d.deCliente);
  const vuestros = t.documentos.filter((d) => d.deCliente);

  const subir = (archivos: File[]) => {
    if (entrada.current) entrada.current.value = "";
    if (!archivos.length) return;
    iniciar(async () => {
      const fd = new FormData();
      archivos.forEach((a) => fd.append("archivos", a));
      const r = await subirDocumentosPortal(t.lista, t.id, fd);
      if (!r.ok) toast(r.error, { tipo: "aviso" });
      else toast(archivos.length === 1 ? "Documento enviado a Margube" : `${archivos.length} documentos enviados a Margube`);
    });
  };

  const fila = (d: DocumentoPortal) => (
    <li key={d.id} className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm">
      <a href={`/adjuntos/${d.id}`} className="flex min-w-0 flex-1 items-center gap-2 hover:text-brand">
        <Download className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 truncate">{d.nombre}</span>
      </a>
      <span className="shrink-0 text-2xs text-ink-3" suppressHydrationWarning>{tamanoLegible(d.tamano)} · {formato.corta(d.creado.slice(0, 10))}</span>
      {d.propio && t.abierto && (
        <IconButton etiqueta={`Eliminar ${d.nombre}`} tamano="sm" onClick={() => setBorrar(d)}><Trash2 /></IconButton>
      )}
    </li>
  );

  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <section aria-label="Documentos de Margube">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-3"><FileText className="size-3.5" aria-hidden /> De Margube</p>
        {deMargube.length === 0 ? <p className="text-sm text-ink-3">Todavía no hay documentos publicados.</p> : <ul className="space-y-1.5">{deMargube.map(fila)}</ul>}
      </section>
      <section aria-label="Documentación enviada">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-3"><Upload className="size-3.5" aria-hidden /> Enviados por vosotros</p>
        {vuestros.length > 0 && <ul className="mb-3 space-y-1.5">{vuestros.map(fila)}</ul>}
        {t.abierto ? (
          <>
            <input ref={entrada} type="file" multiple accept={ACEPTA} className="hidden" onChange={(e) => subir(Array.from(e.target.files ?? []))} aria-hidden tabIndex={-1} />
            <button
              type="button"
              disabled={subiendo}
              onClick={() => entrada.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setArrastrando(true);
              }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={(e) => {
                e.preventDefault();
                setArrastrando(false);
                subir(Array.from(e.dataTransfer.files));
              }}
              className={cn(
                "flex w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-3 py-5 text-sm font-medium transition-colors disabled:opacity-60",
                arrastrando ? "border-brand bg-brand-soft text-brand" : "border-line-strong text-ink-3 hover:border-brand hover:bg-brand-soft/50 hover:text-brand",
              )}
            >
              <span className="flex items-center gap-2"><Upload className="size-4" aria-hidden /> {subiendo ? "Enviando…" : "Subir documentación"}</span>
              <span className="text-2xs font-normal">Arrastra aquí o elige archivos · PDF, imágenes, Office o ZIP · hasta 25 MB</span>
            </button>
          </>
        ) : (
          vuestros.length === 0 && <p className="text-sm text-ink-3">Este trabajo está cerrado.</p>
        )}
      </section>
      <Confirmar
        abierto={!!borrar}
        onCambio={(v) => !v && setBorrar(null)}
        titulo="¿Eliminar el documento?"
        texto={`Se eliminará «${borrar?.nombre ?? ""}» y Margube dejará de verlo.`}
        accion="Eliminar documento"
        onConfirmar={() => {
          if (!borrar) return;
          iniciar(async () => {
            const r = await eliminarDocumentoPortal(borrar.id);
            if (!r.ok) toast(r.error, { tipo: "aviso" });
          });
        }}
      />
    </div>
  );
}

function Mensajes({ t }: { t: TrabajoPortal }) {
  const [texto, setTexto] = useState("");
  const [enviando, iniciar] = useTransition();
  const final = useRef<HTMLLIElement>(null);
  useEffect(() => {
    final.current?.scrollIntoView({ block: "nearest" });
  }, [t.mensajes.length]);

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    iniciar(async () => {
      const r = await enviarMensajePortal(t.lista, t.id, texto);
      if (!r.ok) return void toast(r.error, { tipo: "aviso" });
      setTexto("");
      toast("Mensaje enviado. Te avisaremos por correo cuando te respondan.");
    });
  };

  return (
    <section aria-label="Mensajes con Margube" className="space-y-4">
      {t.mensajes.length === 0 ? (
        <p className="rounded-md bg-surface-2 px-4 py-6 text-center text-sm text-ink-3">
          ¿Alguna duda sobre este trabajo? Escribe a vuestro equipo en Margube; la respuesta aparecerá aquí y os llegará por correo.
        </p>
      ) : (
        <ul className="max-h-96 space-y-3 overflow-y-auto pr-1">
          {t.mensajes.map((m) => (
            <li key={m.id} className={cn("flex gap-2.5", m.deCliente && "flex-row-reverse")}>
              <Avatar nombre={m.autor} tamano={28} />
              <div className={cn("max-w-[80%] rounded-lg px-3 py-2 text-sm", m.deCliente ? "rounded-tr-sm bg-brand-soft" : "rounded-tl-sm bg-surface-2")}>
                <p className="flex flex-wrap items-baseline gap-x-2 text-xs">
                  <span className="font-semibold">{m.propio ? "Tú" : m.autor}</span>
                  {!m.deCliente && <span className="text-brand">Margube</span>}
                  <time dateTime={m.creado} className="text-ink-3" suppressHydrationWarning>{formato.fechaHora(m.creado)}</time>
                </p>
                <p className="mt-0.5 break-words whitespace-pre-line">{m.texto}</p>
              </div>
            </li>
          ))}
          <li ref={final} aria-hidden />
        </ul>
      )}
      <form onSubmit={enviar} className="flex items-end gap-2">
        <Textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) enviar(e);
          }}
          rows={2}
          maxLength={5000}
          className="min-h-16 flex-1"
          placeholder="Escribe un mensaje para Margube…"
          aria-label="Mensaje para Margube"
        />
        <Button type="submit" variante="primario" icono={<Send />} disabled={enviando || !texto.trim()}>{enviando ? "Enviando…" : "Enviar"}</Button>
      </form>
    </section>
  );
}

// ─── Diálogos ───────────────────────────────────────────────

function DialogoSolicitud({ abierto, onCambio, onCreado }: { abierto: boolean; onCambio: (v: boolean) => void; onCreado: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [enviando, iniciar] = useTransition();
  const cerrar = (v: boolean) => {
    if (!v) {
      setError(null);
      setArchivos([]);
    }
    onCambio(v);
  };
  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.delete("archivos");
    archivos.forEach((a) => fd.append("archivos", a));
    iniciar(async () => {
      const r = await solicitarVerificacion(fd);
      if (!r.ok) return setError(r.error);
      cerrar(false);
      onCreado();
      toast(`Solicitud enviada (${r.datos.codigo}). Os contactaremos en breve.`);
    });
  };
  return (
    <Dialog
      abierto={abierto}
      onCambio={cerrar}
      titulo="Solicitar una verificación"
      descripcion="Cuéntanos qué actuación queréis verificar. Coordinación la revisará y os contactará con la oferta."
      ancho="max-w-xl"
    >
      <form onSubmit={enviar} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Tipo de ficha (opcional)" htmlFor="sol-ficha" ayuda="Si la conocéis, p. ej. RES020 o IND050.">
            <Input id="sol-ficha" name="tipoFicha" maxLength={6} placeholder="RES020" className="uppercase" autoComplete="off" />
          </Campo>
          <Campo etiqueta="Fecha deseada (opcional)" htmlFor="sol-fecha">
            <Input id="sol-fecha" name="fechaDeseada" type="date" />
          </Campo>
        </div>
        <Campo etiqueta="Ubicación (opcional)" htmlFor="sol-ubicacion">
          <Input id="sol-ubicacion" name="ubicacion" maxLength={300} placeholder="Dirección o instalación" autoComplete="off" />
        </Campo>
        <Campo etiqueta="Descripción de la actuación" htmlFor="sol-desc">
          <Textarea id="sol-desc" name="descripcion" rows={5} minLength={10} maxLength={5000} required placeholder="Qué medida de ahorro se ha hecho, en qué instalación, ahorro estimado, persona de contacto…" />
        </Campo>
        <Campo etiqueta="Documentación (opcional)" htmlFor="sol-archivos" ayuda="Facturas, fichas técnicas, fotos… Hasta 10 archivos de 25 MB.">
          <Input
            id="sol-archivos"
            name="archivos"
            type="file"
            multiple
            accept={ACEPTA}
            onChange={(e) => setArchivos(Array.from(e.target.files ?? []))}
            className="h-auto py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-brand"
          />
        </Campo>
        {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={() => cerrar(false)}>Cancelar</Button>
          <Button type="submit" variante="primario" icono={<Send />} disabled={enviando}>{enviando ? "Enviando…" : "Enviar solicitud"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

function DialogoContrasena({ abierto, onCambio }: { abierto: boolean; onCambio: (v: boolean) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const nueva = String(fd.get("nueva") ?? "");
    if (nueva !== String(fd.get("repetir") ?? "")) return setError("Las contraseñas nuevas no coinciden.");
    iniciar(async () => {
      const r = await cambiarContrasena("portal", String(fd.get("actual") ?? ""), nueva);
      if (!r.ok) return setError(r.error);
      setError(null);
      onCambio(false);
      toast("Contraseña cambiada");
    });
  };
  return (
    <Dialog abierto={abierto} onCambio={(v) => { setError(null); onCambio(v); }} titulo="Cambiar contraseña" descripcion="Mínimo 10 caracteres, con letras y números." ancho="max-w-sm">
      <form onSubmit={enviar} className="space-y-4">
        <Campo etiqueta="Contraseña actual" htmlFor="pp-actual"><Input id="pp-actual" name="actual" type="password" autoComplete="current-password" required /></Campo>
        <Campo etiqueta="Contraseña nueva" htmlFor="pp-nueva"><Input id="pp-nueva" name="nueva" type="password" autoComplete="new-password" minLength={10} required /></Campo>
        <Campo etiqueta="Repite la contraseña nueva" htmlFor="pp-repetir"><Input id="pp-repetir" name="repetir" type="password" autoComplete="new-password" minLength={10} required /></Campo>
        {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={() => onCambio(false)}>Cancelar</Button>
          <Button type="submit" variante="primario" disabled={enviando}>{enviando ? "Guardando…" : "Cambiar contraseña"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
