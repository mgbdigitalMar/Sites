import { aItem, cerrada } from "@/lib/dominio";
import { hoyISO, sumarDias } from "@/lib/fechas";
import { LISTAS } from "@/lib/listas";
import { urlApp } from "@/lib/outlook";
import { prisma } from "@/lib/prisma";
import { listarElementos } from "@/lib/repositorio";
import type { UsuarioSesion } from "@/lib/tipos";

/**
 * Calendario iCal personal (suscripción desde Outlook: «Agregar calendario» → «Suscribirse desde la web»).
 * Contiene lo mismo que el calendario de la web para ese usuario: fechas de fin (con recordatorio)
 * e inicios de los elementos abiertos que puede ver. El token de la URL es secreto y se puede regenerar.
 */
const escapar = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fecha = (iso: string) => iso.replaceAll("-", "");

/** Las líneas de iCal no deben pasar de 75 octetos */
function plegar(linea: string) {
  const out: string[] = [];
  let resto = linea;
  while (Buffer.byteLength(resto) > 74) {
    let corte = 74;
    while (Buffer.byteLength(resto.slice(0, corte)) > 74) corte--;
    out.push(resto.slice(0, corte));
    resto = " " + resto.slice(corte);
  }
  out.push(resto);
  return out.join("\r\n");
}

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const limpio = token.replace(/\.ics$/, "");
  if (!/^[a-f0-9]{48}$/.test(limpio)) return new Response("No encontrado", { status: 404 });
  const u = await prisma.usuario.findUnique({ where: { tokenCalendario: limpio } });
  if (!u || !u.activo || u.rol === "cliente" || !u.email) return new Response("No encontrado", { status: 404 });
  const sesion: UsuarioSesion = { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, clienteId: u.clienteId };

  const ahora = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const desde = sumarDias(hoyISO(), -60);
  const minutos = Number(process.env.OUTLOOK_RECORDATORIO_MINUTOS || 900);
  const lineas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Margube//Verificacion de Ahorro Energetico//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapar(`Margube · ${u.nombre}`)}`,
    "X-PUBLISHED-TTL:PT1H",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
  ];
  for (const lista of LISTAS) {
    for (const el of await listarElementos(lista, sesion)) {
      const it = aItem(lista.slug, el);
      if (cerrada(it.fase)) continue;
      const nombre = lista.slug === "expedientes" ? "Expediente" : "Preacuerdo";
      const url = urlApp(`/listas/${lista.slug}?elemento=${it.id}`);
      const descripcion = `${nombre}: ${it.codigo}\nCliente: ${it.cliente ?? "—"}\nEstado: ${it.progreso ?? "—"}\nResponsables: ${it.responsables.map((p) => p.nombre).join(", ") || "—"}\n${url}`;
      const eventos = [
        it.vencimiento && it.vencimiento >= desde ? { tipo: "vence", dia: it.vencimiento, titulo: `⏰ Fin previsto: ${it.codigo}`, alarma: true } : null,
        it.inicio && it.inicio >= desde && it.inicio !== it.vencimiento ? { tipo: "inicio", dia: it.inicio, titulo: `▶ Inicio: ${it.codigo}`, alarma: false } : null,
      ];
      for (const e of eventos) {
        if (!e) continue;
        lineas.push(
          "BEGIN:VEVENT",
          `UID:${lista.slug}-${it.id}-${e.tipo}@margube`,
          `DTSTAMP:${ahora}`,
          `DTSTART;VALUE=DATE:${fecha(e.dia)}`,
          `DTEND;VALUE=DATE:${fecha(sumarDias(e.dia, 1))}`,
          `SUMMARY:${escapar(`${e.titulo}${it.cliente ? ` · ${it.cliente}` : ""}`)}`,
          `DESCRIPTION:${escapar(descripcion)}`,
          `URL:${url}`,
          "TRANSP:TRANSPARENT",
          "CATEGORIES:Margube",
        );
        if (e.alarma) lineas.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapar(e.titulo)}`, `TRIGGER:-PT${minutos}M`, "END:VALARM");
        lineas.push("END:VEVENT");
      }
    }
  }
  lineas.push("END:VCALENDAR");
  return new Response(lineas.map(plegar).join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="margube.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
}
