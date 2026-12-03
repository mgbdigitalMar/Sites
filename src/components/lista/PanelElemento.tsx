"use client";

import { Download, MessageSquare, MoreHorizontal, Paperclip, Pause, Play, Trash2, Upload, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { agregarComentario, cargarDetalle, eliminarAdjunto, eliminarComentario, guardarElemento, subirAdjuntos } from "@/app/acciones";
import { LISTA_CORTA, PROGRESO_PAUSA, cerrada } from "@/lib/dominio";
import { formato } from "@/lib/fechas";
import { obtenerLista, type Lista, type ListaSlug } from "@/lib/listas";
import type { AdjuntoInfo, ComentarioInfo, Elemento, PersonaRef, ValorFormulario } from "@/lib/tipos";
import { claveItem, useDatos } from "../estado/Datos";
import { ui$, useUI } from "../estado/preferencias";
import { ReglaPlazo } from "../ReglaPlazo";
import { Button, IconButton, Input, Textarea } from "../ui/base";
import { Avatar, PlazoBadge, ProgresoChip } from "../ui/display";
import { Tabs, toast } from "../ui/feedback";
import { Confirmar, Drawer, Dropdown } from "../ui/overlays";
import { CampoFormulario } from "./CampoFormulario";

export function valoresIniciales(lista: Lista, elemento: Elemento | undefined, hoy: string, extra?: Record<string, ValorFormulario>) {
  const valores: Record<string, ValorFormulario> = {};
  for (const campo of lista.campos) {
    if (elemento) {
      const v = elemento.valores[campo.clave];
      if (campo.tipo === "personas") valores[campo.clave] = ((v as PersonaRef[] | null) ?? []).map((p) => p.id);
      else if (campo.tipo === "persona") valores[campo.clave] = (v as PersonaRef | null)?.id ?? null;
      else valores[campo.clave] = v as ValorFormulario;
    } else if (campo.porDefecto !== undefined) {
      valores[campo.clave] = campo.tipo === "fecha" && campo.porDefecto === "hoy" ? hoy : campo.porDefecto;
    } else {
      valores[campo.clave] = campo.tipo === "personas" ? [] : campo.tipo === "sino" ? false : null;
    }
  }
  return { ...valores, ...extra };
}

const tamanoLegible = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

type Pestana = "detalles" | "adjuntos" | "comentarios";

/** Panel lateral (hoja inferior en móvil) para ver, crear y editar elementos de cualquiera de las dos listas */
export function PanelElemento() {
  const abierto = useUI((u) => u.abierto);
  const crear = useUI((u) => u.crear);
  const { elementos } = useDatos();
  const lista = obtenerLista(abierto?.lista ?? crear?.lista ?? "seguimiento-verificacion")!;
  const elemento = abierto ? elementos[abierto.lista].find((e) => e.id === abierto.id) : undefined;
  const visible = (!!abierto && !!elemento) || !!crear;
  const clave = abierto ? `${abierto.lista}-${abierto.id}` : crear ? `nuevo-${crear.lista}` : "cerrado";

  const cerrar = () => {
    ui$.cerrar();
    ui$.cerrarCrear();
  };

  return (
    <Drawer
      abierto={visible}
      onCambio={(v) => !v && cerrar()}
      titulo={elemento ? String(elemento.valores.title ?? "Elemento") : `Nuevo elemento en ${lista.titulo}`}
      ancho="md:w-[620px]"
      cabecera={<Cabecera key={clave} lista={lista} elemento={elemento} />}
      pie={
        <>
          <Button variante="primario" type="submit" form="formulario-elemento">
            {elemento ? "Guardar cambios" : "Crear elemento"}
          </Button>
          <Button onClick={cerrar}>Cerrar</Button>
        </>
      }
    >
      {visible && <Contenido key={clave} lista={lista} elemento={elemento} inicial={crear?.inicial} onCerrar={cerrar} />}
    </Drawer>
  );
}

function Cabecera({ lista, elemento }: { lista: Lista; elemento?: Elemento }) {
  const { porClave, plazoDe, acciones } = useDatos();
  const [confirmar, setConfirmar] = useState(false);
  const item = elemento ? porClave.get(claveItem(lista.slug, elemento.id)) : undefined;
  return (
    <div>
      <p className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
        <span className="font-medium text-brand">{lista.titulo}</span>
        {item && <span className="tabular">{item.codigo}</span>}
      </p>
      <div className="mt-1 flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-lg leading-snug font-semibold text-balance break-words">
          {elemento ? String(elemento.valores.title || "(sin título)") : "Nuevo elemento"}
        </h2>
        {elemento && (
          <Dropdown
            disparador={
              <IconButton etiqueta="Más acciones" tamano="sm">
                <MoreHorizontal />
              </IconButton>
            }
            elementos={[{ etiqueta: "Eliminar elemento", icono: <Trash2 />, peligro: true, alSeleccionar: () => setConfirmar(true) }]}
          />
        )}
      </div>
      {item && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <ProgresoChip lista={item.lista} progreso={item.progreso} />
          <PlazoBadge estado={plazoDe(item).estado} />
          {item.cliente && <span className="truncate text-xs text-ink-3">{item.cliente}</span>}
        </div>
      )}
      {elemento && (
        <Confirmar
          abierto={confirmar}
          onCambio={setConfirmar}
          titulo="¿Eliminar este elemento?"
          texto="Se eliminarán también sus datos adjuntos y comentarios. Esta acción no se puede deshacer."
          accion="Eliminar"
          onConfirmar={() => {
            acciones.eliminar(lista.slug, [elemento.id]);
            ui$.cerrar();
          }}
        />
      )}
    </div>
  );
}

function Contenido({ lista, elemento, inicial, onCerrar }: { lista: Lista; elemento?: Elemento; inicial?: Record<string, ValorFormulario>; onCerrar: () => void }) {
  const { hoy, personas } = useDatos();
  const [valores, setValores] = useState(() => valoresIniciales(lista, elemento, hoy, inicial));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();
  const [pestana, setPestana] = useState<Pestana>("detalles");
  const [pendientes, setPendientes] = useState<File[]>([]);
  const [detalle, setDetalle] = useState<{ adjuntos: AdjuntoInfo[]; comentarios: ComentarioInfo[] } | null>(null);

  const recargar = useCallback(async () => {
    if (!elemento) return;
    const r = await cargarDetalle(lista.slug, elemento.id);
    if (r.ok) setDetalle(r.datos);
    else setError(r.error);
  }, [elemento, lista.slug]);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    const faltan: Record<string, string> = {};
    for (const c of lista.campos) if (c.obligatorio && !String(valores[c.clave] ?? "").trim()) faltan[c.clave] = "Este campo es obligatorio.";
    setErrores(faltan);
    if (Object.keys(faltan).length) {
      setPestana("detalles");
      requestAnimationFrame(() => document.getElementById(`campo-${Object.keys(faltan)[0]}`)?.focus());
      return;
    }
    setError(null);
    iniciar(async () => {
      const r = await guardarElemento(lista.slug, elemento?.id ?? null, valores);
      if (!r.ok) return setError(r.error);
      if (pendientes.length) {
        const fd = new FormData();
        pendientes.forEach((a) => fd.append("archivos", a));
        const ra = await subirAdjuntos(lista.slug, r.datos.id, fd);
        if (!ra.ok) return setError(`El elemento se guardó, pero no los adjuntos: ${ra.error}`);
      }
      toast(elemento ? "Cambios guardados" : `Elemento creado en ${LISTA_CORTA[lista.slug].nombre}`);
      onCerrar();
    });
  };

  return (
    <div className="flex min-h-full flex-col">
      {elemento && (
        <div className="px-5 pt-4">
          <Tabs
            etiqueta="Secciones del elemento"
            valor={pestana}
            onCambio={setPestana}
            compacto
            pestanas={[
              { valor: "detalles", etiqueta: "Detalles" },
              { valor: "adjuntos", etiqueta: "Adjuntos", contador: detalle?.adjuntos.length },
              { valor: "comentarios", etiqueta: "Comentarios", contador: detalle?.comentarios.length },
            ]}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="mx-5 mt-4 rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>
      )}

      <form id="formulario-elemento" onSubmit={guardar} noValidate className={pestana === "detalles" ? "block" : "hidden"} aria-busy={guardando}>
        {elemento && lista.slug === "seguimiento-verificacion" && <ResumenPlazo elemento={elemento} />}
        <fieldset disabled={guardando} className="grid gap-4 px-5 py-5 sm:grid-cols-2">
          <legend className="sr-only">Campos de {lista.titulo}</legend>
          {lista.campos.map((campo) => (
            <CampoFormulario
              key={campo.clave}
              campo={campo}
              valor={valores[campo.clave]}
              personas={personas}
              error={errores[campo.clave]}
              onCambio={(v) => setValores((prev) => ({ ...prev, [campo.clave]: v }))}
            />
          ))}
        </fieldset>
        {!elemento && (
          <div className="px-5 pb-5">
            <Adjuntos slug={lista.slug} adjuntos={[]} pendientes={pendientes} setPendientes={setPendientes} onCambio={recargar} setError={setError} />
          </div>
        )}
      </form>

      {elemento && pestana === "adjuntos" && (
        <div className="px-5 py-5">
          <Adjuntos slug={lista.slug} elementoId={elemento.id} adjuntos={detalle?.adjuntos ?? []} pendientes={[]} setPendientes={() => {}} onCambio={recargar} setError={setError} />
        </div>
      )}
      {elemento && pestana === "comentarios" && (
        <div className="px-5 py-5">
          <Comentarios slug={lista.slug} elementoId={elemento.id} comentarios={detalle?.comentarios ?? []} onCambio={recargar} setError={setError} />
        </div>
      )}
    </div>
  );
}

/** Plazo de una verificación con pausar y reanudar */
function ResumenPlazo({ elemento }: { elemento: Elemento }) {
  const { porClave, plazoDe, acciones } = useDatos();
  const item = porClave.get(claveItem("seguimiento-verificacion", elemento.id));
  if (!item) return null;
  const p = plazoDe(item);
  const { pausa, reanudar } = PROGRESO_PAUSA["seguimiento-verificacion"];
  return (
    <section aria-label="Plazo" className="mx-5 mt-5 rounded-lg border border-line bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Plazo en días laborables</h3>
        {!cerrada(item.fase) &&
          (item.fase === "parado" ? (
            <Button tamano="sm" icono={<Play />} onClick={() => acciones.cambiarProgreso(item.lista, [item.id], reanudar, { aviso: `Reanudado: «${item.titulo}»` })}>
              Reanudar
            </Button>
          ) : (
            <Button tamano="sm" icono={<Pause />} onClick={() => acciones.cambiarProgreso(item.lista, [item.id], pausa, { aviso: `En pausa: «${item.titulo}»` })}>
              Pausar
            </Button>
          ))}
      </div>
      <ReglaPlazo plazo={p} />
      {p.medible && (
        <p className="mt-2 text-xs text-ink-3">
          {p.restantes >= 0 ? `Quedan ${p.restantes} días laborables.` : `${-p.restantes} días laborables por encima de lo previsto.`}
          {item.fechaPausa && item.fase === "parado" && ` En pausa desde el ${formato.corta(item.fechaPausa)}.`}
        </p>
      )}
    </section>
  );
}

function Adjuntos({ slug, elementoId, adjuntos, pendientes, setPendientes, onCambio, setError }: {
  slug: ListaSlug;
  elementoId?: number;
  adjuntos: AdjuntoInfo[];
  pendientes: File[];
  setPendientes: (f: File[]) => void;
  onCambio: () => Promise<void>;
  setError: (e: string | null) => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [subiendo, iniciar] = useTransition();
  const [quitar, setQuitar] = useState<AdjuntoInfo | null>(null);

  const alElegir = (archivos: FileList | null) => {
    const lista = Array.from(archivos ?? []);
    if (entrada.current) entrada.current.value = "";
    if (!lista.length) return;
    if (elementoId === undefined) return setPendientes([...pendientes, ...lista]);
    iniciar(async () => {
      const fd = new FormData();
      lista.forEach((a) => fd.append("archivos", a));
      const r = await subirAdjuntos(slug, elementoId, fd);
      if (!r.ok) setError(r.error);
      else toast(lista.length === 1 ? "Adjunto subido" : `${lista.length} adjuntos subidos`);
      await onCambio();
    });
  };

  return (
    <section aria-label="Datos adjuntos">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Paperclip className="size-4 text-ink-3" aria-hidden />Datos adjuntos</h3>
      {(adjuntos.length > 0 || pendientes.length > 0) && (
        <ul className="mb-3 space-y-1.5">
          {adjuntos.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-md border border-line px-3 py-2 text-sm">
              <a href={`/adjuntos/${a.id}`} className="min-w-0 flex-1 truncate font-medium text-brand hover:underline">{a.nombre}</a>
              <span className="tabular shrink-0 text-xs text-ink-3">{tamanoLegible(a.tamano)}</span>
              <a href={`/adjuntos/${a.id}`} aria-label={`Descargar ${a.nombre}`} className="rounded-md p-1 text-ink-3 hover:bg-ink/5 hover:text-ink"><Download className="size-4" /></a>
              <IconButton etiqueta={`Eliminar ${a.nombre}`} tamano="sm" onClick={() => setQuitar(a)}><Trash2 /></IconButton>
            </li>
          ))}
          {pendientes.map((a, i) => (
            <li key={`${a.name}-${i}`} className="flex items-center gap-3 rounded-md border border-dashed border-line-strong px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{a.name}</span>
              <span className="shrink-0 text-xs text-ink-3">{tamanoLegible(a.size)} · se subirá al guardar</span>
              <IconButton etiqueta={`Quitar ${a.name}`} tamano="sm" onClick={() => setPendientes(pendientes.filter((_, j) => j !== i))}><X /></IconButton>
            </li>
          ))}
        </ul>
      )}
      <input ref={entrada} type="file" multiple className="hidden" onChange={(e) => alElegir(e.target.files)} aria-hidden tabIndex={-1} />
      <button
        type="button"
        disabled={subiendo}
        onClick={() => entrada.current?.click()}
        className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line-strong px-3 py-4 text-sm font-medium text-ink-3 transition-colors hover:border-brand hover:bg-brand-soft/50 hover:text-brand disabled:opacity-60"
      >
        <Upload className="size-4" aria-hidden /> {subiendo ? "Subiendo…" : "Agregar datos adjuntos"}
      </button>
      <p className="mt-1.5 text-xs text-ink-3">Hasta 25 MB por archivo.</p>
      <Confirmar
        abierto={!!quitar}
        onCambio={(v) => !v && setQuitar(null)}
        titulo="¿Eliminar el adjunto?"
        texto={`Se eliminará «${quitar?.nombre ?? ""}».`}
        accion="Eliminar adjunto"
        onConfirmar={() => {
          if (!quitar || elementoId === undefined) return;
          iniciar(async () => {
            const r = await eliminarAdjunto(slug, elementoId, quitar.id);
            if (!r.ok) setError(r.error);
            await onCambio();
          });
        }}
      />
    </section>
  );
}

const CLAVE_AUTOR = "comentarios.autor";

function Comentarios({ slug, elementoId, comentarios, onCambio, setError }: {
  slug: ListaSlug;
  elementoId: number;
  comentarios: ComentarioInfo[];
  onCambio: () => Promise<void>;
  setError: (e: string | null) => void;
}) {
  const [texto, setTexto] = useState("");
  const [autor, setAutor] = useState("");
  const [enviando, iniciar] = useTransition();
  const [borrar, setBorrar] = useState<number | null>(null);
  const ordenados = useMemo(() => comentarios, [comentarios]);

  useEffect(() => setAutor(window.localStorage.getItem(CLAVE_AUTOR) ?? ""), []);

  const publicar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim() || !autor.trim()) return;
    window.localStorage.setItem(CLAVE_AUTOR, autor.trim());
    iniciar(async () => {
      const r = await agregarComentario(slug, elementoId, autor, texto);
      if (!r.ok) return setError(r.error);
      setTexto("");
      await onCambio();
    });
  };

  return (
    <section aria-label="Comentarios">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><MessageSquare className="size-4 text-ink-3" aria-hidden />Comentarios</h3>
      <form onSubmit={publicar} className="space-y-2">
        <Input name="autor" autoComplete="name" placeholder="Su nombre…" aria-label="Su nombre" maxLength={255} value={autor} onChange={(e) => setAutor(e.target.value)} />
        <Textarea name="comentario" rows={2} className="min-h-16" placeholder="Escriba un comentario…" aria-label="Comentario" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <div className="flex justify-end">
          <Button type="submit" variante="primario" tamano="sm" disabled={enviando || !texto.trim() || !autor.trim()}>
            {enviando ? "Publicando…" : "Publicar"}
          </Button>
        </div>
      </form>
      <ul className="mt-5 space-y-4">
        {ordenados.map((c) => (
          <li key={c.id} className="group flex gap-3 text-sm">
            <Avatar nombre={c.autor} tamano={30} />
            <div className="min-w-0 flex-1 rounded-lg rounded-tl-sm bg-surface-2 px-3 py-2">
              <div className="flex items-baseline gap-2">
                <span className="font-semibold">{c.autor}</span>
                <time dateTime={c.creado} className="text-xs text-ink-3" suppressHydrationWarning>{formato.fechaHora(c.creado)}</time>
                <button type="button" onClick={() => setBorrar(c.id)} className="ml-auto text-xs text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 hover:text-danger focus-visible:opacity-100">
                  Eliminar
                </button>
              </div>
              <p className="mt-0.5 break-words whitespace-pre-line">{c.texto}</p>
            </div>
          </li>
        ))}
        {ordenados.length === 0 && <li className="py-4 text-center text-sm text-ink-3">Todavía no hay comentarios.</li>}
      </ul>
      <Confirmar
        abierto={borrar !== null}
        onCambio={(v) => !v && setBorrar(null)}
        titulo="¿Eliminar el comentario?"
        texto="El comentario se eliminará para todos."
        accion="Eliminar comentario"
        onConfirmar={() => {
          if (borrar === null) return;
          iniciar(async () => {
            const r = await eliminarComentario(slug, elementoId, borrar);
            if (!r.ok) setError(r.error);
            await onCambio();
          });
        }}
      />
    </section>
  );
}
