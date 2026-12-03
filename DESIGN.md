# Margube Listas: dirección visual

Sistema visual **provisional**. No había recursos de marca de Margube en el repositorio, así que toda la identidad vive en tokens (`src/app/globals.css`) para sustituirla por la oficial sin tocar componentes.

## Sujeto y escena de uso

Margube Listas sirve a una consultora de eficiencia energética. Su equipo verifica expedientes, controla días contratados y pausas, y rinde cuentas a clientes industriales. Se usa durante jornadas largas, en oficina y con luz de día. Por eso el tema claro es el predeterminado. El tema oscuro está pensado para OLED: negro real de fondo y superficies apenas elevadas.

Modo (Impeccable): **Operate**. La marca se nota en los detalles precisos, no en la decoración.

## Color

| Token | Claro | Oscuro | Papel |
| --- | --- | --- | --- |
| `--canvas` | `#f3f5f6` | `#000000` | Fondo de la aplicación |
| `--surface` | `#ffffff` | `#0b0f11` | Tablas, formularios, paneles de lectura |
| `--ink` | `#12202a` | `#e8eef0` | Texto principal |
| `--brand` (petróleo Margube) | `#0e6670` | `#4fb8c1` | Acción principal, foco, progreso |
| `--amber` (kelvin) | `#9a5a06` | `#f0b45a` | Plazos ajustados, pausas |
| `--danger` | `#c23a2b` | `#f2796b` | Vencido, eliminar |

El petróleo une energía y agua (instalaciones térmicas) sin caer en el verde "eco" de categoría. El ámbar se reserva para el tiempo: plazos y pausas.

## Tipografía

Una sola familia, **Instrument Sans** (variable, autoalojada con Fontsource), con dos voces:

- **Texto**: ancho 100 %, 14–15 px, interlineado 1.5.
- **Medida**: ancho condensado (75–85 %), seminegrita y cifras tabulares. Se usa en títulos y en cifras de días y fechas. Es la voz de un instrumento de medida.

Escala: 12 · 13 · 14 · 16 · 20 · 26 · 34 px.

## Material: Liquid Glass

El cristal (`.glass`: translúcido, `backdrop-filter`, borde interior con reflejo) se reserva para lo que flota sobre el contenido: barra lateral, barra superior, navegación inferior móvil, popovers, menús, paleta de comandos, toasts y paneles. Las tablas, los formularios y las zonas de lectura usan superficie opaca. Una luz ambiental muy tenue detrás del marco da al cristal algo que refractar.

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

## Cómo sustituir la identidad

1. Cambie los valores de `:root` y `[data-theme="dark"]` en `src/app/globals.css`.
2. Cambie el logotipo en `src/components/layout/Logo.tsx` y en `public/favicon.svg`.
3. Para otra tipografía, instale su paquete de Fontsource e indíquela en `--font-sans`.
