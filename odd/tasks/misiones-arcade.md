# Misiones arcade, avión deportivo y carrera multijugador

Bloque pedido el 22 de diciembre de 2026: funciones visibles para la gente. Rama `plus`. Lee hasta `## Log`.
Orden: misiones de aros, toma y limbo → globos y saquito → avión deportivo → carrera multijugador → entrega.

## Specs

- **S1** — "Menú Misiones: contrarreloj, precisión, limbo". Propuesta aceptada (L3):
  - Contrarreloj de aros: "Cuenta atrás, cronómetro, tiempos parciales en cada aro, penalización por aro fallado y récord".
  - Concurso de toma de precisión: "Varios intentos seguidos con las mismas condiciones, distancia a la diana y tabla de clasificación. Un rebote o una ida al aire penalizan."
  - Limbo: "Pasar bajo una barra cada vez más baja; si la tocas, el avión se rompe con el despiece que ya existe".
- **S2** — "Globos y bombardeo de saquito". Propuesta aceptada (L3):
  - Revienta globos: "Globos repartidos por el campo que estallan al tocarlos, con contador y tiempo".
  - Bombardeo de saquito: "Soltar un saquito con una tecla sobre una diana y puntuar por cercanía".
- **S3** — "Avión deportivo de ala baja". Propuesta aceptada (L3): "Deportivo de ala baja con hélice (estilo acrobático tipo Extra o Edge)", con el mismo modelo de hélice y tren. Al principio funciona en vuelo libre y en las misiones. La escuela y el multijugador siguen pensados para el Ranger. Modelo elegido por el piloto (L4): "Acrobático tipo Extra 300 (~1,2 m)".
- **S4** — "Carrera multijugador". Propuesta aceptada (L3): "salida sincronizada, vueltas y resultados, aprovechando las salas que ya existen".
- **S5** — Reglas del proyecto: textos en español sin nombres de marca (R8); el HTML portátil funciona sin conexión; pruebas por la interfaz pública; compilaciones de prueba fuera de `dist`; al terminar `npm run abrir`.

## Tasks

| ID | Specs | Ruta | Estado | Commit |
|---|---|---|---|---|
| T1 | S1, S5 | worker (context backstop) | hecho | 7fc8cba |
| T2 | S1, S5 | worker (context backstop) | hecho | f948f38 |
| T3 | S1, S5 | worker (context backstop) | hecho | 8127ce6 |
| T4 | S2, S5 | worker (context backstop) | hecho | eef7ba1 |
| T5 | S2, S5 | worker (context backstop) | hecho | 2ce5753 |
| T6 | S3, S5 | worker (context backstop) | hecho | 0853ca2 |
| T7 | S3, S5 | worker (context backstop) | hecho | db0fdcb |
| T8 | S4, S5 | worker (context backstop) | hecho | 5fec520 |
| T9 | S1–S5 | inline | hecho | (este commit) |

- T1: menú Misiones y contrarreloj de aros. Diseño: recorrido `sprint` «Contrarreloj» de 10 aros en `src/sim/rings.ts`; lógica pura en `src/sim/time-trial.ts` (total = transcurrido + 3 s por aro fallado, parciales, récord por menor total, rótulos 3-2-1-¡Ya!); cuenta atrás de 3 s con el vuelo en pausa que lo reanuda sola; pestaña «Misiones» en Práctica. Prueba roja: `tests/unit/time-trial.test.ts`.
- T2: concurso de toma de precisión. Rebote desde 5 cm (`CONTEST_BOUNCE_HEIGHT_M`), ajustable tras la prueba del piloto.
- T3: limbo con barra física (índice de obstáculos y despiece) y paso puntuado.
- T4: revienta globos. Mejoras posibles tras la prueba del piloto: pista al globo más cercano relativa al rumbo (hoy en puntos cardinales) y arranque sin pausa.
- T5: bombardeo de saquito. Tecla N (B son frenos y G viento) y botón táctil «Soltar».
- T6: avión deportivo, datos de vuelo y pruebas de física (sin registro: el registro va en T7). Medido: pérdida 7,38 m/s; crucero 19,6 m/s con 50 % de gas; vertical sostenida; alabeo a fondo 486 °/s frente a 101 °/s del Ranger, propio de recorridos 3D y muy nervioso con teclado: valorar recorrido reducido tras la prueba del piloto. Todas las cifras son estimaciones de clase (`docs/calibration/extra-300-1200.md`).
- T7: avión deportivo, modelo 3D, pintura, hangar y selector.
- T8: carrera multijugador sobre las salas existentes.
- T9: build, `dist/Simulador-RC-Plus.html`, README, `docs/plan-plus.md` y `odd/HANDOFF.md`.

## Log

- **L1** (piloto): "Revisa si no hay alguna otra feature pendiente. Quiero hacer cosas que la gente pueda ver, nuevos modelos tal vez, misiones más arcade sandbox, cosas así, propón que hacer"
- **L2** (piloto): "dale"
- **L4** (piloto): "Acrobático tipo Extra 300 (~1,2 m)".
- **L3** (piloto, selección múltiple): "Menú Misiones: contrarreloj, precisión, limbo", "Globos y bombardeo de saquito", "Avión deportivo de ala baja", "Carrera multijugador". Mapa de reutilización: aros en `src/sim/rings.ts` y `src/app/ring-practice.ts`; toma en `src/sim/landing-run.ts` y `src/app/landing-practice.ts`; obstáculos en `src/render/obstacles.ts`; despiece en `src/render/breakup.ts`; salas en `src/app/multiplayer.ts`; avión nuevo en `src/data/aircraft/registry.ts` y `ShapeProfile` en `src/render/geometry.ts`.
- **L5** (evidencia T7): Risk item 3. Verificador independiente no disponible (límite de créditos del piloto hasta el 28 dic 2026). En su lugar: diferencial Ranger/Cub (modelo y vuelo de 3 s) entre df9becf y el cambio, idéntico; suite 1798 aprobadas. Una ejecución concurrente falló `damage.test.ts` por carga y pasó sola y en la suite repetida.
- **L6** (evidencia T8): Risk item 4. Verificador independiente no disponible (mismo límite de créditos). Servidor 11/11, incluye reportes inválidos rechazados sin cambiar lo guardado y cliente antiguo; prueba local con dos clientes por HTTP. El parent sustituyó el préstamo del nombre `limboPost` por la entrada propia `racePylon` → 'Pilón'. Sin verificar: latencia y sincronía en redes reales, aspecto en navegador.
