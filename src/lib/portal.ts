import "server-only";
import { cerrada, faseDe } from "./dominio";
import { hoyISO } from "./fechas";
import { etiquetaEstado, type ListaSlug } from "./listas";
import { prisma } from "./prisma";
import { avisarEquipo, ErrorValidacion } from "./repositorio";
import type { UsuarioSesion } from "./tipos";

/**
 * Lo que un cliente puede hacer desde su portal: subir documentación, escribir a Margube
 * y pedir una verificación nueva. Todo se comprueba aquí contra su propia empresa.
 */

type Cliente = UsuarioSesion & { clienteId: number };

export const TAMANO_MAXIMO = 25 * 1024 * 1024;
export const ARCHIVOS_MAXIMOS = 10;
/** Tipos de archivo que un cliente puede subir */
export const EXTENSIONES = [
  "pdf", "jpg", "jpeg", "png", "webp", "heic", "tif", "tiff",
  "doc", "docx", "odt", "rtf", "txt", "xls", "xlsx", "ods", "csv", "ppt", "pptx",
  "zip", "7z", "rar", "xml", "dwg", "dxf", "msg", "eml",
];

const MENSAJES_POR_HORA = 30;
const SOLICITUDES_POR_DIA = 5;

/** Un trabajo de la empresa del cliente, tal como lo ve en el portal */
async function trabajoDelCliente(lista: ListaSlug, id: number, clienteId: number) {
  if (lista === "expedientes") {
    const e = await prisma.expediente.findFirst({ where: { id, clienteId }, select: { numeroExpediente: true, estado: true } });
    if (!e) throw new ErrorValidacion("No se ha encontrado el trabajo.");
    return { codigo: e.numeroExpediente, cerrado: cerrada(faseDe("expedientes", etiquetaEstado("expedientes", e.estado))) };
  }
  // Un preacuerdo que ya tiene expediente se gestiona desde el expediente
  const p = await prisma.preacuerdo.findFirst({ where: { id, clienteId, expediente: null }, select: { codigo: true, estado: true } });
  if (!p) throw new ErrorValidacion("No se ha encontrado el trabajo.");
  return { codigo: p.codigo, cerrado: cerrada(faseDe("preacuerdos", etiquetaEstado("preacuerdos", p.estado))) };
}

function validarArchivos(archivos: File[], obligatorio: boolean) {
  if (obligatorio && archivos.length === 0) throw new ErrorValidacion("Elige al menos un archivo.");
  if (archivos.length > ARCHIVOS_MAXIMOS) throw new ErrorValidacion(`Puedes subir como máximo ${ARCHIVOS_MAXIMOS} archivos a la vez.`);
  for (const a of archivos) {
    const ext = a.name.split(".").pop()?.toLowerCase() ?? "";
    if (!EXTENSIONES.includes(ext)) throw new ErrorValidacion(`«${a.name}»: ese tipo de archivo no se admite. Usa PDF, imágenes, documentos de Office o ZIP.`);
    if (a.size > TAMANO_MAXIMO) throw new ErrorValidacion(`«${a.name}» supera el tamaño máximo de 25 MB.`);
  }
}

async function guardarArchivos(archivos: File[], u: Cliente, destino: { expedienteId: number } | { preacuerdoId: number }) {
  for (const archivo of archivos) {
    const contenido = new Uint8Array(await archivo.arrayBuffer());
    await prisma.adjunto.create({
      data: {
        nombre: archivo.name.slice(0, 255),
        tipoMime: (archivo.type || "application/octet-stream").slice(0, 255),
        tamano: contenido.byteLength,
        contenido,
        // Lo que sube el cliente lo sigue viendo en su portal
        visibleCliente: true,
        subidoPorId: u.id,
        ...destino,
      },
    });
  }
}

const destinoDe = (lista: ListaSlug, id: number) => (lista === "expedientes" ? { expedienteId: id } : { preacuerdoId: id });
const lista3 = (nombres: string[]) => (nombres.length <= 3 ? nombres.join(", ") : `${nombres.slice(0, 3).join(", ")} y ${nombres.length - 3} más`);

export async function subirDocumentos(u: Cliente, lista: ListaSlug, id: number, archivos: File[]) {
  const t = await trabajoDelCliente(lista, id, u.clienteId);
  if (t.cerrado) throw new ErrorValidacion("Este trabajo ya está cerrado. Si necesitas enviar algo, escríbenos un mensaje.");
  validarArchivos(archivos, true);
  await guardarArchivos(archivos, u, destinoDe(lista, id));
  await avisarEquipo(prisma, lista, id, (codigo) => ({
    tipo: "documento-cliente",
    clave: `documento-cliente:${lista}:${id}:${Date.now()}`,
    titulo: `${codigo}: documentación del cliente`,
    texto: `${u.nombre} ha subido ${archivos.length === 1 ? "un documento" : `${archivos.length} documentos`} desde el portal: ${lista3(archivos.map((a) => a.name))}.`,
  }));
}

/** El cliente solo puede borrar lo que ha subido él */
export async function eliminarDocumento(u: Cliente, adjuntoId: number) {
  const r = await prisma.adjunto.deleteMany({ where: { id: adjuntoId, subidoPorId: u.id } });
  if (r.count === 0) throw new ErrorValidacion("Solo puedes eliminar los documentos que has subido tú.");
}

export async function enviarMensaje(u: Cliente, lista: ListaSlug, id: number, texto: string) {
  const limpio = texto.trim();
  if (!limpio) throw new ErrorValidacion("Escribe un mensaje.");
  if (limpio.length > 5000) throw new ErrorValidacion("El mensaje es demasiado largo (máximo 5000 caracteres).");
  await trabajoDelCliente(lista, id, u.clienteId);
  const recientes = await prisma.comentario.count({ where: { autorId: u.id, creado: { gte: new Date(Date.now() - 3600_000) } } });
  if (recientes >= MENSAJES_POR_HORA) throw new ErrorValidacion("Has enviado muchos mensajes en poco tiempo. Inténtalo de nuevo más tarde.");

  const c = await prisma.comentario.create({ data: { autor: u.nombre.slice(0, 255), autorId: u.id, texto: limpio, publico: true, ...destinoDe(lista, id) } });
  await avisarEquipo(prisma, lista, id, (codigo) => ({
    tipo: "mensaje-cliente",
    clave: `mensaje-cliente:${c.id}`,
    titulo: `${codigo}: mensaje del cliente`,
    texto: `${u.nombre}: ${limpio.length > 600 ? `${limpio.slice(0, 600)}…` : limpio}`,
  }));
}

/** Nombre corto del cliente para el código (alias o primera palabra) */
function nombreCorto(nombre: string, alias: string[]) {
  const base = alias.find((a) => /^[\p{L}\d]{2,15}$/u.test(a)) ?? nombre.split(/\s+/)[0];
  return base.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 15) || "CLIENTE";
}

export interface DatosSolicitud {
  tipoFicha: string;
  ubicacion: string;
  descripcion: string;
  fechaDeseada: string;
}

/**
 * Solicitud de una verificación nueva: crea un preacuerdo «No iniciado» con código
 * provisional SOL_… y avisa a administración y coordinación para que lo revisen.
 */
export async function crearSolicitud(u: Cliente, datos: DatosSolicitud, archivos: File[]) {
  const ficha = datos.tipoFicha.trim().toUpperCase();
  const ubicacion = datos.ubicacion.trim();
  const descripcion = datos.descripcion.trim();
  const fechaDeseada = datos.fechaDeseada.trim();
  if (ficha && !/^[A-Z]{3}\d{3}$/.test(ficha)) throw new ErrorValidacion("El tipo de ficha tiene el formato de tres letras y tres números, p. ej. RES020.");
  if (ubicacion.length > 300) throw new ErrorValidacion("La ubicación es demasiado larga.");
  if (descripcion.length < 10) throw new ErrorValidacion("Describe brevemente la actuación (mínimo 10 caracteres).");
  if (descripcion.length > 5000) throw new ErrorValidacion("La descripción es demasiado larga (máximo 5000 caracteres).");
  if (fechaDeseada && !/^\d{4}-\d{2}-\d{2}$/.test(fechaDeseada)) throw new ErrorValidacion("Fecha deseada no válida.");
  validarArchivos(archivos, false);

  const recientes = await prisma.historialEstado.count({
    where: { usuarioId: u.id, entidad: "preacuerdo", estadoAnterior: null, fecha: { gte: new Date(Date.now() - 86_400_000) } },
  });
  if (recientes >= SOLICITUDES_POR_DIA) throw new ErrorValidacion("Has enviado varias solicitudes hoy. Si necesitas más, contacta con Margube.");

  const cliente = await prisma.cliente.findUniqueOrThrow({ where: { id: u.clienteId }, select: { nombre: true, alias: true } });
  const hoy = hoyISO();
  const prefijo = `SOL_${hoy.replaceAll("-", "")}_${ficha ? `${ficha}_` : ""}`;
  const sufijo = `_(${nombreCorto(cliente.nombre, cliente.alias)})`;

  const texto = [
    descripcion,
    ubicacion && `Ubicación: ${ubicacion}`,
    fechaDeseada && `Fecha deseada: ${fechaDeseada.split("-").reverse().join("/")}`,
  ].filter(Boolean).join("\n\n");

  // Código provisional único: SOL_AAAAMMDD_[FICHA_]NN_(CLIENTE)
  let creado: { id: number; codigo: string } | null = null;
  const yaHoy = await prisma.preacuerdo.count({ where: { codigo: { startsWith: `SOL_${hoy.replaceAll("-", "")}` } } });
  for (let n = yaHoy + 1; !creado && n < yaHoy + 50; n++) {
    const codigo = `${prefijo}${String(n).padStart(2, "0")}${sufijo}`;
    try {
      creado = await prisma.$transaction(async (tx) => {
        const p = await tx.preacuerdo.create({
          data: {
            codigo,
            clienteId: u.clienteId,
            descripcion: texto,
            estado: "no_iniciado",
            notas: `Solicitud enviada desde el portal de clientes por ${u.nombre} (${u.email}). Asígnale el código PRE_ definitivo al tramitarla.`,
          },
          select: { id: true, codigo: true },
        });
        await tx.historialEstado.create({
          data: { entidad: "preacuerdo", entidadId: p.id, estadoAnterior: null, estadoNuevo: "no_iniciado", usuarioId: u.id, usuarioNombre: `${u.nombre} (cliente)` },
        });
        return p;
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e; // código repetido: probar el siguiente
    }
  }
  if (!creado) throw new ErrorValidacion("No se pudo registrar la solicitud. Inténtalo de nuevo.");

  await guardarArchivos(archivos, u, { preacuerdoId: creado.id });
  // Sin asignados todavía: el aviso va a administración y coordinación
  await avisarEquipo(prisma, "preacuerdos", creado.id, (codigo) => ({
    tipo: "solicitud",
    clave: `solicitud:${creado.id}`,
    titulo: `Nueva solicitud de ${cliente.nombre}`,
    texto: `${u.nombre} ha pedido una verificación desde el portal (${codigo}).\n${descripcion.length > 400 ? `${descripcion.slice(0, 400)}…` : descripcion}`,
  }));
  return creado;
}
