import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./prisma";
import { fechaAISO, hoyISO, isoAFecha, sumarDias } from "./fechas";
import { extraerTipoFicha, numeroDesdeCodigo } from "./dominio";
import { contarLaborables, enesimoLaborable } from "./plazos";
import { etiquetaDeValor, etiquetaEstado, obtenerCampo, obtenerLista, type Campo, type Lista, type ListaSlug } from "./listas";
import {
  camposEditables,
  camposOcultos,
  esGestion,
  puedeCrear,
  puedeEditarCampo,
  puedeEliminar,
  puedePublicarAdjuntos,
  puedeVerLista,
  type Participacion,
} from "./permisos";
import type { DetalleElemento, Elemento, PersonaRef, UsuarioSesion, Valor, ValorFormulario } from "./tipos";

type Tx = Prisma.TransactionClient;
type Fila = Record<string, unknown>;

export class ErrorValidacion extends Error {}

const soloNombre = { select: { id: true, nombre: true } } as const;

const INCLUIR = {
  preacuerdos: {
    cliente: soloNombre,
    asignados: soloNombre,
    expediente: { select: { id: true, numeroExpediente: true } },
  },
  expedientes: {
    cliente: soloNombre,
    verificadores: soloNombre,
    revisorTecnico: soloNombre,
    preacuerdo: { select: { id: true, codigo: true } },
  },
} as const;

/** Columna de Adjunto / Comentario que apunta a cada lista */
const CLAVE_ELEMENTO = { preacuerdos: "preacuerdoId", expedientes: "expedienteId" } as const satisfies Record<ListaSlug, string>;
const ENTIDAD = { preacuerdos: "preacuerdo", expedientes: "expediente" } as const satisfies Record<ListaSlug, string>;

const columna = (c: Campo) => c.columna ?? c.clave;
const aNumero = (v: unknown): number | null =>
  v === null || v === undefined ? null : typeof v === "number" ? v : typeof v === "object" && "toNumber" in (v as object) ? (v as { toNumber(): number }).toNumber() : Number(v);

function modelo(tx: Tx | typeof prisma, lista: ListaSlug) {
  return (lista === "preacuerdos" ? tx.preacuerdo : tx.expediente) as unknown as {
    findMany(a: unknown): Promise<Fila[]>;
    findUnique(a: unknown): Promise<Fila | null>;
    create(a: unknown): Promise<Fila>;
    update(a: unknown): Promise<Fila>;
    delete(a: unknown): Promise<Fila>;
    deleteMany(a: unknown): Promise<unknown>;
  };
}

// ─── Acceso por fila ────────────────────────────────────────

/** Filtro de las filas que puede ver un empleado */
function filtroVisibles(lista: ListaSlug, u: UsuarioSesion): object | null {
  if (!puedeVerLista(u.rol, lista)) return null;
  if (esGestion(u.rol)) return {};
  return { OR: [{ verificadores: { some: { id: u.id } } }, { revisorTecnicoId: u.id }] };
}

function participacionEn(fila: Fila, u: UsuarioSesion): Participacion {
  const verificadores = (fila.verificadores as PersonaRef[] | undefined) ?? [];
  return { verificador: verificadores.some((p) => p.id === u.id), revisor: fila.revisorTecnicoId === u.id };
}

/** Carga una fila comprobando que el usuario puede verla */
async function filaAccesible(tx: Tx | typeof prisma, lista: ListaSlug, id: number, u: UsuarioSesion) {
  const filtro = filtroVisibles(lista, u);
  if (!filtro) throw new ErrorValidacion("No tienes acceso a esta lista.");
  const fila = await modelo(tx, lista).findUnique({ where: { id }, include: INCLUIR[lista] });
  if (!fila) throw new ErrorValidacion("El elemento ya no existe.");
  if (!esGestion(u.rol)) {
    const p = participacionEn(fila, u);
    if (!p.verificador && !p.revisor) throw new ErrorValidacion("No tienes acceso a este expediente.");
  }
  return fila;
}

// ─── Lectura ────────────────────────────────────────────────

export async function listarElementos(lista: Lista, u: UsuarioSesion): Promise<Elemento[]> {
  const filtro = filtroVisibles(lista.slug, u);
  if (!filtro) return [];
  const filas = await modelo(prisma, lista.slug).findMany({ where: filtro, include: INCLUIR[lista.slug], orderBy: { id: "asc" } });
  const ocultos = camposOcultos(u.rol, lista.slug);
  return filas.map((f) => normalizar(lista, f, ocultos));
}

export async function elementoPorId(lista: Lista, id: number, u: UsuarioSesion): Promise<Elemento> {
  return normalizar(lista, await filaAccesible(prisma, lista.slug, id, u), camposOcultos(u.rol, lista.slug));
}

function normalizar(lista: Lista, fila: Fila, ocultos: ReadonlySet<string> = new Set()): Elemento {
  const valores: Record<string, Valor> = {};
  for (const campo of lista.campos) {
    if (ocultos.has(campo.clave)) continue;
    const bruto = fila[columna(campo)];
    switch (campo.tipo) {
      case "fecha":
        valores[campo.clave] = fechaAISO(bruto as Date | null);
        break;
      case "numero":
        valores[campo.clave] = aNumero(bruto);
        break;
      case "opcion":
        valores[campo.clave] = etiquetaDeValor(campo, bruto as string | number | null);
        break;
      case "etiquetas":
        valores[campo.clave] = [...((bruto as string[] | undefined) ?? [])];
        break;
      case "cliente":
        valores[campo.clave] = (fila.cliente as { nombre: string } | null)?.nombre ?? null;
        break;
      case "personas":
        valores[campo.clave] = [...((bruto as PersonaRef[] | undefined) ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
        break;
      case "persona":
        valores[campo.clave] = (bruto as PersonaRef | null) ?? null;
        break;
      case "vinculo": {
        const v = bruto as { id: number; numeroExpediente?: string; codigo?: string } | null;
        valores[campo.clave] = v ? { id: v.id, nombre: v.numeroExpediente ?? v.codigo ?? `#${v.id}` } : null;
        break;
      }
      default:
        valores[campo.clave] = (bruto as Valor) ?? null;
    }
  }
  return {
    id: fila.id as number,
    valores,
    meta: {
      creado: (fila.creado as Date).toISOString(),
      modificado: (fila.modificado as Date).toISOString(),
      estadoDesde: (fila.estadoDesde as Date).toISOString(),
      clienteId: (fila.clienteId as number | null) ?? null,
    },
  };
}

export async function detalleElemento(lista: Lista, id: number, u: UsuarioSesion): Promise<DetalleElemento> {
  await filaAccesible(prisma, lista.slug, id, u);
  const donde = { [CLAVE_ELEMENTO[lista.slug]]: id };
  const [adjuntos, comentarios, historial] = await Promise.all([
    prisma.adjunto.findMany({
      where: donde,
      select: { id: true, nombre: true, tamano: true, creado: true, visibleCliente: true, subidoPor: { select: { nombre: true, rol: true } } },
      orderBy: { nombre: "asc" },
    }),
    prisma.comentario.findMany({ where: donde, orderBy: { creado: "desc" }, include: { autorUsuario: { select: { rol: true } } } }),
    prisma.historialEstado.findMany({ where: { entidad: ENTIDAD[lista.slug], entidadId: id }, orderBy: { fecha: "desc" } }),
  ]);
  return {
    adjuntos: adjuntos.map((a) => ({
      id: a.id,
      nombre: a.nombre,
      tamano: a.tamano,
      creado: a.creado.toISOString(),
      visibleCliente: a.visibleCliente,
      subidoPor: a.subidoPor?.nombre ?? null,
      deCliente: a.subidoPor?.rol === "cliente",
    })),
    comentarios: comentarios.map((c) => ({
      id: c.id,
      texto: c.texto,
      autor: c.autor,
      autorId: c.autorId,
      creado: c.creado.toISOString(),
      publico: c.publico,
      deCliente: c.autorUsuario?.rol === "cliente",
    })),
    historial: historial.map((h) => ({
      id: h.id,
      anterior: h.estadoAnterior ? etiquetaEstado(lista.slug, h.estadoAnterior) : null,
      nuevo: etiquetaEstado(lista.slug, h.estadoNuevo),
      usuario: h.usuarioNombre,
      fecha: h.fecha.toISOString(),
    })),
  };
}

// ─── Conversión de valores del formulario ───────────────────

const esquemaFecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida");
const esquemaId = z.number().int().positive();

/** Convierte y valida el valor de un campo; devuelve el valor para la base de datos */
function convertir(campo: Campo, valor: ValorFormulario | undefined, clientes: Map<string, number>): unknown {
  const vacio = valor === null || valor === undefined || valor === "";
  const error = (msg: string) => new ErrorValidacion(`${campo.etiqueta}: ${msg}`);

  switch (campo.tipo) {
    case "texto": {
      const texto = vacio ? "" : String(valor).trim();
      if (campo.obligatorio && !texto) throw error("este campo es obligatorio");
      if (texto.length > 255) throw error("máximo 255 caracteres");
      return texto || null;
    }
    case "textoLargo": {
      const texto = vacio ? "" : String(valor);
      if (campo.obligatorio && !texto.trim()) throw error("este campo es obligatorio");
      return texto.trim() ? texto : null;
    }
    case "numero": {
      if (vacio) return null;
      const n = typeof valor === "number" ? valor : Number(String(valor).replace(/\s/g, "").replace(",", "."));
      if (!Number.isFinite(n)) throw error("debe ser un número");
      if (campo.entero && !Number.isInteger(n)) throw error("debe ser un número entero");
      if (n < 0) throw error("no puede ser negativo");
      if (campo.formato === "porcentaje" && n > 100) throw error("no puede superar el 100 %");
      if (Math.abs(n) > 1e10) throw error("número demasiado grande");
      return n;
    }
    case "fecha": {
      if (vacio) return null;
      const r = esquemaFecha.safeParse(valor);
      if (!r.success || Number.isNaN(isoAFecha(r.data).getTime())) throw error("fecha no válida");
      return isoAFecha(r.data);
    }
    case "sino":
      return valor === true;
    case "opcion": {
      if (vacio) {
        if (campo.obligatorio) throw error("este campo es obligatorio");
        return null;
      }
      const etiqueta = String(valor);
      if (!campo.opciones?.includes(etiqueta)) throw error(`opción no válida «${etiqueta}»`);
      return campo.valores ? campo.valores[etiqueta] : etiqueta;
    }
    case "etiquetas": {
      const lista = vacio ? [] : Array.isArray(valor) ? valor.map(String) : [String(valor)];
      for (const e of lista) if (!campo.opciones?.includes(e)) throw error(`etiqueta no válida «${e}»`);
      return [...new Set(lista)];
    }
    case "cliente": {
      if (vacio) return null;
      const id = clientes.get(String(valor).toLowerCase());
      if (!id) throw error(`cliente desconocido «${valor}»`);
      return id;
    }
    case "persona": {
      if (vacio) return null;
      const r = esquemaId.safeParse(valor);
      if (!r.success) throw error("persona no válida");
      return r.data;
    }
    case "personas": {
      const r = z.array(esquemaId).max(50).safeParse(vacio ? [] : valor);
      if (!r.success) throw error("personas no válidas");
      return [...new Set(r.data)];
    }
    case "vinculo":
      return undefined;
  }
}

async function mapaClientes(tx: Tx | typeof prisma) {
  const filas = await tx.cliente.findMany({ select: { id: true, nombre: true } });
  return new Map(filas.map((c) => [c.nombre.toLowerCase(), c.id]));
}

/** Columna escalar de la base de datos para un campo (las relaciones van aparte) */
function columnaEscalar(campo: Campo) {
  if (campo.tipo === "cliente") return "clienteId";
  if (campo.tipo === "persona") return `${campo.clave}Id`;
  return columna(campo);
}

/** Valores escalares actuales de una fila, por columna */
function escalares(lista: Lista, fila: Fila): Fila {
  const r: Fila = {};
  for (const campo of lista.campos) {
    if (campo.tipo === "vinculo" || campo.tipo === "personas") continue;
    const col = columnaEscalar(campo);
    r[col] = fila[col];
  }
  r.estadoDesde = fila.estadoDesde;
  return r;
}

// ─── Escritura ──────────────────────────────────────────────

export interface ResultadoGuardar {
  id: number;
  /** Mensajes de las automatizaciones que se han aplicado (para avisar en la interfaz) */
  avisos: string[];
}

interface Contexto {
  tx: Tx;
  u: UsuarioSesion;
  hoy: string;
  festivos: Set<string>;
  avisos: string[];
}

/**
 * Crea (id = null) o modifica un elemento. Solo se aplican los campos que el usuario
 * puede editar; el resto se conserva tal cual. Después se ejecutan las reglas del
 * módulo (plazos, pausas, dictamen, expediente automático), el historial y los avisos,
 * todo en una transacción.
 */
export async function guardarElemento(lista: Lista, id: number | null, valores: Record<string, ValorFormulario>, u: UsuarioSesion): Promise<ResultadoGuardar> {
  const festivos = await obtenerFestivos();
  return prisma.$transaction(async (tx) => {
    const ctx: Contexto = { tx, u, hoy: hoyISO(), festivos, avisos: [] };
    const clientes = await mapaClientes(tx);

    let actual: Fila | null = null;
    let editables: "todos" | ReadonlySet<string>;
    if (id === null) {
      if (!puedeCrear(u.rol, lista.slug)) throw new ErrorValidacion("No tienes permiso para crear elementos aquí.");
      editables = "todos";
    } else {
      actual = await filaAccesible(tx, lista.slug, id, u);
      editables = camposEditables(u.rol, lista.slug, participacionEn(actual, u));
    }

    const antes: Fila = actual ? escalares(lista, actual) : {};
    const nuevo: Fila = { ...antes };
    const relaciones: Record<string, number[]> = {};
    const relacionesAntes: Record<string, number[]> = {};
    let cambios = 0;

    for (const campo of lista.campos) {
      if (campo.soloLectura || campo.tipo === "vinculo") continue;
      if (!puedeEditarCampo(editables, campo.clave)) continue;
      if (actual && !(campo.clave in valores)) continue;
      const valor = convertir(campo, valores[campo.clave], clientes);
      if (campo.tipo === "personas") {
        relaciones[campo.clave] = valor as number[];
        relacionesAntes[campo.clave] = ((actual?.[campo.clave] as PersonaRef[] | undefined) ?? []).map((p) => p.id);
      } else {
        nuevo[columnaEscalar(campo)] = valor;
      }
      cambios++;
    }
    if (actual && cambios === 0) throw new ErrorValidacion("No tienes permiso para modificar estos campos.");

    if (lista.slug === "expedientes") aplicarReglasExpediente(antes, nuevo, ctx);
    else aplicarReglasPreacuerdo(antes, nuevo, ctx);
    if (nuevo.estado !== antes.estado) nuevo.estadoDesde = new Date();

    const datos: Fila = { ...nuevo };
    for (const [clave, ids] of Object.entries(relaciones)) datos[clave] = actual ? { set: ids.map((i) => ({ id: i })) } : { connect: ids.map((i) => ({ id: i })) };

    let guardado: Fila;
    try {
      guardado = actual
        ? await modelo(tx, lista.slug).update({ where: { id }, data: datos, include: INCLUIR[lista.slug] })
        : await modelo(tx, lista.slug).create({ data: datos, include: INCLUIR[lista.slug] });
    } catch (e) {
      if ((e as { code?: string }).code === "P2002") {
        const campo = obtenerCampo(lista, lista.campoTitulo);
        throw new ErrorValidacion(`Ya existe un elemento con ese ${campo.etiqueta.toLowerCase()}.`);
      }
      throw e;
    }
    const idGuardado = guardado.id as number;

    await registrarCambioEstado(ctx, lista.slug, idGuardado, (antes.estado as string | undefined) ?? null, nuevo.estado as string, guardado);
    await notificarAsignaciones(ctx, lista.slug, guardado, relacionesAntes, (antes.revisorTecnicoId as number | null | undefined) ?? null);
    if (actual) await notificarCambios(ctx, lista, guardado, antes);

    if (lista.slug === "preacuerdos") await crearExpedienteSiProcede(ctx, idGuardado);

    return { id: idGuardado, avisos: ctx.avisos };
  });
}

/** Reglas de plazo, pausa, cierre y dictamen de los expedientes */
function aplicarReglasExpediente(antes: Fila, nuevo: Fila, ctx: Contexto) {
  const { hoy, festivos } = ctx;
  const iso = (v: unknown) => (v instanceof Date ? fechaAISO(v) : null);

  // Tipo de ficha: se extrae del número cuando se puede
  const ficha = extraerTipoFicha(nuevo.numeroExpediente as string | null);
  if (ficha && (nuevo.numeroExpediente !== antes.numeroExpediente || !nuevo.tipoFicha)) nuevo.tipoFicha = ficha;

  // «No se factura» en el nº de factura equivale a «No facturable»
  if (typeof nuevo.nFactura === "string" && /^no se factura$/i.test(nuevo.nFactura.trim())) {
    nuevo.nFactura = null;
    nuevo.noFacturable = true;
  }

  const estado = nuevo.estado as string;
  const estadoAntes = (antes.estado as string | undefined) ?? null;
  nuevo.diasPausados = (nuevo.diasPausados as number | undefined) ?? 0;

  // Pausa: solo «parado» pausa el plazo
  if (estado === "parado" && estadoAntes !== "parado" && !nuevo.fechaPausa) nuevo.fechaPausa = isoAFecha(hoy);
  if (estadoAntes === "parado" && estado !== "parado") {
    const desde = iso(nuevo.fechaPausa);
    const ayer = sumarDias(hoy, -1);
    const dias = desde && desde <= ayer ? contarLaborables(desde, ayer, festivos) : 0;
    nuevo.diasPausados = (nuevo.diasPausados as number) + dias;
    nuevo.fechaPausa = null;
    if (dias > 0) ctx.avisos.push(`Se suman ${dias} ${dias === 1 ? "día" : "días"} de pausa al plazo.`);
  }

  // Vencimiento = inicio + días de trabajo (+ días en pausa), en laborables sin festivos
  const inicio = iso(nuevo.fechaInicio);
  const dias = nuevo.diasTrabajo as number | null;
  if (inicio && dias && dias > 0) {
    nuevo.fechaVencimiento = isoAFecha(enesimoLaborable(inicio, dias + (nuevo.diasPausados as number), festivos));
  }

  if (estado === "finalizado" && estadoAntes !== "finalizado" && !nuevo.fechaFinalizado) nuevo.fechaFinalizado = isoAFecha(hoy);

  if (estado === "dictamen_enviado") {
    const faltan = [
      nuevo.nDictamen == null && "Nº dictamen",
      !nuevo.fechaEnvioDictamen && "Fecha envío dictamen",
      !nuevo.resultado && "Resultado",
    ].filter(Boolean);
    if (faltan.length) throw new ErrorValidacion(`Para pasar a «Dictamen enviado» rellena: ${faltan.join(", ")}.`);
  }
}

function aplicarReglasPreacuerdo(antes: Fila, nuevo: Fila, ctx: Contexto) {
  if (nuevo.ofertaCrm === "firmada" && antes.ofertaCrm !== "firmada" && !nuevo.fechaOfertaFirmada) nuevo.fechaOfertaFirmada = isoAFecha(ctx.hoy);
  if (typeof nuevo.codigo === "string") nuevo.codigo = nuevo.codigo.trim();
}

/** Registra el cambio de estado y avisa a los responsables (y al cliente si tiene acceso) */
async function registrarCambioEstado(ctx: Contexto, lista: ListaSlug, id: number, anterior: string | null, nuevo: string, fila: Fila, automatico = false) {
  if (anterior === nuevo) return;
  const { tx, u } = ctx;
  const quien = automatico ? "Automatización" : u.nombre;
  const h = await tx.historialEstado.create({
    data: { entidad: ENTIDAD[lista], entidadId: id, estadoAnterior: anterior, estadoNuevo: nuevo, usuarioId: automatico ? null : u.id, usuarioNombre: quien },
  });
  if (anterior === null) return; // alta: el aviso es la asignación

  const codigo = (lista === "expedientes" ? fila.numeroExpediente : fila.codigo) as string;
  const de = etiquetaEstado(lista, anterior);
  const a = etiquetaEstado(lista, nuevo);
  const responsables =
    lista === "expedientes"
      ? [...((fila.verificadores as PersonaRef[]) ?? []).map((p) => p.id), ...(fila.revisorTecnicoId ? [fila.revisorTecnicoId as number] : [])]
      : ((fila.asignados as PersonaRef[]) ?? []).map((p) => p.id);
  const destinatarios = [...new Set(responsables)].filter((x) => automatico || x !== u.id);
  const singular = lista === "expedientes" ? "expediente" : "preacuerdo";

  const filas: Prisma.NotificacionCreateManyInput[] = destinatarios.map((usuarioId) => ({
    usuarioId,
    tipo: "estado",
    clave: `estado:${ENTIDAD[lista]}:${id}:${h.id}`,
    entidad: ENTIDAD[lista],
    entidadId: id,
    titulo: `${codigo}: ${a}`,
    texto: `${quien} ha cambiado el estado del ${singular} ${codigo} de «${de}» a «${a}».`,
  }));
  // Clientes con acceso al portal
  if (fila.clienteId) {
    const clientes = await tx.usuario.findMany({ where: { rol: "cliente", activo: true, clienteId: fila.clienteId as number }, select: { id: true } });
    for (const c of clientes)
      filas.push({
        usuarioId: c.id,
        tipo: "estado-cliente",
        clave: `estado:${ENTIDAD[lista]}:${id}:${h.id}`,
        entidad: ENTIDAD[lista],
        entidadId: id,
        titulo: `Actualización de su ${singular} ${codigo}`,
        texto: `Su ${singular} ${codigo} ha pasado a «${a}». Puede consultarlo en su portal de cliente.`,
      });
  }
  if (filas.length) await tx.notificacion.createMany({ data: filas, skipDuplicates: true });
}

/** Campos cuyo cambio no se notifica: el estado y las asignaciones tienen su propio aviso; los contadores internos no interesan */
const SIN_AVISO_CAMBIO = new Set(["progreso", "diasPausados", "fechaPausa", "notas", "notasVerificador"]);

function textoCampo(campo: Campo, v: unknown, clientes: Map<number, string>): string {
  if (v === null || v === undefined || v === "") return "(vacío)";
  if (campo.tipo === "cliente") return clientes.get(v as number) ?? "(otro cliente)";
  if (v instanceof Date) return fechaAISO(v)!.split("-").reverse().join("/");
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (Array.isArray(v)) return v.map((x) => etiquetaDeValor(campo, x as string) ?? String(x)).join(", ") || "(vacío)";
  const n = aNumero(v);
  if (typeof v === "object" && n !== null) return String(n);
  const etiqueta = etiquetaDeValor(campo, v as string | number);
  return (etiqueta ?? String(v)).slice(0, 120);
}

const comparable = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (Array.isArray(v)) return JSON.stringify([...v].sort());
  const n = aNumero(v);
  return typeof v === "object" && n !== null ? String(n) : String(v);
};

/**
 * Avisa a los responsables (salvo a quien hace el cambio) de cualquier otro cambio de datos:
 * fecha de fin, inicio, prioridad, días de trabajo, dictamen, cliente… Un aviso por guardado.
 */
async function notificarCambios(ctx: Contexto, lista: Lista, fila: Fila, antes: Fila) {
  const { tx, u } = ctx;
  const nombresCliente =
    antes.clienteId !== fila.clienteId
      ? new Map((await tx.cliente.findMany({ where: { id: { in: [antes.clienteId, fila.clienteId].filter((x): x is number => typeof x === "number") } }, select: { id: true, nombre: true } })).map((c) => [c.id, c.nombre]))
      : new Map<number, string>();
  const cambios: string[] = [];
  for (const campo of lista.campos) {
    if (campo.tipo === "vinculo" || campo.tipo === "personas" || SIN_AVISO_CAMBIO.has(campo.clave)) continue;
    const col = columnaEscalar(campo);
    if (comparable(antes[col]) === comparable(fila[col])) continue;
    cambios.push(`${campo.etiqueta}: ${textoCampo(campo, antes[col], nombresCliente)} → ${textoCampo(campo, fila[col], nombresCliente)}`);
  }
  if (!cambios.length) return;
  const responsables =
    lista.slug === "expedientes"
      ? [...((fila.verificadores as PersonaRef[]) ?? []).map((p) => p.id), ...(fila.revisorTecnicoId ? [fila.revisorTecnicoId as number] : [])]
      : ((fila.asignados as PersonaRef[]) ?? []).map((p) => p.id);
  const destinatarios = [...new Set(responsables)].filter((x) => x !== u.id);
  if (!destinatarios.length) return;
  const codigo = String(fila[lista.campoTitulo === "numeroExpediente" ? "numeroExpediente" : "codigo"]);
  const entidad = ENTIDAD[lista.slug];
  const marca = Date.now();
  await tx.notificacion.createMany({
    data: destinatarios.map((usuarioId) => ({
      usuarioId,
      tipo: "cambio",
      clave: `cambio:${entidad}:${fila.id}:${marca}`,
      entidad,
      entidadId: fila.id as number,
      titulo: `${codigo}: ${cambios.length === 1 ? cambios[0].split(":")[0] + " modificado" : `${cambios.length} cambios`}`,
      texto: `${u.nombre} ha modificado ${lista.slug === "expedientes" ? "el expediente" : "el preacuerdo"} ${codigo}:\n· ${cambios.join("\n· ")}`,
    })),
    skipDuplicates: true,
  });
}

/** Avisa a quien se asigna por primera vez (una sola vez por asignación) */
async function notificarAsignaciones(ctx: Contexto, lista: ListaSlug, fila: Fila, relacionesAntes: Record<string, number[]>, revisorAntes: number | null) {
  const { tx, u } = ctx;
  const codigo = (lista === "expedientes" ? fila.numeroExpediente : fila.codigo) as string;
  const entidad = ENTIDAD[lista];
  const filas: Prisma.NotificacionCreateManyInput[] = [];
  const avisar = (usuarioId: number, papel: string, texto: string) => {
    if (usuarioId === u.id) return;
    filas.push({ usuarioId, tipo: "asignacion", clave: `asignacion:${entidad}:${fila.id}:${papel}`, entidad, entidadId: fila.id as number, titulo: `Asignación: ${codigo}`, texto });
  };
  if (lista === "expedientes") {
    const antes = new Set(relacionesAntes.verificadores ?? []);
    for (const p of (fila.verificadores as PersonaRef[]) ?? [])
      if (!antes.has(p.id)) avisar(p.id, "verificador", `${u.nombre} te ha asignado como verificador/a del expediente ${codigo}.`);
    const revisor = fila.revisorTecnicoId as number | null;
    if (revisor && revisor !== revisorAntes) avisar(revisor, "revisor", `${u.nombre} te ha asignado como revisor/a técnico/a del expediente ${codigo}.`);
  } else {
    const antes = new Set(relacionesAntes.asignados ?? []);
    for (const p of (fila.asignados as PersonaRef[]) ?? []) if (!antes.has(p.id)) avisar(p.id, "asignado", `${u.nombre} te ha asignado el preacuerdo ${codigo}.`);
  }
  if (filas.length) await tx.notificacion.createMany({ data: filas, skipDuplicates: true });
}

/**
 * Automatización 1: con la oferta firmada y la confirmación de paso a verificación,
 * se crea el expediente (número = código sin «PRE_»), se enlaza y el preacuerdo pasa
 * a «Finalizado». Idempotente: si ya existe, no se duplica.
 */
async function crearExpedienteSiProcede(ctx: Contexto, preacuerdoId: number) {
  const { tx, hoy } = ctx;
  const pre = await tx.preacuerdo.findUnique({ where: { id: preacuerdoId }, include: INCLUIR.preacuerdos });
  if (!pre || pre.ofertaCrm !== "firmada" || pre.confirmacionVerificacion !== "confirmado" || pre.expediente) return;

  const numero = numeroDesdeCodigo(pre.codigo);
  const existente = await tx.expediente.findUnique({ where: { numeroExpediente: numero }, select: { id: true, preacuerdoId: true } });
  let expedienteId: number;
  if (existente) {
    if (existente.preacuerdoId !== null && existente.preacuerdoId !== pre.id)
      throw new ErrorValidacion(`El expediente ${numero} ya está vinculado a otro preacuerdo.`);
    await tx.expediente.update({ where: { id: existente.id }, data: { preacuerdoId: pre.id } });
    expedienteId = existente.id;
    ctx.avisos.push(`Vinculado al expediente existente ${numero}.`);
  } else {
    const exp = await tx.expediente.create({
      data: {
        numeroExpediente: numero,
        preacuerdoId: pre.id,
        clienteId: pre.clienteId,
        tipoFicha: extraerTipoFicha(numero),
        estado: "pend_inicio",
        fechaEntrada: isoAFecha(hoy),
      },
    });
    expedienteId = exp.id;
    await tx.historialEstado.create({
      data: { entidad: "expediente", entidadId: exp.id, estadoAnterior: null, estadoNuevo: "pend_inicio", usuarioNombre: "Automatización" },
    });
    ctx.avisos.push(`Expediente ${numero} creado automáticamente.`);
    // Aviso a los asignados del preacuerdo
    const filas = pre.asignados.map((p) => ({
      usuarioId: p.id,
      tipo: "expediente-creado",
      clave: `expediente-creado:${exp.id}`,
      entidad: "expediente" as const,
      entidadId: exp.id,
      titulo: `Nuevo expediente ${numero}`,
      texto: `El preacuerdo ${pre.codigo} tiene la oferta firmada y la confirmación de paso a verificación: se ha creado el expediente ${numero}.`,
    }));
    if (filas.length) await tx.notificacion.createMany({ data: filas, skipDuplicates: true });
  }
  if (pre.estado !== "finalizado") {
    const fila = await tx.preacuerdo.update({ where: { id: pre.id }, data: { estado: "finalizado", estadoDesde: new Date() }, include: INCLUIR.preacuerdos });
    await registrarCambioEstado(ctx, "preacuerdos", pre.id, pre.estado, "finalizado", fila as unknown as Fila, true);
  }
  return expedienteId;
}

/** Cambia solo el estado (tablero, acciones en bloque, pausar y reanudar) */
export async function cambiarProgreso(lista: Lista, ids: number[], progreso: string, u: UsuarioSesion) {
  const avisos: string[] = [];
  for (const id of ids) {
    const r = await guardarElemento(lista, id, { progreso }, u);
    avisos.push(...r.avisos);
  }
  return avisos;
}

/** Cambia los días de trabajo de un expediente y recalcula su vencimiento */
export async function cambiarDiasTrabajo(id: number, dias: number, u: UsuarioSesion) {
  if (!Number.isInteger(dias) || dias < 1 || dias > 500) throw new ErrorValidacion("Los días de trabajo deben ser un número entero entre 1 y 500.");
  return guardarElemento(obtenerLista("expedientes")!, id, { diasTrabajo: dias }, u);
}

/** Asigna una persona en bloque (Verificadores o Asignado a) */
export async function asignarPersona(lista: Lista, ids: number[], personaId: number, u: UsuarioSesion) {
  if (!esGestion(u.rol)) throw new ErrorValidacion("No tienes permiso para asignar.");
  const clave = lista.slug === "expedientes" ? "verificadores" : "asignados";
  for (const id of ids) {
    const actual = await filaAccesible(prisma, lista.slug, id, u);
    const ya = ((actual[clave] as PersonaRef[]) ?? []).map((p) => p.id);
    if (!ya.includes(personaId)) await guardarElemento(lista, id, { [clave]: [...ya, personaId] }, u);
  }
}

export async function eliminarElementos(lista: Lista, ids: number[], u: UsuarioSesion) {
  if (!puedeEliminar(u.rol, lista.slug)) throw new ErrorValidacion("No tienes permiso para eliminar.");
  const entidad = ENTIDAD[lista.slug];
  await prisma.$transaction([
    modelo(prisma, lista.slug).deleteMany({ where: { id: { in: ids } } }) as never,
    prisma.historialEstado.deleteMany({ where: { entidad, entidadId: { in: ids } } }),
    prisma.notificacion.deleteMany({ where: { entidad, entidadId: { in: ids } } }),
  ]);
}

// ─── Adjuntos y comentarios ─────────────────────────────────

export async function crearAdjunto(lista: Lista, id: number, archivo: File, u: UsuarioSesion) {
  await filaAccesible(prisma, lista.slug, id, u);
  const contenido = new Uint8Array(await archivo.arrayBuffer());
  await prisma.adjunto.create({
    data: {
      nombre: archivo.name.slice(0, 255),
      tipoMime: (archivo.type || "application/octet-stream").slice(0, 255),
      tamano: contenido.byteLength,
      contenido,
      subidoPorId: u.id,
      [CLAVE_ELEMENTO[lista.slug]]: id,
    },
  });
}

export async function eliminarAdjunto(lista: Lista, idElemento: number, idAdjunto: number, u: UsuarioSesion) {
  await filaAccesible(prisma, lista.slug, idElemento, u);
  const donde = { id: idAdjunto, [CLAVE_ELEMENTO[lista.slug]]: idElemento, ...(esGestion(u.rol) ? {} : { subidoPorId: u.id }) };
  const r = await prisma.adjunto.deleteMany({ where: donde });
  if (r.count === 0) throw new ErrorValidacion("Solo puedes eliminar los archivos que has subido tú.");
}

export async function publicarAdjunto(lista: Lista, idElemento: number, idAdjunto: number, visible: boolean, u: UsuarioSesion) {
  if (!puedePublicarAdjuntos(u.rol)) throw new ErrorValidacion("No tienes permiso para publicar documentos en el portal.");
  const adjunto = await prisma.adjunto.findFirst({
    where: { id: idAdjunto, [CLAVE_ELEMENTO[lista.slug]]: idElemento },
    select: { nombre: true, subidoPor: { select: { rol: true } } },
  });
  if (!adjunto) throw new ErrorValidacion("El adjunto ya no existe.");
  await prisma.adjunto.update({ where: { id: idAdjunto }, data: { visibleCliente: visible } });
  // Aviso al cliente (una sola vez por documento; no por lo que él mismo subió)
  if (visible && adjunto.subidoPor?.rol !== "cliente") {
    await avisarClientes(prisma, lista.slug, idElemento, (codigo) => ({
      tipo: "documento",
      clave: `documento:${idAdjunto}`,
      titulo: `Nuevo documento en ${codigo}`,
      texto: `Margube ha publicado «${adjunto.nombre}» en ${codigo}. Puede descargarlo desde su portal de cliente.`,
    }));
  }
}

export async function crearComentario(lista: Lista, id: number, texto: string, u: UsuarioSesion, publico = false) {
  await filaAccesible(prisma, lista.slug, id, u);
  const c = await prisma.comentario.create({ data: { autor: u.nombre.slice(0, 255), autorId: u.id, texto, publico, [CLAVE_ELEMENTO[lista.slug]]: id } });
  if (publico) {
    await avisarClientes(prisma, lista.slug, id, (codigo) => ({
      tipo: "mensaje",
      clave: `mensaje:${c.id}`,
      titulo: `Mensaje de Margube sobre ${codigo}`,
      texto: `${u.nombre}: ${texto.length > 600 ? `${texto.slice(0, 600)}…` : texto}`,
    }));
  }
}

// ─── Avisos al cliente y al equipo (portal) ─────────────────

type AvisoNuevo = { tipo: string; clave: string; titulo: string; texto: string };

/** Datos mínimos de un trabajo para avisar: código, cliente y responsables */
export async function resumenTrabajo(tx: Tx | typeof prisma, lista: ListaSlug, id: number) {
  if (lista === "expedientes") {
    const e = await tx.expediente.findUnique({
      where: { id },
      select: { numeroExpediente: true, clienteId: true, verificadores: { select: { id: true } }, revisorTecnicoId: true },
    });
    if (!e) return null;
    return { codigo: e.numeroExpediente, clienteId: e.clienteId, responsables: [...e.verificadores.map((v) => v.id), ...(e.revisorTecnicoId ? [e.revisorTecnicoId] : [])] };
  }
  const p = await tx.preacuerdo.findUnique({ where: { id }, select: { codigo: true, clienteId: true, asignados: { select: { id: true } } } });
  if (!p) return null;
  return { codigo: p.codigo, clienteId: p.clienteId, responsables: p.asignados.map((a) => a.id) };
}

/** Aviso (campana + correo) a los usuarios del portal del cliente de un trabajo */
export async function avisarClientes(tx: Tx | typeof prisma, lista: ListaSlug, id: number, aviso: (codigo: string) => AvisoNuevo) {
  const t = await resumenTrabajo(tx, lista, id);
  if (!t?.clienteId) return;
  const clientes = await tx.usuario.findMany({ where: { rol: "cliente", activo: true, clienteId: t.clienteId }, select: { id: true } });
  if (!clientes.length) return;
  const a = aviso(t.codigo);
  await tx.notificacion.createMany({
    data: clientes.map((c) => ({ usuarioId: c.id, entidad: ENTIDAD[lista], entidadId: id, ...a })),
    skipDuplicates: true,
  });
}

/**
 * Aviso (campana + correo) al equipo de un trabajo: sus responsables activos o, si no
 * tiene, administración y coordinación.
 */
export async function avisarEquipo(tx: Tx | typeof prisma, lista: ListaSlug, id: number, aviso: (codigo: string) => AvisoNuevo, excepto?: number) {
  const t = await resumenTrabajo(tx, lista, id);
  if (!t) return;
  let destinatarios = (await tx.usuario.findMany({ where: { id: { in: t.responsables }, activo: true }, select: { id: true } })).map((x) => x.id);
  if (!destinatarios.length)
    destinatarios = (await tx.usuario.findMany({ where: { rol: { in: ["admin", "coordinacion"] }, activo: true }, select: { id: true } })).map((x) => x.id);
  destinatarios = destinatarios.filter((x) => x !== excepto);
  if (!destinatarios.length) return;
  const a = aviso(t.codigo);
  await tx.notificacion.createMany({
    data: destinatarios.map((usuarioId) => ({ usuarioId, entidad: ENTIDAD[lista], entidadId: id, ...a })),
    skipDuplicates: true,
  });
}

export async function eliminarComentario(lista: Lista, idElemento: number, idComentario: number, u: UsuarioSesion) {
  await filaAccesible(prisma, lista.slug, idElemento, u);
  const r = await prisma.comentario.deleteMany({
    where: { id: idComentario, [CLAVE_ELEMENTO[lista.slug]]: idElemento, ...(esGestion(u.rol) ? {} : { autorId: u.id }) },
  });
  if (r.count === 0) throw new ErrorValidacion("Solo puedes eliminar tus propios comentarios.");
}

/** Comprueba si un usuario del panel puede descargar un adjunto */
export async function adjuntoParaEmpleado(id: number, u: UsuarioSesion) {
  const a = await prisma.adjunto.findUnique({ where: { id } });
  if (!a) return null;
  const lista: ListaSlug = a.expedienteId ? "expedientes" : "preacuerdos";
  const idElemento = (a.expedienteId ?? a.preacuerdoId)!;
  try {
    await filaAccesible(prisma, lista, idElemento, u);
  } catch {
    return null;
  }
  return a;
}

// ─── Festivos ───────────────────────────────────────────────

export async function obtenerFestivos(): Promise<Set<string>> {
  const filas = await prisma.festivo.findMany({ select: { fecha: true } });
  return new Set(filas.map((f) => fechaAISO(f.fecha)!));
}

export async function listarFestivos() {
  const filas = await prisma.festivo.findMany({ orderBy: { fecha: "asc" } });
  return filas.map((f) => ({ fecha: fechaAISO(f.fecha)!, nombre: f.nombre }));
}

export async function agregarFestivo(fecha: string, nombre: string) {
  if (!esquemaFecha.safeParse(fecha).success) throw new ErrorValidacion("Fecha no válida");
  await prisma.festivo.upsert({ where: { fecha: isoAFecha(fecha) }, update: { nombre: nombre.slice(0, 255) }, create: { fecha: isoAFecha(fecha), nombre: nombre.slice(0, 255) } });
}

export async function quitarFestivo(fecha: string) {
  if (!esquemaFecha.safeParse(fecha).success) throw new ErrorValidacion("Fecha no válida");
  await prisma.festivo.deleteMany({ where: { fecha: isoAFecha(fecha) } });
}
