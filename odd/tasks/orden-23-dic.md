# Orden del 23 de diciembre de 2026
Rama `plus`. Tres entregas en orden, según `odd/HANDOFF.md`. Sin push ni publicación.

## Specs
S1. «Acrobático que sale despedido al girar muy rápido en el suelo». Hallazgo de origen: «el Acrobático en el suelo con un giro inicial de 6 rad/s a 6 m/s sale despedido a 94 m/s».
S2. «multijugador con todos los aviones»: «Multijugador con la variedad completa de aviones, no solo el ranger».
S3. «piezas perdidas visibles para los demás»: «Mostrar a los demás pilotos de una sala las piezas perdidas (cambia los datos del servidor)».
S4. «Vuelo nocturno y funcionalidad real de los focos de los modelos que tengan». Los focos deben alumbrar de verdad en los modelos que los tienen de serie, como el Ranger de 1800 mm, además de luces de navegación y estrobos.
S5. Aspecto: «Cada persona debe de tener su propio piloto, y poder escoger características generales, sexo, color de piel, cabello y atuendos predefinidos de ropa». Se recuerda al cerrar el juego (confirmado).
S6. Lugar y vista: «Cada piloto debe de estar en su estación y tener la perspectiva desde su estación». En las salas los demás ven a tu piloto, cada uno en una estación distinta (confirmado).
S7. Guamúchil, sin estaciones: «en guamúchil podría ser en las gradas cada piloto al lado del otro, y rodar los aviones desde frente a las gradas al campo para volar». No usar la pista como lugar del piloto.

## Tasks
T1 S1 · agente principal · hecho · la estela se acota siempre, como ya se hacía en aviones golpeados
T2 S2-S3 · worker · hecho · avión de fábrica elegido en la sala, máscara de piezas perdidas, esferas de choque por avión, parrilla escalonada
T3 S4 · worker · en curso
T4 S5-S7 · pendiente, tras T3
T5 · corregir restos duplicados de un avión ajeno ya destruido (L7) · pendiente, tras T3

## Log
L1. «Lee odd/HANDOFF.md y continúa con el orden propuesto.»
L2. Causa de S1: el factor de estela sobre la cola divide por la velocidad axial. Cuando el avión se cruza a la marcha, esa velocidad pasa por cero y el momento de cabeceo se dispara. Afectaba a seis de los siete aviones (todos salvo el Ranger de 850), con NaN en varios.
L3. T1. RED 3 de 7 aviones, GREEN 7. Diferencial contra `1d80d56` en 7 aviones × 8 maniobras × aire en calma y con viento: 86 de 112 vuelos idénticos bit a bit; los otros 26 divergen en el paso exacto en que el aire llega a más de 60° del morro, nunca antes. En la versión anterior, despegar o rodar con viento cruzado de 2,5 m/s con esos mandos fijos podía terminar en NaN; ahora los 112 son finitos. Cambia una medida fijada, la dispersión con ráfagas de 3 m/s (102,07 → 97,62 m), por las semillas 4, 5 y 9.
L4. T2. RED 5 de servidor y 53 de Vitest; GREEN. Suite completa 2313 aprobadas y 3 omitidas con límite de 90 s por prueba (con el límite de 5 s hay tiempos agotados cuando la máquina está ocupada); servidor 16 de 16. 200 000 encuentros al azar entre dos Ranger de 1220 dan el mismo resultado que antes. Dos navegadores en una sala local, Super Cub y Acrobático: cada uno ve el modelo del otro, y la punta y el ala caídas (máscara inyectada). Capturas en `build/revision/salas/`. Límites: los puestos 2, 3, 6 y 7 salen 3 m más atrás en la carrera; la Super Cub ajena se ve siempre con su pintura normal; la hélice perdida no se comparte. **Antes de publicar en Sites hay que aplicar `drizzle/0002_aircraft.sql` a D1**: sin esas columnas falla cualquier sala.
L5. Decisiones de S4, del agente: noche como cuarta luz del campo; focos que alumbran solo donde el modelo ya los dibuja (Ranger de 850, Ranger de 1800 y Super Cub); navegación y estrobos donde ya se ven; Q los enciende y apaga; balizas de borde de pista. Las notas del proyecto solo confirman luces de serie en el Ranger de 1800: pendiente de que el piloto confirme los demás.
L6. «me dices como subir a sites todo ya que termines.» Guía al cierre; no es permiso para publicar.
L7. Verificación independiente de T2 sobre `795ba43`: S2 y S3 cumplidos, sin bloqueos. Con la migración 0002 aplicada, el servidor anterior sigue funcionando, así que conviene migrar antes de publicar. Por corregir cuando T3 libere `src/app/traffic.ts`: si un avión ajeno ya está destruido y llega después una pieza perdida, esa pieza cae por duplicado. Vitest terminó con 2313 aprobadas, pero salida 1 por dos avisos de comunicación del propio ejecutor (`onTaskUpdate`), probablemente por carga; se repite al cierre.
L8. Verificación independiente de T1 sobre `0d272ba`: S1 cumplido, sin bloqueos. 1018 recorridos por avión, sin NaN; vuelos idénticos hasta que el aire pasa de 60° del morro. Se añade la prueba de rodaje con viento cruzado de 5 m/s que propuso. Observación abierta: el Ranger de 850, muy ligero, aún puede girar deprisa desde parado con 5,8 m/s de viento cruzado y todo el motor (hasta 25,8 rad/s, siempre finito).
L9. «Cada persona debe de tener su propio piloto, y poder escoger características generales, sexo, color de piel, cabello y atuendos predefinidos de ropa. Cada piloto debe de estar en su estación y tener la perspectiva desde su estación (en caso de ser un mapa sin estación, solamente su spawn predeterminado). Nueva feature»
L10. Preguntas: 1) ¿los demás ven a tu piloto en las salas?; 2) ¿se guarda el aspecto al cerrar?; 3) ¿la subida a Sites espera a esta función? Respuesta: «1. Si 2. Si 3. Si, aun queda mucho uso, nos lo podemos costear. No estoy seguro de usar la misma salida predeterminada, porque en ese caso puede que sea en la misma pista, en guamúchil podría ser en las gradas cada piloto al lado del otro, y rodar los aviones desde frente a las gradas al campo para volar.»
