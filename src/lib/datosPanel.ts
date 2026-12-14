import "server-only";
import type { DatosPanel } from "@/components/estado/Datos";
import { hoyISO } from "./fechas";
import { LISTAS } from "./listas";
import { prisma } from "./prisma";
import { listarElementos, listarFestivos } from "./repositorio";
import type { UsuarioSesion } from "./tipos";

/**
 * Todo lo que necesita el panel de un empleado: solo los elementos que puede ver
 * (el filtro por rol y participación se aplica en la consulta), sin los campos que
 * su rol no puede ver.
 */
export async function cargarDatosPanel(usuario: UsuarioSesion): Promise<DatosPanel> {
  const [preacuerdos, expedientes, personas, clientes, festivos, notificaciones] = await Promise.all([
    listarElementos(LISTAS.find((l) => l.slug === "preacuerdos")!, usuario),
    listarElementos(LISTAS.find((l) => l.slug === "expedientes")!, usuario),
    prisma.usuario.findMany({ where: { activo: true, rol: { not: "cliente" } }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
    prisma.cliente.findMany({ select: { id: true, nombre: true, activo: true }, orderBy: { nombre: "asc" } }),
    listarFestivos(),
    prisma.notificacion.findMany({ where: { usuarioId: usuario.id }, orderBy: { creado: "desc" }, take: 60 }),
  ]);
  return {
    hoy: hoyISO(),
    ahora: Date.now(),
    usuario,
    elementos: { preacuerdos, expedientes },
    personas,
    catalogoClientes: clientes,
    festivos,
    notificaciones: notificaciones.map((n) => ({
      id: n.id,
      tipo: n.tipo,
      lista: n.entidad === "expediente" ? "expedientes" : "preacuerdos",
      elementoId: n.entidadId,
      titulo: n.titulo,
      texto: n.texto,
      leida: n.leida,
      creado: n.creado.toISOString(),
    })),
  };
}
