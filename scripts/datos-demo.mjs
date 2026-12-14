// Datos de demostración del módulo «Verificación de Ahorro Energético».
// Uso: npm run db:demo             (solo si no hay preacuerdos ni expedientes)
//      npm run db:demo -- --forzar (los añade aunque ya haya datos)
//
// Crea (o completa) usuarios de prueba con contraseña, dos usuarios de portal de cliente,
// preacuerdos con códigos PRE_…, expedientes vinculados, historial y comentarios.
// Los clientes son los del catálogo real; personas y expedientes son inventados.
// No toca los usuarios que ya tienen correo (p. ej. el administrador creado al instalar).
import "dotenv/config";
import { randomBytes, scryptSync } from "node:crypto";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL (copia .env.example a .env).");
  process.exit(1);
}
const forzar = process.argv.includes("--forzar");
const zona = process.env.APP_TIMEZONE || "Europe/Madrid";
const CONTRASENA = process.env.DEMO_CONTRASENA || "Margube2026demo";

// ── Fechas (AAAA-MM-DD, aritmética en UTC) ──
const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const aFecha = (iso) => new Date(`${iso}T00:00:00Z`);
const sumar = (iso, n) => {
  const d = aFecha(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Mismo formato que src/lib/auth/contrasena.ts */
function cifrar(texto) {
  const sal = randomBytes(16);
  const hash = scryptSync(texto.normalize("NFKC"), sal, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$16384$8$1$${sal.toString("base64")}$${hash.toString("base64")}`;
}

const db = new pg.Client({ connectionString: url.replace(/\?schema=\w+$/, "") });
await db.connect();

try {
  const { rows: cuenta } = await db.query("SELECT (SELECT count(*) FROM preacuerdo)::int AS p, (SELECT count(*) FROM expediente)::int AS e");
  if (!forzar && (cuenta[0].p || cuenta[0].e)) {
    console.log(`Ya hay datos (${cuenta[0].p} preacuerdos, ${cuenta[0].e} expedientes). No se ha cambiado nada.`);
    console.log("Para añadir los datos de demostración de todas formas: npm run db:demo -- --forzar");
    process.exit(0);
  }

  const { rows: filasFestivos } = await db.query("SELECT to_char(fecha, 'YYYY-MM-DD') AS f FROM festivo");
  const festivos = new Set(filasFestivos.map((r) => r.f));
  const laborable = (iso) => {
    const d = aFecha(iso).getUTCDay();
    return d !== 0 && d !== 6 && !festivos.has(iso);
  };
  /** El laborable número n contando desde `inicio` (incluido), como src/lib/plazos.ts */
  const enesimo = (inicio, n) => {
    let d = inicio;
    while (!laborable(d)) d = sumar(d, 1);
    let c = 1;
    while (c < n) {
      d = sumar(d, 1);
      if (laborable(d)) c++;
    }
    return d;
  };
  /** Retrocede n laborables desde hoy */
  const haceLaborables = (n) => {
    let d = hoy;
    let c = 0;
    while (c < n) {
      d = sumar(d, -1);
      if (laborable(d)) c++;
    }
    return d;
  };

  await db.query("BEGIN");

  // ── Usuarios ──
  const hash = cifrar(CONTRASENA);
  const EMPLEADOS = [
    { nombre: "Ane Etxeberria", email: "ane.etxeberria@demo.margube.com", rol: "verificador" },
    { nombre: "Javier Molina", email: "javier.molina@demo.margube.com", rol: "verificador" },
    { nombre: "Lucía Ortega", email: "lucia.ortega@demo.margube.com", rol: "revisor" },
    { nombre: "Marta Ibáñez", email: "marta.ibanez@demo.margube.com", rol: "coordinacion" },
    { nombre: "Sergio Prieto", email: "sergio.prieto@demo.margube.com", rol: "verificador" },
    { nombre: "Irene Soler", email: "irene.soler@demo.margube.com", rol: "revisor" },
  ];
  const ids = {};
  for (const e of EMPLEADOS) {
    const { rows } = await db.query("SELECT id, email FROM usuario WHERE nombre = $1 OR email = $2 ORDER BY id LIMIT 1", [e.nombre, e.email]);
    if (rows[0]) {
      // Se completa el usuario existente sin pisar un correo real
      if (!rows[0].email) await db.query("UPDATE usuario SET email = $1, rol = $2, hash_contrasena = $3, activo = true WHERE id = $4", [e.email, e.rol, hash, rows[0].id]);
      ids[e.nombre] = rows[0].id;
    } else {
      const r = await db.query("INSERT INTO usuario (nombre, email, rol, hash_contrasena) VALUES ($1, $2, $3, $4) RETURNING id", [e.nombre, e.email, e.rol, hash]);
      ids[e.nombre] = r.rows[0].id;
    }
  }

  const { rows: clientes } = await db.query("SELECT id, nombre FROM cliente");
  const cli = (nombre) => {
    const c = clientes.find((x) => x.nombre === nombre);
    if (!c) throw new Error(`Falta el cliente «${nombre}» en el catálogo (ejecuta antes las migraciones).`);
    return c.id;
  };
  for (const [nombre, email, empresa] of [
    ["Laura Gómez (Naturgy)", "portal.naturgy@demo.margube.com", "NATURGY Retail"],
    ["Pablo Ruiz (Greenflex)", "portal.greenflex@demo.margube.com", "Greenflex"],
  ]) {
    await db.query(
      `INSERT INTO usuario (nombre, email, rol, hash_contrasena, cliente_id) VALUES ($1, $2, 'cliente', $3, $4)
       ON CONFLICT (email) DO NOTHING`,
      [nombre, email, hash, cli(empresa)],
    );
  }

  const ANE = ids["Ane Etxeberria"], JAVIER = ids["Javier Molina"], LUCIA = ids["Lucía Ortega"], MARTA = ids["Marta Ibáñez"], SERGIO = ids["Sergio Prieto"], IRENE = ids["Irene Soler"];

  // ── Preacuerdos ──
  const fechaCodigo = (iso) => iso.replaceAll("-", "");
  const PREACUERDOS = [
    // [días atrás, ficha, ref, cliente, estado, prioridad, oferta, confirmación, asignados, etiquetas, descripción, días desde estado]
    [40, "RES020", "A113", "NATURGY Retail", "finalizado", 1, "firmada", "confirmado", [MARTA], ["Cerrado"], "Sustitución de calderas en bloque de viviendas", 20, true],
    [35, "TER040", "B221", "Greenflex", "finalizado", 0, "firmada", "confirmado", [MARTA, ANE], ["Fase progreso"], "Recuperación de calor en proceso industrial", 25, true],
    [30, "IND010", "C017", "Enerlyeco", "finalizado", 2, "firmada", "confirmado", [MARTA], [], "Variadores de frecuencia en bombeo", 18, true],
    [28, "TRA030", "D402", "Dyneff", "finalizado", 1, "firmada", "confirmado", [JAVIER], [], "Renovación de flota con vehículos eficientes", 15, true],
    [26, "RES060", "E115", "NATURGY Retail", "finalizado", 2, "firmada", "confirmado", [MARTA], [], "Aislamiento de fachada (SATE)", 12, true],
    [22, "TER110", "F330", "Effic", "finalizado", 3, "firmada", "confirmado", [MARTA], [], "Bomba de calor en hotel", 10, true],
    [20, "RES020", "G118", "Greenflex", "finalizado", 1, "firmada", "confirmado", [ANE], [], "Calderas de condensación en comunidad", 8, true],
    [18, "IND050", "H021", "Stratenergy", "finalizado", 0, "firmada", "confirmado", [MARTA], ["Incidencias relevantes"], "Optimización de aire comprimido", 6, true],
    [12, "TER070", "J440", "Nexus", "en_curso", 1, "firmada", "pendiente", [MARTA, SERGIO], ["Fase progreso"], "Iluminación LED en nave logística", 5, false],
    [10, "RES080", "K905", "Delcae", "pend_subsanar", 2, "enviada", "pendiente", [JAVIER], ["Incidencias relevantes"], "Falta documentación de la factura de la instalación", 6, false],
    [8, "IND010", "L112", "Leyton", "en_curso", 1, "enviada", "pendiente", [MARTA], [], "Motores IE4 en línea de envasado", 4, false],
    [6, "TER040", "M073", "Dosfer", "no_iniciado", 3, "pendiente", "pendiente", [], [], "Free-cooling en centro de datos", 6, false],
    [5, "RES020", "N808", "NATURGY Retail", "parado", 2, "enviada", "pendiente", [ANE], [], "A la espera de respuesta del cliente", 3, false],
    [4, "TRA030", "P219", "Vivendio", "no_continua", null, "rechazada", "pendiente", [MARTA], ["Cerrado"], "El cliente no continúa", 2, false],
    [2, "IND050", "Q031", "Greenflex", "en_curso", 0, "firmada", "pendiente", [MARTA], [], "Pendiente de confirmar paso a verificación", 1, false],
  ];
  const preIds = [];
  for (const [atras, ficha, ref, cliente, estado, prioridad, oferta, confirmacion, asignados, etiquetas, descripcion, desde] of PREACUERDOS) {
    const entrada = sumar(hoy, -atras);
    const codigo = `PRE_${fechaCodigo(entrada)}_${ficha}_${ref}_(${cliente.split(" ")[0].toUpperCase()})`;
    const firmada = oferta === "firmada" ? sumar(entrada, 3) : null;
    const { rows } = await db.query(
      `INSERT INTO preacuerdo (codigo, cliente_id, descripcion, estado, estado_desde, prioridad, etiquetas, fecha_entrada, fecha_inicio, fecha_vencimiento,
         fecha_envio_pre, oferta_crm, fecha_oferta_firmada, acuerdo_estado, confirmacion_verificacion, modificado)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15, now()) RETURNING id`,
      [
        codigo, cli(cliente), descripcion, estado, haceLaborables(desde), prioridad, etiquetas, entrada, sumar(entrada, 1),
        estado === "finalizado" || estado === "no_continua" ? null : sumar(hoy, [2, 5, 9, 0, 14][atras % 5]),
        sumar(entrada, 2), oferta, firmada, oferta === "firmada" ? "firmado" : "pendiente", confirmacion,
      ],
    );
    const id = rows[0].id;
    preIds.push({ id, codigo, cliente, confirmado: confirmacion === "confirmado", entrada, ficha });
    for (const u of asignados) await db.query(`INSERT INTO "_PreacuerdoAsignados" ("A","B") VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, u]);
    await db.query(
      "INSERT INTO historial_estado (entidad, entidad_id, estado_anterior, estado_nuevo, usuario_id, usuario_nombre, fecha) VALUES ('preacuerdo',$1,NULL,'no_iniciado',$2,'Marta Ibáñez',$3)",
      [id, MARTA, `${entrada}T09:00:00Z`],
    );
    if (estado !== "no_iniciado")
      await db.query(
        "INSERT INTO historial_estado (entidad, entidad_id, estado_anterior, estado_nuevo, usuario_id, usuario_nombre, fecha) VALUES ('preacuerdo',$1,'no_iniciado',$2,$3,'Marta Ibáñez',$4)",
        [id, estado, MARTA, `${haceLaborables(desde)}T10:30:00Z`],
      );
  }

  // ── Expedientes (de los preacuerdos confirmados) ──
  // [estado, equipo, verificadores, revisor, días de trabajo, días desde inicio, dictamen?, factura?, importe]
  const EXPEDIENTES = [
    ["en_verificacion", "pais_vasco", [ANE], LUCIA, 20, 12, false, null, 1850],
    ["planificacion_tecnica", "madrid", [JAVIER, SERGIO], IRENE, 15, 3, false, null, 2400],
    ["pend_subsanar", "alicante", [SERGIO], LUCIA, 18, 14, false, null, 1200],
    ["dictamen_enviado", "madrid", [JAVIER], IRENE, 10, 16, true, null, 2100],
    ["dictamen_enviado", "pais_vasco", [ANE], LUCIA, 12, 20, true, "F-2026-0412", 1650],
    ["parado", "alicante", [SERGIO], IRENE, 15, 9, false, null, 900],
    ["pend_inicio", "madrid", [], null, 20, null, false, null, 3000],
    ["en_verificacion", "pais_vasco", [ANE, JAVIER], LUCIA, 8, 7, false, null, 1400],
  ];
  const confirmados = preIds.filter((p) => p.confirmado);
  for (let i = 0; i < confirmados.length && i < EXPEDIENTES.length; i++) {
    const pre = confirmados[i];
    const [estado, equipo, verificadores, revisor, dias, haceInicio, dictamen, factura, importe] = EXPEDIENTES[i];
    const numero = pre.codigo.replace(/^PRE_/, "");
    const inicio = haceInicio === null ? null : haceLaborables(haceInicio);
    const pausados = estado === "parado" ? 0 : i === 0 ? 2 : 0;
    const fechaPausa = estado === "parado" ? haceLaborables(3) : null;
    const vencimiento = inicio ? enesimo(inicio, dias + pausados) : null;
    const desde = estado === "pend_subsanar" ? haceLaborables(5) : estado === "parado" ? fechaPausa : haceLaborables(2);
    const envio = dictamen ? haceLaborables(2) : null;
    const { rows } = await db.query(
      `INSERT INTO expediente (numero_expediente, preacuerdo_id, cliente_id, equipo, tipo_ficha, revisor_tecnico_id, revision_tecnica, estado, estado_desde, prioridad,
         fecha_entrada, fecha_inicio, fecha_vencimiento, horas_previstas, horas_realizadas, n_dictamen, fecha_envio_dictamen, resultado, fecha_finalizado,
         importe, descuento_pct, n_factura, dias_trabajo, dias_pausados, fecha_pausa, notas_verificador, modificado)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26, now()) RETURNING id`,
      [
        numero, pre.id, cli(pre.cliente), equipo, pre.ficha, revisor, dictamen, estado, desde, i % 4,
        sumar(pre.entrada, 5), inicio, vencimiento, dias * 6, inicio ? Math.round(haceInicio * 4.5) : 0,
        dictamen ? 2026100 + i : null, envio, dictamen ? (i % 2 ? "favorable" : "fav_inexistente_no_imp") : null, null,
        importe, i % 3 === 0 ? 10 : null, factura, dias, pausados, fechaPausa,
        i === 2 ? "Pedida al cliente la factura de la instalación y fotos de la placa." : null,
      ],
    );
    const id = rows[0].id;
    for (const u of verificadores) await db.query(`INSERT INTO "_ExpedienteVerificadores" ("A","B") VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, u]);
    const pasos = { pend_inicio: [], planificacion_tecnica: ["planificacion_tecnica"], en_verificacion: ["planificacion_tecnica", "en_verificacion"], pend_subsanar: ["planificacion_tecnica", "en_verificacion", "pend_subsanar"], parado: ["planificacion_tecnica", "en_verificacion", "parado"], dictamen_enviado: ["planificacion_tecnica", "en_verificacion", "dictamen_enviado"] }[estado];
    await db.query(
      "INSERT INTO historial_estado (entidad, entidad_id, estado_anterior, estado_nuevo, usuario_nombre, fecha) VALUES ('expediente',$1,NULL,'pend_inicio','Automatización',$2)",
      [id, `${sumar(pre.entrada, 5)}T08:00:00Z`],
    );
    let anterior = "pend_inicio";
    for (let k = 0; k < pasos.length; k++) {
      await db.query(
        "INSERT INTO historial_estado (entidad, entidad_id, estado_anterior, estado_nuevo, usuario_id, usuario_nombre, fecha) VALUES ('expediente',$1,$2,$3,$4,$5,$6)",
        [id, anterior, pasos[k], MARTA, "Marta Ibáñez", `${k === pasos.length - 1 ? desde : sumar(inicio ?? hoy, k)}T11:00:00Z`],
      );
      anterior = pasos[k];
    }
    if (i < 3)
      await db.query("INSERT INTO comentario (texto, autor, autor_id, expediente_id, creado) VALUES ($1,$2,$3,$4,$5)", [
        ["Visita técnica realizada; pendiente de revisar las mediciones.", "Planificada la visita para la semana que viene.", "El cliente envía la documentación el lunes."][i],
        i === 1 ? "Javier Molina" : i === 2 ? "Sergio Prieto" : "Ane Etxeberria",
        i === 1 ? JAVIER : i === 2 ? SERGIO : ANE,
        id,
        `${haceLaborables(1)}T12:00:00Z`,
      ]);
  }

  await db.query("COMMIT");
  console.log(`Datos de demostración creados: ${PREACUERDOS.length} preacuerdos, ${Math.min(confirmados.length, EXPEDIENTES.length)} expedientes.`);
  console.log(`Usuarios de prueba (contraseña «${CONTRASENA}»):`);
  for (const e of EMPLEADOS) console.log(`  ${e.rol.padEnd(13)} ${e.email}`);
  console.log("  cliente       portal.naturgy@demo.margube.com   (portal: /portal/acceso)");
  console.log("  cliente       portal.greenflex@demo.margube.com");
} catch (e) {
  await db.query("ROLLBACK").catch(() => {});
  console.error(e);
  process.exitCode = 1;
} finally {
  await db.end();
}
