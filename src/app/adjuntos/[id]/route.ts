import { prisma } from "@/lib/prisma";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("No encontrado", { status: 404 });

  const adjunto = await prisma.adjunto.findUnique({ where: { id } });
  if (!adjunto) return new Response("No encontrado", { status: 404 });

  return new Response(adjunto.contenido, {
    headers: {
      "Content-Type": adjunto.tipoMime,
      "Content-Length": String(adjunto.tamano),
      // Siempre como descarga, para no ejecutar contenido subido dentro del sitio
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(adjunto.nombre)}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
