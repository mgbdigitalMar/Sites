"use client";

import { motion, useReducedMotion } from "motion/react";
import {
  AlarmClock, ArrowLeftRight, Bell, CalendarPlus, Copy, Check, ChevronsLeft, ChevronsRight, ClipboardCheck, Clock, FilePlus2, Handshake, KeyRound, LogOut, Monitor, Moon,
  MessageSquare, MoreHorizontal, Paperclip, Pencil, Plus, Search, Sun, TriangleAlert, UserPlus, Wrench, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { cambiarContrasena, salirPanel } from "@/app/acceso/acciones";
import { estadoCalendario, generarEnlaceCalendario, type EstadoCalendario } from "@/app/acciones";
import { cn } from "@/lib/cn";
import { formato } from "@/lib/fechas";
import { LISTAS, type ListaSlug } from "@/lib/listas";
import { NOMBRE_ROL } from "@/lib/permisos";
import { MARCA } from "@/lib/marca";
import { useDatos, type Aviso, type TipoAviso } from "../estado/Datos";
import { preferencias, ui$, usePreferencia, useUI, type Tema } from "../estado/preferencias";
import { PanelElemento } from "../lista/PanelElemento";
import { Button, Campo, IconButton, Input, Kbd } from "../ui/base";
import { Avatar } from "../ui/display";
import { Tabs, toast } from "../ui/feedback";
import { Dialog, Popover, Tooltip, useMediaQuery } from "../ui/overlays";
import { Logo } from "./Logo";
import { listaDeRuta, seccionActiva, seccionesPara } from "./navegacion";
import { PaletaComandos } from "./PaletaComandos";
import { useOscuro } from "./useOscuro";

/** Aplica el tema elegido (el script del <head> ya lo aplicó antes de pintar) */
function useTemaAplicado() {
  const tema = usePreferencia((p) => p.tema);
  const oscuroSistema = useMediaQuery("(prefers-color-scheme: dark)");
  useEffect(() => {
    const oscuro = tema === "oscuro" || (tema === "sistema" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = oscuro ? "dark" : "light";
  }, [tema, oscuroSistema]);
}

/** Atajos globales: Ctrl/⌘+K abre la paleta; N crea un elemento */
function useAtajos(pathname: string, puedeCrear: boolean) {
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ui$.paleta(true);
        return;
      }
      const destino = e.target as HTMLElement;
      const escribiendo = destino.closest("input, textarea, select, [contenteditable], [role=dialog], [role=menu], [role=listbox], [role=alertdialog]");
      if (puedeCrear && !escribiendo && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        ui$.nuevo(listaDeRuta(pathname));
      }
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [pathname, puedeCrear]);
}

/** Secciones de navegación que corresponden al rol del usuario */
function useSecciones() {
  const { permisos } = useDatos();
  return useMemo(() => seccionesPara(permisos), [permisos]);
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  useTemaAplicado();
  const { permisos } = useDatos();
  useAtajos(pathname, permisos.gestion);
  // La primera página llega ya pintada del servidor: solo se anima al navegar
  const primera = useRef(true);
  useEffect(() => {
    primera.current = false;
  }, []);
  const colapsadaPref = usePreferencia((p) => p.barraColapsada);
  const escritorio = useMediaQuery("(min-width: 64rem)");
  const rail = colapsadaPref || !escritorio;

  return (
    <div className="min-h-dvh md:flex">
      <a href="#contenido" className="sr-only z-(--z-toast) rounded-md bg-brand px-3 py-2 text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Saltar al contenido
      </a>
      <BarraLateral rail={rail} pathname={pathname} />
      <div className="flex min-w-0 flex-1 flex-col">
        <BarraSuperior pathname={pathname} />
        <main id="contenido" className="flex-1 pb-[calc(env(safe-area-inset-bottom)+4.5rem)] md:pb-0">
          <motion.div
            key={pathname}
            initial={primera.current ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
      <NavegacionMovil pathname={pathname} />
      <PanelElemento />
      <ElegirLista />
      <PaletaComandos />
    </div>
  );
}

// ── Barra lateral ──

function BarraLateral({ rail, pathname }: { rail: boolean; pathname: string }) {
  const activa = seccionActiva(pathname);
  const secciones = useSecciones();
  const colapsada = usePreferencia((p) => p.barraColapsada);
  const escritorio = useMediaQuery("(min-width: 64rem)");
  const reducir = useReducedMotion();
  return (
    <aside
      className={cn("zona-marca sticky top-0 z-(--z-shell) hidden h-dvh shrink-0 flex-col md:flex", rail ? "w-[68px]" : "w-60")}
      aria-label="Navegación principal"
    >
      {/* Aspa de la identidad Margube, desvanecida hacia arriba */}
      <div className="patron-aspa pointer-events-none absolute inset-x-0 bottom-0 h-56 [mask-image:linear-gradient(to_top,black,transparent)]" aria-hidden />
      <div className={cn("relative flex h-18 items-center", rail ? "justify-center" : "px-5")}>
        <Link href="/" aria-label={`${MARCA.nombre}, inicio`} className="rounded-lg">
          <Logo soloSimbolo={rail} tono="blanco" />
        </Link>
      </div>
      <nav className="relative flex-1 overflow-y-auto px-3 pt-2">
        {secciones.map((s) => {
          const esActiva = activa?.ruta === s.ruta;
          const enlace = (
            <Link
              href={s.ruta}
              aria-current={esActiva ? "page" : undefined}
              className={cn(
                "relative flex h-9 items-center gap-3 rounded-[10px_10px_4px_10px] text-sm font-medium transition-colors duration-150",
                rail ? "justify-center" : "px-3",
                esActiva ? "text-white" : "text-ink-2 hover:bg-white/[0.07] hover:text-ink",
              )}
            >
              {esActiva && (
                <motion.span
                  layoutId="nav-activa"
                  className="absolute inset-0 rounded-[10px_10px_4px_10px] bg-[#2251ff] shadow-[0_6px_16px_-6px_rgb(34_81_255/0.7)]"
                  transition={reducir ? { duration: 0 } : { type: "spring", duration: 0.3, bounce: 0.1 }}
                />
              )}
              <s.icono className="relative size-[18px] shrink-0" aria-hidden />
              <span className={cn("relative", rail && "sr-only")}>{s.nombre}</span>
            </Link>
          );
          return (
            <div key={s.ruta} className="mb-0.5">
              {s.grupo &&
                (rail ? (
                  <div className="mx-auto my-2 h-px w-6 bg-line" aria-hidden />
                ) : (
                  <p className="px-3 pt-4 pb-1.5 text-2xs font-medium text-ink-3">{s.grupo}</p>
                ))}
              {rail ? (
                <Tooltip texto={s.nombre} lado="right">
                  {enlace}
                </Tooltip>
              ) : (
                enlace
              )}
            </div>
          );
        })}
      </nav>
      <div className={cn("relative space-y-2 p-3", rail && "flex flex-col items-center")}>
        {escritorio && (
          <Tooltip texto={colapsada ? "Expandir barra lateral" : "Contraer barra lateral"} lado="right">
            <IconButton
              etiqueta={colapsada ? "Expandir barra lateral" : "Contraer barra lateral"}
              tamano="sm"
              onClick={() => preferencias({ barraColapsada: !colapsada })}
              className={cn(!rail && "ml-auto flex")}
            >
              {colapsada ? <ChevronsRight /> : <ChevronsLeft />}
            </IconButton>
          </Tooltip>
        )}
        <MenuUsuario compacto={rail} />
      </div>
    </aside>
  );
}

// ── Usuario: tema, contraseña y cierre de sesión ──

function MenuUsuario({ compacto = false }: { compacto?: boolean }) {
  const { usuario } = useDatos();
  const [cambiar, setCambiar] = useState(false);
  const [calendario, setCalendario] = useState(false);
  return (
    <>
      <Popover
        align="start"
        className="w-[19rem] p-1"
        disparador={
          <button
            type="button"
            className={cn("flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-white/[0.07]", compacto && "w-auto")}
            aria-label={`Cuenta de ${usuario.nombre}`}
          >
            <Avatar nombre={usuario.nombre} tamano={30} />
            {!compacto && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{usuario.nombre}</span>
                <span className="block truncate text-2xs text-ink-3">{NOMBRE_ROL[usuario.rol]}</span>
              </span>
            )}
          </button>
        }
      >
        <Preferencias onCambiarContrasena={() => setCambiar(true)} onCalendario={() => setCalendario(true)} />
      </Popover>
      <DialogoContrasena abierto={cambiar} onCambio={setCambiar} />
      <DialogoCalendario abierto={calendario} onCambio={setCalendario} />
    </>
  );
}

function Preferencias({ onCambiarContrasena, onCalendario }: { onCambiarContrasena: () => void; onCalendario: () => void }) {
  const tema = usePreferencia((p) => p.tema);
  const { usuario } = useDatos();
  const [saliendo, iniciar] = useTransition();
  return (
    <div className="p-3">
      <div className="mb-3 flex items-center gap-3">
        <Avatar nombre={usuario.nombre} tamano={36} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{usuario.nombre}</p>
          <p className="truncate text-xs text-ink-3">{usuario.email}</p>
          <p className="mt-0.5 text-2xs font-medium text-brand">{NOMBRE_ROL[usuario.rol]}</p>
        </div>
      </div>
      <p className="mb-2 text-xs font-medium text-ink-3">Tema</p>
      <Tabs<Tema>
        etiqueta="Tema"
        compacto
        className="w-full [&>button]:flex-1 [&>button]:justify-center"
        valor={tema}
        onCambio={(t) => preferencias({ tema: t })}
        pestanas={[
          { valor: "claro", etiqueta: "Claro", icono: <Sun /> },
          { valor: "oscuro", etiqueta: "Oscuro", icono: <Moon /> },
          { valor: "sistema", etiqueta: "Sistema", icono: <Monitor /> },
        ]}
      />
      <div className="my-3 h-px bg-line" />
      <button type="button" onClick={onCalendario} className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-brand-soft">
        <CalendarPlus className="size-4 text-ink-3" aria-hidden />
        Calendario de Outlook
      </button>
      <button type="button" onClick={onCambiarContrasena} className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-brand-soft">
        <KeyRound className="size-4 text-ink-3" aria-hidden />
        Cambiar contraseña
      </button>
      <button
        type="button"
        disabled={saliendo}
        onClick={() => iniciar(() => salirPanel())}
        className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm text-danger hover:bg-danger-soft disabled:opacity-60"
      >
        <LogOut className="size-4" aria-hidden />
        {saliendo ? "Cerrando sesión…" : "Cerrar sesión"}
      </button>
    </div>
  );
}

function DialogoCalendario({ abierto, onCambio }: { abierto: boolean; onCambio: (v: boolean) => void }) {
  const [estado, setEstado] = useState<EstadoCalendario | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, iniciar] = useTransition();
  useEffect(() => {
    if (!abierto) return;
    let vivo = true;
    estadoCalendario().then((r) => vivo && (r.ok ? setEstado(r.datos) : setError(r.error)));
    return () => {
      vivo = false;
    };
  }, [abierto]);
  const generar = () =>
    iniciar(async () => {
      const r = await generarEnlaceCalendario();
      if (!r.ok) return setError(r.error);
      setEstado((e) => (e ? { ...e, urlIcal: r.datos } : e));
      toast("Enlace de calendario generado");
    });
  const copiar = async (url: string) => {
    await navigator.clipboard.writeText(url);
    toast("Enlace copiado");
  };
  return (
    <Dialog abierto={abierto} onCambio={onCambio} titulo="Calendario de Outlook" descripcion="Las fechas de inicio y de fin de tu trabajo, en tu calendario de Outlook." ancho="max-w-lg">
      {!estado ? (
        <p className="py-6 text-center text-sm text-ink-3">{error ?? "Cargando…"}</p>
      ) : (
        <div className="space-y-5 text-sm">
          <section className={cn("rounded-lg border p-3.5", estado.outlookDirecto ? "border-success/40 bg-success-soft/50" : "border-line bg-surface-2")}>
            <p className="font-semibold">{estado.outlookDirecto ? "Sincronización automática activa" : "Sincronización automática no configurada"}</p>
            <p className="mt-1 text-xs text-ink-2">
              {estado.outlookDirecto
                ? `Cada elemento que tienes asignado aparece en tu calendario de Outlook con un recordatorio antes de la fecha de fin (${estado.eventos} ${estado.eventos === 1 ? "evento" : "eventos"} ahora). Se actualiza solo al cambiar fechas, estado o asignaciones.`
                : "Administración puede conectar Microsoft 365 para que los eventos se creen solos en tu Outlook. Mientras tanto, usa la suscripción de abajo."}
            </p>
          </section>
          <section>
            <p className="font-semibold">Suscripción al calendario de la web</p>
            <p className="mt-1 text-xs text-ink-2">
              Incluye todo lo que ves en el calendario de la web. En Outlook: <strong>Agregar calendario → Suscribirse desde la web</strong> y pega el enlace. Outlook lo
              actualiza cada pocas horas. El enlace es personal: no lo compartas.
            </p>
            {estado.urlIcal ? (
              <div className="mt-3 flex gap-2">
                <Input readOnly value={estado.urlIcal} aria-label="Enlace del calendario" onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
                <Button icono={<Copy />} onClick={() => copiar(estado.urlIcal!)}>Copiar</Button>
              </div>
            ) : null}
            <Button className="mt-3" variante={estado.urlIcal ? "secundario" : "primario"} icono={<CalendarPlus />} disabled={cargando} onClick={generar}>
              {estado.urlIcal ? "Generar un enlace nuevo (invalida el anterior)" : "Crear mi enlace de calendario"}
            </Button>
          </section>
          {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-danger">{error}</p>}
        </div>
      )}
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
      const r = await cambiarContrasena("panel", String(fd.get("actual") ?? ""), nueva);
      if (!r.ok) return setError(r.error);
      setError(null);
      onCambio(false);
      toast("Contraseña cambiada. Se han cerrado tus otras sesiones.");
    });
  };
  return (
    <Dialog abierto={abierto} onCambio={(v) => { setError(null); onCambio(v); }} titulo="Cambiar contraseña" descripcion="Mínimo 10 caracteres, con letras y números." ancho="max-w-sm">
      <form onSubmit={enviar} className="space-y-4">
        <Campo etiqueta="Contraseña actual" htmlFor="pw-actual">
          <Input id="pw-actual" name="actual" type="password" autoComplete="current-password" required />
        </Campo>
        <Campo etiqueta="Contraseña nueva" htmlFor="pw-nueva">
          <Input id="pw-nueva" name="nueva" type="password" autoComplete="new-password" minLength={10} required />
        </Campo>
        <Campo etiqueta="Repite la contraseña nueva" htmlFor="pw-repetir">
          <Input id="pw-repetir" name="repetir" type="password" autoComplete="new-password" minLength={10} required />
        </Campo>
        {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={() => onCambio(false)}>Cancelar</Button>
          <Button type="submit" variante="primario" disabled={enviando}>{enviando ? "Guardando…" : "Cambiar contraseña"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

// ── Barra superior ──

function BarraSuperior({ pathname }: { pathname: string }) {
  const seccion = seccionActiva(pathname);
  const oscuro = useOscuro();
  const lista = listaDeRuta(pathname);
  const { permisos } = useDatos();
  return (
    <header className="glass pt-seguro sticky top-0 z-(--z-shell) border-x-0 border-t-0">
      <div className="flex h-14 items-center gap-2 px-4 lg:px-6">
        <Link href="/" className="md:hidden" aria-label={`${MARCA.nombre}, inicio`}>
          <Logo soloSimbolo />
        </Link>
        <p className="medida ml-1 truncate text-base font-semibold md:ml-0">{seccion?.nombre ?? MARCA.nombre}</p>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => ui$.paleta(true)}
          className="hidden h-9 w-64 items-center gap-2 rounded-md border border-line-strong bg-surface/70 px-3 text-sm text-ink-3 transition-colors hover:border-ink-3/50 hover:text-ink-2 sm:flex"
        >
          <Search className="size-4" aria-hidden />
          <span className="flex-1 text-left">Buscar o ir a…</span>
          <Kbd>Ctrl K</Kbd>
        </button>
        <IconButton etiqueta="Buscar" className="sm:hidden" onClick={() => ui$.paleta(true)}>
          <Search />
        </IconButton>
        <Tooltip texto={oscuro ? "Usar tema claro" : "Usar tema oscuro"}>
          <IconButton etiqueta={oscuro ? "Usar tema claro" : "Usar tema oscuro"} onClick={() => preferencias({ tema: oscuro ? "claro" : "oscuro" })}>
            {oscuro ? <Sun /> : <Moon />}
          </IconButton>
        </Tooltip>
        <CentroAvisos />
        {permisos.gestion && (
        <>
        <Tooltip texto="Nuevo elemento" atajo="N">
          <Button variante="primario" icono={<Plus />} onClick={() => ui$.nuevo(lista)} className="max-sm:hidden">
            Nuevo
          </Button>
        </Tooltip>
        <IconButton
          etiqueta="Nuevo elemento"
          onClick={() => ui$.nuevo(lista)}
          className="bg-brand text-on-brand hover:bg-brand-hover hover:text-on-brand sm:hidden dark:hover:bg-brand-hover"
        >
          <Plus />
        </IconButton>
        </>
        )}
      </div>
    </header>
  );
}

// ── Elegir lista al crear ──

function ElegirLista() {
  const abierto = useUI((u) => u.elegirLista);
  const ICONOS: Record<ListaSlug, ReactNode> = {
    "expedientes": <ClipboardCheck className="size-5" aria-hidden />,
    "preacuerdos": <Handshake className="size-5" aria-hidden />,
  };
  const TEXTOS: Record<ListaSlug, string> = {
    "expedientes": "Expedientes, fichas y plazos en días laborables.",
    "preacuerdos": "Peticiones de clientes, prioridades y ofertas.",
  };
  return (
    <Dialog abierto={abierto} onCambio={ui$.elegirLista} titulo="Nuevo elemento" descripcion="Elija la lista en la que quiere crearlo." ancho="max-w-md">
      <div className="grid gap-2">
        {LISTAS.map((l) => (
          <button
            key={l.slug}
            type="button"
            onClick={() => ui$.crear(l.slug)}
            className="flex items-start gap-3 rounded-lg border border-line p-4 text-left transition-colors hover:border-brand hover:bg-brand-soft/60"
          >
            <span className="mt-0.5 text-brand">{ICONOS[l.slug]}</span>
            <span>
              <span className="block text-sm font-semibold">{l.titulo}</span>
              <span className="mt-0.5 block text-xs text-ink-3">{TEXTOS[l.slug]}</span>
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}

// ── Centro de avisos ──
// Las notificaciones guardadas (asignaciones, cambios de estado, expedientes creados) se marcan como leídas en el servidor;
// los avisos calculados (vencimientos, subsanaciones) guardan su lectura en este navegador.

const ICONO_AVISO: Record<TipoAviso, { icono: ReactNode; clase: string }> = {
  vencido: { icono: <TriangleAlert />, clase: "bg-danger-soft text-danger" },
  vence: { icono: <AlarmClock />, clase: "bg-amber-soft text-amber" },
  subsanar: { icono: <Wrench />, clase: "bg-amber-soft text-amber" },
  exceso: { icono: <Clock />, clase: "bg-danger-soft text-danger" },
  asignacion: { icono: <UserPlus />, clase: "bg-brand-soft text-brand" },
  estado: { icono: <ArrowLeftRight />, clase: "bg-surface-2 text-ink-2" },
  creado: { icono: <FilePlus2 />, clase: "bg-violet-soft text-violet" },
  cambio: { icono: <Pencil />, clase: "bg-surface-2 text-ink-2" },
  mensaje: { icono: <MessageSquare />, clase: "bg-violet-soft text-violet" },
  documento: { icono: <Paperclip />, clase: "bg-violet-soft text-violet" },
};

export function marcarLeidas(ids: string[]) {
  preferencias((p) => ({ leidas: [...new Set([...p.leidas, ...ids])].slice(-600) }));
}

function CentroAvisos() {
  const { avisos, ahora, acciones } = useDatos();
  const leidas = usePreferencia((p) => p.leidas);
  const [filtro, setFiltro] = useState<"todas" | "no-leidas">("todas");
  const [abierto, setAbierto] = useState(false);
  const reducir = useReducedMotion();
  const leidasSet = useMemo(() => new Set(leidas), [leidas]);
  const esLeida = (a: Aviso) => leidasSet.has(a.id) || !!a.notificacion?.leida;
  const sinLeer = avisos.filter((a) => !esLeida(a)).length;
  const visibles = (filtro === "todas" ? avisos : avisos.filter((a) => !esLeida(a))).slice(0, 50);

  const marcar = (lista: Aviso[]) => {
    marcarLeidas(lista.map((a) => a.id));
    acciones.marcarNotificaciones(lista.flatMap((a) => (a.notificacion && !a.notificacion.leida ? [a.notificacion.id] : [])));
  };

  const abrir = (a: Aviso) => {
    marcar([a]);
    setAbierto(false);
    ui$.abrir(a.item.lista, a.item.id);
  };

  return (
    <Popover
      abierto={abierto}
      onCambio={setAbierto}
      className="w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden"
      disparador={
        <IconButton etiqueta={sinLeer ? `Avisos, ${sinLeer} sin leer` : "Avisos"}>
          <Bell />
          {sinLeer > 0 && (
            <span className="tabular absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-none font-bold text-white ring-2 ring-canvas dark:text-black">
              {sinLeer > 9 ? "9+" : sinLeer}
            </span>
          )}
        </IconButton>
      }
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="text-sm font-semibold">Avisos</p>
        <Button variante="fantasma" tamano="sm" icono={<Check />} disabled={!sinLeer} onClick={() => marcar(avisos.filter((a) => !esLeida(a)))}>
          Marcar todos como leídos
        </Button>
      </div>
      <div className="px-4 pt-3">
        <Tabs
          etiqueta="Filtrar avisos"
          compacto
          valor={filtro}
          onCambio={setFiltro}
          pestanas={[
            { valor: "todas", etiqueta: "Todos" },
            { valor: "no-leidas", etiqueta: "Sin leer", contador: sinLeer },
          ]}
        />
      </div>
      <ul className="max-h-[min(26rem,60dvh)] overflow-y-auto p-2">
        {visibles.length === 0 && (
          <li className="px-4 py-10 text-center text-sm text-ink-3">{filtro === "todas" ? "No hay avisos: nada vence ni te han asignado trabajo estos días." : "No tienes avisos sin leer."}</li>
        )}
        {visibles.map((a, i) => {
          const leida = esLeida(a);
          const ic = ICONO_AVISO[a.tipo];
          return (
            <motion.li
              key={a.id}
              initial={reducir ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(i, 6) * 0.03, ease: [0.23, 1, 0.32, 1] }}
              className="group relative"
            >
              <button type="button" onClick={() => abrir(a)} className="flex w-full gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors hover:bg-ink/[0.04] dark:hover:bg-white/[0.05]">
                <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full [&_svg]:size-3.5", ic.clase)} aria-hidden>
                  {ic.icono}
                </span>
                <span className="min-w-0 flex-1 pr-5">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn("text-sm", leida ? "text-ink-2" : "font-semibold text-ink")}>{a.titulo}</span>
                    <span className="shrink-0 text-2xs text-ink-3" suppressHydrationWarning>{formato.hace(a.fecha, ahora)}</span>
                  </span>
                  <span className="mt-0.5 line-clamp-4 block text-xs leading-relaxed whitespace-pre-line text-ink-3">{a.texto}</span>
                  {!leida && <span className="sr-only">Sin leer</span>}
                </span>
                {!leida && <span className="absolute top-3.5 right-3 size-2 rounded-full bg-brand" aria-hidden />}
              </button>
              {!leida && (
                <button
                  type="button"
                  onClick={() => marcar([a])}
                  className="absolute right-1.5 bottom-2 rounded-md p-1 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-ink/5 focus-visible:opacity-100"
                  aria-label={`Marcar «${a.titulo}» como leído`}
                >
                  <Check className="size-3.5" />
                </button>
              )}
            </motion.li>
          );
        })}
      </ul>
    </Popover>
  );
}

// ── Navegación inferior en móvil ──

function NavegacionMovil({ pathname }: { pathname: string }) {
  const activa = seccionActiva(pathname);
  const secciones = useSecciones();
  const [mas, setMas] = useState(false);
  const enMas = !!activa && !activa.movil;
  return (
    <>
      <nav className="glass pb-seguro fixed inset-x-0 bottom-0 z-(--z-shell) border-x-0 border-b-0 md:hidden" aria-label="Navegación principal">
        <ul className="flex [&>li]:flex-1">
          {secciones.filter((s) => s.movil).map((s) => (
            <li key={s.ruta}>
              <Link
                href={s.ruta}
                aria-current={activa?.ruta === s.ruta ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-2xs font-medium transition-colors active:scale-95 [&_svg]:size-5",
                  activa?.ruta === s.ruta ? "text-brand" : "text-ink-3",
                )}
              >
                <s.icono aria-hidden />
                {s.nombre}
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => setMas(true)}
              aria-expanded={mas}
              className={cn("flex h-16 w-full flex-col items-center justify-center gap-1 text-2xs font-medium [&_svg]:size-5", enMas ? "text-brand" : "text-ink-3")}
            >
              <MoreHorizontal aria-hidden />
              Más
            </button>
          </li>
        </ul>
      </nav>
      {mas && <HojaMas key={pathname} onCerrar={() => setMas(false)} pathname={pathname} />}
    </>
  );
}

function HojaMas({ onCerrar, pathname }: { onCerrar: () => void; pathname: string }) {
  const [inicial] = useState(pathname);
  const secciones = useSecciones();
  const { permisos } = useDatos();
  const [cambiar, setCambiar] = useState(false);
  const [calendario, setCalendario] = useState(false);
  useEffect(() => {
    if (pathname !== inicial) onCerrar();
  }, [pathname, inicial, onCerrar]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onCerrar]);
  return (
    <div className="fixed inset-0 z-(--z-overlay) md:hidden" role="dialog" aria-modal="true" aria-label="Más opciones">
      <div className="absolute inset-0 animate-aparecer bg-(--overlay)" onClick={onCerrar} />
      <div className="glass-strong pb-seguro absolute inset-x-0 bottom-0 max-h-[90dvh] overflow-y-auto rounded-t-xl p-3 motion-safe:animate-[hoja-sube_320ms_var(--ease-drawer)]">
        <div className="flex items-center justify-between px-2 pb-2">
          <p className="text-sm font-semibold">Más</p>
          <IconButton etiqueta="Cerrar" tamano="sm" onClick={onCerrar} autoFocus>
            <X />
          </IconButton>
        </div>
        {secciones.filter((s) => !s.movil).map((s) => (
          <Link key={s.ruta} href={s.ruta} onClick={onCerrar} className="flex h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-brand-soft">
            <s.icono className="size-5 text-ink-3" aria-hidden />
            {s.nombre}
          </Link>
        ))}
        {permisos.gestion && (
          <button
            type="button"
            onClick={() => {
              onCerrar();
              ui$.nuevo(listaDeRuta(pathname));
            }}
            className="flex h-12 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-brand hover:bg-brand-soft"
          >
            <Plus className="size-5" aria-hidden />
            Nuevo elemento
          </button>
        )}
        <div className="mt-2 border-t border-line pt-2">
          <Preferencias onCambiarContrasena={() => setCambiar(true)} onCalendario={() => setCalendario(true)} />
        </div>
        <DialogoContrasena abierto={cambiar} onCambio={setCambiar} />
        <DialogoCalendario abierto={calendario} onCambio={setCalendario} />
      </div>
    </div>
  );
}
