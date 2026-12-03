# Margube Lists

Panel de seguimiento para la intranet de Margube. Reproduce dos listas de SharePoint con sus campos, opciones y vistas, y añade tablero, calendario, cronograma, fichas de cliente, control de plazos en días laborables y un portal de cliente de demostración.

Las dos listas:

- **Seguimiento Verificación**: vistas *Todos los elementos* (agrupada por Progreso) y *Por cliente* (agrupada por clientes).
- **Seguimiento de solicitudes de preacuerdo**: vistas *Todos los elementos* (agrupada por Progreso y ordenada por Asignado a), *Agrupado por prioridad*, *seguimiento preacuerdo* (sin agrupar) y *Por cliente* (agrupada por Cliente).

Tecnologías: Next.js 16 (App Router) · TypeScript · PostgreSQL · Prisma 7 · Tailwind CSS 4 · Motion · dnd-kit · cmdk · Radix UI.

## Qué incluye

| Sección | Ruta | Contenido |
| --- | --- | --- |
| Inicio | `/` | Plazos en juego, progreso por lista, carga por persona, finalizados por semana, prioridades y cambios recientes |
| Verificación / Preacuerdo | `/listas/[lista]` | Las vistas de SharePoint y, además, *Tablero*, *Calendario* y *Cronograma* (`?vista=…`). Incluye búsqueda, filtros guardados en la URL, orden por columna, grupos plegables, selección múltiple y acciones en bloque. |
| Calendario | `/calendario` | Vencimientos, inicios y fines previstos de las dos listas en vista de mes, semana o día, con los festivos |
| Clientes | `/clientes`, `/clientes/[clave]` | Listado de clientes y ficha con indicadores, elementos de las dos listas, personas y cambios recientes |
| Plazos | `/plazos` | Estado de cada plazo, ajuste de *DiasTrabajo*, pausar y reanudar, vencimientos de preacuerdo y gestión de festivos |
| Automatizaciones | `/automatizaciones` | Reglas que aplica el servidor y avisos simulados (ver más abajo) |
| Personas | `/personas` | Alta y baja de las personas que aparecen en los campos de persona |
| Portal de cliente | `/portal?cliente=…` | Vista de solo lectura para un cliente, con sus documentos. **Es una demostración: no tiene inicio de sesión.** |

Cada elemento se abre en un panel lateral con tres pestañas: detalles, adjuntos y comentarios. El tablero se maneja también con teclado: con un elemento enfocado, las flechas ← y → lo llevan a otra columna. Cada tarjeta tiene además un menú *Mover a*.

La interfaz tiene tema claro y tema oscuro OLED. Se adapta a móvil con una barra de navegación inferior y respeta la preferencia de movimiento reducido del sistema.

### Atajos de teclado

| Tecla | Acción |
| --- | --- |
| `Ctrl` + `K` (`⌘` + `K` en Mac) | Paleta de comandos: páginas, elementos, clientes y acciones |
| `N` | Nuevo elemento (en la lista abierta, o pregunta en cuál) |
| `/` | Ir al buscador de la lista |

## Requisitos

- Node.js 20.19 o superior (probado con Node 26)
- PostgreSQL 14 o superior. También puede usar el `docker-compose.yml` incluido.

## Instalación

```bash
# 1. Dependencias (genera también el cliente de Prisma)
npm install

# 2. Variables de entorno
cp .env.example .env        # en Windows: copy .env.example .env
#    Ajuste DATABASE_URL y, si hace falta, APP_TIMEZONE

# 3. Base de datos (opcional: PostgreSQL en Docker)
docker compose up -d

# 4. Crear las tablas (incluye la tabla de festivos)
npm run db:migrate

# 5. Opcional: cargar datos de demostración
npm run db:demo

# 6. Arrancar
npm run dev                 # desarrollo: http://localhost:3000
# o bien
npm run build && npm start  # producción
```

Con npm 11 o posterior, los scripts de instalación de `prisma` y `@prisma/engines` ya están autorizados en `allowScripts` dentro de `package.json`. Esos scripts descargan el motor de migraciones. Si actualiza Prisma, vuelva a autorizarlos con `npm install-scripts approve prisma @prisma/engines`.

Si no carga los datos de demostración, entre en **Personas** y dé de alta a las personas que van a aparecer en los campos *Verificador@*, *Revisor@ Técnic@* y *Asignado a*. Después, entre en **Plazos → Festivos** y añada los festivos del año.

### Datos de demostración

`npm run db:demo` inserta 6 personas, 16 verificaciones, 12 preacuerdos y algunos comentarios. Los nombres son inventados, los valores de opción son los reales y las fechas se calculan a partir de hoy. El script no hace nada si la base de datos ya tiene elementos. Para insertarlos de todos modos, use `npm run db:demo -- --forzar`. Los datos de demostración se borran desde la propia aplicación, igual que cualquier otro elemento.

### Variables de entorno

| Variable | Descripción |
| --- | --- |
| `DATABASE_URL` | Cadena de conexión de PostgreSQL |
| `APP_TIMEZONE` | Zona horaria usada para calcular "hoy": fecha de entrada por defecto, plazos y color de *Fecha vencimiento*. Por defecto `Europe/Madrid`. |

## Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Genera el cliente de Prisma y compila |
| `npm start` | Servidor de producción |
| `npm run db:migrate` | Aplica las migraciones pendientes (`prisma migrate deploy`) |
| `npm run db:migrate:dev` | Crea una migración nueva después de cambiar el esquema |
| `npm run db:demo` | Carga los datos de demostración (`-- --forzar` para insertarlos aunque haya datos) |
| `npm run typecheck` | Comprobación de tipos |

## Plazos y reglas automáticas

En SharePoint, unos flujos mantenían *FechaPausa*, *DiasPausados*, *FechaFinPrevista* y *Fecha FINALIZADO*. Aquí el servidor aplica esas mismas reglas cada vez que se guarda un elemento de **Seguimiento Verificación**:

- Al pasar a *Parado* se anota *FechaPausa* con la fecha de hoy, si estaba vacía.
- Al salir de *Parado* se suman a *DiasPausados* los días laborables que duró la pausa y se vacía *FechaPausa*.
- Con *Fecha de inicio* y *DiasTrabajo* se recalcula *FechaFinPrevista*: es el día laborable número *DiasTrabajo* + *DiasPausados*, contando desde la fecha de inicio.
- Al pasar a *Finalizado* se anota *Fecha FINALIZADO* si estaba vacía.

Son días laborables los de lunes a viernes que no están en la tabla de festivos. Los festivos se gestionan en **Plazos → Festivos**. El cálculo está en `src/lib/plazos.ts` y las reglas en `src/lib/repositorio.ts`.

### Avisos simulados

Las reglas de aviso de **Automatizaciones** (asignación, cambio de progreso, vencimiento y aviso al portal del cliente) **son una simulación local**. No envían correos ni mensajes, ni llaman a ningún servicio externo. Cada una se puede activar o desactivar, y el botón *Probar simulación* deja una entrada en el registro. Ese estado se guarda solo en el navegador.

Los avisos de la campana (vencidos, que vencen hoy y que están en pausa) se calculan a partir de los datos. Las marcas de "leído" también se guardan en el navegador.

## Personalizar la marca

- **Nombre y logotipo**: en `src/lib/marca.ts`. Para usar el logotipo corporativo, copie el archivo a `public/` (por ejemplo `public/logo.svg`) y escriba `logo: "/logo.svg"`. Mientras `logo` sea `null`, se muestra la inicial del nombre.
- **Colores y tipografía**: en el bloque `@theme` de `src/app/globals.css`, con los tokens de los dos temas. El sistema de diseño está descrito en `DESIGN.md`.

## Estructura

```
prisma/
  schema.prisma                 Modelos: SeguimientoVerificacion, SeguimientoPreacuerdo,
                                Persona, Adjunto, Comentario, Festivo
  migrations/                   Migración inicial y de festivos (SQL)
scripts/datos-demo.mjs          Datos de demostración
src/
  lib/listas.ts                 Campos, opciones y vistas de las dos listas
  lib/dominio.ts                Fases de progreso, nombres cortos y estados de pausa
  lib/plazos.ts                 Cálculo de días laborables y estado de los plazos
  lib/repositorio.ts            Lectura, validación, reglas y escritura en base de datos
  lib/datosPanel.ts             Carga de todos los datos del panel
  lib/filtros.ts                Filtros de las listas (guardados en la URL)
  app/acciones.ts               Server Actions (elementos, adjuntos, comentarios, festivos)
  app/(panel)/                  Páginas con menú lateral: inicio, listas, calendario,
                                clientes, plazos, automatizaciones y personas
  app/portal/                   Portal de cliente (demostración, sin menú)
  app/adjuntos/[id]/route.ts    Descarga de adjuntos
  components/estado/            Datos del panel en el cliente, preferencias y estado de la interfaz
  components/shell/             Menú, barra superior, paleta de comandos y avisos
  components/lista/             Vistas de SharePoint, celdas, formulario y panel del elemento
  components/vistas/            Tablero, calendario, cronograma y filtros
  components/paginas/           Contenido de cada página
  components/ui/                Componentes base
```

La interfaz se genera a partir de `src/lib/listas.ts`. Si añade una opción a un campo, cambia la lista de opciones ahí y no hace falta migración. Las columnas de opción se guardan como texto, igual que en SharePoint. Si añade una opción de *Progreso*, asígnele además una fase en `FASE_DE_PROGRESO` (`src/lib/dominio.ts`) para que la vean el tablero, los plazos y el portal.

## Correspondencia con SharePoint

| SharePoint | Aplicación |
| --- | --- |
| Texto de una línea | `VARCHAR(255)` |
| Varias líneas de texto | `TEXT` |
| Número | `DOUBLE PRECISION` |
| Fecha | `DATE` |
| Sí/No | `BOOLEAN` |
| Opción | `VARCHAR(255)`, validada contra las opciones de `listas.ts` |
| Persona (una) | Clave ajena a `persona` |
| Persona (varias) | Tabla intermedia con `persona` |
| Datos adjuntos | Tabla `adjunto` (contenido en `BYTEA`, máximo 25 MB por archivo) |
| Comentarios | Tabla `comentario` |

Valores por defecto: *Revisión Técnica* = No y *DiasPausados* = 0 en Seguimiento Verificación; *Progreso* = No iniciado y *Fecha de entrada* = hoy en preacuerdos.

## Notas

- La aplicación **no tiene inicio de sesión ni permisos**, y el portal de cliente tampoco. Publíquela solo en una red interna o detrás del proxy de autenticación de la organización.
- No se conecta a Microsoft Graph, a SharePoint, al correo ni a ninguna API externa.
- El autor de un comentario es el nombre que se escribe junto al comentario. El navegador lo recuerda para el siguiente.
- En el campo *Cliente* de preacuerdos, la opción "EFFIC" figuraba dos veces. Se conserva una sola vez porque las dos guardarían el mismo valor.
- La vista *Agrupado por prioridad* incluye la columna *Acuerdo*, que muestra el campo **Acuerdo (texto)**.
- Al eliminar un elemento se eliminan también sus adjuntos y comentarios. No hay papelera de reciclaje.
