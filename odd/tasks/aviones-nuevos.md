# Aviones nuevos · plus

- [x] Base limpia `bec73b3`. Respaldo en `build/revision/Plus-antes-aviones.html`.
- [ ] 1. Acrobático 2000, sustitución del deportivo, ajuste de mandos y velocidades por avión.
- [ ] 2. Cub clásico amarillo de 1300 mm, sin flaps.
- [ ] 3. T-28 de 1400 mm, flaps y tren triciclo extendido.

Cada fase requiere tipos, Vitest, servidor, comparación del Ranger y la Super Cub y revisión en Chromium.
El diferencial local usa `node --import ./tools/demo/hooks.mjs build/revision/aviones/base.ts`.
Compara las dimensiones y los 750 estados de 3 s desde trim con motor 50 %, alerón 8 % y profundidad 4 %.
Base verificada con npx tsc --noEmit, npx vitest run (1808 aprobadas, 3 omitidas) y npm run test:multijugador (11 casos confirmados con node --test --test-isolation=none multiplayer/server.test.mjs).
