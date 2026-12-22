# Sistema de diseño · Simulador RC Plus

Valores leídos del código. Fuentes: `src/app/plus.css`, `index.html`, `src/app/traffic.ts`.

## Colores

| Token | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `--glass` | `rgb(9 24 35 / 94%)` | Paneles sobre la vista 3D | `src/app/plus.css` |
| `--ice` | `#b3c9d6` | Texto secundario | `src/app/plus.css` |
| `--mint` | `#73f4ce` | Acción principal y selección | `src/app/plus.css` |
| `--hud-flag` | `#ff8b6b` | Avisos | `index.html` |

| Valor | Uso | Fuente |
| --- | --- | --- |
| `#10242c` | Texto sobre `--mint` | `src/app/plus.css` |
| `#0b1b28`, `#0b212f` | Fondos opacos | `src/app/plus.css` |
| `#102635f5` con borde `#57707f` | Botón secundario | `src/app/plus.css` |
| `#21453f` con borde `--mint` | Opción seleccionada | `src/app/plus.css` |
| `#ffdf92` | Puntuación | `src/app/plus.css` |
| `#e61920` `#ff791a` `#ffce18` `#69d629` `#00cfbf` `#2783ff` `#aa63ff` `#ff4792` | Colores del Ranger | `src/app/traffic.ts` |

## Tipografía

| Token | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `--ui` | `system-ui, sans-serif` | Toda la interfaz | `src/app/plus.css` |

Título de portada `clamp(32px,4vw,70px)`, interlínea 1.03 y espaciado -.045em. Cuerpo de 13 a 14 px, etiquetas de 11 a 12 px.

## Espaciado y bordes

| Token | Valor | Uso | Fuente |
| --- | --- | --- | --- |
| `--edge` | `clamp(10px, 1.5vw, 24px)` | Margen de pantalla | `src/app/plus.css` |
| `--line` | `1px solid #ffffff26` | Separadores | `src/app/plus.css` |

## Radio

7 a 9 px en controles, 12 a 13 px en paneles y botones grandes, 50 % en muestras y palancas. Fuente: `src/app/plus.css`.

## Sombras

`0 5px 22px #04111d25` en paneles y `0 16px 42px #03131f55` en capas elevadas. Fuente: `src/app/plus.css`.

## Movimiento

No hay duraciones ni curvas declaradas. Con `prefers-reduced-motion` se anulan transiciones y animaciones. Fuente: `src/app/plus.css`, `index.html`.

## Reglas de componentes

- Una sola acción `--mint` rellena por pantalla.
- Foco visible con contorno blanco.
- Textos en español y sin nombres de marca nuevos (regla R8).
