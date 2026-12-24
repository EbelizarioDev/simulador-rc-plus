# Retomar Simulador RC Plus

Revisión del 12 de diciembre de 2026 sobre `main` en `ccb57eb`. La copia anterior de este archivo describía M6. Se puede consultar con `git show ccb57eb:odd/HANDOFF.md`.

## Empezar en otra computadora

Requisitos: Git, Node 22 o posterior y pnpm (`npm install -g pnpm`). En WSL, Linux o macOS:

```bash
git clone -b desarrollo --single-branch https://github.com/EbelizarioDev/simulador-rc-plus.git
cd simulador-rc-plus
pnpm install
git fetch origin referencias && git archive FETCH_HEAD | tar x   # fotos, 212 MB, en build/diseno
npm run portable                                                 # crea dist/Simulador-RC-Plus.html
```

Los registros de Engram no viajan con el repo: todo lo necesario está en este archivo, en `docs/plan-plus.md` y en `odd/tasks/`. Lo primero de la lista es la herramienta de diagnóstico; el piloto debe decir qué falla.

## Dónde continuar

**23 de diciembre de 2026, 17:40 · Trabajo local subido a la rama `desarrollo`.** `main` y las páginas públicas siguen en `5d317f8`: **no publicar hasta que el piloto lo diga**.

- Dentro: F-16, Twin Otter de 1450 mm, V1 del Super Cub retirado de la flota y correcciones de #3, #4 y #5. Los issues siguen abiertos en GitHub. Tareas: [modelos y presa](tasks/modelos-y-presa.md) y [tutoriales](tasks/tutoriales.md).
- Al publicar, página y servidor de salas van juntos: el servidor anterior rechaza los aviones nuevos.
- **Primero en la siguiente sesión (piloto, 23 de diciembre de 2026):** «Corregir la herramienta de diagnóstico y activar o desactivar el mensaje según gusto». Interpretación por confirmar: el aviso con diagnóstico que sale tras un choque o daño («Sin hélice» y su explicación), con un interruptor recordado para mostrarlo u ocultarlo. Falta que diga qué falla. Ya se había visto que en pantallas estrechas «Impacto» tapa parte de ese aviso.
- **Falta del #5:** un avión derecho y sin ruedas se hunde de 3 a 11 cm. Plan: usar los puntos de `src/data/damage/lying.json` a cualquier inclinación cuando faltan ruedas o el tren está recogido; medir también la panza así; ajustar `readings.ts`, que lo daría por volando; juzgar el golpe por la velocidad de descenso al tocar; comparar frenada, carga y daño antes y después.
- **Falta en salas:** los demás no ven parado el motor cortado del Twin Otter; hay que ampliar la pose.
- **Tutoriales guiados completos** en `src/app/tutorial/`: primer vuelo, menús, Taller y Actividades, con «?», Pausa y ☰ Opciones siempre visibles. Probados en navegador a teclado y a toques. Faltan: celular real, mando y radio, girar el teléfono a mitad de un tutorial. Si cambia la física, repetir `tutorial-assist` y `tutorial-first-flight`.
- Orden siguiente: cerrar el #5, presa, AeroScout S 2 de 1,1 m y el resto de la sección 5 del [plan](../docs/plan-plus.md).
- **Fotos de referencia en la rama `referencias`**, con permiso del piloto y ya aprobadas: no volver a preguntar si sirven. Para ponerlas en su sitio tras clonar: ver «Empezar en otra computadora». Quedan en `build/diseno`; empieza por `build/diseno/GUIA.md`. No se copian al simulador ni a `main`.
- **Para empezar la presa:** `build/diseno/presa/` y las entradas L6 a L8 de [modelos y presa](tasks/modelos-y-presa.md): medidas, recorrido, zonas de salida y rampa.

**23 de diciembre de 2026 · Aviones y presa.** [Tareas y referencias](tasks/modelos-y-presa.md). Extra 300, los dos Mustang P-51D y Super Cub V2 están en Pages (`5d317f8`, ejecución `51445530289`) y Sites v7 (`51849a2`, informe `build/sites/resultado-v7.md`). Sala privada probada por HTTP con el Mustang 1450 y el V2. Copia jugable: `build/revision/respaldo-5d317f8/Simulador-RC-Plus.html`. Tras la pausa, continuar en `build/worktrees/f16` (`plus-f16`, `5cf3a0f`), después `build/worktrees/otter` (`plus-otter`, `6eb4f8b`). No sustituir el HTML hasta verificar el siguiente modelo. Luego presa e incidencias #3, #4 y #5.

**23 de diciembre de 2026 · Hora del día en el inicio y volumen.** Publicado con el Super Cub. «Hora del día» (mañana, atardecer/amanecer, noche) junto a «Salida», sincronizada con Práctica → Campo. Deslizador «Volumen» en la flecha «Opciones de vuelo», con el 100 % igual al sonido de antes y recordado por el navegador (`src/app/volume.ts`). Capturas en `build/revision/hora/`; en teléfono horizontal no se llegó a capturar el panel del volumen. HTML en `dist`, copia anterior en `build/revision/pre-volumen/dist`. Idea nueva anotada: editar las teclas.

**23 de diciembre de 2026 · Entrega: salas con todos los aviones, noche y pilotos.** Rama `plus`; código en `c7f8966`. Specs, pruebas y límites en [orden-23-dic](tasks/orden-23-dic.md).

- Corregido el avión despedido al girar o rodar con viento cruzado (`0d272ba`). Salas con los siete aviones y piezas perdidas visibles (`795ba43`). «Noche» con focos reales, tecla Q (`9f33348`). Piloto propio, 8 estaciones y fila frente a las gradas de Guamúchil (`c7f8966`).
- TypeScript limpio, 2391 pruebas aprobadas y 3 omitidas con `--testTimeout=90000`, servidor 18 de 18. Cuatro verificaciones independientes sin bloqueos. HTML en `dist/Simulador-RC-Plus.html`, copia anterior en `build/revision/pre-pilotos/dist`.
- **Publicado el 23 de diciembre con permiso del piloto.** GitHub Pages desde `main` en `d5f2008`, con el JavaScript idéntico al local. Sites en la **versión 5**, subida por Codex: versión `appgprj_6b29581979cc81919c03468c168ed410~appgver_c1ff4b7aa8bc81918b84ee96fdc68d9d`, despliegue `appgdep_6b2c1910050c8191a3a4e03bf598df01`, commit de Sites `bb6602b` sobre `b19df7f`. Sites aplicó `0002_aircraft.sql` y `0003_look.sql` antes de activar el Worker. Dos pruebas por HTTP en salas privadas, de Codex y del agente principal: cada piloto recibe avión, aspecto y piezas perdidas del otro. Informe en `build/sites/resultado-v5.md`.
- Codex puede recibir encargos con `codex queue --thread <sesión> --message <texto> --resume`.
- Pendiente del piloto: volar de noche y en una sala con varios pilotos y mirar la fluidez; decir si los focos y luces de cada modelo son los reales.
- Después: luces del taller y kit de LED, Mustang P-51 (referencias en `build/diseno/p51/`), F-16 con ducted fan, issues #3 y #4. Todo en la sección 5 de `docs/plan-plus.md`.

**23 de diciembre de 2026 · Daño por piezas.** Hecho en el fork `FastaRequiem` (PR #2) desde `0fb84f0` y unido a `plus` el 23 de diciembre. Detalle, decisiones y pruebas en [dano-por-piezas](tasks/dano-por-piezas.md).

- Los choques empujan el avión y lo giran hacia el obstáculo (`443f503`). Según la velocidad se arranca la punta, el ala, medio estabilizador o una rueda, con su efecto en vuelo y apoyo en la panza. En el Ranger de 1220 mm, punta desde unos 5 m/s, ala desde 8 y destrucción desde unos 7 si pega el morro de lleno (como antes) o 15 si solo pega un ala; los demás aviones aguantan más, hasta 18–20 en el ala. Umbrales provisionales.
- Sin esferas rojas: piezas cortadas y restos en el campo hasta R en los siete aviones (`488cc3e`). Capturas en `build/dano/capturas/`, hechas con el corte al 72 % de la semiala; ahora es al 80 %.
- El HTML anterior queda en `build/revision/pre-dano-por-piezas/`.
- Pendiente del piloto: volarlo, ajustar las velocidades de rotura y el giro a 3–4 m/s, que aún puede ser de media vuelta, y autorizar push y PR hacia `EbelizarioDev`. Después, el efecto de los flaps.
- Esta máquina no tiene identidad de Git configurada: los commits usan la misma del historial, `EbelizarioDev`.

**23 de diciembre de 2026 · Fork unido y siguiente sesión.** PR #2 unido en `37f244d`. Con permiso del piloto se subió a `plus` y `main` en `8a7ba2d`; GitHub Pages publicado y comprobado, PR cerrado como unido. Sites sigue en la versión 4.

- Comprobado aquí: TypeScript, 2252 pruebas aprobadas y 3 omitidas, 11 de servidor, vuelo sin choques idéntico. En Chromium: choque lento contra la base de una estación sin daño, ala derecha arrancada en la portería a unos 7 m/s y destrucción total a 51 km/h. Capturas en `build/revision/piezas/`. HTML en `dist`, copia anterior en `build/revision/pre-piezas-MDvD/dist`.
- Defecto visual visto: en pantallas estrechas el cartel «Impacto» tapa parte del aviso «Sin hélice» y su diagnóstico.
- Orden propuesto: 1) Acrobático que sale despedido al girar muy rápido en el suelo; 2) multijugador con todos los aviones y piezas perdidas visibles para los demás; 3) vuelo nocturno. El sonido de motores, con el piloto escuchando.

**22 de diciembre de 2026 · `plus` unida a `main` y publicada en GitHub Pages** con permiso del piloto, en `0fb84f0`. La página pública ya muestra la versión nueva. Sites sigue en la versión 4; el piloto la actualizará con Codex desde su casa. Se sigue trabajando en `plus`; todo lo que entra en `main` se publica.

**22 de diciembre de 2026 · Puntos de salida y corte del motor.** Detalle en [puntos-aparicion](tasks/puntos-aparicion.md).

- El motor se para al agotar batería o combustible en todos los aviones (`ba9f523`): empuje, hélice, sonido y lectura.
- Ocho lugares de salida por campo, en el inicio y en Práctica → Campo; R vuelve al elegido (`95fb9aa`). En las salas, zona elegida y lugar propio según el número de piloto, sin cambios en el servidor. La carrera, las lecciones y las misiones conservan su salida.
- TypeScript, 2141 pruebas aprobadas y 3 omitidas, 11 de servidor. Dos navegadores en una sala local. Revisión independiente sin bloqueos.
- Prototipo en `dist/Simulador-RC-Plus.html`, copia anterior en `build/revision/pre-aparicion-zX3B/dist`. Pendiente del piloto: volarlo, mapa pequeño para elegir el punto, actualizar Sites. Pidió recordar el punto al cerrar (hecho) y subir `plus` a GitHub.
- Después: silenciador del Ranger de 1220 al costado del capó, salida con poco combustible (Práctica → Ajustes) y casillas de flaps y frenos. **Siguiente sesión: nuevo modelo de daños por piezas**, primero de la sección 5 de `docs/plan-plus.md`; el piloto ya confirmó la lámina, con el control de profundidad solo parcial tras un golpe de cola. Luego, sonido de motores. Su reloj va una hora por detrás del de esta máquina.

**22 de diciembre de 2026 · Daños progresivos y silenciador nitro.** Rama `plus`, solo en local: la versión 4 de Sites es anterior. Detalle y pruebas en [danos-progresivos](tasks/danos-progresivos.md).

- El daño depende de la velocidad perpendicular al obstáculo, la zona, el avión y el material (`0a79247`). El tren puede romperse sin destruir el avión. Umbrales provisionales, por ajustar con pilotos: en el Ranger de 1220 mm, daño de ala desde unos 3,6 m/s y destrucción hacia 11 m/s. El avión no rebota contra los objetos. El choque entre pilotos no cambia.
- Silenciador metálico exterior solo con motor nitro, con el humo saliendo del tubo (`b808838`, `4e7e485`). Capturas en `build/revision/danos/`.
- TypeScript correcto, 2123 pruebas aprobadas y 3 omitidas, 11 de servidor aprobadas, revisión independiente sin bloqueos.
- Prototipo en `dist/Simulador-RC-Plus.html`. Copia anterior en `build/revision/pre-danos-eQLd/dist`. Pendiente: que el piloto lo vuele, decidir si se sube la rama `plus` a GitHub y si se actualiza Sites.

**22 de diciembre de 2026 · Sites, versión 4 publicada y verificada.** El piloto autorizó esta actualización del [sitio multijugador público](https://ranger-rc-plus.jokeybutterfly4.chatgpt.site). Se conservaron el proyecto, el enlace, el acceso público y las versiones 1 a 3. Esta entrega sustituye las notas anteriores sobre la carrera pendiente de publicación. Sin cambios en GitHub.

- Fuente preparada en `build/sites/plus-cca350b-tsIO`. En `build/sites/ranger` se conservó el comando de compilación del Worker. Commit de Sites `b19df7f74c592f6cd594bc0033a2a5e4c447cffc`, hijo de `bdc0a4e`. Versión `appgprj_6b29581979cc81919c03468c168ed410~appgver_18256e7b4bf08191869f29076c293931`. Despliegue `appgdep_6b2b0498028c819182d101539390c8df` con estado `succeeded`.
- TypeScript y 11 pruebas del servidor aprobadas. Worker idéntico al preparado. Se incluyó `drizzle/0001_race.sql` y se confirmó que D1 conserva `pilots` y ahora contiene `races`. Tras la propagación, el módulo JavaScript público coincidió byte por byte con el preparado.
- Prueba por HTTP en producción en sala privada con dos pilotos temporales. Ambos recibieron la misma salida de 5 s para 3 vueltas. La carrera arrancó y terminó con dos retiros registrados. Ambas sesiones se cerraron. Siguiente paso sugerido, volar las tres vueltas desde dos dispositivos y comprobar la clasificación en pantalla.
- Prototipo local sin cambios en `dist/Simulador-RC-Plus.html`. Se solicitó la apertura a Windows con `npm run abrir`. Sin revisión visual en esta sesión.

**22 de diciembre de 2026 · Versión para pruebas de usuarios.** Rama `plus`, perfil Premium-Full. [Selector, piezas y HUD](tasks/selector-y-piezas.md) contiene S1–S15 y los cambios por tarea.

- Integrado en `db5906a`: tablero, actividades, vuelta al inicio, taller, motores, combustible, humo, flaps y tres Ranger. El 1220 se redibujó con el manual V2 y fotografías; la comparación de vuelo coincide byte por byte con la referencia. Las ruedas conservan los puntos de apoyo de la simulación y están algo más juntas que en el avión real. Detalles en `docs/adr/0008-ranger-family-of-three-airframes.md`.
- La flecha superior derecha sustituye a «Más». Sin barra, diez opciones inicialmente desmarcadas, guardadas en el navegador si lo permite. Las alertas son independientes. No unir `plus-hud`: era una prueba provisional anterior a S15.
- Copia anterior: `build/revision/dist-anterior-5lDc/`. Capturas de la interfaz en `build/revision/hud/` y comparaciones de los tres Ranger en `build/revision/aviones/real-*.png`.
- TypeScript correcto, 2104 pruebas aprobadas y 3 omitidas por la variante de cabina, 11 de servidor aprobadas. La revisión independiente no encontró bloqueos. `npm run build` produjo `dist/Simulador-RC-Plus.html` (1 433 762 bytes), idéntico a la compilación de prueba. No abrir la entrega sin que el piloto lo pida. Probar después con el piloto: sonido, rendimiento en equipos reales, mando y sensaciones del entrenador. Las salas se comprobaron con servidor simulado.

Reglas vigentes: no hacer push ni publicar en Sites; ninguna marca visible; Ranger de 1220 y Super Cub sin cambios salvo lo pedido; escuela y salas con el Ranger de 1220 de fábrica; anotar cada idea nueva en la sección 5 de `docs/plan-plus.md`; no probar ni describir los sonidos como comprobados, porque nadie los ha oído.

Decisión abierta del piloto: aplicar o no al 850 los recorridos de mando de su manual, unas tres veces mayores. Se le recomendó volarlo antes como está.

En paralelo, el piloto puede tener a Codex en `~/repos/simulador-rc-plus-presa`, rama `plus-presa`: escenario de la presa Eustaquio Buelna, solo visual. Se revisa antes de unir.

Se retiraron las tres copias de trabajo temporales tras la integración.

**22 de diciembre de 2026 · Acrobático 2000, Cub clásico y T-28.** Los tres aviones nuevos están en el selector. Detalle, cifras y respaldo en [aviones-nuevos](tasks/aviones-nuevos.md). Siguiente, tras la revisión del piloto: menú de inicio (Vuelo libre, Actividades, volver al inicio), HUD en móvil, taller con flechas, Ranger de 850 y 1800 mm con piezas.

**22 de diciembre de 2026 · Misiones arcade, Acrobático 1200 y carrera multijugador.** Seguimiento completo en [misiones-arcade](tasks/misiones-arcade.md), con un commit por tarea en `plus`.

- Práctica → **Misiones**: Contrarreloj (10 aros, cuenta atrás, parciales y +3 s por aro fallado), Concurso de toma (5 intentos con viento idéntico, diana, −25 por rebote desde 5 cm y −50 por ida al aire), Limbo (barra de 6 m a 1,5 m que rompe el avión), Revienta globos (12 globos, contador y tiempo) y Bombardeo de saquito (tecla N o botón «Soltar», anillos de 2/5/10 m).
- **Acrobático 1200**, estilo Extra 300, en el selector y el hangar. Datos de vuelo estimados para la clase en `docs/calibration/extra-300-1200.md`: pérdida 7,4 m/s, vertical sostenida y alabeo a fondo de 486 °/s (muy nervioso con teclado). Escuela y salas siguen con el Ranger.
- **Carrera** en las salas: 3 vueltas entre dos pilones, salida sincronizada de 5 s con el reloj del servidor y tabla de resultados. Migración aditiva `drizzle/0001_race.sql`. **No publicado en Sites**: la versión pública sigue sin carrera.
- Comprobaciones. Tipos, 1 808 pruebas aprobadas y tres omitidas, servidor 11/11 y prueba local con dos clientes por HTTP. Diferencial del Ranger y la Cub idéntico antes y después del tercer avión. Verificador independiente no disponible por el límite de créditos del piloto hasta el 28 de diciembre. Sin revisión visual en navegador.
- HTML en `dist/Simulador-RC-Plus.html` (1 286 991 bytes), respaldos en `build/revision/Plus-misiones.html` y `build/revision/Plus-antes-misiones.html`.
- Siguiente. Que el piloto vuele las cinco misiones y el Acrobático y ajuste el umbral de rebote, la pista de los globos (hoy en puntos cardinales) y el recorrido del alabeo. Para publicar: `git push origin plus` desde su terminal y, si quiere la carrera en línea, actualizar Sites con la migración nueva.

**22 de diciembre de 2026 · Perfil predeterminado para mando Xbox.** Decisiones del piloto: Mode 2 y activación automática cuando no hay calibración.

- `src/app/xbox-profile.ts`. Un mando que el navegador reporta con `mapping: 'standard'` se adopta al conectarlo, con el perfil «Mando estándar · Mode 2». Stick izquierdo: eje 1 invertido para el motor (arriba sube) y eje 0 para el timón. Stick derecho: eje 2 para alerones y eje 3 para profundidad (atrás, morro arriba, igual que el táctil). Zona muerta del 12 %, con reescalado del recorrido, solo para ese mando, porque el motor de consola se integra y una deriva en reposo lo haría subir solo. Una copia guardada desde `I` para ese mando tiene prioridad. Calibrar reemplaza el perfil y elegir Teclado lo apaga durante la sesión. Solo se consulta el almacenamiento cuando cambia el conjunto de mandos conectados. La regla R8 impide nombres de marca en textos visibles, por eso el perfil se llama «Mando estándar».
- Comprobaciones. Tipos y 1 703 pruebas aprobadas, tres omitidas, incluidas 9 nuevas en `tests/render/xbox-profile.test.ts`. No se probó con un mando físico en esta sesión.
- En espera de confirmación del piloto (no puede probarlo por ahora). Siguiente. Que el piloto conecte su mando sin calibrar y confirme el sentido de los cuatro ejes, que el motor no suba solo en reposo y que una calibración guardada siga ganando.
- Relieve rodable analizado y descartado por ahora (decisión del piloto). Las laderas ya rompen el avión vía `src/render/obstacles.ts`, pero no lo sostienen. Rodar sobre ellas exige una superficie física compartida: `GROUND_PLANE_Z` y la normal `UP` en `src/core/ground.ts`, la proyección a `z=0` en `src/core/damage.ts`, el efecto suelo y la telemetría, la sombra de contacto, el HUD y las pruebas de pista. El relieve está a cientos de metros, salvo las mesetas de Mesa Colorada, a ~200 m. Si se retoma, primer alcance propuesto: relieve rodable en un campo, con la pista exactamente a cero, sacando del detector fatal las caras rodables. Tamaño mediano, riesgo alto por compartir el solver con la pista.
- Desviaciones 7.2, 7.6 y 7.8 analizadas y sin cambios. 7.2 y 7.8 esperan mediciones reales del piloto: ascenso cronometrado con rpm y carrera de despegue. 7.6 se propone aceptarla, porque viene del ajuste deliberado de profundidad de 0,50 a 0,70.

**21 de diciembre de 2026 · Colisiones con los objetos del campo.** [Versión publicada en Sites](https://ranger-rc-plus.jokeybutterfly4.chatgpt.site) con el mismo acceso público. Versión `appgprj_6b29581979cc81919c03468c168ed410~appgver_561899dda2a08191b98d0d4caf9c20db`, commit del repositorio de Sites `bdc0a4e053d1a7d4b82d98ea4eebaaf96f4f11a7`.

- `src/render/obstacles.ts` obtiene los obstáculos de las mallas visibles, las instancias, los vehículos y sus desplazamientos, las porterías y sus redes, las instalaciones, la vegetación y las laderas. Se reconstruye el índice al cambiar de campo. El paso de vuelo de 4 ms compara el recorrido de las partes del avión con los objetos cercanos. Un contacto rompe el avión, identifica el objeto en el aviso local y comunica la rotura en la sala. Separación lateral de salida ajustada a 1,45 m para librar las luces de Mesa Colorada.
- Límites. Volúmenes aproximados para las partes del avión y las copas. Las redes se tratan como superficies continuas. Marcas, sombras y guías quedan fuera de las colisiones, y el suelo sigue plano. Los restos son visuales. Los objetos del escenario permanecen intactos.
- Comprobaciones. Tipos, build, 1 694 pruebas aprobadas, tres omitidas, pruebas de servidor y 17 del informe físico aprobadas. Chromium local con cuatro clientes adicionales en Guamúchil. En el quinto puesto, al 40 % de motor, el ala pegó en el poste a 43 km/h, a 65,92 m de la salida. Se recibió la rotura en las cuatro sesiones y se comprobó el reinicio. Captura en `build/revision/obstaculos/porteria.png`. Se confirmó que el JavaScript público coincide con el probado.
- Confirmación del piloto, 22 de diciembre de 2026. Los golpes contra los objetos del campo funcionan en su navegador. El vuelo con mando funciona sin problemas, 1080p va fluido y ya hubo pruebas con otras personas. Siguiente pedido: un perfil de mando predeterminado con los ejes base de un control de Xbox.
- HTML final en `dist/Simulador-RC-Plus.html`, respaldos en `build/revision/Plus-obstaculos.html` y `build/revision/Plus-antes-obstaculos.html`. Apertura solicitada a Windows, revisión visual en Chromium de prueba. Siguiente paso sugerido para el piloto, contrastar los roces de las puntas en las copas y porterías con los vuelos que acostumbra hacer.

## Entrega multijugador anterior

**21 de diciembre de 2026 · Ranger en Sites.** [Simulador RC Plus multijugador](https://ranger-rc-plus.jokeybutterfly4.chatgpt.site) publicado con acceso para cualquiera con el enlace, como pidió el piloto. Versión de Sites `appgprj_6b29581979cc81919c03468c168ed410~appgver_6c6b93f07fc8819196f7ffe4461caab5`. El checkout de Sites está en `build/sites/ranger`, con su propio Git y manifiesto. El repositorio principal conserva el código fuente y la compilación habitual para Pages y el HTML portátil. Para actualizar Sites, conservar su manifiesto e historial, copiar las fuentes actualizadas y usar `npm run build:sites` como build del Worker. No se publicó en GitHub.

- Ocho pinturas en la vista 3D y el menú Avión. Salas públicas o por invitación de hasta ocho Ranger, posiciones de salida independientes, indicativos, distancias, puntos en el mapa y cuatro mensajes rápidos. En el modo en línea se comparten campo, aviones e impactos. La meteorología y las prácticas son locales.
- Colisiones entre aviones por barrido de esferas en las alas, fuselaje y cola sobre las muestras solapadas. El servidor registra el golpe para ambos pilotos y excluye trayectorias de vuelos anteriores. Las piezas usan los modelos existentes con gravedad, arrastre y rebote visual. Los impactos fuertes contra el suelo pueden destruir el avión. R o Volver a pista lo reponen.
- Limitaciones. Se intercambian muestras por HTTP con D1, con interpolación visual y caducidad tras 30 s sin actualizaciones. Puede haber retardo o contactos perdidos. Los fragmentos no dañan otros aviones. Los objetos decorativos siguen sin colisión. El código de sala privada da acceso a quien lo tenga.
- Comprobado en Chromium local con dos sesiones, color ocupado, invitación móvil, mensajes, choque en pista contra un segundo cliente de prueba y reinicio. Probada la API publicada con dos sesiones temporales privadas, colores y colisión en altura. Ambas sesiones cerradas. Tipos, compilación, 1 687 pruebas de Vitest aprobadas, tres omitidas, seis del servidor y 17 del informe físico aprobadas. Persisten las desviaciones históricas 7.2, 7.6 y 7.8.
- Prototipo en `dist/Simulador-RC-Plus.html`. El botón Multijugador abre Sites y el vuelo individual funciona sin conexión. Se solicitó la apertura a Windows con `WSL_DISTRO_NAME=Ubuntu npm run abrir`. La comprobación visual se hizo en Chromium de prueba. Respaldos en `build/revision/Plus-antes-multijugador.html` y `build/revision/Plus-multijugador.html`.
- Siguiente paso recomendado. Volar con varios dispositivos y redes distintas para medir latencia y comprobar el ajuste del contacto de punta de ala. Para desarrollo local usar `npm run multijugador` y `npm run test:multijugador`.

## Sesiones anteriores

**Cabina de la Super Cub según las fotos, 14 de diciembre de 2026, 3 a. m. (Claude Code).** El piloto mandó dos fotos de producto del FMS 1700 (lateral y tres cuartos; no quedaron en disco) porque la cabina no se parecía.

- **Qué cambió**. Solo pintura, en el sombreador de `src/render/cub-skin.ts`: ventanas laterales calcadas del dibujo del kit (manual p. 3, fig. A), corridas 29 mm hacia delante para quedar bajo el ala actual. Alféizar a 14 mm y cabecero a 81 mm sobre el eje del motor, poste A inclinado, dos postes de puerta y ventana trasera en «D» que termina 130 mm detrás del CG, antes del borde de salida (antes llegaba a 194 mm, con un panel de más). El parabrisas baja hasta el capó. El águila lateral baja 22 mm para que su cabeza asome bajo el cristal; montañas, franja y matrícula siguen igual. Geometría y física sin cambios.
- **Verificación**. `tsc` sin errores, 1684 pruebas aprobadas, tres omitidas. Capturas ortográficas (vista Cotas) y 3D en `build/supercub-ref/cabina/` con `node build/guamuchil/browser/browse.mjs cubortho ../supercub-ref/cabina` (y `cubside`, `VIEWS=three`).
- **Entrega**. `dist/Simulador-RC-Plus.html`, respaldo `build/revision/Plus-Cub-cabina.html`. Apertura pedida a Windows; falta la confirmación visual del piloto.
- **Git**. Commits `a53e585` (Guamúchil, K, Y, Super Cub FMS y README) y el de la cabina, con la identidad del piloto. El push falla desde la sesión sin credenciales: el piloto debe correr `git push origin main` en su terminal.
- **Siguiente**. Que el piloto compare con sus fotos. Pendiente posible: en las fotos la llanta se ve más chica respecto al fuselaje que 159 mm, y la franja sobre las ventanas (asiento del ala, 38 mm) se ve gris en la foto.

**Super Cub corregida, 14 de diciembre de 2026, 3 a. m. (Claude Code).** El piloto alterna Claude Code y Codex según los límites de uso. Esta memoria y los documentos enlazados son el punto de relevo.

- **Pedido y estado**. El piloto pidió llantas de 159 mm pero más delgadas y un fuselaje corregido. Hecho y entregado en `dist/Simulador-RC-Plus.html` (respaldo `build/revision/Plus-Cub-FMS.html`; la versión previa, con Guamúchil y sin este cambio, en `build/revision/Plus-Guamuchil.html`).
- **Qué cambió**. Ancho de llanta de 71,5 a 50,8 mm. Parte superior del fuselaje según la silueta del kit FMS: capó bajo, techo a 120 mm, lomo trasero que baja justo detrás del ala. Sin cambios físicos. Detalle, cifras y pendientes en [referencias del Super Cub](../docs/supercub-referencias.md).
- **Verificación**. `tsc` sin errores y 1684 pruebas aprobadas, tres omitidas. Se reajustaron cifras de forma fijadas; los comentarios explican cada una.
- **Apertura**. Se pidió a Windows con `WSL_DISTRO_NAME=Ubuntu npm run abrir`. Falta la confirmación visual del piloto.
- **Siguiente**. Resuelto: README actualizado y cabina ajustada (ver arriba).

**Entrega del 14 de diciembre de 2026, madrugada, Chihuahua.** Sesión retomada con Claude Code tras el trabajo de Codex de la noche del 13. Sin commit todavía: todo está en el árbol de trabajo sobre `01916dd`, que tampoco está en `origin/main` (última consulta: `ccb57eb`).

- **Incluido**. Campo Guamúchil · COBAES 21 (cancha 96 × 58 m, porterías, gradas, árboles, sierra, estacionamiento y minimapa). Posición del piloto con K (mapa, a pie, vista RC) y figura del piloto en escena; la cámara J y el sonido usan ese punto. Emergencias en vuelo libre con Y y la pestaña Fallos: corte, motor al 35 %, alerones bloqueados y planeo desde 21 m con corte a los 3 s, reproducible al retroceder; la repetición y el CSV marcan cada cambio. «Conservar suelo en vista J», desactivado por defecto. Super Cub N3817Z con marcas redibujadas desde las cuatro vistas. Hangar con vista Vientre, marca de CG y recorrido en mm. Selección de avión y campo en la pantalla de inicio.
- **Cambio físico**. Recorridos de la Super Cub tomados del manual FMS FMM110PF p. 9: alerones 12/16, elevador 14/18, timón 20/28 mm (antes 11/14, 14/21, 17/21 estimados). Las cuerdas siguen estimadas. Falta contrastar con el piloto.
- **Medición de «Conservar suelo»** (`build/guamuchil/medidas.json`, `measure.mjs`). Aproximación de ejemplo del Ranger, 8,93 s: con zoom habitual la pista sale del encuadre 5,8 s en 1920 × 1080, 1280 × 720 y 812 × 375, y 3,72 s en 390 × 844. Con la opción, 0 s y sin recortar puntas. Sin zoom también 0 s, con el avión mucho más pequeño. Solo indica que parte de la pista entra en el encuadre.
- **Verificación**. `tsc` sin errores y 1684 pruebas aprobadas en 99 archivos, tres omitidas. `dist/Simulador-RC-Plus.html` regenerado (1 172 292 bytes) y respaldado en `build/revision/Plus-Guamuchil.html`. La entrega anterior sigue en `build/revision/Plus-Cub-escuela.html`. Capturas automáticas de Codex en `build/guamuchil/` (mobile1, mobile2, flying, emergency1), sin revisar a mano.
- **Apertura**. En esta sesión `WSL_DISTRO_NAME` no estaba definido y `npm run abrir` intentó `xdg-open`. Con `WSL_DISTRO_NAME=Ubuntu npm run abrir` se pidió la apertura a Windows. Falta la confirmación visual del piloto.
- **Siguiente paso**. Que el piloto vuele Guamúchil, K, Y y «Conservar suelo» en su navegador y la Super Cub con los recorridos nuevos. Después actualizar README (controles K e Y, campo nuevo), hacer commit y `git push origin main` desde una terminal con credenciales.

**13 de diciembre de 2026, hora de Chihuahua.** El piloto pidió estudiar los comentarios sobre RealFlight y Aerofly RC y proponer ideas. [Resumen, fuentes y pruebas de cámara y aterrizaje](../docs/feedback-pilotos-rc.md). La propuesta para el próximo bloque es practicar tres tomas con el Ranger, conservar una referencia de la pista en la vista J y vincular una observación a la repetición. Queda por decidir la implementación. La demo de `01916dd` sigue intacta. Publicación pendiente de acceso a GitHub.

El informe interactivo local está en `build/revision/Feedback-RC-Plus.html`. Compara tres encuadres en cinco instantes y muestra las trayectorias de tres de los nueve ensayos programados de redondeo. En esta aproximación el zoom automático dejó la pista fuera durante 5,80 de 8,93 s a 16∶9. La alternativa conserva una parte de la pista, con el avión más pequeño. Revisar legibilidad en móvil y sensibilidad al sostener el elevador antes de cambiar la demo. Se verificaron imágenes, navegación del informe y enlaces con un DOM de prueba. Queda comprobar la presentación en un navegador real.

Las pruebas locales, excluidas de Git, se repiten desde la raíz con `node --import ./build/vuelo/xforms.mjs build/vuelo/medir-informe.mjs` y `node --import ./build/vuelo/xforms.mjs build/vuelo/compara-tomas.mjs`. Con las capturas presentes, `node build/vuelo/generar-informe.mjs` regenera el HTML y `node build/vuelo/lab/report-test.mjs` comprueba su interacción. El informe de investigación queda separado del HTML jugable.

**Cierre del 12 de diciembre de 2026, hora de Chihuahua.** Última petición del piloto cumplida en la demo local. Se detalló la Super Cub de 1700 mm, se añadieron el Honda Accord Coupé 1999 negro y el Volkswagen Vento 2016 blanco al lado de la pista y se creó el tutorial previo al vuelo. [Guía e imágenes](../docs/primer-vuelo.md) · [Recorrido de la demo](../README.md#recorrido-de-la-demo) · [Plan actualizado](../docs/plan-plus.md).

La entrega comprobada está en `dist/Simulador-RC-Plus.html`, archivo único de 1 123 319 bytes. Respaldo idéntico en `build/revision/Plus-Cub-escuela.html`. La anterior permanece en `build/revision/Plus-demo.html`. Ambas carpetas se excluyen de Git. Para regenerar, instalar con `pnpm install --frozen-lockfile` y ejecutar `npm run build`.

El piloto pidió publicar en GitHub Pages. El flujo existente `.github/workflows/pages.yml` despliega `dist` al subir `main`. Esta sesión no pudo resolver `github.com` al consultar el remoto. Al retomar, comprobar si el último commit ya está en `origin/main` y revisar [Actions](https://github.com/EbelizarioDev/simulador-rc-plus/actions). Si falta, usar `git push origin main` desde una terminal con conexión y credenciales. Confirmar **Aprende los controles** en [Pages](https://ebelizariodev.github.io/simulador-rc-plus/).

**Apertura**. Desde el repositorio, `npm run abrir` pide abrir el HTML al navegador predeterminado. Si el piloto ya ejecuta `npm run prototipo`, esa terminal vigila cambios y abre cada versión nueva. Guardar las pruebas en otra carpeta y escribir en `dist` solo al entregar. En la sesión aislada WSL bloqueó tanto PowerShell como Explorer con `UtilBindVsockAnyPort: socket failed 1`. La solicitud de mostrar el HTML en Codex quedó en cola. Falta confirmar la apertura en Windows.

### Cambios incluidos

- **Super Cub N3817Z**. Montañas, cuervo, matrícula y ventanas, tren con amortiguadores y neumáticos de tundra. Las alas tienen huecos para los mandos y las varillas siguen sus bisagras. La pintura anterior amarilla y azul se puede elegir en Avión. Se mantienen la geometría de referencia del simulador y sus datos físicos.
- **Estacionamiento**. Ambos vehículos son decorativos en Club del Valle y Mesa Colorada. En Práctica → Campo se abre la visita, con cuatro encuadres y giro mediante arrastre. Esc devuelve la cámara de vuelo y conserva la pausa.
- **Primer vuelo**. E o Aprende los controles en el inicio y Práctica → Escuela en vuelo libre. El alumno prueba motor, elevador, alerones y timón por separado con teclado, palancas táctiles o perfil calibrado. Usa otra instancia de Pilot y el modelo del hangar. Al salir vuelve al selector o al vuelo en pausa.

- **Ranger**. El piloto observó el tren corto y el morro largo. La distancia de la panza al eje principal pasó de 44 a 58 mm y se adelantó el pie del parabrisas 14 mm. Se ajustaron horquilla, soportes, anclajes y cristal. Se conservan ejes, hélice, longitud, CG y física. Las fotos originales ignoradas por Git no estaban disponibles. Se usaron las notas L18 y la tabla de estaciones de [fidelidad](tasks/airframe-fidelity.md). Los 14 mm son una propuesta pendiente de contraste. [Comparación lateral](../docs/ranger-perfil.png).
- **Super Cub**. Nuevo modelo de vuelo y hangar a partir de las estaciones del proyecto. El hangar con H incluye vistas, cotas y mandos. La cabina virtual incorpora instrumentos. J activa el puesto de piloto y O el visor a distancia.
- **Práctica**. En Volar hay dos recorridos de ocho aros y aterrizaje guiado con cuatro puertas, comparación de tomas y puntuación. En Escuela hay aterrizaje, rizo, tonel y eslalon calculados con el integrador del Ranger de serie. Se puede tomar el mando. Los ejercicios conservan su guía al retroceder. Marcas y tomas duran la sesión. Se mantienen los criterios de las cinco lecciones.
- **Repetición**. L abre hasta 30 s con seis cámaras, mandos, gráficas, eventos y CSV. El cursor usa milisegundos para incluir muestras de contacto y cruces irregulares. Solo se restaura un estado registrado. Z retrocede hasta 5 s.
- **Campo y controles**. Club del Valle y Mesa Colorada, tres luces, dos acabados visuales y viento con ráfagas reproducibles. Edificios y relieve decorativos. Perfil de radio local opcional, teclado progresivo, trim y acceso a porcentajes de motor. Selector en español y regreso al Ranger de serie.
- **Últimos ajustes**. Crucero libre desde el equilibrio calculado por `trimPoint` para cada configuración. La Super Cub en final libre o guiada comienza a 14 m/s y 15 % de motor. Se conserva el inicio publicado de cada lección.

### Verificación y próximo paso

Tipos, compilación, 1664 pruebas aprobadas en 97 archivos, tres omitidas y 17 comprobaciones del informe físico aprobadas. Las tres discrepancias conocidas siguen abiertas. La [validación](../docs/validacion-plus.md) distingue el ensayo del HTML en Mesa de una prueba en el navegador del piloto. Registros en `build/vuelo/candidato1/` y capturas en `build/vuelo/dist-e2e/` y `build/vuelo/dist-web/`. El montaje local en `build/vuelo/lab/` usa Node 26, linkedom y Mesa, y queda fuera de Git.

Al retomar, revisar con el piloto las proporciones del Ranger en H, el paso por aros y la visibilidad de mandos en su navegador. Contrastar la Super Cub con su equipo y medir rendimiento a 1080p en ambos modelos. Antes de otra serie de cambios largos, conservar la demo anterior y actualizar esta memoria al cierre.

## Estado comprobado en el historial

- La base original llega hasta `cd5a493`. Incluye cinco lecciones, diagnóstico, progreso persistente, accesibilidad y contacto de cola del Ranger. El despliegue de M10 documentado en [el registro](tasks/polish-delivery.md) corresponde al proyecto original.
- `d98a8eb` añadió práctica con historial, instrumentos, controles táctiles y HTML portátil. `8a2c099` corrigió la visibilidad del temporizador y el botón de finalizar.
- `a2a2af2` renovó el Ranger y añadió el hangar de inspección. `ccb57eb` cambió la posición de cabina e incorporó el efecto suelo opcional.
- La calibración sigue mostrando diferencias en 7.2, 7.6 y 7.8. El ensayo comparativo está en [validación](../docs/validacion-plus.md#comparación-del-efecto-suelo). No se han cambiado los parámetros físicos ni las bandas.
- Quedan por documentar pruebas con radio y mando físicos, latencia, rendimiento a 1080p en ambos modelos y [prueba con una persona nueva](../docs/newcomer-trial.md).

## Acuerdos y referencias del piloto

Conversar en español y explicar el comportamiento observado. El piloto prefiere delegar las decisiones técnicas y consultar el plan antes de apartarse de él. Para M1–M6 prefirió una sola solicitud de cambios.

El piloto utiliza teclado en el simulador. Vuela su Ranger V2 1220 real con recorridos bajos de 10 mm de profundidad y 8 mm de alerones. Entra al rizo desde vuelo nivelado, acelerando y tirando simultáneamente. El tonel real tarda unos 3 s. Los ajustes de efectividad de alerón (0,57) y profundidad (0,70) se basan en observaciones cualitativas. Identificarlos como ajustes y conservar las bandas de referencia.

## Observaciones históricas por reproducir

El registro anterior menciona pérdida en la cima del rizo exterior, rotación excesiva con media palanca, volteo en picado invertido con teclado y sensibilidad a la autoridad de profundidad cerca de 0,698. No se han confirmado en esta revisión. Consultar [acrobacia](tasks/ranger-aerobatics.md) antes de intervenir.
