"use client";

import { ArrowRight, Download, Eye, EyeOff, History, Link2, Lock, MessageSquare, MoreHorizontal, Paperclip, Pause, Play, Trash2, Upload, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { agregarComentario, cargarDetalle, eliminarAdjunto, eliminarComentario, guardarElemento, publicarAdjunto, subirAdjuntos } from "@/app/acciones";
import { cn } from "@/lib/cn";
import { LISTA_CORTA, PROGRESO_PAUSA, cerrada } from "@/lib/dominio";
import { formato } from "@/lib/fechas";
import { obtenerLista, type Lista, type ListaSlug } from "@/lib/listas";
import { puedeEditarCampo } from "@/lib/permisos";
import type { AdjuntoInfo, CambioEstado, ComentarioInfo, DetalleElemento, Elemento, PersonaRef, ValorFormulario } from "@/lib/tipos";
import { claveItem, useDatos } from "../estado/Datos";
import { ui$, useUI } from "../estado/preferencias";
import { ReglaPlazo } from "../ReglaPlazo";
import { Button, IconButton, Switch, Textarea } from "../ui/base";
import { Avatar, Badge, PlazoBadge, ProgresoChip } from "../ui/display";
import { Tabs, toast } from "../ui/feedback";
import { Confirmar, Drawer, Dropdown, Tooltip } from "../ui/overlays";
import { CampoFormulario } from "./CampoFormulario";
import { Celda } from "./Celda";

export function valoresIniciales(lista: Lista, elemento: Elemento | undefined, hoy: string, extra?: Record<string, ValorFormulario>) {
  const valores: Record<string, ValorFormulario> = {};
  for (const campo of lista.campos) {
    if (elemento) {
      const v = elemento.valores[campo.clave];
      if (campo.tipo === "vinculo") continue;
      if (campo.tipo === "personas") valores[campo.clave] = ((v as PersonaRef[] | null) ?? []).map((p) => p.id);
      else if (campo.tipo === "persona") valores[campo.clave] = (v as PersonaRef | null)?.id ?? null;
      else valores[campo.clave] = v as ValorFormulario;
    } else if (campo.porDefecto !== undefined) {
      valores[campo.clave] = campo.tipo === "fecha" && campo.porDefecto === "hoy" ? hoy : campo.porDefecto;
    } else {
      valores[campo.clave] = campo.tipo === "personas" || campo.tipo === "etiquetas" ? [] : campo.tipo === "sino" ? false : null;
    }
  }
  return { ...valores, ...extra };
}

const tamanoLegible = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

type Pestana = "detalles" | "historial" | "adjuntos" | "comentarios";

/** Campos que el usuario puede editar en este elemento */
function useEditables(lista: Lista, elemento?: Elemento) {
  const { porClave, permisos } = useDatos();
  const item = elemento ? porClave.get(claveItem(lista.slug, elemento.id)) : undefined;
  return permisos.editables(lista.slug, item ?? null);
}

/** Panel lateral (hoja inferior en móvil) para ver, crear y editar elementos de cualquiera de las dos listas */
export function PanelElemento() {
  const abierto = useUI((u) => u.abierto);
  const crear = useUI((u) => u.crear);
  const { elementos } = useDatos();
  const lista = obtenerLista(abierto?.lista ?? crear?.lista ?? "expedientes")!;
  const elemento = abierto ? elementos[abierto.lista].find((e) => e.id === abierto.id) : undefined;
  const visible = (!!abierto && !!elemento) || !!crear;
  const clave = abierto ? `${abierto.lista}-${abierto.id}` : crear ? `nuevo-${crear.lista}` : "cerrado";
  const editables = useEditables(lista, elemento);
  const puedeGuardar = editables === "todos" || editables.size > 0;
  const titulo = elemento ? String(elemento.valores[lista.campoTitulo] ?? "Elemento") : `Nuevo ${LISTA_CORTA[lista.slug].singular}`;

  const cerrar = () => {
    ui$.cerrar();
    ui$.cerrarCrear();
  };

  return (
    <Drawer
      abierto={visible}
      onCambio={(v) => !v && cerrar()}
      titulo={titulo}
      ancho="md:w-[640px]"
      cabecera={<Cabecera key={clave} lista={lista} elemento={elemento} />}
      pie={
        <>
          {puedeGuardar && (
            <Button variante="primario" type="submit" form="formulario-elemento">
              {elemento ? "Guardar cambios" : `Crear ${LISTA_CORTA[lista.slug].singular}`}
            </Button>
          )}
          <Button onClick={cerrar}>Cerrar</Button>
        </>
      }
    >
      {visible && <Contenido key={clave} lista={lista} elemento={elemento} inicial={crear?.inicial} onCerrar={cerrar} />}
    </Drawer>
  );
}

function Cabecera({ lista, elemento }: { lista: Lista; elemento?: Elemento }) {
  const { porClave, plazoDe, acciones, permisos, diasSubsanar } = useDatos();
  const [confirmar, setConfirmar] = useState(false);
  const item = elemento ? porClave.get(claveItem(lista.slug, elemento.id)) : undefined;
  return (
    <div>
      <p className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
        <span className="font-medium text-brand">{lista.titulo}</span>
        {item?.tipoFicha && <span className="tabular">{item.tipoFicha}</span>}
      </p>
      <div className="mt-1 flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-lg leading-snug font-semibold break-all">
          {elemento ? String(elemento.valores[lista.campoTitulo] || "(sin código)") : `Nuevo ${LISTA_CORTA[lista.slug].singular}`}
        </h2>
        {elemento && permisos.eliminar(lista.slug) && (
          <Dropdown
            disparador={
              <IconButton etiqueta="Más acciones" tamano="sm">
                <MoreHorizontal />
              </IconButton>
            }
            elementos={[{ etiqueta: `Eliminar ${LISTA_CORTA[lista.slug].singular}`, icono: <Trash2 />, peligro: true, alSeleccionar: () => setConfirmar(true) }]}
          />
        )}
      </div>
      {item && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <ProgresoChip lista={item.lista} progreso={item.progreso} diasSubsanar={diasSubsanar(item)} />
          <PlazoBadge estado={plazoDe(item).estado} />
          {item.cliente && <span className="truncate text-xs text-ink-3">{item.cliente}</span>}
        </div>
      )}
      {item?.vinculo && (
        <button
          type="button"
          onClick={() => ui$.abrir(item.vinculo!.lista, item.vinculo!.id)}
          className="mt-3 flex w-full items-center gap-2.5 rounded-lg border border-line bg-surface-2 px-3 py-2 text-left text-sm transition-colors hover:border-brand hover:bg-brand-soft/60"
        >
          <Link2 className="size-4 shrink-0 text-brand" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-2xs text-ink-3">{item.vinculo.lista === "expedientes" ? "Expediente generado" : "Preacuerdo de origen"}</span>
            <span className="block truncate font-medium">{item.vinculo.codigo}</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-ink-3" aria-hidden />
        </button>
      )}
      {elemento && (
        <Confirmar
          abierto={confirmar}
          onCambio={setConfirmar}
          titulo="¿Eliminar este elemento?"
          texto="Se eliminarán también sus adjuntos, comentarios e historial. Esta acción no se puede deshacer."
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
  const { hoy, personas, catalogoClientes, permisos } = useDatos();
  const editables = useEditables(lista, elemento);
  const ocultos = permisos.ocultos(lista.slug);
  const [valores, setValores] = useState(() => valoresIniciales(lista, elemento, hoy, inicial));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();
  const [pestana, setPestana] = useState<Pestana>("detalles");
  const [pendientes, setPendientes] = useState<File[]>([]);
  const [detalle, setDetalle] = useState<DetalleElemento | null>(null);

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
    for (const c of lista.campos)
      if (c.obligatorio && puedeEditarCampo(editables, c.clave) && !String(valores[c.clave] ?? "").trim()) faltan[c.clave] = "Este campo es obligatorio.";
    setErrores(faltan);
    if (Object.keys(faltan).length) {
      setPestana("detalles");
      requestAnimationFrame(() => document.getElementById(`campo-${Object.keys(faltan)[0]}`)?.focus());
      return;
    }
    setError(null);
    iniciar(async () => {
      // Solo se envían los campos editables: el servidor ignora el resto igualmente
      const enviar = Object.fromEntries(Object.entries(valores).filter(([k]) => puedeEditarCampo(editables, k) && !ocultos.has(k)));
      const r = await guardarElemento(lista.slug, elemento?.id ?? null, enviar);
      if (!r.ok) return setError(r.error);
      if (pendientes.length) {
        const fd = new FormData();
        pendientes.forEach((a) => fd.append("archivos", a));
        const ra = await subirAdjuntos(lista.slug, r.datos.id, fd);
        if (!ra.ok) return setError(`El elemento se guardó, pero no los adjuntos: ${ra.error}`);
      }
      toast(elemento ? "Cambios guardados" : `${LISTA_CORTA[lista.slug].singular[0].toUpperCase()}${LISTA_CORTA[lista.slug].singular.slice(1)} creado`);
      for (const a of r.datos.avisos) toast(a, { tipo: "exito" });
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
              { valor: "historial", etiqueta: "Historial", contador: detalle?.historial.length },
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
        {elemento && lista.slug === "expedientes" && <ResumenPlazo elemento={elemento} />}
        {elemento && editables !== "todos" && (
          <p className="mx-5 mt-4 flex items-start gap-2 rounded-md bg-sunken px-3 py-2 text-xs text-ink-2">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {editables.size === 0 ? "Solo lectura: tu rol no permite modificar este elemento." : "Puedes modificar los campos de tu parte del trabajo; el resto aparece bloqueado."}
          </p>
        )}
        <fieldset disabled={guardando} className="grid gap-4 px-5 py-5 sm:grid-cols-2">
          <legend className="sr-only">Campos de {lista.titulo}</legend>
          {lista.campos
            .filter((c) => c.tipo !== "vinculo" && !ocultos.has(c.clave))
            .map((campo) =>
              campo.soloLectura ? (
                elemento && (
                  <div key={campo.clave} className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-xs font-medium text-ink-2">{campo.etiqueta}</span>
                    <span className="flex h-9 items-center text-sm">
                      <Celda lista={lista.slug} campo={campo} valor={elemento.valores[campo.clave] ?? null} hoy={hoy} />
                    </span>
                  </div>
                )
              ) : (
                <CampoFormulario
                  key={campo.clave}
                  campo={campo}
                  valor={valores[campo.clave]}
                  personas={personas}
                  clientes={catalogoClientes}
                  error={errores[campo.clave]}
                  deshabilitado={!puedeEditarCampo(editables, campo.clave)}
                  onCambio={(v) => setValores((prev) => ({ ...prev, [campo.clave]: v }))}
                />
              ),
            )}
        </fieldset>
        {!elemento && (
          <div className="px-5 pb-5">
            <Adjuntos slug={lista.slug} adjuntos={[]} pendientes={pendientes} setPendientes={setPendientes} onCambio={recargar} setError={setError} />
          </div>
        )}
      </form>

      {elemento && pestana === "historial" && (
        <div className="px-5 py-5">
          <Historial cambios={detalle?.historial ?? null} lista={lista.slug} />
        </div>
      )}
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
  const { porClave, plazoDe, acciones, permisos } = useDatos();
  const item = porClave.get(claveItem("expedientes", elemento.id));
  if (!item) return null;
  const p = plazoDe(item);
  const { pausa, reanudar } = PROGRESO_PAUSA["expedientes"];
  const puedePausar = puedeEditarCampo(permisos.editables("expedientes", item), "progreso");
  return (
    <section aria-label="Plazo" className="mx-5 mt-5 rounded-lg border border-line bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Plazo en días laborables</h3>
        {!cerrada(item.fase) &&
          puedePausar &&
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
  const { permisos, usuario } = useDatos();

  const publicar = (a: AdjuntoInfo, visible: boolean) => {
    if (elementoId === undefined) return;
    iniciar(async () => {
      const r = await publicarAdjunto(slug, elementoId, a.id, visible);
      if (!r.ok) setError(r.error);
      else toast(visible ? `«${a.nombre}» visible en el portal del cliente` : `«${a.nombre}» ya no es visible para el cliente`);
      await onCambio();
    });
  };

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
            <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <a href={`/adjuntos/${a.id}`} className="block truncate font-medium text-brand hover:underline">{a.nombre}</a>
                <span className="text-2xs text-ink-3">
                  {tamanoLegible(a.tamano)}
                  {a.subidoPor && ` · ${a.subidoPor}`}
                  {a.deCliente ? (
                    <span className="ml-1.5 font-semibold text-violet">· Enviado por el cliente</span>
                  ) : (
                    a.visibleCliente && <span className="ml-1.5 font-semibold text-success">· Visible para el cliente</span>
                  )}
                </span>
              </span>
              {permisos.gestion && (
                <Tooltip texto={a.visibleCliente ? "Ocultar en el portal del cliente" : "Publicar en el portal del cliente"}>
                  <IconButton etiqueta={a.visibleCliente ? `Ocultar ${a.nombre} en el portal` : `Publicar ${a.nombre} en el portal`} tamano="sm" onClick={() => publicar(a, !a.visibleCliente)}>
                    {a.visibleCliente ? <Eye className="text-success" /> : <EyeOff />}
                  </IconButton>
                </Tooltip>
              )}
              <a href={`/adjuntos/${a.id}`} aria-label={`Descargar ${a.nombre}`} className="rounded-md p-1 text-ink-3 hover:bg-ink/5 hover:text-ink"><Download className="size-4" /></a>
              {(permisos.gestion || a.subidoPor === usuario.nombre) && (
                <IconButton etiqueta={`Eliminar ${a.nombre}`} tamano="sm" onClick={() => setQuitar(a)}><Trash2 /></IconButton>
              )}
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
      <p className="mt-1.5 text-xs text-ink-3">
        Hasta 25 MB por archivo.{permisos.gestion && " Usa el ojo para publicar un documento (p. ej. el dictamen) en el portal del cliente."}
      </p>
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

function Historial({ cambios, lista }: { cambios: CambioEstado[] | null; lista: ListaSlug }) {
  if (cambios === null) return <p className="py-4 text-center text-sm text-ink-3">Cargando…</p>;
  return (
    <section aria-label="Historial de estados">
      <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold"><History className="size-4 text-ink-3" aria-hidden />Historial de estados</h3>
      {cambios.length === 0 ? (
        <p className="py-4 text-center text-sm text-ink-3">Sin cambios de estado registrados.</p>
      ) : (
        <ol className="relative space-y-4 border-l border-line pl-5">
          {cambios.map((c, i) => (
            <li key={c.id} className="relative">
              <span className={cn("absolute top-1 -left-[26px] size-3 rounded-full ring-4 ring-surface", i === 0 ? "bg-brand" : "bg-line-strong")} aria-hidden />
              <p className="flex flex-wrap items-center gap-1.5 text-sm">
                {c.anterior ? (
                  <>
                    <ProgresoChip lista={lista} progreso={c.anterior} className="opacity-70" />
                    <ArrowRight className="size-3.5 text-ink-3" aria-label="a" />
                  </>
                ) : (
                  <span className="text-xs text-ink-3">Alta en</span>
                )}
                <ProgresoChip lista={lista} progreso={c.nuevo} />
              </p>
              <p className="mt-0.5 text-xs text-ink-3">
                <span className={cn(c.usuario === "Automatización" && "font-semibold text-violet")}>{c.usuario}</span> ·{" "}
                <time dateTime={c.fecha} suppressHydrationWarning>{formato.fechaHora(c.fecha)}</time>
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Comentarios({ slug, elementoId, comentarios, onCambio, setError }: {
  slug: ListaSlug;
  elementoId: number;
  comentarios: ComentarioInfo[];
  onCambio: () => Promise<void>;
  setError: (e: string | null) => void;
}) {
  const { usuario, permisos } = useDatos();
  const [texto, setTexto] = useState("");
  const [paraCliente, setParaCliente] = useState(false);
  const [enviando, iniciar] = useTransition();
  const [borrar, setBorrar] = useState<number | null>(null);
  const ordenados = useMemo(() => comentarios, [comentarios]);
  const delCliente = comentarios.filter((c) => c.deCliente).length;

  const publicar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    iniciar(async () => {
      const r = await agregarComentario(slug, elementoId, texto, paraCliente);
      if (!r.ok) return setError(r.error);
      if (paraCliente) toast("Respuesta enviada al cliente: la verá en su portal y le llegará por correo.");
      setTexto("");
      setParaCliente(false);
      await onCambio();
    });
  };

  return (
    <section aria-label="Comentarios">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><MessageSquare className="size-4 text-ink-3" aria-hidden />Comentarios</h3>
      <form onSubmit={publicar} className="flex gap-3">
        <Avatar nombre={usuario.nombre} tamano={30} />
        <div className="min-w-0 flex-1 space-y-2">
          <Textarea
            name="comentario"
            rows={2}
            className={cn("min-h-16", paraCliente && "border-violet ring-1 ring-violet/40")}
            placeholder={paraCliente ? "Escribe la respuesta para el cliente…" : `Escribe un comentario interno como ${usuario.nombre}…`}
            aria-label={paraCliente ? "Mensaje para el cliente" : "Comentario"}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-ink-2">
              <Switch id={`para-cliente-${elementoId}`} activo={paraCliente} onCambio={setParaCliente} etiqueta="Enviar al cliente" />
              <label htmlFor={`para-cliente-${elementoId}`} className="cursor-pointer">
                Enviar al cliente <span className="text-ink-3">(lo verá en su portal y le llegará por correo)</span>
              </label>
            </div>
            <Button type="submit" variante="primario" tamano="sm" disabled={enviando || !texto.trim()}>
              {enviando ? "Publicando…" : paraCliente ? "Enviar al cliente" : "Publicar"}
            </Button>
          </div>
          {delCliente > 0 && !paraCliente && (
            <p className="text-2xs text-ink-3">Los comentarios internos no los ve el cliente. Para responderle, activa «Enviar al cliente».</p>
          )}
        </div>
      </form>
      <ul className="mt-5 space-y-4">
        {ordenados.map((c) => (
          <li key={c.id} className="group flex gap-3 text-sm">
            <Avatar nombre={c.autor} tamano={30} />
            <div className={cn("min-w-0 flex-1 rounded-lg rounded-tl-sm px-3 py-2", c.deCliente ? "bg-violet-soft" : c.publico ? "bg-brand-soft" : "bg-surface-2")}>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{c.autor}</span>
                {c.deCliente ? <Badge tono="violeta">Cliente</Badge> : c.publico && <Badge tono="marca">Enviado al cliente</Badge>}
                <time dateTime={c.creado} className="text-xs text-ink-3" suppressHydrationWarning>{formato.fechaHora(c.creado)}</time>
                {(permisos.gestion || c.autorId === usuario.id) && (
                  <button type="button" onClick={() => setBorrar(c.id)} className="ml-auto text-xs text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 hover:text-danger focus-visible:opacity-100">
                    Eliminar
                  </button>
                )}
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
