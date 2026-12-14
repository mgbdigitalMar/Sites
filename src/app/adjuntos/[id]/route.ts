import { usuarioPanel, usuarioPortal } from "@/lib/auth/dal";
import { adjuntoParaCliente } from "@/lib/datosPortal";
import { adjuntoParaEmpleado } from "@/lib/repositorio";

/**
 * Descarga de adjuntos. Un empleado solo descarga los de elementos que puede ver;
 * un cliente, solo los marcados como visibles de sus propios trabajos.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const noEncontrado = new Response("No encontrado", { status: 404 });
  if (!Number.isInteger(id) || id <= 0) return noEncontrado;

  const empleado = await usuarioPanel();
  let adjunto = empleado ? await adjuntoParaEmpleado(id, empleado) : null;
  if (!adjunto) {
    const cliente = await usuarioPortal();
    if (cliente?.clienteId) adjunto = await adjuntoParaCliente(id, cliente.clienteId);
  }
  if (!adjunto) return noEncontrado;

  return new Response(adjunto.contenido, {
    headers: {
      "Content-Type": adjunto.tipoMime,
      "Content-Length": String(adjunto.tamano),
      // Siempre como descarga, para no ejecutar contenido subido dentro del sitio
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(adjunto.nombre)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
