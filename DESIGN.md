# Margube Listas: dirección visual

La identidad viene de la web corporativa, [margube.com](https://margube.com): el kit de Elementor (colores y tipografía globales), los logotipos y la forma de sus botones e imágenes. Toda vive en tokens (`src/app/globals.css`) y en `public/marca/`.

## Sujeto y escena de uso

Margube es una consultora y empresa de formación en sostenibilidad, energía e innovación. Su equipo verifica expedientes, controla días contratados y pausas, y rinde cuentas a clientes. Se usa durante jornadas largas, en oficina y con luz de día. Por eso el tema claro es el predeterminado. El tema oscuro está pensado para OLED: negro real de fondo y superficies marino apenas elevadas.

Modo (Impeccable): **Operate**. La marca se nota en el marino, el azul y la forma, no en la decoración.

## Identidad

- **Logotipo**: palabra "Margube" en marino con la hoja azul. `public/marca/logo-color.png` va sobre fondos claros y `logo-blanco.png` sobre marino o en tema oscuro. El símbolo es la hoja blanca sobre azul (`simbolo.png`), y también hace de favicon.
- **Esquina Margube**: tres esquinas amplias y una ajustada, abajo a la derecha, como los botones y las imágenes de la web (`275px 275px 80px 275px`). Aquí se aplica en los botones (`18px 18px 6px 18px` en tamaño medio), en el elemento activo del menú, en el símbolo y en la cabecera del inicio (`.esquina-margube`).
- **Aspa**: mosaico de cuartos de círculo de la identidad visual (`public/marca/aspa.svg`, clase `.patron-aspa`). Solo aparece, desvanecida, en las zonas marino: el pie de la barra lateral y la cabecera del inicio.
- **Zona marino** (`.zona-marca`): la barra lateral y la cabecera del inicio usan el marino de la cabecera de la web. La clase redefine los tokens de texto, línea y superficie para fondo oscuro, así que los componentes de dentro no cambian.

## Color

| Token | Claro | Oscuro | Papel |
| --- | --- | --- | --- |
| `--canvas` | `#eff0f5` | `#000000` | Fondo de la aplicación (gris azulado de la web) |
| `--surface` | `#ffffff` | `#0a0f22` | Tablas, formularios, paneles de lectura |
| `--ink` | `#071033` | `#eef0fa` | Texto principal (marino Margube) |
| `--ink-3` | `#56639a` | `#8c95bc` | Texto secundario (el `#5f6ea5` de la web, oscurecido para AA sobre el fondo) |
| `--brand` (azul Margube) | `#2251ff` | `#7a96ff` | Acción principal, foco, progreso |
| `--marino` | `#071033` | `#050a20` | Barra lateral y cabecera del inicio |
| `--amber` | `#9a5a06` | `#f0b45a` | Plazos ajustados, pausas |
| `--danger` | `#c23a2b` | `#f2796b` | Vencido, eliminar |

Todas las combinaciones de texto cumplen WCAG AA: azul sobre blanco 5,7:1, texto secundario sobre el fondo 5,1:1 y blanco sobre el azul 5,7:1. El ámbar se reserva para el tiempo: plazos y pausas.

## Tipografía

**Poppins**, la tipografía de la web, autoalojada con Fontsource (pesos 400, 500, 600 y 700; sin peticiones a Google Fonts).

- **Texto**: 500 en navegación y botones, 400 en párrafos; 14–15 px.
- **Medida** (`.medida`): seminegrita, cifras tabulares e interletraje −0,02 em. Se usa en títulos y en cifras de días y fechas.

Escala: 12 · 13 · 14 · 16 · 20 · 26 · 34 px (40 px en el saludo del inicio).

## Material: Liquid Glass

El cristal (`.glass`: translúcido, `backdrop-filter`, borde interior con reflejo) se reserva para lo que flota sobre el contenido: barra superior, navegación inferior móvil, popovers, menús, paleta de comandos, toasts y paneles. Las tablas, los formularios y las zonas de lectura usan superficie opaca. Una luz ambiental muy tenue detrás del marco da al cristal algo que refractar.

## El elemento memorable: la regla de plazos

Cada actividad se dibuja como una **regla de días laborables**: una marca por día laborable contratado, rellena hasta lo consumido, con las pausas marcadas en ámbar, un marcador de hoy y la entrega comprometida. Aparece en el inicio, en el cronograma, en Plazos y en las fichas. El resto de la interfaz queda en silencio para que esto destaque.

## Forma y profundidad

- Radios: 6 px (controles pequeños), 8 px (controles), 12 px (tarjetas), 16 px (paneles flotantes).
- Elevación: o borde, o sombra; nunca los dos. Las superficies opacas usan borde. Las flotantes usan sombra con desplazamiento y desenfoque.
- Estado de las actividades: un glifo propio que se rellena según avanza la secuencia (pendiente → completado), no solo color.

## Movimiento

Curvas: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` para entradas y salidas, y `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` para paneles.

| Interacción | Duración |
| --- | --- |
| Respuesta al pulsar, hover | 120–160 ms |
| Menús, popovers, tooltips | 150–200 ms |
| Paneles y diálogos | 260–320 ms |
| Cambio de página | 180 ms (opacidad y 4 px) |

La paleta de comandos no se anima: se abre con el teclado decenas de veces al día. Con `prefers-reduced-motion` se conserva solo la opacidad.

## Cómo actualizar la identidad

1. Colores: cambie los valores de `:root`, `[data-theme="dark"]` y `.zona-marca` en `src/app/globals.css`.
2. Logotipos y símbolo: sustituya los archivos de `public/marca/` (las rutas están en `src/lib/marca.ts`).
3. Tipografía: instale el paquete de Fontsource, cambie los `@import` del principio de `globals.css` e indíquela en `--font-sans`.
