// Importa a la aplicación una lista exportada desde SharePoint (Excel o CSV).
//
// Uso:
//   npm run importar -- --lista expedientes  ruta/Seguimiento.xlsx
//   npm run importar -- --lista preacuerdos  ruta/Preacuerdos.csv --simular
//
// Opciones:
//   --lista expedientes|preacuerdos  Lista de destino (obligatoria)
//   --simular          Lo hace todo dentro de una transacción y la deshace al final: solo informa
//   --crear-clientes   Da de alta los clientes que no estén en el catálogo (si no, el campo queda vacío)
//   --crear-usuarios   Da de alta a las personas que no existan (sin correo ni contraseña: no pueden entrar
//                      hasta que administración les ponga correo en Usuarios)
//   --solo-nuevos      No modifica los elementos que ya existen (mismo código / nº de expediente)
//   --hoja NOMBRE      Hoja del Excel (por defecto, la primera)
//
// Las columnas se reconocen por su nombre, tanto los de esta aplicación («Nº de expediente», «Estado»)
// como los internos o antiguos de SharePoint («Title», «Progreso», «Verificador@», «FechaFinPrevista»…).
// Las columnas que no se reconocen se ignoran y se listan en el informe.
// Un elemento existente se actualiza solo con las columnas presentes en el archivo.
import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import pg from "pg";

// ── Argumentos ──
const args = process.argv.slice(2);
const opcion = (n) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
const bandera = (n) => args.includes(n);
const lista = opcion("--lista");
const hoja = opcion("--hoja");
const conValor = new Set(["--lista", "--hoja"]);
const archivo = args.find((a, i) => !a.startsWith("--") && !conValor.has(args[i - 1]));
const SIMULAR = bandera("--simular");
const CREAR_CLIENTES = bandera("--crear-clientes");
const CREAR_USUARIOS = bandera("--crear-usuarios");
const SOLO_NUEVOS = bandera("--solo-nuevos");

if (!["expedientes", "preacuerdos"].includes(lista) || !archivo) {
  console.error("Uso: npm run importar -- --lista expedientes|preacuerdos <archivo.xlsx|.csv> [--simular] [--crear-clientes] [--crear-usuarios] [--solo-nuevos] [--hoja NOMBRE]");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Falta DATABASE_URL (copia .env.example a .env).");
  process.exit(1);
}

// ── Utilidades de texto ──
const norm = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
const vacio = (v) => v === null || v === undefined || (typeof v === "string" && v.trim() === "");

// ── Columnas reconocidas: clave → nombres posibles en el archivo ──
const COLUMNAS = {
  preacuerdos: {
    codigo: ["Código", "Codigo", "Title", "Título", "Titulo", "Código preacuerdo"],
    cliente: ["Cliente", "Clientes"],
    descripcion: ["Descripción", "Descripcion"],
    estado: ["Estado", "Progreso"],
    prioridad: ["Prioridad"],
    etiquetas: ["Etiquetas"],
    fechaEntrada: ["Fecha de entrada", "Fecha entrada", "FechaEntrada"],
    fechaInicio: ["Fecha de inicio", "Fecha inicio", "FechaInicio"],
    fechaVencimiento: ["Fecha de vencimiento", "Fecha vencimiento", "FechaVencimiento"],
    fechaEnvioPre: ["Fecha de envío PRE", "Fecha envío PRE", "Fecha envio PRE", "FechaEnvioPRE"],
    asignados: ["Asignado a", "AsignadoA", "Asignados"],
    ofertaCrm: ["Oferta CRM", "OfertaCRM"],
    fechaOfertaFirmada: ["Fecha oferta firmada", "FechaOfertaFirmada"],
    acuerdoEstado: ["Acuerdo", "Acuerdo (estado)"],
    acuerdoRef: ["Ref. acuerdo", "Acuerdo (texto)", "Referencia acuerdo", "AcuerdoTexto"],
    confirmacionVerificacion: ["Confirmación paso a verificación", "Confirmacion paso a verificacion", "Confirmación verificación", "Paso a verificación"],
    notas: ["Notas", "Observaciones"],
  },
  expedientes: {
    numeroExpediente: ["Nº de expediente", "N de expediente", "Número de expediente", "Numero expediente", "Nº expediente", "Title", "Título", "Titulo"],
    cliente: ["Cliente", "Clientes"],
    equipo: ["Equipo"],
    tipoFicha: ["Tipo de ficha", "Tipo ficha", "Ficha"],
    estado: ["Estado", "Progreso"],
    prioridad: ["Prioridad"],
    verificadores: ["Verificadores", "Verificador@", "Verificador", "Verificadora"],
    revisorTecnico: ["Revisor/a técnico/a", "Revisor@ Técnic@", "Revisor técnico", "Revisor"],
    revisionTecnica: ["Revisión técnica", "Revision tecnica", "RevisionTecnica"],
    fechaEntrada: ["Fecha de entrada", "Fecha entrada"],
    fechaInicio: ["Fecha de inicio", "Fecha inicio"],
    diasTrabajo: ["Días de trabajo", "DiasTrabajo", "Dias trabajo"],
    fechaVencimiento: ["Fecha de vencimiento", "Fecha vencimiento", "FechaFinPrevista", "Fecha fin prevista"],
    horasPrevistas: ["Horas previstas", "HorasPrevistas"],
    horasRealizadas: ["Horas realizadas", "HorasRealizadas"],
    nDictamen: ["Nº dictamen", "N dictamen", "Número dictamen", "NDictamen"],
    fechaEnvioDictamen: ["Fecha envío dictamen", "Fecha envio dictamen", "FechaEnvioDictamen"],
    resultado: ["Resultado", "Resultado dictamen"],
    fechaFinalizado: ["Fecha finalizado", "Fecha FINALIZADO", "FechaFinalizado"],
    importe: ["Importe"],
    descuentoPct: ["Descuento", "Descuento %", "Descuento (%)"],
    nFactura: ["Nº de factura", "N factura", "Número de factura", "Factura"],
    noFacturable: ["No facturable", "NoFacturable"],
    notasVerificador: ["Notas del verificador", "Notas verificador", "Notas"],
    diasPausados: ["Días en pausa", "DiasPausados", "Dias pausados"],
    fechaPausa: ["En pausa desde", "FechaPausa", "Fecha pausa"],
  },
}[lista];

const SQL = {
  codigo: "codigo", numeroExpediente: "numero_expediente", descripcion: "descripcion", estado: "estado", prioridad: "prioridad",
  etiquetas: "etiquetas", fechaEntrada: "fecha_entrada", fechaInicio: "fecha_inicio", fechaVencimiento: "fecha_vencimiento",
  fechaEnvioPre: "fecha_envio_pre", ofertaCrm: "oferta_crm", fechaOfertaFirmada: "fecha_oferta_firmada", acuerdoEstado: "acuerdo_estado",
  acuerdoRef: "acuerdo_ref", confirmacionVerificacion: "confirmacion_verificacion", notas: "notas", equipo: "equipo", tipoFicha: "tipo_ficha",
  revisionTecnica: "revision_tecnica", diasTrabajo: "dias_trabajo", horasPrevistas: "horas_previstas", horasRealizadas: "horas_realizadas",
  nDictamen: "n_dictamen", fechaEnvioDictamen: "fecha_envio_dictamen", resultado: "resultado", fechaFinalizado: "fecha_finalizado",
  importe: "importe", descuentoPct: "descuento_pct", nFactura: "n_factura", noFacturable: "no_facturable",
  notasVerificador: "notas_verificador", diasPausados: "dias_pausados", fechaPausa: "fecha_pausa",
};

// ── Opciones: etiqueta (o variante antigua) → valor guardado ──
const opciones = (pares) => new Map(Object.entries(pares).flatMap(([valor, etiquetas]) => [valor, ...etiquetas].map((e) => [norm(e), valor])));
const OPCIONES = {
  estado:
    lista === "preacuerdos"
      ? opciones({
          no_iniciado: ["No iniciado", "Pendiente", "Pend. inicio"],
          en_curso: ["En curso", "En proceso"],
          pend_subsanar: ["Pend. subsanar", "Pendiente subsanar", "Pendiente de subsanar"],
          parado: ["Parado", "En pausa", "Pausado"],
          no_continua: ["No continúa", "No continua", "Descartado", "Cancelado"],
          finalizado: ["Finalizado", "Completado", "Cerrado"],
        })
      : opciones({
          pend_inicio: ["Pend. inicio", "Pendiente inicio", "No iniciado", "Pendiente"],
          planificacion_tecnica: ["Planificación técnica", "Planificacion"],
          en_verificacion: ["En verificación", "En curso", "En proceso"],
          pend_subsanar: ["Pend. subsanar", "Pendiente subsanar", "Pendiente de subsanar"],
          parado: ["Parado", "En pausa", "Pausado"],
          finalizado: ["Finalizado", "Completado"],
          dictamen_enviado: ["Dictamen enviado", "Enviado dictamen"],
          no_dictamen_posible: ["No se puede emitir dictamen", "No dictamen posible", "Sin dictamen posible"],
          desestimado: ["Desestimado", "No continúa", "Cancelado"],
        }),
  ofertaCrm: opciones({ pendiente: ["Pendiente"], enviada: ["Enviada"], firmada: ["Firmada"], rechazada: ["Rechazada"] }),
  acuerdoEstado: opciones({ pendiente: ["Pendiente"], enviado: ["Enviado"], firmado: ["Firmado"] }),
  confirmacionVerificacion: opciones({ pendiente: ["Pendiente", "No"], confirmado: ["Confirmado", "CONFIRMADO", "Sí", "Si"] }),
  equipo: opciones({ pais_vasco: ["País Vasco", "Euskadi", "PV"], alicante: ["Alicante"], madrid: ["Madrid"] }),
  resultado: opciones({
    favorable: ["Favorable"],
    desfavorable: ["Desfavorable"],
    fav_inexistente_no_imp: ["Fav. inexistente no imp.", "Favorable inexistente no imputable"],
    no_dictamen: ["No dictamen", "Sin dictamen"],
  }),
};
const ESTADO_POR_DEFECTO = lista === "preacuerdos" ? "no_iniciado" : "pend_inicio";

const TIPOS = {
  fecha: ["fechaEntrada", "fechaInicio", "fechaVencimiento", "fechaEnvioPre", "fechaOfertaFirmada", "fechaEnvioDictamen", "fechaFinalizado", "fechaPausa"],
  entero: ["diasTrabajo", "nDictamen", "diasPausados"],
  decimal: ["horasPrevistas", "horasRealizadas", "importe", "descuentoPct"],
  sino: ["revisionTecnica", "noFacturable"],
};
const tipoDe = (clave) => Object.entries(TIPOS).find(([, cs]) => cs.includes(clave))?.[0];

// ── Conversión de valores ──
function texto(v) {
  if (vacio(v)) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object" && v !== null) {
    if ("text" in v) return String(v.text).trim() || null; // hipervínculos de Excel
    if ("richText" in v) return v.richText.map((t) => t.text).join("").trim() || null;
    if ("result" in v) return texto(v.result); // fórmulas
  }
  return String(v).trim();
}
function fecha(v) {
  if (vacio(v)) return null;
  if (typeof v === "object" && v !== null && !(v instanceof Date) && "result" in v) return fecha(v.result);
  if (v instanceof Date) return isNaN(v) ? undefined : v.toISOString().slice(0, 10);
  if (typeof v === "number") return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10); // número de serie de Excel
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); // dd/mm/aaaa, formato español
  if (m) {
    const a = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return undefined;
}
function numero(v) {
  if (vacio(v)) return null;
  if (typeof v === "object" && v !== null && "result" in v) return numero(v.result);
  if (typeof v === "number") return v;
  let s = String(v).replace(/[€%\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); // 1.234,56
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}
function sino(v) {
  if (vacio(v)) return null;
  if (typeof v === "boolean") return v;
  const n = norm(v);
  if (["si", "yes", "true", "1", "x", "verdadero"].includes(n)) return true;
  if (["no", "false", "0", "falso"].includes(n)) return false;
  return undefined;
}
/** Lista de nombres en una celda de persona(s): «Ana;Luis», «Ana, Luis», «Ana#;Luis» o i:0#.f|membership|correo */
const nombres = (v) =>
  (texto(v) ?? "")
    .split(/[;\n]|,(?=\s*[A-ZÁÉÍÓÚÑ])/)
    .map((s) => s.replace(/^\d+;#/, "").replace(/^i:0#\.f\|membership\|/i, "").replace(/#$/, "").trim())
    .filter(Boolean);

// ── Leer el archivo ──
async function leerFilas(ruta) {
  const ext = path.extname(ruta).toLowerCase();
  if (ext === ".xlsx" || ext === ".xlsm") {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.readFile(ruta);
    const h = hoja ? libro.getWorksheet(hoja) : libro.worksheets[0];
    if (!h) throw new Error(`No existe la hoja «${hoja}». Hojas: ${libro.worksheets.map((w) => w.name).join(", ")}`);
    const cabecera = [];
    h.getRow(1).eachCell({ includeEmpty: true }, (c, i) => (cabecera[i] = texto(c.value) ?? ""));
    const filas = [];
    h.eachRow({ includeEmpty: false }, (fila, n) => {
      if (n === 1) return;
      const o = {};
      cabecera.forEach((nombre, i) => nombre && (o[nombre] = fila.getCell(i).value));
      filas.push({ n, valores: o });
    });
    return { cabecera: cabecera.filter(Boolean), filas };
  }
  if (ext === ".csv" || ext === ".txt") {
    const bruto = readFileSync(ruta, "utf8").replace(/^﻿/, "");
    const primera = bruto.split(/\r?\n/, 1)[0];
    const sep = (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ";" : primera.includes("\t") ? "\t" : ",";
    const registros = [];
    let campo = "", reg = [], comillas = false;
    for (let i = 0; i < bruto.length; i++) {
      const c = bruto[i];
      if (comillas) {
        if (c === '"' && bruto[i + 1] === '"') (campo += '"'), i++;
        else if (c === '"') comillas = false;
        else campo += c;
      } else if (c === '"') comillas = true;
      else if (c === sep) reg.push(campo), (campo = "");
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && bruto[i + 1] === "\n") i++;
        reg.push(campo), registros.push(reg), (reg = []), (campo = "");
      } else campo += c;
    }
    if (campo || reg.length) reg.push(campo), registros.push(reg);
    const [cabecera, ...resto] = registros;
    const filas = resto
      .map((r, i) => ({ n: i + 2, valores: Object.fromEntries(cabecera.map((c, j) => [c.trim(), r[j] ?? ""])) }))
      .filter((f) => Object.values(f.valores).some((v) => !vacio(v)));
    return { cabecera: cabecera.map((c) => c.trim()), filas };
  }
  throw new Error("Formato no admitido: use .xlsx o .csv");
}

const { cabecera, filas } = await leerFilas(archivo);

// Cabecera del archivo → clave del campo
const porNombre = new Map(Object.entries(COLUMNAS).flatMap(([clave, ns]) => ns.map((n) => [norm(n), clave])));
const mapa = new Map(); // nombre de columna en el archivo → clave
const ignoradas = [];
for (const c of cabecera) {
  const clave = porNombre.get(norm(c));
  if (clave && ![...mapa.values()].includes(clave)) mapa.set(c, clave);
  else ignoradas.push(c);
}
const claveId = lista === "preacuerdos" ? "codigo" : "numeroExpediente";
if (![...mapa.values()].includes(claveId)) {
  console.error(`No se encuentra la columna de ${lista === "preacuerdos" ? "código («Código» o «Title»)" : "número de expediente («Nº de expediente» o «Title»)"}.`);
  console.error(`Columnas del archivo: ${cabecera.join(" · ")}`);
  process.exit(1);
}

// ── Base de datos ──
const db = new pg.Client({ connectionString: process.env.DATABASE_URL.replace(/\?schema=\w+$/, "") });
await db.connect();

const informe = { creados: 0, actualizados: 0, sinCambios: 0, omitidos: 0, vinculados: 0, clientesNuevos: [], usuariosNuevos: [], avisos: [] };
const avisar = (n, msg) => informe.avisos.push(`Fila ${n}: ${msg}`);

try {
  await db.query("BEGIN");

  // Catálogos
  const clientes = new Map();
  for (const c of (await db.query("SELECT id, nombre, alias FROM cliente")).rows) {
    for (const n of [c.nombre, ...(c.alias ?? [])]) clientes.set(norm(n), c.id);
  }
  const usuarios = new Map();
  for (const u of (await db.query("SELECT id, nombre, email FROM usuario WHERE rol <> 'cliente'")).rows) {
    usuarios.set(norm(u.nombre), u.id);
    if (u.email) usuarios.set(norm(u.email), u.id), usuarios.set(norm(u.email.split("@")[0]), u.id);
  }
  const festivos = new Set((await db.query("SELECT to_char(fecha,'YYYY-MM-DD') AS f FROM festivo")).rows.map((r) => r.f));

  async function idCliente(nombre, n) {
    if (!nombre) return null;
    const id = clientes.get(norm(nombre));
    if (id) return id;
    if (!CREAR_CLIENTES) {
      avisar(n, `cliente «${nombre}» no está en el catálogo (queda vacío; use --crear-clientes para darlo de alta)`);
      return null;
    }
    const { rows } = await db.query("INSERT INTO cliente (nombre) VALUES ($1) ON CONFLICT (nombre) DO UPDATE SET nombre = EXCLUDED.nombre RETURNING id", [nombre]);
    clientes.set(norm(nombre), rows[0].id);
    informe.clientesNuevos.push(nombre);
    return rows[0].id;
  }
  async function idUsuario(nombre, rol, n) {
    const id = usuarios.get(norm(nombre));
    if (id) return id;
    if (!CREAR_USUARIOS) {
      avisar(n, `persona «${nombre}» no existe (se omite; use --crear-usuarios para darla de alta)`);
      return null;
    }
    const email = nombre.includes("@") ? nombre.toLowerCase() : null;
    const { rows } = await db.query("INSERT INTO usuario (nombre, email, rol) VALUES ($1, $2, $3) RETURNING id", [email ? email.split("@")[0] : nombre, email, rol]);
    usuarios.set(norm(nombre), rows[0].id);
    informe.usuariosNuevos.push(nombre);
    return rows[0].id;
  }

  const laborable = (iso) => {
    const d = new Date(`${iso}T00:00:00Z`).getUTCDay();
    return d !== 0 && d !== 6 && !festivos.has(iso);
  };
  const sumar = (iso, k) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + k);
    return d.toISOString().slice(0, 10);
  };
  /** Igual que enesimoLaborable de src/lib/plazos.ts */
  const enesimo = (inicio, k) => {
    let d = inicio;
    while (!laborable(d)) d = sumar(d, 1);
    for (let c = 1; c < k; ) {
      d = sumar(d, 1);
      if (laborable(d)) c++;
    }
    return d;
  };

  const tabla = lista === "preacuerdos" ? "preacuerdo" : "expediente";
  const entidad = tabla;
  const vistos = new Set();

  for (const { n, valores } of filas) {
    const datos = {};
    let cliente, personas, revisor;
    for (const [columna, clave] of mapa) {
      const bruto = valores[columna];
      if (clave === "cliente") cliente = texto(bruto);
      else if (clave === "asignados" || clave === "verificadores") personas = nombres(bruto);
      else if (clave === "revisorTecnico") revisor = nombres(bruto)[0] ?? null;
      else if (clave === "prioridad") {
        const t = texto(bruto);
        const m = t?.match(/(\d)/);
        datos.prioridad = t == null ? null : m ? Number(m[1]) : undefined;
        if (datos.prioridad === undefined) avisar(n, `prioridad «${t}» no reconocida`), delete datos.prioridad;
      } else if (clave === "etiquetas") datos.etiquetas = (texto(bruto) ?? "").split(/[;,]/).map((s) => s.replace(/^\d+;#/, "").trim()).filter(Boolean);
      else if (OPCIONES[clave]) {
        const t = texto(bruto);
        if (t == null) datos[clave] = null;
        else if (OPCIONES[clave].has(norm(t))) datos[clave] = OPCIONES[clave].get(norm(t));
        else avisar(n, `${columna}: valor «${t}» no reconocido (se deja como estaba)`);
      } else {
        const tipo = tipoDe(clave);
        const v = tipo === "fecha" ? fecha(bruto) : tipo === "entero" || tipo === "decimal" ? numero(bruto) : tipo === "sino" ? sino(bruto) : texto(bruto);
        if (v === undefined) avisar(n, `${columna}: «${texto(bruto)}» no es válido (se ignora)`);
        else datos[clave] = tipo === "entero" && v != null ? Math.round(v) : v;
      }
    }

    const id = (datos[claveId] ?? "").trim();
    if (!id) {
      informe.omitidos++;
      avisar(n, `sin ${claveId === "codigo" ? "código" : "número de expediente"}, se omite`);
      continue;
    }
    if (vistos.has(norm(id))) {
      informe.omitidos++;
      avisar(n, `«${id}» está repetido en el archivo, se omite`);
      continue;
    }
    vistos.add(norm(id));

    // Campos obligatorios con valor por defecto
    for (const k of ["estado", "ofertaCrm", "confirmacionVerificacion"]) if (k in datos && datos[k] === null) delete datos[k];
    if (lista === "expedientes") {
      for (const k of ["revisionTecnica", "noFacturable", "diasPausados"]) if (k in datos && datos[k] === null) delete datos[k];
      if (!datos.tipoFicha) {
        const m = id.toUpperCase().match(/(?:^|[_\s-])([A-Z]{3}\d{3})(?=$|[_\s-])/);
        if (m) datos.tipoFicha = m[1];
      }
    }

    if (cliente !== undefined) datos.clienteId = await idCliente(cliente, n);
    let idsPersonas = null;
    if (personas !== undefined) {
      idsPersonas = [];
      for (const p of personas) {
        const u = await idUsuario(p, "verificador", n);
        if (u && !idsPersonas.includes(u)) idsPersonas.push(u);
      }
    }
    if (revisor !== undefined) datos.revisorTecnicoId = revisor ? await idUsuario(revisor, "revisor", n) : null;

    const existente = (await db.query(`SELECT * FROM ${tabla} WHERE lower(${SQL[claveId]}) = lower($1)`, [id])).rows[0];
    if (existente && SOLO_NUEVOS) {
      informe.sinCambios++;
      continue;
    }

    // Vencimiento de expediente: si no viene en el archivo, se calcula como en la aplicación
    if (lista === "expedientes" && !datos.fechaVencimiento) {
      const inicio = datos.fechaInicio ?? (existente?.fecha_inicio ? existente.fecha_inicio.toISOString().slice(0, 10) : null);
      const dias = datos.diasTrabajo ?? existente?.dias_trabajo;
      const pausados = datos.diasPausados ?? existente?.dias_pausados ?? 0;
      if (inicio && dias > 0) datos.fechaVencimiento = enesimo(inicio, dias + pausados);
    }
    // Fecha de finalizado si el estado es de cierre y no viene
    if (lista === "expedientes" && datos.estado === "finalizado" && !datos.fechaFinalizado && !existente?.fecha_finalizado) {
      datos.fechaFinalizado = datos.fechaEnvioDictamen ?? new Date().toISOString().slice(0, 10);
    }

    const columnas = Object.keys(datos).map((k) => (k === "clienteId" ? "cliente_id" : k === "revisorTecnicoId" ? "revisor_tecnico_id" : SQL[k]));
    const valoresSql = Object.values(datos);
    let filaId;

    if (existente) {
      filaId = existente.id;
      const cambios = columnas.map((c, i) => [c, valoresSql[i]]).filter(([c]) => c !== SQL[claveId]);
      if (datos.estado && datos.estado !== existente.estado) cambios.push(["estado_desde", new Date()]);
      if (cambios.length) {
        await db.query(
          `UPDATE ${tabla} SET ${cambios.map(([c], i) => `${c} = $${i + 2}`).join(", ")}, modificado = now() WHERE id = $1`,
          [filaId, ...cambios.map(([, v]) => v)],
        );
      }
      if (datos.estado && datos.estado !== existente.estado) {
        await db.query(
          "INSERT INTO historial_estado (entidad, entidad_id, estado_anterior, estado_nuevo, usuario_nombre) VALUES ($1,$2,$3,$4,'Importación SharePoint')",
          [entidad, filaId, existente.estado, datos.estado],
        );
      }
      informe.actualizados++;
    } else {
      if (!datos.estado) (datos.estado = ESTADO_POR_DEFECTO), columnas.push("estado"), valoresSql.push(ESTADO_POR_DEFECTO);
      const { rows } = await db.query(
        `INSERT INTO ${tabla} (${columnas.join(", ")}, modificado) VALUES (${columnas.map((_, i) => `$${i + 1}`).join(", ")}, now()) RETURNING id`,
        valoresSql,
      );
      filaId = rows[0].id;
      await db.query(
        "INSERT INTO historial_estado (entidad, entidad_id, estado_anterior, estado_nuevo, usuario_nombre) VALUES ($1,$2,NULL,$3,'Importación SharePoint')",
        [entidad, filaId, datos.estado],
      );
      informe.creados++;
    }

    if (idsPersonas) {
      const rel = lista === "preacuerdos" ? "_PreacuerdoAsignados" : "_ExpedienteVerificadores";
      await db.query(`DELETE FROM "${rel}" WHERE "A" = $1`, [filaId]);
      for (const u of idsPersonas) await db.query(`INSERT INTO "${rel}" ("A","B") VALUES ($1,$2) ON CONFLICT DO NOTHING`, [filaId, u]);
    }

    // Enlace expediente ↔ preacuerdo (PRE_<número>)
    if (lista === "expedientes") {
      const r = await db.query(
        `UPDATE expediente e SET preacuerdo_id = p.id FROM preacuerdo p
          WHERE e.id = $1 AND e.preacuerdo_id IS NULL AND upper(p.codigo) = upper('PRE_' || e.numero_expediente)
            AND NOT EXISTS (SELECT 1 FROM expediente x WHERE x.preacuerdo_id = p.id)`,
        [filaId],
      );
      informe.vinculados += r.rowCount;
    } else {
      const r = await db.query(
        `UPDATE expediente e SET preacuerdo_id = p.id FROM preacuerdo p
          WHERE p.id = $1 AND e.preacuerdo_id IS NULL AND upper('PRE_' || e.numero_expediente) = upper(p.codigo)
            AND NOT EXISTS (SELECT 1 FROM expediente x WHERE x.preacuerdo_id = p.id)`,
        [filaId],
      );
      informe.vinculados += r.rowCount;
    }
  }

  await db.query(SIMULAR ? "ROLLBACK" : "COMMIT");
} catch (e) {
  await db.query("ROLLBACK").catch(() => {});
  console.error(`\nError: ${e.message}\nNo se ha guardado nada.`);
  process.exitCode = 1;
} finally {
  await db.end();
}

if (!process.exitCode) {
  const titulo = SIMULAR ? "SIMULACIÓN (no se ha guardado nada)" : "Importación terminada";
  console.log(`\n${titulo} · ${lista} · ${path.basename(archivo)} · ${filas.length} filas`);
  console.log(`  Creados: ${informe.creados}  Actualizados: ${informe.actualizados}  Sin cambios: ${informe.sinCambios}  Omitidos: ${informe.omitidos}  Vínculos preacuerdo↔expediente: ${informe.vinculados}`);
  console.log(`  Columnas reconocidas: ${[...mapa].map(([c, k]) => (norm(c) === norm(k) ? c : `${c} → ${k}`)).join(" · ")}`);
  if (ignoradas.length) console.log(`  Columnas ignoradas: ${ignoradas.join(" · ")}`);
  if (informe.clientesNuevos.length) console.log(`  Clientes dados de alta: ${informe.clientesNuevos.join(", ")}`);
  if (informe.usuariosNuevos.length) console.log(`  Personas dadas de alta (sin acceso hasta tener correo): ${informe.usuariosNuevos.join(", ")}`);
  if (informe.avisos.length) {
    console.log(`  Avisos (${informe.avisos.length}):`);
    for (const a of informe.avisos.slice(0, 200)) console.log(`   · ${a}`);
    if (informe.avisos.length > 200) console.log(`   … y ${informe.avisos.length - 200} más`);
  }
}
