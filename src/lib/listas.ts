/**
 * Definición de las dos listas del módulo «Verificación de Ahorro Energético»:
 * campos (nombre visible, tipo, opciones) y vistas (columnas, agrupación y orden).
 * La interfaz se genera a partir de estas definiciones.
 *
 * Las opciones se muestran con su etiqueta («Pend. inicio») y se guardan con su
 * valor de base de datos (`pend_inicio`): la traducción está en `valores` y la hace
 * el repositorio, así que la interfaz trabaja siempre con etiquetas.
 */

export type TipoCampo =
  | "texto" // una línea (máx. 255)
  | "textoLargo" // varias líneas
  | "numero"
  | "fecha"
  | "sino"
  | "opcion" // una opción de `opciones`
  | "etiquetas" // varias opciones de `opciones`
  | "cliente" // catálogo de clientes (se muestra el nombre)
  | "persona" // un usuario
  | "personas" // varios usuarios
  | "vinculo"; // enlace de solo lectura a un elemento de otra lista

export interface Campo {
  /** Clave en la interfaz (y en el modelo Prisma, salvo que se indique `columna`) */
  clave: string;
  /** Campo del modelo Prisma cuando difiere de `clave` */
  columna?: string;
  etiqueta: string;
  tipo: TipoCampo;
  /** Etiquetas visibles de las opciones, en orden */
  opciones?: readonly string[];
  /** Etiqueta → valor guardado en la base de datos */
  valores?: Readonly<Record<string, string | number>>;
  obligatorio?: boolean;
  /** Valor por defecto al crear. "hoy" en campos de fecha = fecha actual. */
  porDefecto?: string | number | boolean;
  formato?: "venceHoy" | "moneda" | "porcentaje";
  /** Lo calcula el servidor; no se edita en el formulario */
  soloLectura?: boolean;
  /** Número entero */
  entero?: boolean;
  /** Texto de ayuda bajo el campo */
  ayuda?: string;
  /** Lista a la que apunta un campo «vinculo» */
  destino?: ListaSlug;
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
  /** Campo que identifica cada elemento (título de la fila y del panel) */
  campoTitulo: string;
  campos: readonly Campo[];
  vistas: readonly Vista[];
}

export type ListaSlug = "preacuerdos" | "expedientes";

const PRIORIDAD: Campo = {
  clave: "prioridad",
  etiqueta: "Prioridad",
  tipo: "opcion",
  opciones: ["Prioridad 0", "Prioridad 1", "Prioridad 2", "Prioridad 3"],
  valores: { "Prioridad 0": 0, "Prioridad 1": 1, "Prioridad 2": 2, "Prioridad 3": 3 },
  ayuda: "0 es la más alta.",
};

// ─────────────────────────────────────────────────────────────
// PREACUERDOS — sustituye a «Seguimiento de solicitudes de preacuerdo»
// ─────────────────────────────────────────────────────────────

export const ESTADOS_PREACUERDO = {
  "No iniciado": "no_iniciado",
  "En curso": "en_curso",
  "Pend. subsanar": "pend_subsanar",
  Parado: "parado",
  "No continúa": "no_continua",
  Finalizado: "finalizado",
} as const;

export const ETIQUETAS_PREACUERDO = ["Incidencias relevantes", "Fase progreso", "Cerrado"] as const;

const columnasPreacuerdos = [
  "codigo",
  "cliente",
  "prioridad",
  "etiquetas",
  "descripcion",
  "progreso",
  "fechaEntrada",
  "fechaInicio",
  "fechaVencimiento",
  "fechaEnvioPre",
  "asignados",
  "ofertaCrm",
  "fechaOfertaFirmada",
  "confirmacionVerificacion",
  "expediente",
  "notas",
] as const;

const preacuerdos: Lista = {
  slug: "preacuerdos",
  titulo: "Preacuerdos",
  campoTitulo: "codigo",
  campos: [
    {
      clave: "codigo",
      etiqueta: "Código",
      tipo: "texto",
      obligatorio: true,
      ayuda: "Formato PRE_AAAAMMDD_FICHA_REF_(CLIENTE), p. ej. PRE_20261209_RES020_0412_(ENERLYECO).",
    },
    { clave: "cliente", etiqueta: "Cliente", tipo: "cliente" },
    { clave: "descripcion", etiqueta: "Descripción", tipo: "textoLargo" },
    {
      clave: "progreso",
      columna: "estado",
      etiqueta: "Estado",
      tipo: "opcion",
      opciones: Object.keys(ESTADOS_PREACUERDO),
      valores: ESTADOS_PREACUERDO,
      porDefecto: "No iniciado",
      obligatorio: true,
    },
    PRIORIDAD,
    { clave: "etiquetas", etiqueta: "Etiquetas", tipo: "etiquetas", opciones: ETIQUETAS_PREACUERDO },
    { clave: "fechaEntrada", etiqueta: "Fecha de entrada", tipo: "fecha", porDefecto: "hoy" },
    { clave: "fechaInicio", etiqueta: "Fecha de inicio", tipo: "fecha" },
    { clave: "fechaVencimiento", etiqueta: "Fecha de vencimiento", tipo: "fecha", formato: "venceHoy" },
    { clave: "fechaEnvioPre", etiqueta: "Fecha de envío PRE", tipo: "fecha" },
    { clave: "asignados", etiqueta: "Asignado a", tipo: "personas" },
    {
      clave: "ofertaCrm",
      etiqueta: "Oferta CRM",
      tipo: "opcion",
      opciones: ["Pendiente", "Enviada", "Firmada", "Rechazada"],
      valores: { Pendiente: "pendiente", Enviada: "enviada", Firmada: "firmada", Rechazada: "rechazada" },
      porDefecto: "Pendiente",
      obligatorio: true,
    },
    { clave: "fechaOfertaFirmada", etiqueta: "Fecha oferta firmada", tipo: "fecha" },
    {
      clave: "acuerdoEstado",
      etiqueta: "Acuerdo",
      tipo: "opcion",
      opciones: ["Pendiente", "Enviado", "Firmado"],
      valores: { Pendiente: "pendiente", Enviado: "enviado", Firmado: "firmado" },
    },
    { clave: "acuerdoRef", etiqueta: "Ref. acuerdo", tipo: "texto" },
    {
      clave: "confirmacionVerificacion",
      etiqueta: "Confirmación paso a verificación",
      tipo: "opcion",
      opciones: ["Pendiente", "Confirmado"],
      valores: { Pendiente: "pendiente", Confirmado: "confirmado" },
      porDefecto: "Pendiente",
      obligatorio: true,
      ayuda: "Con la oferta firmada y «Confirmado» se crea el expediente automáticamente.",
    },
    { clave: "notas", etiqueta: "Notas", tipo: "textoLargo" },
    { clave: "expediente", etiqueta: "Expediente", tipo: "vinculo", destino: "expedientes", soloLectura: true },
  ],
  vistas: [
    {
      id: "todos",
      nombre: "Todos los preacuerdos",
      porDefecto: true,
      agruparPor: "progreso",
      ordenarPor: "asignados",
      columnas: columnasPreacuerdos,
    },
    {
      id: "por-prioridad",
      nombre: "Por prioridad",
      agruparPor: "prioridad",
      columnas: ["codigo", "cliente", "etiquetas", "descripcion", "progreso", "fechaEntrada", "fechaVencimiento", "asignados", "notas", "acuerdoRef"],
    },
    {
      id: "ofertas",
      nombre: "Ofertas y paso a verificación",
      agruparPor: "ofertaCrm",
      columnas: ["codigo", "cliente", "progreso", "fechaEnvioPre", "ofertaCrm", "fechaOfertaFirmada", "acuerdoEstado", "acuerdoRef", "confirmacionVerificacion", "expediente"],
    },
    {
      id: "por-cliente",
      nombre: "Por cliente",
      agruparPor: "cliente",
      columnas: columnasPreacuerdos,
    },
  ],
};

// ─────────────────────────────────────────────────────────────
// EXPEDIENTES — sustituye a «Seguimiento Verificación»
// ─────────────────────────────────────────────────────────────

export const ESTADOS_EXPEDIENTE = {
  "Pend. inicio": "pend_inicio",
  "Planificación técnica": "planificacion_tecnica",
  "En verificación": "en_verificacion",
  "Pend. subsanar": "pend_subsanar",
  Parado: "parado",
  Finalizado: "finalizado",
  "Dictamen enviado": "dictamen_enviado",
  "No se puede emitir dictamen": "no_dictamen_posible",
  Desestimado: "desestimado",
} as const;

const columnasExpedientes = [
  "numeroExpediente",
  "cliente",
  "equipo",
  "tipoFicha",
  "progreso",
  "prioridad",
  "verificadores",
  "revisorTecnico",
  "revisionTecnica",
  "fechaEntrada",
  "fechaInicio",
  "diasTrabajo",
  "fechaVencimiento",
  "horasPrevistas",
  "horasRealizadas",
  "nDictamen",
  "fechaEnvioDictamen",
  "resultado",
  "fechaFinalizado",
  "importe",
  "nFactura",
  "preacuerdo",
] as const;

const expedientes: Lista = {
  slug: "expedientes",
  titulo: "Expedientes de verificación",
  campoTitulo: "numeroExpediente",
  campos: [
    {
      clave: "numeroExpediente",
      etiqueta: "Nº de expediente",
      tipo: "texto",
      obligatorio: true,
      ayuda: "Código del preacuerdo sin «PRE_». El tipo de ficha se extrae de aquí.",
    },
    { clave: "cliente", etiqueta: "Cliente", tipo: "cliente" },
    {
      clave: "equipo",
      etiqueta: "Equipo",
      tipo: "opcion",
      opciones: ["País Vasco", "Alicante", "Madrid"],
      valores: { "País Vasco": "pais_vasco", Alicante: "alicante", Madrid: "madrid" },
    },
    { clave: "tipoFicha", etiqueta: "Tipo de ficha", tipo: "texto", ayuda: "Se rellena solo a partir del número (RES020, TER040…)." },
    {
      clave: "progreso",
      columna: "estado",
      etiqueta: "Estado",
      tipo: "opcion",
      opciones: Object.keys(ESTADOS_EXPEDIENTE),
      valores: ESTADOS_EXPEDIENTE,
      porDefecto: "Pend. inicio",
      obligatorio: true,
    },
    PRIORIDAD,
    { clave: "verificadores", etiqueta: "Verificadores", tipo: "personas" },
    { clave: "revisorTecnico", etiqueta: "Revisor/a técnico/a", tipo: "persona" },
    { clave: "revisionTecnica", etiqueta: "Revisión técnica", tipo: "sino", porDefecto: false },
    { clave: "fechaEntrada", etiqueta: "Fecha de entrada", tipo: "fecha", porDefecto: "hoy" },
    { clave: "fechaInicio", etiqueta: "Fecha de inicio", tipo: "fecha" },
    { clave: "diasTrabajo", etiqueta: "Días de trabajo", tipo: "numero", entero: true, ayuda: "Días laborables contratados." },
    {
      clave: "fechaVencimiento",
      etiqueta: "Fecha de vencimiento",
      tipo: "fecha",
      formato: "venceHoy",
      ayuda: "Con fecha de inicio y días de trabajo se calcula sola (laborables, sin festivos, más los días en pausa).",
    },
    { clave: "horasPrevistas", etiqueta: "Horas previstas", tipo: "numero" },
    { clave: "horasRealizadas", etiqueta: "Horas realizadas", tipo: "numero" },
    { clave: "nDictamen", etiqueta: "Nº dictamen", tipo: "numero", entero: true },
    { clave: "fechaEnvioDictamen", etiqueta: "Fecha envío dictamen", tipo: "fecha" },
    {
      clave: "resultado",
      etiqueta: "Resultado",
      tipo: "opcion",
      opciones: ["Favorable", "Desfavorable", "Fav. inexistente no imp.", "No dictamen"],
      valores: { Favorable: "favorable", Desfavorable: "desfavorable", "Fav. inexistente no imp.": "fav_inexistente_no_imp", "No dictamen": "no_dictamen" },
    },
    { clave: "fechaFinalizado", etiqueta: "Fecha finalizado", tipo: "fecha", ayuda: "Se rellena sola al pasar a «Finalizado»." },
    { clave: "importe", etiqueta: "Importe", tipo: "numero", formato: "moneda" },
    { clave: "descuentoPct", etiqueta: "Descuento", tipo: "numero", formato: "porcentaje" },
    { clave: "nFactura", etiqueta: "Nº de factura", tipo: "texto" },
    { clave: "noFacturable", etiqueta: "No facturable", tipo: "sino", porDefecto: false },
    { clave: "notasVerificador", etiqueta: "Notas del verificador", tipo: "textoLargo" },
    { clave: "diasPausados", etiqueta: "Días en pausa", tipo: "numero", entero: true, soloLectura: true },
    { clave: "fechaPausa", etiqueta: "En pausa desde", tipo: "fecha", soloLectura: true },
    { clave: "preacuerdo", etiqueta: "Preacuerdo", tipo: "vinculo", destino: "preacuerdos", soloLectura: true },
  ],
  vistas: [
    {
      id: "todos",
      nombre: "Todos los expedientes",
      porDefecto: true,
      agruparPor: "progreso",
      columnas: columnasExpedientes,
    },
    {
      id: "por-cliente",
      nombre: "Por cliente",
      agruparPor: "cliente",
      columnas: columnasExpedientes,
    },
    {
      id: "por-equipo",
      nombre: "Por equipo",
      agruparPor: "equipo",
      columnas: columnasExpedientes,
    },
    {
      id: "facturacion",
      nombre: "Facturación",
      agruparPor: "progreso",
      columnas: ["numeroExpediente", "cliente", "equipo", "progreso", "resultado", "nDictamen", "fechaEnvioDictamen", "importe", "descuentoPct", "nFactura", "noFacturable"],
    },
  ],
};

export const LISTAS: readonly Lista[] = [preacuerdos, expedientes];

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

/** Etiqueta visible de un valor guardado (`pend_inicio` → «Pend. inicio») */
export function etiquetaDeValor(campo: Campo, valor: string | number | null | undefined): string | null {
  if (valor === null || valor === undefined) return null;
  if (!campo.valores) return String(valor);
  for (const [etiqueta, v] of Object.entries(campo.valores)) if (v === valor) return etiqueta;
  return String(valor);
}

/** Etiqueta de un estado guardado en la base de datos (para avisos, historial y correos) */
export function etiquetaEstado(slug: ListaSlug, valor: string | null | undefined): string {
  if (!valor) return "—";
  return etiquetaDeValor(obtenerCampo(obtenerLista(slug)!, "progreso"), valor) ?? valor;
}
