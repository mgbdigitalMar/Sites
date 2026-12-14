import { randomBytes } from "node:crypto";

// Las tareas se lanzan llamando a la propia ruta /api/tareas: así se ejecutan en el mismo
// contexto que el resto del servidor (Prisma, variables de entorno, módulos «server-only»).
// Si no hay CRON_SECRET se usa un secreto aleatorio que solo conoce este proceso.
process.env.TAREAS_SECRETO_INTERNO ||= randomBytes(32).toString("hex");

const CADA_MS = Math.max(5, Number(process.env.TAREAS_MINUTOS || 60)) * 60_000;
const base = `http://127.0.0.1:${process.env.PORT || 3000}`;

async function lanzar() {
  try {
    const r = await fetch(`${base}/api/tareas`, { method: "POST", headers: { Authorization: `Bearer ${process.env.TAREAS_SECRETO_INTERNO}` } });
    if (!r.ok) console.error(`[tareas] /api/tareas respondió ${r.status}`);
  } catch (e) {
    console.error("[tareas] no se pudieron lanzar:", (e as Error).message);
  }
}

const g = globalThis as { __tareasMargube?: boolean };
if (!g.__tareasMargube) {
  g.__tareasMargube = true;
  setTimeout(lanzar, 45_000).unref();
  setInterval(lanzar, CADA_MS).unref();
}
