/**
 * Al arrancar el servidor (Node.js) se programan las tareas periódicas: recordatorios
 * antes de la fecha de fin, avisos de vencido, correos pendientes y sincronización del
 * calendario de Outlook. Se desactiva con TAREAS_AUTOMATICAS=0 (p. ej. si se usa un cron externo).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.TAREAS_AUTOMATICAS !== "0") {
    await import("./instrumentation-node");
  }
}
