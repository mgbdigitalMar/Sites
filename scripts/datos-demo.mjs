// Carga datos de demostración en las dos listas para probar la aplicación.
// Uso: npm run db:demo            (solo si las listas están vacías)
//      npm run db:demo -- --forzar (añade los datos aunque ya haya elementos)
//
// Personas, títulos y expedientes son inventados. Los clientes y todas las opciones
// (Progreso, Prioridad, EQUIPO…) son las de las listas originales.
import "dotenv/config";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL (copie .env.example a .env).");
  process.exit(1);
}
const forzar = process.argv.includes("--forzar");
const zona = process.env.APP_TIMEZONE || "Europe/Madrid";

// ── Fechas (AAAA-MM-DD, aritmética en UTC) ──
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const aFecha = (iso) => new Date(`${iso}T00:00:00Z`);
const aISO = (d) => d.toISOString().slice(0, 10);
const sumar = (iso, n) => {
  const d = aFecha(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return aISO(d);
};

const cliente = new pg.Client({ connectionString: url.replace(/\?schema=\w+$/, "") });
await cliente.connect();

try {
  const { rows: cuenta } = await cliente.query(
    "SELECT (SELECT count(*) FROM seguimiento_verificacion)::int AS v, (SELECT count(*) FROM seguimiento_preacuerdo)::int AS p, (SELECT count(*) FROM persona)::int AS pe",
  );
  if (!forzar && (cuenta[0].v || cuenta[0].p || cuenta[0].pe)) {
    console.log(`Las listas ya tienen datos (${cuenta[0].v} verificaciones, ${cuenta[0].p} preacuerdos, ${cuenta[0].pe} personas). No se ha cambiado nada.`);
    console.log("Para añadir los datos de demostración de todas formas: npm run db:demo -- --forzar");
    process.exit(0);
  }

  const { rows: filasFestivos } = await cliente.query("SELECT to_char(fecha, 'YYYY-MM-DD') AS f FROM festivo");
  const festivos = new Set(filasFestivos.map((r) => r.f));
  const laborable = (iso) => {
    const d = aFecha(iso).getUTCDay();
    return d !== 0 && d !== 6 && !festivos.has(iso);
  };
  /** Laborables entre dos fechas, ambas incluidas */
  const contar = (desde, hasta) => {
    let n = 0;
    for (let d = desde; d <= hasta; d = sumar(d, 1)) if (laborable(d)) n++;
    return n;
  };
  /** El laborable número n contando desde `inicio` (incluido) */
  const enesimo = (inicio, n) => {
    let d = inicio;
    let c = laborable(d) ? 1 : 0;
    while (c < n) {
      d = sumar(d, 1);
      if (laborable(d)) c++;
    }
    return d;
  };
  /** Laborable más cercano en o antes de la fecha */
  const atras = (iso) => {
    let d = iso;
    while (!laborable(d)) d = sumar(d, -1);
    return d;
  };

  await cliente.query("BEGIN");

  // ── Personas (inventadas) ──
  const nombres = ["Ane Etxeberria", "Javier Molina", "Lucía Ortega", "Marta Ibáñez", "Sergio Prieto", "Irene Soler"];
  const personas = [];
  for (const n of nombres) {
    const { rows } = await cliente.query("INSERT INTO persona (nombre) VALUES ($1) RETURNING id", [n]);
    personas.push(rows[0].id);
  }
  const [ane, javier, lucia, marta, sergio, irene] = personas;

  // ── Seguimiento Verificación ──
  // ini = días naturales desde hoy hasta la fecha de inicio (negativo: en el pasado)
  const verificaciones = [
    { t: "Sustitución de enfriadora en planta de envasado", c: "Enerlyeco", f: "IND030", p: "En verificación", ini: -18, dias: 20, ven: 12, eq: "PAIS VASCO", pr: "prioridad 1", v: [ane], r: javier },
    { t: "Recuperación de calor en compresores", c: "Dyneff", f: "IND010", p: "En verificación", ini: -25, dias: 20, ven: 2, eq: "MADRID", pr: "Prioridad 0", v: [lucia], r: marta },
    { t: "Variadores de frecuencia en bombeo", c: "Greenflex", f: "IND050", p: "Planificación técnica", ini: -3, dias: 15, ven: 30, eq: "ALICANTE", pr: "prioridad 2", v: [sergio] },
    { t: "Aislamiento de tuberías de vapor", c: "NATURGY Industrial", f: "IND020", p: "Parado", ini: -30, dias: 25, ven: 20, pausa: -6, pausados: 3, eq: "MADRID", pr: "prioridad 1", v: [marta, irene], r: ane },
    { t: "Caldera de condensación en nave logística", c: "Effic", f: "RES060", p: "Pend. Subsanar (-3 días)", ini: -12, dias: 12, ven: 4, eq: "PAIS VASCO", pr: "prioridad 2", v: [javier] },
    { t: "Iluminación LED en almacén frigorífico", c: "Stratenergy", f: "TER110", p: "Pend. Subsanar (+3 días)", ini: -20, dias: 10, ven: -2, eq: "ALICANTE", pr: "prioridad 1", v: [irene], r: lucia },
    { t: "Bomba de calor para agua caliente sanitaria", c: "SINCEO2", f: "RES080", p: "Pendnt. Inicio", ini: 4, dias: 15, ven: 40, eq: "MADRID", pr: "prioridad 03", v: [ane] },
    { t: "Sistema de gestión energética en hotel", c: "Leyton", f: "TER170", p: "Pendnt. Inicio", ini: 10, dias: 30, ven: 60, eq: "ALICANTE", pr: "prioridad 2", v: [sergio, lucia] },
    { t: "Renovación de motores eléctricos IE4", c: "CAEX", f: "IND040", p: "En verificación", ini: -40, dias: 25, ven: -5, eq: "PAIS VASCO", pr: "Prioridad 0", v: [javier, marta], r: irene },
    { t: "Economizador en caldera de proceso", c: "ALFACAE", f: "IND070", p: "Finalizado", ini: -55, dias: 20, ven: -15, fin: -18, eq: "MADRID", pr: "prioridad 2", v: [lucia], r: ane, res: "FAVORABLE", dict: 2026117 },
    { t: "Cerramientos y ventanas en edificio de oficinas", c: "SOCOTEC", f: "TER030", p: "Dictamen Enviado", ini: -48, dias: 15, ven: -10, fin: -12, eq: "ALICANTE", pr: "prioridad 03", v: [sergio], r: marta, res: "FAVORABLE", dict: 2026121 },
    { t: "Cogeneración en industria cerámica", c: "MANCAE", f: "IND090", p: "Desestimado", ini: -35, dias: 30, ven: 5, eq: "ALICANTE", pr: "prioridad 2", v: [irene] },
    { t: "Climatización con free-cooling en centro de datos", c: "I2SER", f: "TER090", p: "En verificación", ini: -9, dias: 18, ven: 25, eq: "MADRID", pr: "prioridad 1", v: [ane, sergio] },
    { t: "Sustitución de quemadores en horno", c: "BALANTIA", f: "IND060", p: "Finalizado", ini: -70, dias: 25, ven: -30, fin: -33, eq: "PAIS VASCO", pr: "prioridad 2", v: [marta], r: javier, res: "Fav. inex. NO imp.", dict: 2026098 },
    { t: "Paneles solares térmicos en residencia", c: "Vivendio", f: "RES020", p: "No se puede emitir dictamen", ini: -28, dias: 10, ven: -8, eq: "MADRID", pr: "prioridad 03", v: [lucia], res: "No dictamen" },
    { t: "Mejora de rendimiento en red de aire comprimido", c: "EDISON", f: "IND015", p: "En verificación", ini: -6, dias: 10, ven: 9, eq: "ALICANTE", pr: "prioridad 2", v: [javier] },
  ];

  let n = 140;
  for (const x of verificaciones) {
    const inicio = atras(sumar(hoy, x.ini));
    const entrada = sumar(inicio, -7);
    const vencimiento = sumar(hoy, x.ven);
    const fechaPausa = x.pausa !== undefined ? atras(sumar(hoy, x.pausa)) : null;
    const pausados = x.pausados ?? 0;
    const finalizado = x.fin !== undefined ? atras(sumar(hoy, x.fin)) : null;
    const finPrevista = enesimo(inicio, x.dias + pausados);
    const horas = x.dias * 6;
    const consumidos = Math.max(0, contar(inicio, finalizado ?? hoy) - pausados);
    const creado = new Date(Date.now() - (Math.max(1, -x.ini + 7) * 86_400_000));
    const modificado = new Date(Date.now() - Math.max(0, Math.min(-x.ini, 9)) * 3_600_000 * 5);
    const { rows } = await cliente.query(
      `INSERT INTO seguimiento_verificacion
        (title, clientes, numero_expediente, fecha_entrada, fecha_vencimiento, horas_previstas, progreso, horas_realizadas, numero_dictamen,
         revisor_tecnico_id, revision_tecnica, fecha_envio, resultado, equipo, importe, numero_factura, prioridad, fecha_inicio, tipo_ficha,
         fecha_finalizado_verificacion, dias_trabajo, fecha_fin_prevista, dias_pausados, fecha_pausa, creado, modificado)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26) RETURNING id`,
      [
        x.t, x.c, `EXP-2026-${String(n++).padStart(4, "0")}`, entrada, vencimiento, horas, x.p, Math.round(consumidos * 5.5), x.dict ?? null,
        x.r ?? null, !!x.r, finalizado, x.res ?? null, x.eq, `${(x.dias * 410).toLocaleString("es-ES")} €`, finalizado ? `F-26/${String(n).padStart(4, "0")}` : null,
        x.pr, inicio, x.f, finalizado, x.dias, finPrevista, pausados, fechaPausa, creado, modificado,
      ],
    );
    for (const p of x.v) await cliente.query(`INSERT INTO "_VerificacionVerificadores" ("A","B") VALUES ($1,$2)`, [p, rows[0].id]);
  }

  // ── Seguimiento preacuerdo ──
  const preacuerdos = [
    { t: "Oferta para auditoría de planta de cogeneración", c: "Dyneff", p: "En curso", pr: "Prioridad 1", ent: -6, ven: 5, a: [ane], crm: "oferta CRM pendiente", ac: "acuerdo pendiente" },
    { t: "Paquete de fichas industriales 2027", c: "enerlyeco", p: "No iniciado", pr: "prioridad 2", ent: -1, ven: 14, a: [], crm: null, ac: null },
    { t: "Incidencia en documentación de expediente anterior", c: "greenflex", p: "Pend. Subsanar", pr: "INCIDENCIAS RELEVANTES", ent: -9, ven: 1, a: [lucia, javier], crm: "oferta CRM enviado", ac: "acuerdo enviado" },
    { t: "Renovación de acuerdo marco anual", c: "NATURGY industrial", p: "Finalizado", pr: "cerrado", ent: -40, ven: -10, firmada: -12, a: [marta], crm: "Oferta CRM firmada", ac: "acuerdo firmado", conf: "CONFIRMADO" },
    { t: "Ampliación a centros de Levante", c: "SOCOTEC", p: "En curso", pr: "prioridad 2", ent: -15, ven: 10, a: [sergio], crm: "oferta CRM enviado", ac: "acuerdo enviado" },
    { t: "Revisión de tarifas por volumen", c: "LEYTON", p: "PARADO", pr: "prioridad 3", ent: -20, ven: 20, a: [irene], crm: "oferta CRM pendiente", ac: "acuerdo pendiente" },
    { t: "Propuesta para programa de eficiencia en retail", c: "NATURGY Retaill", p: "No iniciado", pr: "prioridad 2", ent: 0, ven: 21, a: [ane, irene], crm: null, ac: null },
    { t: "Verificación urgente de lote de fichas TER", c: "CAEX", p: "En curso", pr: "prioridad 0", ent: -4, ven: 0, a: [javier], crm: "oferta CRM enviado", ac: "acuerdo enviado" },
    { t: "Consulta sobre ficha de climatización", c: "AYLUZ", p: "No continua", pr: "cerrado", ent: -30, ven: -12, a: [lucia], crm: null, ac: null },
    { t: "Acuerdo para verificaciones en el País Vasco", c: "ALFACAE", p: "Finalizado", pr: "Fase progreso", ent: -25, ven: -3, firmada: -4, a: [marta, sergio], crm: "Oferta CRM firmada", ac: "acuerdo firmado", conf: "PENDIENTE" },
    { t: "Presupuesto de formación a técnicos del cliente", c: "I2SER", p: "En curso", pr: "Prioridad 1", ent: -3, ven: 3, a: [sergio], crm: "oferta CRM pendiente", ac: "acuerdo pendiente" },
    { t: "Integración con su gestor documental", c: "EDISON", p: "No iniciado", pr: "prioridad 3", ent: -2, ven: 35, a: [], crm: null, ac: null },
  ];
  for (const [i, x] of preacuerdos.entries()) {
    const entrada = sumar(hoy, x.ent);
    const firmada = x.firmada !== undefined ? sumar(hoy, x.firmada) : null;
    const creado = new Date(Date.now() - Math.max(0.2, -x.ent) * 86_400_000);
    const modificado = new Date(Date.now() - (i % 4) * 7_200_000 - 600_000);
    const { rows } = await cliente.query(
      `INSERT INTO seguimiento_preacuerdo
        (title, descripcion, progreso, fecha_entrada, fecha_vencimiento, notas, acuerdo_texto, acuerdo_opcion, cliente, prioridad,
         presupuesto_crm_expediente, fecha_envio_pre, fecha_oferta_firmada, confirmacion_paso_verificacion, fecha_inicio, creado, modificado)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id`,
      [
        x.t, `Petición recibida de ${x.c}. Revisar alcance, plazos y documentación necesaria antes de preparar la oferta.`, x.p, entrada, sumar(hoy, x.ven),
        x.crm ? "Seguimiento semanal con el cliente." : null, x.ac === "acuerdo firmado" ? "Firmado por ambas partes" : null, x.ac, x.c, x.pr,
        x.crm, x.crm ? sumar(entrada, 3) : null, firmada, x.conf ?? null, x.p === "No iniciado" ? null : sumar(entrada, 1), creado, modificado,
      ],
    );
    for (const p of x.a) await cliente.query(`INSERT INTO "_PreacuerdoAsignadoA" ("A","B") VALUES ($1,$2)`, [p, rows[0].id]);
  }

  // ── Algunos comentarios ──
  const { rows: ultimas } = await cliente.query("SELECT id FROM seguimiento_verificacion ORDER BY id DESC LIMIT 16");
  const ids = ultimas.map((r) => r.id).reverse();
  const comentarios = [
    [ids[0], "Javier Molina", "Visita a planta programada para el jueves."],
    [ids[1], "Lucía Ortega", "Falta el certificado del fabricante; lo he pedido al cliente."],
    [ids[3], "Marta Ibáñez", "Parado a la espera de las facturas de la instalación."],
    [ids[8], "Ane Etxeberria", "Vamos por encima de los días previstos: hay que hablar con el cliente."],
  ];
  for (const [id, autor, texto] of comentarios) await cliente.query("INSERT INTO comentario (texto, autor, verificacion_id) VALUES ($1,$2,$3)", [texto, autor, id]);

  await cliente.query("COMMIT");
  console.log(`Listo: ${personas.length} personas, ${verificaciones.length} verificaciones, ${preacuerdos.length} preacuerdos y ${comentarios.length} comentarios.`);
} catch (e) {
  await cliente.query("ROLLBACK").catch(() => {});
  console.error("No se han cargado los datos:", e.message);
  process.exitCode = 1;
} finally {
  await cliente.end();
}
