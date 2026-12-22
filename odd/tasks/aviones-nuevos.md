# Aviones nuevos · plus

- [x] Base limpia `bec73b3`. Respaldo en `build/revision/Plus-antes-aviones.html`.
- [x] 1. Acrobático 2000, sustitución del deportivo, ajuste de mandos y velocidades por avión.
- [ ] 2. Cub clásico amarillo de 1300 mm, sin flaps.
- [ ] 3. T-28 de 1400 mm, flaps y tren triciclo extendido.

Cada fase requiere tipos, Vitest, servidor, comparación del Ranger y la Super Cub y revisión en Chromium.
El diferencial local usa `node --import ./tools/demo/hooks.mjs build/revision/aviones/base.ts`.
Compara las dimensiones y los 750 estados de 3 s desde trim con motor 50 %, alerón 8 % y profundidad 4 %.
Base verificada con npx tsc --noEmit, npx vitest run (1808 aprobadas, 3 omitidas) y npm run test:multijugador (11 casos confirmados con node --test --test-isolation=none multiplayer/server.test.mjs).

## Fase 1

Base y respaldo en `6c32c3e`. El Acrobático pasa a 2 m, 5,4 kg, 10S, 20 × 10, sin diedro ni flaps. Se conservaron los atlas deterministas del deportivo y se rehizo la pintura visible en el sombreador. Burbuja independiente y compensador solidario al timón. Alerón de 35 mm. Pérdida a 1 g de 9,39 m/s, trim de 23,29 m/s, empuje/peso de 1,50 y alabeo de 201,5 °/s a 15 m/s iniciales. Medidas reproducibles con `node --import ./tools/demo/hooks.mjs build/revision/aviones/metrics.ts`. Los ensayos locales y las capturas de Chromium están en `build/revision/aviones/` (prefijo 2).

Archivos de datos y calibración extra-300-2000, registry, geometry, extra, extra-skin, main, documentación y pruebas de unidad, escenario y render. La salida de las misiones usa velocidades por id. Se mantuvieron escuela y salas con el Ranger. El ensayo invertido amplía la búsqueda del mando conservando los criterios de equilibrio. El nuevo escenario fleet cubre despegue y toma desde final corta. Dos tiempos de espera al ejecutar la suite junto al navegador motivaron limitar los trabajadores.
Tipos y servidor 11/11 en verde. Tras ceder el control entre perfiles al verificar los PNG, npx vitest run --maxWorkers=4 --minWorkers=1 terminó con 1809 aprobadas y 3 omitidas. Diferencial idéntico y cinco vistas revisadas en Chromium.
