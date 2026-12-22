# Aviones nuevos · plus

- [x] Base limpia `bec73b3`. Respaldo en `build/revision/Plus-antes-aviones.html`.
- [x] 1. Acrobático 2000, sustitución del deportivo, ajuste de mandos y velocidades por avión.
- [x] 2. Cub clásico amarillo de 1300 mm, sin flaps.
- [x] 3. T-28 de 1400 mm, flaps y tren triciclo extendido.

Cada fase requiere tipos, Vitest, servidor, comparación del Ranger y la Super Cub y revisión en Chromium.
El diferencial local usa `node --import ./tools/demo/hooks.mjs build/revision/aviones/base.ts`.
Compara las dimensiones y los 750 estados de 3 s desde trim con motor 50 %, alerón 8 % y profundidad 4 %.
Base verificada con npx tsc --noEmit, npx vitest run (1808 aprobadas, 3 omitidas) y npm run test:multijugador (11 casos confirmados con node --test --test-isolation=none multiplayer/server.test.mjs).

## Fase 1

Base y respaldo en `6c32c3e`. El Acrobático pasa a 2 m, 5,4 kg, 10S, 20 × 10, sin diedro ni flaps. Se conservaron los atlas deterministas del deportivo y se rehizo la pintura visible en el sombreador. Burbuja independiente y compensador solidario al timón. Alerón de 35 mm. Pérdida a 1 g de 9,39 m/s, trim de 23,29 m/s, empuje/peso de 1,50 y alabeo de 201,5 °/s a 15 m/s iniciales. Medidas reproducibles con `node --import ./tools/demo/hooks.mjs build/revision/aviones/metrics.ts`. Los ensayos locales y las capturas de Chromium están en `build/revision/aviones/` (prefijo 2).

Archivos de datos y calibración extra-300-2000, registry, geometry, extra, extra-skin, main, documentación y pruebas de unidad, escenario y render. La salida de las misiones usa velocidades por id. Se mantuvieron escuela y salas con el Ranger. El ensayo invertido amplía la búsqueda del mando conservando los criterios de equilibrio. El nuevo escenario fleet cubre despegue y toma desde final corta. Dos tiempos de espera al ejecutar la suite junto al navegador motivaron limitar los trabajadores.
Tipos y servidor 11/11 en verde. Tras ceder el control entre perfiles al verificar los PNG, npx vitest run --maxWorkers=4 --minWorkers=1 terminó con 1809 aprobadas y 3 omitidas. Diferencial idéntico y cinco vistas revisadas en Chromium.

## Fase 2

Fase 1 en `8963d4e`. El J3 usa el esquema de la Super Cub a 1,30 m con 1,05 kg, bipala, sin flaps, rueda de cola y pendiente más suave tras la pérdida. Estimaciones y márgenes en `docs/calibration/j3-1300.md`. Pérdida de 6,93 m/s, trim de 10,91 m/s, empuje/peso 0,60 y alabeo de 62,4 °/s en el mismo ensayo. Con el menor empuje el ensayo de despegue usa seis segundos.

Datos y registro en src/data/aircraft, perfiles y materiales en geometry, airframe, airframe-paint, extra-skin, j3 y ranger, selector y misiones en selector y main. PNG y procedencia en src/assets/airframe. El generador de tools/art admite perfiles individuales. El script local de generación se ejecuta con `node node_modules/.pnpm/vite-node@3.2.4_*/node_modules/vite-node/vite-node.mjs build/revision/aviones/generate.ts` sobre el último perfil. Se probaron carga, configuración, geometría, material, mandos, R8, vuelo y selector. Tipos, servidor 11/11 y `npx vitest run --maxWorkers=5 --minWorkers=1` con 1812 aprobadas, tres omitidas. Comparación de dimensiones y vuelo idéntica. Capturas con prefijo 3. La primera vista mostró un hueco bajo la deriva y luces separadas de las puntas. Corregidos usando las secciones de la deriva y el centro de la punta.

## Fase 3

Fase 2 en `2836f8e`. Ficha V4 y estimaciones en `docs/calibration/t28-1400.md`. Warbird de 1400 × 1185 mm, 2450 g, tripala de 13 × 9, diedro visual de 5°, flaps y triciclo siempre extendido con horquilla direccional. Pérdida limpia de 9,62 m/s, trim de 19,37 m/s, empuje/peso 0,95 y alabeo de 156,2 °/s. El motor y la hélice están publicados. La curva de empuje, los recorridos y los coeficientes son estimados.

Se añadieron t28-1400.json, trojan.ts y tres PNG con procedencia. Se ampliaron registry, geometry (diedro opcional también en las bisagras), airframe, ranger, main y selector. Las pruebas cubren los cinco perfiles, equipos, animación de flaps, geometría, selector y R8. Capturas con prefijo 4.

## Corrección visual (Claude Code, 22 de diciembre de 2026)

GPT se detuvo por límite antes del commit de la fase 3. Su entrega exacta está en la rama `respaldo/aviones-gpt` y en `build/revision/Plus-respaldo-aviones-gpt.html`. El piloto pidió una cabina más pequeña en el T-28 y cuidado especial con el J3 y el T-28, que son para su papá.

- T-28: cabina, capó, diedro de 8°, deriva y aleta dorsal según el plano de tres vistas.
- J3: puntas y estabilizador redondos, tren en V con amortiguadores, cilindros, lomo y popa según el plano.
- Acrobático y T-28: deriva y timón sin hueco en la punta.
- Datos de vuelo sin cambios. 1 823 pruebas aprobadas, 3 omitidas; servidor 11/11 antes de la corrección visual; Ranger y Super Cub idénticos. Capturas con `node build/revision/aviones/shots.mjs`.
