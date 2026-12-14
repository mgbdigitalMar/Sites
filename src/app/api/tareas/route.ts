import { timingSafeEqual } from "node:crypto";
import { ejecutarTareas } from "@/lib/tareas";

/**
 * Ejecuta las tareas periódicas (recordatorios, correos, calendario de Outlook).
 * La llama el propio servidor cada hora y puede llamarla un cron externo con
 * «Authorization: Bearer $CRON_SECRET».
 */
function autorizado(request: Request) {
  const recibido = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return [process.env.CRON_SECRET, process.env.TAREAS_SECRETO_INTERNO].some((s) => {
    if (!s || s.length !== recibido.length) return false;
    return timingSafeEqual(Buffer.from(s), Buffer.from(recibido));
  });
}

export async function POST(request: Request) {
  if (!autorizado(request)) return Response.json({ error: "No autorizado" }, { status: 401 });
  try {
    return Response.json(await ejecutarTareas());
  } catch (e) {
    console.error("[tareas]", e);
    return Response.json({ error: "Error al ejecutar las tareas" }, { status: 500 });
  }
}

export const GET = POST;
