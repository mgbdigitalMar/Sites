# Margube · Verificación de Ahorro Energético

Intranet de Margube para el seguimiento de los **preacuerdos** y los **expedientes de verificación** de ahorro energético. Reproduce las dos listas de SharePoint (campos, opciones y vistas) y añade tablero, calendario, cronograma, plazos en días laborables, cuadro de mando, avisos por correo y Outlook, y un portal para clientes.

Hay dos accesos distintos:

- **Panel de empleados** (`/acceso`): administración, coordinación, verificadores y revisores técnicos.
- **Portal de clientes** (`/portal/acceso`): cada cliente ve y sigue solo sus trabajos, envía documentación, escribe a su equipo en Margube y solicita verificaciones nuevas.

Las sesiones son independientes. Un empleado no puede entrar al portal y un cliente no puede entrar al panel.

Tecnologías: Next.js 16 (App Router) · TypeScript · PostgreSQL · Prisma 7 · Tailwind CSS 4 · Motion · dnd-kit · cmdk · Radix UI · ExcelJS · Microsoft Graph · Poppins (Fontsource).

## Qué incluye

| Sección | Ruta | Contenido |
| --- | --- | --- |
| Inicio | `/` | Plazos en juego, avance por lista, carga por persona y cambios recientes |
| Expedientes / Preacuerdos | `/listas/expedientes`, `/listas/preacuerdos` | Vistas de SharePoint agrupadas, *Tablero* (arrastrar entre estados), *Calendario* y *Cronograma*. Incluye búsqueda por código, filtros, vistas rápidas, selección múltiple y exportación a Excel y CSV. |
| Calendario | `/calendario` | Inicios y vencimientos de las dos listas por mes, semana o día, con los festivos |
| Plazos | `/plazos` | Días laborables consumidos y restantes, *Días de trabajo*, pausas y festivos |
| Cuadro de mando | `/cuadro` | Abiertos, facturado y pendiente, recuento por estado, tiempos medios, importe por cliente y equipo, horas previstas frente a realizadas |
| Clientes | `/clientes`, `/clientes/[clave]` | Catálogo de clientes (nombre, alias, activo) y ficha de cada uno |
| Usuarios | `/usuarios` | Empleados y usuarios del portal: alta, rol, empresa, contraseña y desactivación |
| Automatizaciones | `/automatizaciones` | Estado de Outlook, del correo y de los recordatorios. Muestra las reglas, la bandeja de salida y los botones *Ejecutar ahora* y *Probar conexión*. |
| Portal de clientes | `/portal` | Trabajos del cliente con pasos, historial, fechas, dictamen y equipo de contacto; documentos (descarga y subida), mensajes con Margube, solicitud de verificaciones y novedades |

Cada elemento se abre en un panel lateral con cuatro pestañas:

- **Detalles**: solo se pueden editar los campos que el rol permite.
- **Historial**: cambios de estado.
- **Comentarios**.
- **Adjuntos**: con un interruptor para publicar cada documento en el portal del cliente.

Para enlazar a un elemento concreto use `?elemento=ID`.

### Vistas rápidas

| Vista | Qué muestra |
| --- | --- |
| Mis expedientes / Mis preacuerdos | Los elementos en los que usted figura |
| Vencen esta semana o vencidos | Los que vencen antes del domingo o ya han vencido |
| Pend. subsanar +3 días | Los que llevan más de 3 días laborables en *Pend. subsanar* |
| Dictamen enviado sin factura | Expedientes con dictamen enviado, facturables y sin nº de factura |
| Confirmados sin expediente | Preacuerdos con la verificación confirmada que aún no tienen expediente |

### Atajos de teclado

| Tecla | Acción |
| --- | --- |
| `Ctrl` + `K` (`⌘` + `K` en Mac) | Paleta de comandos: páginas, elementos, clientes y acciones |
| `N` | Nuevo elemento (solo gestión) |
| `/` | Ir al buscador de la lista |
| Espacio, ← →, Espacio | En el tablero, mover la tarjeta enfocada a otra columna |

## Portal de clientes

Cada trabajo del portal se abre en tres pestañas:

- **Seguimiento**: los pasos, de la solicitud al cierre, con sus fechas. Debajo, el historial de cambios (sin nombres internos), las fechas, el dictamen y el equipo de Margube con enlace para escribirle.
- **Documentos**: los que Margube publica (el ojo de *Adjuntos* en el panel) y los que sube el cliente. El cliente puede subir PDF, imágenes, Office o ZIP, hasta 10 archivos de 25 MB cada vez, y borrar los que ha subido él. Cuando un trabajo está en *Pend. subsanar*, el portal se lo pide de forma destacada.
- **Mensajes**: una conversación con Margube.
  - En el panel, los mensajes del cliente aparecen en *Comentarios* con la etiqueta «Cliente».
  - Para responderle, active **Enviar al cliente** antes de publicar.
  - Los comentarios normales siguen siendo internos.

**Solicitar verificación** crea un preacuerdo *No iniciado* con código provisional `SOL_AAAAMMDD_[FICHA_]NN_(CLIENTE)`. Recoge la descripción, la ubicación, la fecha deseada y los documentos, y avisa a administración y coordinación. Al tramitarlo, cambie el código por el `PRE_` definitivo.

Avisos (campana y correo):

| Quién | Cuándo se le avisa |
| --- | --- |
| Responsables del trabajo | Cuando el cliente sube documentación o escribe un mensaje. Si el trabajo no tiene responsables, se avisa a administración y coordinación. |
| Cliente | Cuando su trabajo cambia de estado, cuando Margube publica un documento y cuando recibe respuesta. El enlace del correo abre directamente ese trabajo, también después de iniciar sesión. |

Límites contra abusos: 30 mensajes por hora y 5 solicitudes al día por usuario.

## Roles

Los permisos los aplica el servidor en cada lectura y escritura (`src/lib/permisos.ts`). La interfaz solo oculta lo que no se puede hacer.

| Rol | Ve | Puede editar |
| --- | --- | --- |
| Administración | Todo | Todo, incluidos los administradores |
| Coordinación | Todo | Todo excepto crear o modificar administradores |
| Verificador/a | Solo los expedientes en los que figura como verificador. No ve preacuerdos ni facturación. | Estado, fecha de inicio, horas realizadas y notas del verificador |
| Revisor/a técnico/a | Solo los expedientes que revisa. No ve preacuerdos ni facturación. | Estado, revisión técnica, nº de dictamen, fecha de envío y resultado |
| Cliente | Solo el portal, con los trabajos de su empresa | Sube documentación y escribe mensajes en sus trabajos abiertos; solicita verificaciones nuevas |

Si una persona es a la vez verificadora y revisora de un mismo expediente, tiene los permisos de los dos roles.

Cuadro de mando, Clientes, Usuarios, Automatizaciones y la gestión de festivos son solo para administración y coordinación. Solo ellas pueden crear y eliminar elementos.

## Requisitos

- Node.js 20.19 o superior.
- PostgreSQL 14 o superior. También puede usar el `docker-compose.yml` incluido.

## Instalación

```bash
# 1. Dependencias (genera también el cliente de Prisma)
npm install

# 2. Variables de entorno
cp .env.example .env        # en Windows: copy .env.example .env

# 3. Base de datos (opcional: PostgreSQL en Docker)
docker compose up -d

# 4. Crear las tablas
npm run db:migrate

# 5. Opcional: datos de demostración
npm run db:demo

# 6. Arrancar
npm run dev                 # desarrollo: http://localhost:3000
# o bien
npm run build && npm start  # producción
```

La primera vez que se abre `/acceso` sin ningún administrador, la aplicación pide crear uno. Después, el administrador da de alta al resto en **Usuarios**.

Después de actualizar el código o el esquema de Prisma:

1. Ejecute `npm run db:migrate`.
2. Reinicie el servidor. Las tareas automáticas se cargan al arrancar.

### Datos de demostración

`npm run db:demo` carga 15 preacuerdos, 8 expedientes, historial y comentarios. Usa los clientes reales del catálogo. Las personas y los trabajos son inventados.

También crea estos usuarios. La contraseña es `DEMO_CONTRASENA` (por defecto `Margube2026demo`).

| Usuario | Rol |
| --- | --- |
| `marta.ibanez@demo.margube.com` | Coordinación |
| `ane.etxeberria@demo.margube.com`, `javier.molina@demo.margube.com`, `sergio.prieto@demo.margube.com` | Verificador/a |
| `irene.soler@demo.margube.com`, `lucia.ortega@demo.margube.com` | Revisor/a técnico/a |
| `portal.naturgy@demo.margube.com` | Cliente (NATURGY Retail), entra por `/portal/acceso` |
| `portal.greenflex@demo.margube.com` | Cliente (Greenflex), entra por `/portal/acceso` |

El script no hace nada si ya hay datos. Para cargarlos igualmente use `npm run db:demo -- --forzar`. Antes de pasar a producción, desactive o elimine los usuarios `@demo.margube.com` en **Usuarios**.

## Importar desde SharePoint

1. En SharePoint, exporte cada lista a Excel (*Exportar → Exportar a CSV* o *a Excel*).
2. Ejecute primero una simulación:

```bash
npm run importar -- --lista preacuerdos  Preacuerdos.xlsx --simular
npm run importar -- --lista expedientes  Seguimiento.xlsx --simular
```

La simulación lo hace todo dentro de una transacción y al final la deshace, así que no guarda nada. Muestra:

- cuántos elementos se crearían y cuántos se actualizarían;
- qué columnas ha reconocido y cuáles ignora;
- qué clientes y personas no encuentra;
- qué valores no entiende.

Cuando el informe esté limpio, repita la orden sin `--simular`. Importe primero los preacuerdos: así cada expediente queda enlazado con su `PRE_<número>`.

| Opción | Efecto |
| --- | --- |
| `--simular` | No guarda nada, solo muestra el informe |
| `--crear-clientes` | Da de alta en el catálogo los clientes que no encuentre. Sin esta opción, el cliente queda vacío. |
| `--crear-usuarios` | Da de alta a las personas que no encuentre, sin correo. No podrán entrar hasta que se les ponga correo y contraseña en **Usuarios**. |
| `--solo-nuevos` | No modifica los elementos que ya existen |
| `--hoja NOMBRE` | Hoja del Excel. Por defecto, la primera. |

El script:

- Reconoce tanto los nombres de columna de esta aplicación como los de SharePoint, por ejemplo `Title`, `Progreso`, `Verificador@`, `Revisor@ Técnic@`, `DiasTrabajo`, `FechaFinPrevista` o `Fecha FINALIZADO`.
- Identifica cada elemento por su código o su nº de expediente. Si ya existe, solo cambia las columnas que trae el archivo.
- Busca los clientes por nombre o alias, y las personas por nombre o correo.
- Calcula el vencimiento con los días de trabajo y los festivos si el archivo no lo trae.
- Deja una entrada «Importación SharePoint» en el historial.

## Conectar Outlook (Microsoft 365)

Con Outlook conectado:

- Los avisos se envían por correo desde un buzón de la empresa: asignación, cambios de estado o de cualquier campo, y recordatorios antes del fin previsto.
- Cada persona ve en su calendario de Outlook los inicios y fines previstos de sus trabajos, con un recordatorio.
- Los eventos se actualizan solos cuando cambian las fechas y se borran cuando el trabajo se cierra.

Pasos (los hace un administrador global de Microsoft 365):

1. En [Microsoft Entra](https://entra.microsoft.com), abra **Aplicaciones → Registros de aplicaciones → Nuevo registro**. Póngale un nombre como «Margube Intranet», con cuentas solo de este directorio y sin URI de redirección.
2. En **Permisos de API**, añada *Microsoft Graph → Permisos de aplicación*: `Mail.Send` y `Calendars.ReadWrite`. Después pulse **Conceder consentimiento de administrador**.
3. En **Certificados y secretos**, cree un secreto de cliente y copie su **valor**.
4. Rellene en `.env`:
   - `MS_TENANT_ID`: el id. de directorio (inquilino);
   - `MS_CLIENT_ID`: el id. de aplicación (cliente);
   - `MS_CLIENT_SECRET`: el valor del secreto;
   - `MS_REMITENTE`: el buzón desde el que salen los avisos.
5. Reinicie el servidor. En **Automatizaciones**, pulse **Probar conexión** y después **Ejecutar ahora**.

Los eventos se crean en el calendario del correo de cada empleado, así que cada usuario debe tener en **Usuarios** el mismo correo que en Microsoft 365.

Recomendación: con `Calendars.ReadWrite` de aplicación se puede escribir en todos los buzones de la organización. Para limitarlo a los empleados del panel, use una [directiva de acceso de aplicaciones de Exchange](https://learn.microsoft.com/graph/auth-limit-mailbox-access) o RBAC para aplicaciones.

### Sin Outlook

- **Correo**: con `SMTP_HOST` y `SMTP_FROM` los avisos se envían por SMTP. Sin Outlook ni SMTP, quedan en la campana y en la bandeja de salida de **Automatizaciones** con el estado *sin configurar*. Se pueden reenviar más tarde con *Reintentar envío*.
- **Calendario**: cada empleado puede suscribirse a su calendario desde *menú de usuario → Calendario de Outlook → Crear mi enlace de calendario*. El enlace se pega en Outlook en *Agregar calendario → Suscribirse desde la web*. Funciona sin permisos de Entra, pero Outlook lo refresca cada pocas horas y no tiene recordatorios propios. El enlace es personal. Si se comparte, se regenera desde el mismo diálogo.

## Automatizaciones

Se aplican en el servidor (`src/lib/repositorio.ts`, `src/lib/tareas.ts`):

| Regla | Cuándo |
| --- | --- |
| Crear expediente | Cuando un preacuerdo tiene la oferta firmada y la confirmación pasa a *Confirmado*. Se crea el expediente con el mismo número sin «PRE_» y el preacuerdo pasa a *Finalizado*. |
| Vencimiento | Con fecha de inicio y días de trabajo, el vencimiento es el día laborable número *días de trabajo + días en pausa*. Se excluyen los fines de semana y los festivos. |
| Pausa | Al pasar a *Parado* se anota *En pausa desde*. Al reanudar, se suman a *Días en pausa* los laborables que duró la pausa y el vencimiento se aplaza. |
| Fecha finalizado | Se rellena sola al pasar a *Finalizado* |
| Validación de dictamen | *Dictamen enviado* exige nº de dictamen, fecha de envío y resultado |
| Pend. subsanar | Más de 3 días laborables en ese estado: insignia «+3 días» y vista rápida propia |
| Avisos | Asignación, cambio de estado y cambio de cualquier otro campo, a todos los responsables menos quien hace el cambio. Van a la campana y por correo. |
| Recordatorios | 3 días, 1 día y el mismo día del fin previsto (`AVISO_DIAS_ANTES`). Además, un aviso de vencido. Cada uno se envía una sola vez. |
| Calendario de Outlook | Crea, actualiza o borra los eventos *Inicio* y *Fin previsto* de cada responsable |

Las tareas periódicas (recordatorios, envío de correos y sincronización del calendario) las lanza el propio servidor cada `TAREAS_MINUTOS`. Empiezan unos 45 s después de arrancar. Si la aplicación se despliega en un servicio sin proceso permanente, por ejemplo una plataforma serverless:

1. Desactívelas con `TAREAS_AUTOMATICAS=0`.
2. Programe un cron que llame a `POST /api/tareas` con la cabecera `Authorization: Bearer <CRON_SECRET>`.

## Variables de entorno

Todas tienen un ejemplo comentado en `.env.example`.

| Variable | Descripción |
| --- | --- |
| `DATABASE_URL` | Cadena de conexión de PostgreSQL |
| `APP_TIMEZONE` | Zona horaria para calcular "hoy". Por defecto `Europe/Madrid`. |
| `APP_URL` | Dirección pública de la aplicación, para los enlaces de correos, eventos e iCal |
| `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_REMITENTE` | Conexión con Microsoft 365 (ver «Conectar Outlook») |
| `OUTLOOK_CALENDARIO` | `0` para enviar correos por Outlook sin crear eventos |
| `OUTLOOK_RECORDATORIO_MINUTOS` | Antelación del recordatorio del evento *Fin previsto*. Por defecto `900`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Correo por SMTP si no se usa Outlook |
| `AVISO_DIAS_ANTES` | Días antes del fin previsto en que se avisa. Por defecto `3,1,0`. |
| `TAREAS_AUTOMATICAS`, `TAREAS_MINUTOS` | Tareas periódicas del propio servidor. Por defecto activas, cada 60 min. |
| `CRON_SECRET` | Secreto para lanzar las tareas desde un cron externo |
| `DEMO_CONTRASENA` | Contraseña de los usuarios de demostración |

## Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Genera el cliente de Prisma y compila |
| `npm start` | Servidor de producción |
| `npm run db:migrate` | Aplica las migraciones pendientes |
| `npm run db:migrate:dev` | Crea una migración nueva después de cambiar el esquema |
| `npm run db:demo` | Datos de demostración (`-- --forzar` para cargarlos aunque haya datos) |
| `npm run importar` | Importación desde SharePoint (ver arriba) |
| `npm run typecheck` | Comprobación de tipos |

## Exportar

El botón **Exportar** de cada lista descarga en **Excel** (`.xlsx`, con formato de fecha y euros) o en **CSV** (separado por `;`, para Excel en español). Exporta los elementos que se ven con la búsqueda y los filtros actuales, o todos si no hay filtros. Respeta los permisos: un verificador no exporta columnas de facturación.

## Identidad visual

La aplicación usa la identidad de [margube.com](https://margube.com):

- azul `#2251FF`;
- marino `#071033`;
- tipografía Poppins (autoalojada).

`DESIGN.md` lo describe en detalle. Los logotipos están en `public/marca/` y los colores en `src/app/globals.css`.

## Estructura

```
prisma/schema.prisma            Cliente, Usuario, Sesion, Preacuerdo, Expediente, HistorialEstado,
                                Comentario, Adjunto, Notificacion, Festivo, EventoOutlook
scripts/datos-demo.mjs          Datos de demostración
scripts/importar-sharepoint.mjs Importación desde Excel/CSV de SharePoint
src/
  proxy.ts                      Redirige a /acceso o /portal/acceso si no hay sesión
  instrumentation*.ts           Tareas periódicas del servidor
  lib/listas.ts                 Campos, opciones y vistas de las dos listas
  lib/permisos.ts               Matriz de permisos por rol
  lib/repositorio.ts            Lectura, validación, reglas, avisos y escritura
  lib/plazos.ts                 Días laborables y estado de los plazos
  lib/outlook.ts                Microsoft Graph: correo y calendario
  lib/correo.ts                 Envío de avisos (Outlook o SMTP)
  lib/tareas.ts                 Recordatorios, bandeja de salida y sincronización
  lib/auth/                     Contraseñas (scrypt), sesiones y comprobaciones de acceso
  app/acceso/, app/portal/      Inicio de sesión del panel y del portal; portal de clientes
  app/(panel)/                  Páginas del panel
  app/exportar/[lista]/         Exportación a Excel y CSV
  app/ical/[token]/             Calendario iCal de cada empleado
  app/api/tareas/               Lanzar las tareas periódicas
  components/                   Interfaz (shell, listas, vistas, páginas, ui)
```

## Seguridad

- Las contraseñas se guardan con scrypt. Tras varios intentos fallidos la cuenta se bloquea un tiempo.
- Las sesiones duran 7 días y se guardan en base de datos. Cambiar la contraseña cierra las demás sesiones.
- Los adjuntos de un expediente solo los ve el cliente si gestión los publica.
- Publique la aplicación siempre con HTTPS.
