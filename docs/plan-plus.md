# Plan de Simulador RC Plus

Propuesta del 12 de diciembre de 2026. El [plan original](plan.md) documenta M0–M10. El [registro de continuidad](../odd/HANDOFF.md) resume las entregas posteriores.

## 1. Prototipo disponible

La prioridad de Plus es repetir una maniobra, identificar qué cambió y contrastarlo con el avión real. Se mantiene el HTML portátil y el funcionamiento sin conexión. Como referencias de producto se consultaron [aerofly RC 10](https://store.steampowered.com/app/2394350/aerofly_RC_10__RC_Flight_Simulator/) y [RealFlight Evolution](https://steamcommunity.com/app/2069310/allnews/).

- [x] Afinar el perfil del Ranger de vuelo y del hangar. [Antes y después](ranger-perfil.png).
- [x] Iniciar en final, ver cuatro puertas y una diana, medir la primera toma y repetir con el trazo anterior. Los intentos son manuales y las puertas son opcionales.
- [ ] Revisar con el piloto las proporciones y comprobar que la guía permite ver la pista en móvil y escritorio.

## 2. Entrega del 12 de diciembre de 2026

[Guía de la demo](../README.md#recorrido-de-la-demo) · [Validación](validacion-plus.md) · [Memoria](../odd/HANDOFF.md)

| Área | Disponible en el HTML autónomo |
| --- | --- |
| Repetición | Últimos 30 s, seis vistas, pasos por muestra, toma y eventos, gráficas, CSV, restauración y comparación de aproximaciones. |
| Mandos | Perfil local opcional por dispositivo con revisión y borrado. Teclado con recorrido reducido, respuesta progresiva, trim y porcentajes de motor. |
| Orientación | Puesto de piloto con aumento, visor auxiliar, cabina con instrumentos, sombra de contacto y referencias de escala. |
| Campo y meteorología | Club del Valle y Mesa Colorada, tres condiciones de luz, dos acabados visuales y viento reproducible. Estacionamiento con el Accord Coupé 1999 negro y el Vento 2016 blanco. |
| Modelos | Perfil del Ranger revisado y Super Cub N3817Z con dos pinturas, tren con amortiguadores y varillas móviles. Hangar con cotas y mandos. Inicio en crucero adaptado a cada configuración. |
| Escuela y práctica | [Tutorial previo al vuelo](primer-vuelo.md) con cuatro mandos, cuatro vuelos de ejemplo con toma de mando, dos recorridos de ocho aros y puntuación de aterrizaje. Las cinco lecciones conservan sus criterios. |

Las ideas de entrenamiento y revisión se contrastaron con el [manual de RealFlight 9.5](https://www.horizonhobby.com/on/demandware.static/-/Sites-horizon-master/default/dw6b391a4f/Manuals/RealFlight-9.5-Manual.pdf). Los escenarios y los ejercicios se desarrollaron para este simulador.

## 3. Comprobaciones pendientes

- [ ] Contrastar las filas 7.2, 7.6 y 7.8 con observaciones del piloto siguiendo la [guía de validación](validacion-plus.md). Registrar incertidumbre y procedencia de cada dato. *En espera (22 dic 2026)*: el piloto no puede medir por ahora el ascenso cronometrado ni la carrera de despegue. Se propone aceptar 7.6.
- [ ] Probar emisora y mando físicos, comprobar sentidos y extremos de cada eje, desconexión, recuperación y latencia. El piloto vuela con mando calibrado sin problemas. *En espera*: confirmar el perfil automático «Mando estándar · Mode 2» (`d6c1b51`) con un mando sin calibrar.
- [ ] Medir con P a 1080p en ambos aviones. Registrar equipo, navegador, resoluciones, tiempos de cuadro y FPS según el README. El piloto informa vuelo fluido a 1080p (22 dic 2026). Falta el registro numérico.
- [ ] Realizar la [prueba con una persona nueva](newcomer-trial.md) y registrar si vuela en 60 segundos sin ayuda. El piloto informa pruebas con otras personas (22 dic 2026). Falta registrar el resultado de los 60 segundos.

## 4. Entrega del 22 de diciembre de 2026

- [x] Misiones arcade: contrarreloj, concurso de toma, limbo, globos y saquito.
- [x] Tercer avión, Acrobático 2000, con datos estimados para la clase.
- [x] Carrera multijugador de tres vueltas en las salas, publicada en [Sites](https://ranger-rc-plus.jokeybutterfly4.chatgpt.site) en la versión 4. Salida sincronizada verificada con dos clientes.
- [ ] Prueba del piloto en navegador y ajuste de umbrales ([seguimiento](../odd/tasks/misiones-arcade.md)).

## 5. Funciones futuras

- [x] **Daño por piezas y choques que mueven el avión.** Implementado en la rama `feat/dano-por-piezas` del fork, pendiente de que el piloto lo vuele y ajuste las velocidades de rotura. [Detalle](../odd/tasks/dano-por-piezas.md). Sustituye al modelo de daños del 22 dic 2026, que "no es lo que esperaba". Sus palabras: "Quiero que el daño en lugar de verse la esfera roja, sea modular por pieza, por ejemplo si un ala se daña en la punta, que se pueda romper por partes, si el golpe es muy fuerte la destrucción como está, es correcta. Lo que ahora noté es que la colisión solamente te marca el carte[l], pero quiero que realmente se detenga el ala, o sea tocas con un ala y se mueve la dirección del avión, si golpeas a la izquierda con la punta despacio, simplemente va hacer que el avión tome el rumbo contra una cerca si es que chocó contra eso, pero si chocó muy rápido, probablemente la pieza se arranque o el ala completa, podemos revisar eso, la cola igual, se podría arrancar el estabilizador completo, y las llantas se arrancan si golpeas un obstáculo, etc. muchas cosas así".
  - Interpretación **confirmada por el piloto**, con una corrección: "solo en el golpe de cola, no perderías el control de profundidad completo, solo parcial". [Lámina corregida](img/dano-por-piezas.png). Toque lento: nada se rompe y el avión gira hacia el obstáculo. Golpe medio: se arranca la punta. Rápido: el ala completa. Cola: se arranca el estabilizador del lado golpeado y el control de profundidad baja, sin perderse del todo. Ruedas: se arrancan y el avión cae de panza. Directo y muy fuerte: destrucción total, como hoy.
  - Se le preguntó si sin la punta se puede seguir volando con dificultad y si las piezas quedan en el campo hasta reiniciar. Respondió "Si" en general y al empezar confirmó ambas: vuela con dificultad y los restos quedan hasta reiniciar con R.
  - Puntos de partida: `src/core/contact-damage.ts` ya da zona, punto y normal del contacto, pero no aplica fuerza al avión; las esferas son los marcadores de `setDamage` en `src/render/airframe.ts`; `src/render/breakup.ts` separa piezas en la destrucción total.
- [ ] **Pendientes que dejó el daño por piezas.** Dibujar los restos en la repetición. Hecho en la versión local: los demás pilotos ven las piezas perdidas y la estela de la hélice tiene tope al deslizarse de lado.
- [ ] **Reportes de testers, para después.** Volver a la pista tras chocar en móviles ([#3](https://github.com/EbelizarioDev/simulador-rc-plus/issues/3)) y cerrar el menú Lección ([#4](https://github.com/EbelizarioDev/simulador-rc-plus/issues/4)).
- [ ] **Luces como pieza del taller.** Pedido el 23 de diciembre de 2026: "Nuevos agregados que le podemos poner a la personalización de los aviones: Luces de aterrizaje y estrobos (para los que no tengan luces) o Kit de Led".
  - Se apoya en el vuelo nocturno, que ya sabe encender focos y estrobos por avión. Decidido por el piloto: "Kit de LED verde y rojo, tal vez un poco de luz blanca. Si, los demás deberían ver las luces". Las salas, que hoy usan la configuración de fábrica, tendrán que admitir y compartir estas piezas (otro dato por piloto en el servidor). Propuesta: rojo en el ala izquierda y verde en la derecha, como las luces de navegación, y blanco en la cola.
- [x] **Piloto propio para cada persona.** En la versión local, desde el 23 de diciembre de 2026. Pedido el 23 de diciembre de 2026: "Cada persona debe de tener su propio piloto, y poder escoger características generales, sexo, color de piel, cabello y atuendos predefinidos de ropa. Cada piloto debe de estar en su estación y tener la perspectiva desde su estación (en caso de ser un mapa sin estación, solamente su spawn predeterminado). Nueva feature".
  - Puntos de partida: la figura actual está en `src/render/rc-pilot.ts`; K cambia la posición del piloto, y la cámara J y el sonido usan ese punto. El Club y Mesa Colorada tienen estaciones; Guamúchil no.
  - Confirmado el 23 de diciembre: los demás ven a tu piloto en las salas, el aspecto se guarda al cerrar y la publicación en Sites espera a esta función. En Guamúchil: "podría ser en las gradas cada piloto al lado del otro, y rodar los aviones desde frente a las gradas al campo para volar". Después señaló que el techo taparía la vista: los pilotos irán de pie delante de las gradas, fuera del techo.
- [x] **Efecto de los flaps.** Hecho el 22 de diciembre de 2026 (`6b09c33`): suben la nariz, frenan el avión y se extienden poco a poco. Antes bajaban la nariz, también en la Super Cub. Según el piloto, al extenderlos deben subir la nariz y frenar el avión. La nariz baja después por la pérdida de velocidad, no por un momento aerodinámico directo.
- [x] **Colisiones según la velocidad de contacto.** En la versión local, un roce con un objeto del campo no destruye automáticamente el avión. Se evalúan la zona y la velocidad perpendicular a la superficie. No cambia el choque entre pilotos.
- [x] **Resistencia por avión y daño progresivo.** La versión local distingue la masa de diseño, el modelo y el material. El tren puede quedar inutilizado sin destruir todo el avión. Falta ajustar los valores con pruebas de pilotos.
- [x] **Multijugador con todos los aviones.** En la versión local, desde el 23 de diciembre: cada piloto elige su avión en la sala, con la configuración de fábrica. Falta publicarlo en Sites con su migración. El piloto lo pidió para después: "Multijugador con la variedad completa de aviones, no solo el ranger" (22 dic 2026).
- [ ] **Flotadores como pieza.** Para todos los aviones salvo el Acrobático y el T-28 (22 dic 2026). El Ranger de 1800 mm real tiene un juego de flotadores opcional con timón de agua; hay fotos en `build/diseno/r1800`. Según el piloto, el Ranger de 1220 mm y la Super Cub también tienen flotadores reales, y el de 850 mm no, "hasta donde yo sé". Buscar las referencias de cada uno antes de modelarlos y confirmar con él si el de 850 mm los lleva.
- [ ] **Agua para los flotadores.** "agregar un mapa cerca de un lago o usar la misma presa de guamúchil". Escenario elegido por el piloto: la **presa Eustaquio Buelna**, en su municipio, como escenario nuevo, "con la intención de tener cosas que yo pueda observar y afirmar que estén correctas". Construirla con mapas y fotos reales, y pedirle que confirme el resultado. El agua "debe de comportarse como tal, pero tampoco como una simulación exacta de un fluído, consumiría demasiados recursos": flotación, resistencia, planeo sobre el agua y salpicaduras simplificadas.
- [ ] **Avión nuevo: bimotor Twin Otter DHC-6**, también con opción de flotadores. Requiere dos motores en el modelo de vuelo.
- [x] **Elegir dónde aparece el avión.** En la versión local: ocho lugares por campo, cinco de ellos en las estaciones del Club y de Mesa Colorada para rodar a la pista; R vuelve al elegido. En las salas, cada piloto elige zona y su número le reserva un lugar propio, con 3 m o más entre aviones. Se recuerda por campo, también al cerrar. Pendiente: confirmar si quiere elegirlo en un mapa pequeño; añadir los puntos en el agua cuando exista la presa.
- [ ] **Avión nuevo: P-51 Mustang con cinco decoraciones y dos tamaños.** Pedido el 23 de diciembre de 2026: "Modelo nuevo, P51 Mustang con 3 liveries [...] para el Mustang básate en el de la marca FMS". Variante D, de cabina en burbuja. El piloto mandó tres fotos, guardadas en `build/diseno/p51/` (`old-crow.png`, `cola-roja-31.png`, `kimberly-kaye.jpg`), fuera de Git:
  - **«Old Crow»**: verde oliva por arriba y gris por debajo con borde ondulado; cono rojo, amarillo y rojo; morro a cuadros rojos y amarillos; nombre en blanco; código B6 ★ S blanco; matrícula 414450 amarilla en la deriva; franjas blancas y negras bajo el fuselaje; borde de ataque blanco en la raíz del ala. La foto lleva dos depósitos bajo las alas.
  - **Cola roja**: aluminio, con cola completa, cono y puntas de ala rojos; franja amarilla en cada ala; número 31 negro; antirreflejo verde oliva delante de la cabina.
  - **«Kimberly Kaye»**: aluminio pulido; morro a cuadros negros y amarillos y cono a franjas iguales; antirreflejo negro; código A ★ SX negro con borde amarillo; timón negro con banda amarilla y matrícula 411153; bandas negras en alas y estabilizador.
  - **Tamaño: 1450 mm.** El piloto pidió uno de 1500 mm "si se puede"; no se encontró ninguno de esa medida y el de 1450 mm es el más cercano. Datos publicados del [P-51D V8](https://hobbystation.co.nz/fms-p-51d-mustang-v8-red-tail-1450mm-57-wingspan-pnp-new/): largo 1240 mm, unos 2350 g, motor 4250 de 540 KV, variador de 80 A, batería 4S de 2600 mAh, 6 canales y tren retráctil. Otros tamaños vistos: 800, 1100 y 1700 mm.
  - **Decoraciones reales del modelo**, revisadas a petición del piloto (fotos y lámina en `build/diseno/p51/`): cola roja «Duchess Arlene», número 10, en el 1450 (también vendido como «1400»), y «Big Beautiful Doll», morro a cuadros blancos y negros con borde rojo, código WZ y matrícula 472218, en el 1450 y el 800. No se encontró «Old Crow» ni «Kimberly Kaye» de esta marca. La tercera es **«Petie 2nd», azul**, del 1450, elegida por el piloto entre dos azules ("Es el A, Petie 2nd").
  - **Lista final, confirmada**: cola roja «Duchess Arlene» con el 10 (de fábrica), «Big Beautiful Doll», «Petie 2nd», «Old Crow» y «Kimberly Kaye». Tren retráctil incluido, con tecla y botón.
  - **Dos tamaños que comparten decoraciones** ("Deja 2 versiones en cuanto al tamaño, que compartan livery"): 1450 mm y 800 mm, como la familia Ranger. El 1400 no cuenta aparte: es el mismo avión que el 1450. Datos publicados del 800 V2: largo 690 mm, unos 420 g, motor 2408 de 1700 KV, 4 canales, centro de gravedad a 65 mm del borde de ataque, tren fijo desmontable.
  - **Depósitos bajo las alas: pieza opcional del taller** ("Hay que dejarlo como pieza opcional en el taller").
  - Falta el manual del 1450: superficie alar, centro de gravedad y recorridos de mando. El tren retráctil sería el primero del simulador: decidir si se simula. La marca no aparece en pantalla.
- [ ] **Aviones con motor jet (ducted fan).** El 23 de diciembre de 2026: "Proponme modelos con motor jet, ductedfan". Por elegir. Propuesta: primero el [Futura de 80 mm](https://www.fmshobby.com/products/fms-80mm-futura-v3-pnp) (1060 mm, unos 2500 g, empuje de hasta unos 3400 g según una tienda); después el A-10 de dos turbinas (1500 mm), junto con el bimotor. Otros: Avanti de 70 mm (900 mm), F-16 de 64 mm y F-86 de 80 mm. Necesita turbina en el modelo de vuelo (sin aire de hélice sobre la cola y con respuesta más lenta), sonido propio y tren retráctil, que comparte con el Mustang.
- **Regla para todo avión nuevo (23 dic 2026).** "cada avión nuevo que agreguemos deberá tener o varios colores, o varios liveries, al menos uno de fábrica y otro aparte". Se aplica también al Twin Otter.
- [ ] **Afinar el modelo de la PA-18 Super Cub** con fotos y planos reales, como se hizo con los Ranger de 850 y 1800 mm (22 dic 2026).
- [x] **Vuelo nocturno con luces reales.** En la versión local, desde el 23 de diciembre de 2026. "Vuelo nocturno y funcionalidad real de los focos de los modelos que tengan" (22 dic 2026). Los focos deben alumbrar de verdad en los modelos que los tienen de serie, como el Ranger de 1800 mm, además de luces de navegación y estrobos.
- [x] **Corte del motor al agotarse.** "si se queda sin batería o sin combustible, el motor no se corta en ninguno de los 2, debe de hacerlo" (22 dic 2026). Corregido en la versión local: se paran el empuje, la hélice, el sonido y la lectura de motor.
- [ ] **Mejorar el sonido de los motores.** "El motor se escucha decente, creo que podrías hacerlo mejor pero no queda mucho uso de las 5hrs, lo dejaremos para después" (22 dic 2026).
- [x] **Flaps y frenos en vuelo.** Dos casillas más en «Mostrar en vuelo»: posición de los flaps y si los frenos están puestos.
- [x] **Salir con poco combustible.** Práctica → Ajustes, para probar una parada de motor.
- [x] **Silenciador exterior del motor nitro.** En la versión local, el silenciador metálico gris se ve junto al morro en el taller y en vuelo. El humo sale del tubo. No se instala con motor eléctrico.
- [ ] Pulido menor del Cub clásico, el T-28 y el Acrobático. Aspecto aprobado por el piloto.
