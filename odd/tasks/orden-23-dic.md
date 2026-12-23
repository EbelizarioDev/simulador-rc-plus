# Orden del 23 de diciembre de 2026
Rama `plus`. Tres entregas en orden, según `odd/HANDOFF.md`. Sin push ni publicación.

## Specs
S1. «Acrobático que sale despedido al girar muy rápido en el suelo». Hallazgo de origen: «el Acrobático en el suelo con un giro inicial de 6 rad/s a 6 m/s sale despedido a 94 m/s».
S2. «multijugador con todos los aviones»: «Multijugador con la variedad completa de aviones, no solo el ranger».
S3. «piezas perdidas visibles para los demás»: «Mostrar a los demás pilotos de una sala las piezas perdidas (cambia los datos del servidor)».
S4. «Vuelo nocturno y funcionalidad real de los focos de los modelos que tengan». Los focos deben alumbrar de verdad en los modelos que los tienen de serie, como el Ranger de 1800 mm, además de luces de navegación y estrobos.

## Tasks
T1 S1 · agente principal · hecho · la estela se acota siempre, como ya se hacía en aviones golpeados
T2 S2-S3 · pendiente
T3 S4 · pendiente

## Log
L1. «Lee odd/HANDOFF.md y continúa con el orden propuesto.»
L2. Causa de S1: el factor de estela sobre la cola divide por la velocidad axial. Cuando el avión se cruza a la marcha, esa velocidad pasa por cero y el momento de cabeceo se dispara. Afectaba a seis de los siete aviones (todos salvo el Ranger de 850), con NaN en varios.
L3. T1. RED 3 de 7 aviones, GREEN 7. Diferencial contra `1d80d56` en 7 aviones × 8 maniobras × aire en calma y con viento: 86 de 112 vuelos idénticos bit a bit; los otros 26 divergen en el paso exacto en que el aire llega a más de 60° del morro, nunca antes. En la versión anterior, despegar o rodar con viento cruzado de 2,5 m/s con esos mandos fijos podía terminar en NaN; ahora los 112 son finitos. Cambia una medida fijada, la dispersión con ráfagas de 3 m/s (102,07 → 97,62 m), por las semillas 4, 5 y 9.
