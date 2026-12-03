"use client";

import { motion, useReducedMotion } from "motion/react";
import {
  AlarmClock, Bell, Check, ChevronsLeft, ChevronsRight, ClipboardCheck, Clock, FilePlus2, Handshake, Monitor, Moon,
  MoreHorizontal, Pencil, Plus, Search, Store, Sun, TriangleAlert, Wrench, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formato } from "@/lib/fechas";
import { LISTAS, type ListaSlug } from "@/lib/listas";
import { MARCA } from "@/lib/marca";
import { useDatos, type Aviso, type TipoAviso } from "../estado/Datos";
import { preferencias, ui$, usePreferencia, useUI, type Tema } from "../estado/preferencias";
import { PanelElemento } from "../lista/PanelElemento";
import { Button, IconButton, Kbd } from "../ui/base";
import { Tabs } from "../ui/feedback";
import { Dialog, Popover, Tooltip, useMediaQuery } from "../ui/overlays";
import { Logo } from "./Logo";
import { listaDeRuta, seccionActiva, SECCIONES } from "./navegacion";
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
function useAtajos(pathname: string) {
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ui$.paleta(true);
        return;
      }
      const destino = e.target as HTMLElement;
      const escribiendo = destino.closest("input, textarea, select, [contenteditable], [role=dialog], [role=menu], [role=listbox], [role=alertdialog]");
      if (!escribiendo && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        ui$.nuevo(listaDeRuta(pathname));
      }
    };
    window.addEventListener("keydown", alPulsar);
    return () => window.removeEventListener("keydown", alPulsar);
  }, [pathname]);
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  useTemaAplicado();
  useAtajos(pathname);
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
  const colapsada = usePreferencia((p) => p.barraColapsada);
  const escritorio = useMediaQuery("(min-width: 64rem)");
  const reducir = useReducedMotion();
  return (
    <aside
      className={cn("glass sticky top-0 z-(--z-shell) hidden h-dvh shrink-0 flex-col border-y-0 border-l-0 md:flex", rail ? "w-[68px]" : "w-60")}
      aria-label="Navegación principal"
    >
      <div className={cn("flex h-16 items-center", rail ? "justify-center" : "px-5")}>
        <Link href="/" aria-label={`${MARCA.nombre}, inicio`} className="rounded-lg">
          <Logo soloSimbolo={rail} />
        </Link>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pt-2">
        {SECCIONES.map((s) => {
          const esActiva = activa?.ruta === s.ruta;
          const enlace = (
            <Link
              href={s.ruta}
              aria-current={esActiva ? "page" : undefined}
              className={cn(
                "relative flex h-9 items-center gap-3 rounded-md text-sm font-medium transition-colors duration-150",
                rail ? "justify-center" : "px-3",
                esActiva ? "text-brand-ink" : "text-ink-2 hover:bg-ink/[0.04] hover:text-ink dark:hover:bg-white/[0.05]",
              )}
            >
              {esActiva && (
                <motion.span
                  layoutId="nav-activa"
                  className="absolute inset-0 rounded-md bg-brand-soft"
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
      <div className={cn("space-y-2 p-3", rail && "flex flex-col items-center")}>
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
        <MenuPreferencias compacto={rail} />
      </div>
    </aside>
  );
}

// ── Preferencias: tema y acceso al portal de cliente ──

function MenuPreferencias({ compacto = false }: { compacto?: boolean }) {
  return (
    <Popover
      align="start"
      className="w-[19rem] p-1"
      disparador={
        <button
          type="button"
          className={cn("flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-ink/[0.05] dark:hover:bg-white/[0.06]", compacto && "w-auto")}
          aria-label="Preferencias"
        >
          <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink-2 ring-1 ring-line">
            <Wrench className="size-4" aria-hidden />
          </span>
          {!compacto && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">Preferencias</span>
              <span className="block truncate text-2xs text-ink-3">Tema y portal de cliente</span>
            </span>
          )}
        </button>
      }
    >
      <Preferencias />
    </Popover>
  );
}

function Preferencias() {
  const tema = usePreferencia((p) => p.tema);
  return (
    <div className="p-3">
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
      <p className="mb-2 text-xs font-medium text-ink-3">Demostración</p>
      <Link href="/portal" className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-brand-soft">
        <Store className="size-4 text-ink-3" aria-hidden />
        Ver portal de cliente
      </Link>
      <p className="px-2 text-2xs text-ink-3">Muestra lo que vería un cliente, en solo lectura. No es un inicio de sesión real.</p>
    </div>
  );
}

// ── Barra superior ──

function BarraSuperior({ pathname }: { pathname: string }) {
  const seccion = seccionActiva(pathname);
  const oscuro = useOscuro();
  const lista = listaDeRuta(pathname);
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
      </div>
    </header>
  );
}

// ── Elegir lista al crear ──

function ElegirLista() {
  const abierto = useUI((u) => u.elegirLista);
  const ICONOS: Record<ListaSlug, ReactNode> = {
    "seguimiento-verificacion": <ClipboardCheck className="size-5" aria-hidden />,
    "seguimiento-preacuerdo": <Handshake className="size-5" aria-hidden />,
  };
  const TEXTOS: Record<ListaSlug, string> = {
    "seguimiento-verificacion": "Expedientes, fichas y plazos en días laborables.",
    "seguimiento-preacuerdo": "Peticiones de clientes, prioridades y ofertas.",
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

// ── Centro de avisos (derivados de los datos; el estado «leído» se guarda en este navegador) ──

const ICONO_AVISO: Record<TipoAviso, { icono: ReactNode; clase: string }> = {
  vencido: { icono: <TriangleAlert />, clase: "bg-danger-soft text-danger" },
  vence: { icono: <AlarmClock />, clase: "bg-amber-soft text-amber" },
  subsanar: { icono: <Wrench />, clase: "bg-amber-soft text-amber" },
  exceso: { icono: <Clock />, clase: "bg-danger-soft text-danger" },
  nuevo: { icono: <FilePlus2 />, clase: "bg-brand-soft text-brand" },
  cambio: { icono: <Pencil />, clase: "bg-surface-2 text-ink-2" },
};

export function marcarLeidas(ids: string[]) {
  preferencias((p) => ({ leidas: [...new Set([...p.leidas, ...ids])].slice(-600) }));
}

function CentroAvisos() {
  const { avisos, ahora } = useDatos();
  const leidas = usePreferencia((p) => p.leidas);
  const [filtro, setFiltro] = useState<"todas" | "no-leidas">("todas");
  const [abierto, setAbierto] = useState(false);
  const reducir = useReducedMotion();
  const leidasSet = useMemo(() => new Set(leidas), [leidas]);
  const sinLeer = avisos.filter((a) => !leidasSet.has(a.id)).length;
  const visibles = (filtro === "todas" ? avisos : avisos.filter((a) => !leidasSet.has(a.id))).slice(0, 40);

  const abrir = (a: Aviso) => {
    marcarLeidas([a.id]);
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
        <Button variante="fantasma" tamano="sm" icono={<Check />} disabled={!sinLeer} onClick={() => marcarLeidas(avisos.map((a) => a.id))}>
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
          <li className="px-4 py-10 text-center text-sm text-ink-3">{filtro === "todas" ? "No hay avisos: nada vence ni ha cambiado estos días." : "No tiene avisos sin leer."}</li>
        )}
        {visibles.map((a, i) => {
          const leida = leidasSet.has(a.id);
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
                  <span className="mt-0.5 block text-xs leading-relaxed text-ink-3">{a.texto}</span>
                  {!leida && <span className="sr-only">Sin leer</span>}
                </span>
                {!leida && <span className="absolute top-3.5 right-3 size-2 rounded-full bg-brand" aria-hidden />}
              </button>
              {!leida && (
                <button
                  type="button"
                  onClick={() => marcarLeidas([a.id])}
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
  const [mas, setMas] = useState(false);
  const enMas = !!activa && !activa.movil;
  return (
    <>
      <nav className="glass pb-seguro fixed inset-x-0 bottom-0 z-(--z-shell) border-x-0 border-b-0 md:hidden" aria-label="Navegación principal">
        <ul className="grid grid-cols-5">
          {SECCIONES.filter((s) => s.movil).map((s) => (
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
        {SECCIONES.filter((s) => !s.movil).map((s) => (
          <Link key={s.ruta} href={s.ruta} onClick={onCerrar} className="flex h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-brand-soft">
            <s.icono className="size-5 text-ink-3" aria-hidden />
            {s.nombre}
          </Link>
        ))}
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
        <div className="mt-2 border-t border-line pt-2">
          <Preferencias />
        </div>
      </div>
    </div>
  );
}
