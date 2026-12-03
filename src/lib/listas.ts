/**
 * Definición de las dos listas: campos (nombre visible, tipo, opciones, valores
 * por defecto) y vistas (columnas, agrupación y orden). La interfaz se genera a
 * partir de estas definiciones; las claves coinciden con los campos del modelo
 * Prisma correspondiente.
 */

export type TipoCampo =
  | "texto" // una línea (máx. 255)
  | "textoLargo" // varias líneas
  | "numero"
  | "fecha"
  | "sino"
  | "opcion"
  | "persona" // una persona
  | "personas"; // varias personas

export interface Campo {
  /** Nombre del campo en el modelo Prisma */
  clave: string;
  /** Nombre visible */
  etiqueta: string;
  tipo: TipoCampo;
  opciones?: readonly string[];
  obligatorio?: boolean;
  /** Valor por defecto al crear un elemento. "hoy" en campos de fecha = fecha actual. */
  porDefecto?: string | number | boolean;
  /** Formato condicional de la columna */
  formato?: "venceHoy";
}

export interface Vista {
  id: string;
  nombre: string;
  columnas: readonly string[];
  agruparPor?: string;
  ordenarPor?: string;
  porDefecto?: boolean;
}

export interface Lista {
  slug: ListaSlug;
  titulo: string;
  campos: readonly Campo[];
  vistas: readonly Vista[];
}

export type ListaSlug = "seguimiento-verificacion" | "seguimiento-preacuerdo";

// ─────────────────────────────────────────────────────────────
// LISTA 1 — "Seguimiento Verificación"
// ─────────────────────────────────────────────────────────────

const columnasVerificacionTodos = [
  "clientes",
  "equipo",
  "numeroFactura",
  "numeroExpediente",
  "title",
  "progreso",
  "importe",
  "fechaEnvio",
  "fechaVencimiento",
  "fechaInicio",
  "verificadores",
  "numeroDictamen",
  "prioridad",
  "revisorTecnico",
  "resultado",
  "tipoFicha",
  "fechaEntrada",
  "fechaFinalizadoVerificacion",
  "horasPrevistas",
  "horasRealizadas",
  "revisionTecnica",
  "diasTrabajo",
  "fechaFinPrevista",
  "diasPausados",
  "fechaPausa",
  "asignadoNotificado",
  "progresoNotificado",
  "clienteCompartidoId",
] as const;

const seguimientoVerificacion: Lista = {
  slug: "seguimiento-verificacion",
  titulo: "Seguimiento Verificación",
  campos: [
    { clave: "title", etiqueta: "Title", tipo: "texto", obligatorio: true },
    {
      clave: "clientes",
      etiqueta: "clientes",
      tipo: "opcion",
      opciones: [
        "Enerlyeco",
        "Dyneff",
        "Delcae",
        "Inmarepro (CAEconsultores)",
        "Stratenergy",
        "Greenflex",
        "Effic",
        "Dosfer",
        "Elio",
        "MCcuadrado",
        "Fenie",
        "Eprogram",
        "Global",
        "SYLTEC",
        "STX",
        "Vivendio",
        "ACT COMMODITIES",
        "Nexus",
        "Leyton",
        "CAEX",
        "I2SER",
        "SINCEO2",
        "CAES DIGITAL (TRADEA)",
        "NATURGY Retaill",
        "NATURGY Industrial",
        "EDISON",
        "CAEX (NATURGY)",
        "ALIOENERGIA",
        "DISA",
        "AXOIL-NIEVES ENERGIA",
        "AYLUZ",
        "MANCAE",
        "URIA INGENIERIA",
        "GRECERT",
        "SOCOTEC",
        "ALFACAE",
        "EFFIC",
        "AAACAE (antes Mancae)",
        "BALANTIA",
      ],
    },
    { clave: "numeroExpediente", etiqueta: "Numero de Expediente", tipo: "texto" },
    { clave: "verificadores", etiqueta: "Verificador@", tipo: "personas" },
    { clave: "fechaEntrada", etiqueta: "Fecha entrada", tipo: "fecha" },
    { clave: "fechaVencimiento", etiqueta: "Fecha vencimiento", tipo: "fecha", formato: "venceHoy" },
    { clave: "horasPrevistas", etiqueta: "Horas previstas", tipo: "numero" },
    {
      clave: "progreso",
      etiqueta: "Progreso",
      tipo: "opcion",
      opciones: [
        "Pendnt. Inicio",
        "Planificación técnica",
        "Pend. Subsanar (-3 días)",
        "Pend. Subsanar (+3 días)",
        "En verificación",
        "Finalizado",
        "Parado",
        "Desestimado",
        "Dictamen Enviado",
        "No se puede emitir dictamen",
      ],
    },
    { clave: "horasRealizadas", etiqueta: "Horas realizadas", tipo: "numero" },
    { clave: "numeroDictamen", etiqueta: "Nº dictamen", tipo: "numero" },
    { clave: "revisorTecnico", etiqueta: "Revisor@ Técnic@", tipo: "persona" },
    { clave: "revisionTecnica", etiqueta: "Revisión Técnica", tipo: "sino", porDefecto: false },
    { clave: "fechaEnvio", etiqueta: "Fecha de Envio", tipo: "fecha" },
    {
      clave: "resultado",
      etiqueta: "Resultado",
      tipo: "opcion",
      opciones: ["Fav. inex. NO imp.", "FAVORABLE", "DESFAVORABLE", "No dictamen"],
    },
    { clave: "equipo", etiqueta: "EQUIPO", tipo: "opcion", opciones: ["PAIS VASCO", "ALICANTE", "MADRID"] },
    { clave: "importe", etiqueta: "IMPORTE", tipo: "texto" },
    { clave: "numeroFactura", etiqueta: "Nº de Factura", tipo: "texto" },
    {
      clave: "prioridad",
      etiqueta: "Prioridad.",
      tipo: "opcion",
      opciones: ["Prioridad 0", "prioridad 1", "prioridad 2", "prioridad 03"],
    },
    { clave: "fechaInicio", etiqueta: "Fecha de inicio", tipo: "fecha" },
    { clave: "tipoFicha", etiqueta: "Tipo ficha", tipo: "texto" },
    { clave: "fechaFinalizadoVerificacion", etiqueta: "Fecha FINALIZADO (verificación)", tipo: "fecha" },
    { clave: "diasTrabajo", etiqueta: "DiasTrabajo", tipo: "numero" },
    { clave: "fechaFinPrevista", etiqueta: "FechaFinPrevista", tipo: "fecha" },
    { clave: "diasPausados", etiqueta: "DiasPausados", tipo: "numero", porDefecto: 0 },
    { clave: "fechaPausa", etiqueta: "FechaPausa", tipo: "fecha" },
    { clave: "asignadoNotificado", etiqueta: "AsignadoNotificado", tipo: "texto" },
    { clave: "progresoNotificado", etiqueta: "ProgresoNotificado", tipo: "texto" },
    { clave: "clienteCompartidoId", etiqueta: "ClienteCompartidoId", tipo: "texto" },
  ],
  vistas: [
    {
      id: "todos",
      nombre: "Todos los elementos",
      porDefecto: true,
      agruparPor: "progreso",
      columnas: columnasVerificacionTodos,
    },
    {
      id: "por-cliente",
      nombre: "Por cliente",
      agruparPor: "clientes",
      columnas: columnasVerificacionTodos,
    },
  ],
};


// ─────────────────────────────────────────────────────────────
// LISTA 2 — "Seguimiento de solicitudes de preacuerdo"
// ─────────────────────────────────────────────────────────────

const columnasPreacuerdoTodos = [
  "cliente",
  "title",
  "prioridad",
  "descripcion",
  "progreso",
  "fechaEntrada",
  "fechaInicio",
  "fechaVencimiento",
  "fechaEnvioPre",
  "asignadoA",
  "fechaOfertaFirmada",
  "presupuestoCrmExpediente",
  "confirmacionPasoVerificacion",
  "notas",
] as const;

const seguimientoPreacuerdo: Lista = {
  slug: "seguimiento-preacuerdo",
  titulo: "Seguimiento de solicitudes de preacuerdo",
  campos: [
    { clave: "title", etiqueta: "Elemento de trabajo", tipo: "texto", obligatorio: true },
    { clave: "descripcion", etiqueta: "Descripción", tipo: "textoLargo" },
    {
      clave: "progreso",
      etiqueta: "Progreso",
      tipo: "opcion",
      opciones: ["No iniciado", "En curso", "No continua", "Pend. Subsanar", "Finalizado", "PARADO"],
      porDefecto: "No iniciado",
    },
    { clave: "fechaEntrada", etiqueta: "Fecha de entrada", tipo: "fecha", porDefecto: "hoy" },
    { clave: "fechaVencimiento", etiqueta: "Fecha de vencimiento", tipo: "fecha" },
    { clave: "asignadoA", etiqueta: "Asignado a", tipo: "personas" },
    { clave: "notas", etiqueta: "Notas", tipo: "textoLargo" },
    { clave: "acuerdoTexto", etiqueta: "Acuerdo (texto)", tipo: "texto" },
    {
      clave: "acuerdoOpcion",
      etiqueta: "Acuerdo (opción)",
      tipo: "opcion",
      opciones: ["acuerdo pendiente", "acuerdo firmado", "acuerdo enviado"],
    },
    {
      clave: "cliente",
      etiqueta: "Cliente",
      tipo: "opcion",
      // "EFFIC" aparece dos veces en la definición original; se conserva una sola vez
      // porque el valor guardado es el mismo texto.
      opciones: [
        "Dyneff",
        "enerlyeco",
        "delcae",
        "inmarepro (CAE consultores)",
        "stratenergy",
        "greenflex",
        "EFFIC",
        "dosfer",
        "elio",
        "MCcuadrado",
        "FENIE",
        "EPROGRAM",
        "Global",
        "Syltec",
        "STX",
        "ACT COMMODITIES",
        "NEXUS ENERGÍA",
        "ALIONERGIA",
        "LEYTON",
        "VIVENDIO",
        "CAES DIGITAL",
        "I2SER",
        "CAEX",
        "SINCEO2",
        "NATURGY (SINCEO2)",
        "EDISON",
        "NATURGY Retaill",
        "NATURGY industrial",
        "DISA",
        "NIEVES ENERGIA-AXOIL",
        "NEXUS",
        "AYLUZ",
        "SYLTEC",
        "MANCAE",
        "URIA INGENIERIA",
        "SOCOTEC",
        "GRECERT",
        "ALFACAE",
        "AAACAE (antes Mancae)",
        "BALANTIA (IBERDROLA)",
      ],
    },
    {
      clave: "prioridad",
      etiqueta: "Prioridad",
      tipo: "opcion",
      opciones: [
        "prioridad 0",
        "Prioridad 1",
        "prioridad 2",
        "prioridad 3",
        "cerrado",
        "Fase progreso",
        "INCIDENCIAS RELEVANTES",
        "Opción 8",
      ],
    },
    {
      clave: "presupuestoCrmExpediente",
      etiqueta: "Presupuesto CRM Expediente",
      tipo: "opcion",
      opciones: ["oferta CRM enviado", "oferta CRM pendiente", "Oferta CRM firmada"],
    },
    { clave: "fechaEnvioPre", etiqueta: "Fecha de envío PRE", tipo: "fecha" },
    { clave: "fechaOfertaFirmada", etiqueta: "Fecha oferta firmada", tipo: "fecha" },
    {
      clave: "confirmacionPasoVerificacion",
      etiqueta: "CONFIRMACION PASO VERIFICACION",
      tipo: "opcion",
      opciones: ["CONFIRMADO", "PENDIENTE"],
    },
    { clave: "fechaInicio", etiqueta: "Fecha de inicio", tipo: "fecha" },
  ],
  vistas: [
    {
      id: "todos",
      nombre: "Todos los elementos",
      porDefecto: true,
      agruparPor: "progreso",
      ordenarPor: "asignadoA",
      columnas: columnasPreacuerdoTodos,
    },
    {
      id: "por-prioridad",
      nombre: "Agrupado por prioridad",
      agruparPor: "prioridad",
      columnas: [
        "title",
        "descripcion",
        "progreso",
        "fechaEntrada",
        "fechaVencimiento",
        "asignadoA",
        "notas",
        "acuerdoTexto",
      ],
    },
    {
      id: "seguimiento-preacuerdo",
      nombre: "seguimiento preacuerdo",
      columnas: [
        "cliente",
        "title",
        "prioridad",
        "descripcion",
        "progreso",
        "fechaEntrada",
        "fechaInicio",
        "fechaVencimiento",
        "asignadoA",
        "fechaEnvioPre",
        "fechaOfertaFirmada",
        "presupuestoCrmExpediente",
        "confirmacionPasoVerificacion",
        "notas",
      ],
    },
    {
      id: "por-cliente",
      nombre: "Por cliente",
      agruparPor: "cliente",
      columnas: columnasPreacuerdoTodos,
    },
  ],
};

export const LISTAS: readonly Lista[] = [seguimientoVerificacion, seguimientoPreacuerdo];

export function obtenerLista(slug: string): Lista | undefined {
  return LISTAS.find((l) => l.slug === slug);
}

export function obtenerVista(lista: Lista, id: string | undefined): Vista {
  return lista.vistas.find((v) => v.id === id) ?? lista.vistas.find((v) => v.porDefecto) ?? lista.vistas[0];
}

export function obtenerCampo(lista: Lista, clave: string): Campo {
  const campo = lista.campos.find((c) => c.clave === clave);
  if (!campo) throw new Error(`Campo desconocido "${clave}" en la lista ${lista.slug}`);
  return campo;
}
