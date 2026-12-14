import "server-only";
import { fechaAISO, hoyISO } from "./fechas";
import { etiquetaEstado, etiquetaDeValor, obtenerCampo, obtenerLista, type ListaSlug } from "./listas";
import { cerrada, FASE_CLIENTE, faseDe, type Fase } from "./dominio";
import { prisma } from "./prisma";
import type { FechaISO } from "./fechas";

/**
 * Datos del portal de un cliente. Es un objeto de transferencia (DTO): solo lleva lo
 * que el cliente puede ver de sus propios trabajos: estado, fechas, dictamen, su equipo
 * de contacto, los documentos publicados (o subidos por él) y la conversación con Margube.
 * Nada de notas ni comentarios internos, importes ni horas.
 */
export interface PasoPortal {
  nombre: string;
  fecha: FechaISO | null;
  estado: "hecho" | "actual" | "pendiente" | "omitido";
  nota?: string;
  /** La nota es una espera (pausa o documentación pendiente) */
  espera?: boolean;
}

export interface DocumentoPortal {
  id: number;
  nombre: string;
  tamano: number;
  creado: string;
  /** Lo subió el cliente (alguien de su empresa) */
  deCliente: boolean;
  /** Lo subió este usuario: puede borrarlo */
  propio: boolean;
}

export interface MensajePortal {
  id: number;
  texto: string;
  autor: string;
  deCliente: boolean;
  propio: boolean;
  creado: string;
}

export interface TrabajoPortal {
  lista: ListaSlug;
  id: number;
  /** Para expedientes: el preacuerdo del que vienen (los enlaces al preacuerdo abren el expediente) */
  preacuerdoId: number | null;
  codigo: string;
  estado: string;
  fase: Fase;
  tipoFicha: string | null;
  entrada: FechaISO | null;
  inicio: FechaISO | null;
  vencimiento: FechaISO | null;
  cierre: FechaISO | null;
  dictamen: { numero: number | null; fecha: FechaISO | null; resultado: string | null } | null;
  pasos: PasoPortal[];
  historial: { fecha: string; texto: string }[];
  equipo: { nombre: string; papel: string; email: string | null }[];
  documentos: DocumentoPortal[];
  mensajes: MensajePortal[];
  /** Admite documentos nuevos (no está cerrado) */
  abierto: boolean;
  /** Solicitud hecha desde el portal y aún sin tramitar */
  solicitud: boolean;
  modificado: string;
}

export interface DatosPortal {
  hoy: FechaISO;
  cliente: { id: number; nombre: string };
  usuario: { id: number; nombre: string; email: string };
  trabajos: TrabajoPortal[];
  novedades: { id: number; titulo: string; texto: string; creado: string; leida: boolean; trabajo: string }[];
}

const persona = { select: { nombre: true, email: true, activo: true } } as const;
const adjuntosVisibles = {
  where: { visibleCliente: true },
  select: { id: true, nombre: true, tamano: true, creado: true, subidoPorId: true, subidoPor: { select: { rol: true } } },
  orderBy: { creado: "desc" as const },
};
const mensajesPublicos = {
  where: { publico: true },
  select: { id: true, texto: true, autor: true, autorId: true, creado: true, autorUsuario: { select: { rol: true } } },
  orderBy: { creado: "asc" as const },
};
const camposPreacuerdo = {
  id: true, codigo: true, estado: true, fechaEntrada: true, fechaInicio: true, fechaVencimiento: true, fechaOfertaFirmada: true, modificado: true,
  asignados: persona, adjuntos: adjuntosVisibles, comentarios: mensajesPublicos,
} as const;

type Adj = { id: number; nombre: string; tamano: number; creado: Date; subidoPorId: number | null; subidoPor: { rol: string } | null };
type Msg = { id: number; texto: string; autor: string; autorId: number | null; creado: Date; autorUsuario: { rol: string } | null };
type Persona = { nombre: string; email: string | null; activo: boolean };

/** Estados en que la verificación ya ha terminado */
const VERIFICACION_TERMINADA = new Set(["finalizado", "dictamen_enviado", "no_dictamen_posible"]);

/** Cómo se cuenta cada cambio de estado al cliente */
const HITO_CLIENTE: Record<ListaSlug, Record<string, string>> = {
  preacuerdos: {
    no_iniciado: "Solicitud recibida",
    en_curso: "Preparando la oferta",
    pend_subsanar: "Pendiente de documentación",
    parado: "En pausa",
    no_continua: "Cerrado sin continuar",
    finalizado: "Oferta aceptada: pasa a verificación",
  },
  expedientes: {
    pend_inicio: "Expediente de verificación abierto",
    planificacion_tecnica: "Planificación técnica",
    en_verificacion: "Verificación en curso",
    pend_subsanar: "Pendiente de documentación",
    parado: "En pausa",
    finalizado: "Verificación finalizada",
    dictamen_enviado: "Dictamen enviado",
    no_dictamen_posible: "No es posible emitir dictamen",
    desestimado: "Desestimado",
  },
};

/** Línea de pasos del trabajo, de la solicitud al cierre */
function calcularPasos(o: {
  entrada: FechaISO | null; oferta: FechaISO | null; inicio: FechaISO | null; dictamen: FechaISO | null; fin: FechaISO | null;
  esExpediente: boolean; estadoValor: string; fase: Fase; hoy: FechaISO;
}): PasoPortal[] {
  const pasos: PasoPortal[] = [
    { nombre: "Solicitud recibida", fecha: o.entrada, estado: "pendiente" },
    { nombre: "Oferta firmada", fecha: o.oferta, estado: "pendiente" },
    { nombre: "Verificación", fecha: o.inicio, estado: "pendiente" },
    { nombre: "Dictamen emitido", fecha: o.dictamen, estado: "pendiente" },
    { nombre: "Finalizado", fecha: o.fin, estado: "pendiente" },
  ];
  const hecho = [
    true,
    !!o.oferta || o.esExpediente,
    o.esExpediente && (!!o.dictamen || VERIFICACION_TERMINADA.has(o.estadoValor)),
    o.esExpediente && (!!o.dictamen || o.estadoValor === "dictamen_enviado"),
    o.fase === "finalizado",
  ];
  // Si un paso está hecho, los anteriores también
  for (let i = hecho.length - 2; i >= 0; i--) hecho[i] ||= hecho[i + 1];
  const actual = hecho.indexOf(false);
  pasos.forEach((p, i) => (p.estado = hecho[i] ? "hecho" : o.fase === "descartado" ? "omitido" : i === actual ? "actual" : "pendiente"));
  if (o.fase === "descartado") pasos.push({ nombre: FASE_CLIENTE.descartado, fecha: null, estado: "hecho" });
  else if (actual >= 0 && (o.fase === "subsanar" || o.fase === "parado")) Object.assign(pasos[actual], { nota: FASE_CLIENTE[o.fase], espera: true });
  else if (actual === 2 && o.esExpediente) pasos[actual].nota = o.estadoValor === "en_verificacion" ? "En curso" : "En planificación";
  return pasos;
}

export async function cargarDatosPortal(usuario: { id: number; nombre: string; email: string; clienteId: number }): Promise<DatosPortal> {
  const [cliente, preacuerdos, expedientes, novedades] = await Promise.all([
    prisma.cliente.findUniqueOrThrow({ where: { id: usuario.clienteId }, select: { id: true, nombre: true } }),
    prisma.preacuerdo.findMany({ where: { clienteId: usuario.clienteId, expediente: null }, select: camposPreacuerdo }),
    prisma.expediente.findMany({
      where: { clienteId: usuario.clienteId },
      select: {
        id: true, numeroExpediente: true, estado: true, tipoFicha: true, fechaEntrada: true, fechaInicio: true, fechaVencimiento: true,
        fechaFinalizado: true, nDictamen: true, fechaEnvioDictamen: true, resultado: true, modificado: true,
        verificadores: persona, revisorTecnico: persona, adjuntos: adjuntosVisibles, comentarios: mensajesPublicos,
        preacuerdo: { select: camposPreacuerdo },
      },
    }),
    prisma.notificacion.findMany({ where: { usuarioId: usuario.id }, orderBy: { creado: "desc" }, take: 30 }),
  ]);

  // Historial de estados de todo lo que ve el cliente (expedientes y sus preacuerdos)
  const idsPre = [...preacuerdos.map((p) => p.id), ...expedientes.flatMap((e) => (e.preacuerdo ? [e.preacuerdo.id] : []))];
  const historial = await prisma.historialEstado.findMany({
    where: { OR: [{ entidad: "expediente", entidadId: { in: expedientes.map((e) => e.id) } }, { entidad: "preacuerdo", entidadId: { in: idsPre } }] },
    select: { entidad: true, entidadId: true, estadoNuevo: true, fecha: true },
    orderBy: { fecha: "asc" },
  });
  const historialDe = (entidad: "expediente" | "preacuerdo", id: number) =>
    historial
      .filter((h) => h.entidad === entidad && h.entidadId === id)
      .map((h) => {
        const lista: ListaSlug = entidad === "expediente" ? "expedientes" : "preacuerdos";
        const texto = HITO_CLIENTE[lista][h.estadoNuevo] ?? FASE_CLIENTE[faseDe(lista, etiquetaEstado(lista, h.estadoNuevo))];
        return { fecha: h.fecha.toISOString(), texto };
      });
  /** Une historiales y quita repeticiones seguidas (p. ej. «En curso» en el preacuerdo y en el expediente) */
  const unir = (...partes: { fecha: string; texto: string }[][]) =>
    partes
      .flat()
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .filter((h, i, todos) => i === 0 || todos[i - 1].texto !== h.texto)
      .reverse();

  const docs = (...listas: Adj[][]): DocumentoPortal[] =>
    listas.flat().map((d) => ({
      id: d.id, nombre: d.nombre, tamano: d.tamano, creado: d.creado.toISOString(),
      deCliente: d.subidoPor?.rol === "cliente", propio: d.subidoPorId === usuario.id,
    }));
  const msgs = (...listas: Msg[][]): MensajePortal[] =>
    listas
      .flat()
      .map((m) => ({ id: m.id, texto: m.texto, autor: m.autor, deCliente: m.autorUsuario?.rol === "cliente", propio: m.autorId === usuario.id, creado: m.creado.toISOString() }))
      .sort((a, b) => a.creado.localeCompare(b.creado));
  const equipo = (papel: string, ...personas: (Persona | null)[]) =>
    personas.filter((p): p is Persona => !!p && p.activo).map((p) => ({ nombre: p.nombre, papel, email: p.email }));

  const hoy = hoyISO();
  const campoResultado = obtenerCampo(obtenerLista("expedientes")!, "resultado");

  const trabajos: TrabajoPortal[] = [
    ...expedientes.map((e) => {
      const estado = etiquetaEstado("expedientes", e.estado);
      const fase = faseDe("expedientes", estado);
      const conDictamen = e.estado === "dictamen_enviado" || e.nDictamen !== null || e.resultado !== null;
      const pre = e.preacuerdo;
      const dictamen = fechaAISO(e.fechaEnvioDictamen);
      return {
        lista: "expedientes" as const,
        id: e.id,
        preacuerdoId: pre?.id ?? null,
        codigo: e.numeroExpediente,
        estado,
        fase,
        tipoFicha: e.tipoFicha,
        entrada: fechaAISO(pre?.fechaEntrada ?? null) ?? fechaAISO(e.fechaEntrada),
        inicio: fechaAISO(e.fechaInicio),
        vencimiento: fechaAISO(e.fechaVencimiento),
        cierre: dictamen ?? fechaAISO(e.fechaFinalizado),
        dictamen: conDictamen ? { numero: e.nDictamen, fecha: dictamen, resultado: etiquetaDeValor(campoResultado, e.resultado) } : null,
        pasos: calcularPasos({
          entrada: fechaAISO(pre?.fechaEntrada ?? null) ?? fechaAISO(e.fechaEntrada),
          oferta: fechaAISO(pre?.fechaOfertaFirmada ?? null),
          inicio: fechaAISO(e.fechaInicio),
          dictamen,
          fin: fechaAISO(e.fechaFinalizado) ?? dictamen,
          esExpediente: true,
          estadoValor: e.estado,
          fase,
          hoy,
        }),
        historial: unir(pre ? historialDe("preacuerdo", pre.id) : [], historialDe("expediente", e.id)),
        equipo: [...equipo("Verificación", ...e.verificadores), ...equipo("Revisión técnica", e.revisorTecnico)],
        documentos: docs(e.adjuntos, pre?.adjuntos ?? []),
        mensajes: msgs(e.comentarios, pre?.comentarios ?? []),
        abierto: !cerrada(fase),
        solicitud: false,
        modificado: e.modificado.toISOString(),
      };
    }),
    ...preacuerdos.map((p) => {
      const estado = etiquetaEstado("preacuerdos", p.estado);
      const fase = faseDe("preacuerdos", estado);
      return {
        lista: "preacuerdos" as const,
        id: p.id,
        preacuerdoId: null,
        codigo: p.codigo,
        estado,
        fase,
        tipoFicha: p.codigo.match(/_([A-Z]{3}\d{3})_/)?.[1] ?? null,
        entrada: fechaAISO(p.fechaEntrada),
        inicio: fechaAISO(p.fechaInicio),
        vencimiento: fechaAISO(p.fechaVencimiento),
        cierre: fechaAISO(p.fechaOfertaFirmada),
        dictamen: null,
        pasos: calcularPasos({
          entrada: fechaAISO(p.fechaEntrada), oferta: fechaAISO(p.fechaOfertaFirmada), inicio: null, dictamen: null, fin: null,
          esExpediente: false, estadoValor: p.estado, fase, hoy,
        }),
        historial: unir(historialDe("preacuerdo", p.id)),
        equipo: equipo("Gestión", ...p.asignados),
        documentos: docs(p.adjuntos),
        mensajes: msgs(p.comentarios),
        abierto: !cerrada(fase),
        solicitud: p.codigo.startsWith("SOL_") && p.estado === "no_iniciado",
        modificado: p.modificado.toISOString(),
      };
    }),
  ].sort((a, b) => b.modificado.localeCompare(a.modificado));

  // Las novedades de un preacuerdo que ya es expediente abren el expediente
  const expedienteDePre = new Map(expedientes.flatMap((e) => (e.preacuerdo ? [[e.preacuerdo.id, e.id] as const] : [])));
  return {
    hoy,
    cliente,
    usuario: { id: usuario.id, nombre: usuario.nombre, email: usuario.email },
    trabajos,
    novedades: novedades.map((n) => {
      const exp = n.entidad === "preacuerdo" ? expedienteDePre.get(n.entidadId) : undefined;
      const trabajo = exp ? `expedientes-${exp}` : `${n.entidad === "expediente" ? "expedientes" : "preacuerdos"}-${n.entidadId}`;
      return { id: n.id, titulo: n.titulo, texto: n.texto, creado: n.creado.toISOString(), leida: n.leida, trabajo };
    }),
  };
}

/** Un cliente solo descarga documentos visibles de sus propios trabajos */
export async function adjuntoParaCliente(id: number, clienteId: number) {
  const a = await prisma.adjunto.findUnique({
    where: { id },
    include: { expediente: { select: { clienteId: true } }, preacuerdo: { select: { clienteId: true } } },
  });
  if (!a || !a.visibleCliente) return null;
  const dueno = a.expediente?.clienteId ?? a.preacuerdo?.clienteId ?? null;
  return dueno === clienteId ? a : null;
}

export { hoyISO };
