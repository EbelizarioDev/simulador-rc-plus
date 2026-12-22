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

- [ ] **Efecto de los flaps. Va justo después del menú, el HUD y el taller, en la misma sesión (22 dic 2026).** Hoy bajan la nariz, también en la Super Cub. Según el piloto, al extenderlos deben subir la nariz y frenar el avión. La nariz baja después por la pérdida de velocidad, no por un momento aerodinámico directo.
- [x] **Colisiones según la velocidad de contacto.** En la versión local, un roce con un objeto del campo no destruye automáticamente el avión. Se evalúan la zona y la velocidad perpendicular a la superficie. No cambia el choque entre pilotos.
- [x] **Resistencia por avión y daño progresivo.** La versión local distingue la masa de diseño, el modelo y el material. El tren puede quedar inutilizado sin destruir todo el avión. Falta ajustar los valores con pruebas de pilotos.
- [ ] **Multijugador con todos los aviones.** Hoy las salas solo admiten el Ranger estándar. El piloto lo pidió para después: "Multijugador con la variedad completa de aviones, no solo el ranger" (22 dic 2026).
- [ ] **Flotadores como pieza.** Para todos los aviones salvo el Acrobático y el T-28 (22 dic 2026). El Ranger de 1800 mm real tiene un juego de flotadores opcional con timón de agua; hay fotos en `build/diseno/r1800`. Según el piloto, el Ranger de 1220 mm y la Super Cub también tienen flotadores reales, y el de 850 mm no, "hasta donde yo sé". Buscar las referencias de cada uno antes de modelarlos y confirmar con él si el de 850 mm los lleva.
- [ ] **Agua para los flotadores.** "agregar un mapa cerca de un lago o usar la misma presa de guamúchil". Escenario elegido por el piloto: la **presa Eustaquio Buelna**, en su municipio, como escenario nuevo, "con la intención de tener cosas que yo pueda observar y afirmar que estén correctas". Construirla con mapas y fotos reales, y pedirle que confirme el resultado. El agua "debe de comportarse como tal, pero tampoco como una simulación exacta de un fluído, consumiría demasiados recursos": flotación, resistencia, planeo sobre el agua y salpicaduras simplificadas.
- [ ] **Avión nuevo: bimotor Twin Otter DHC-6**, también con opción de flotadores. Requiere dos motores en el modelo de vuelo.
- [ ] **Elegir dónde aparece el avión** (22 dic 2026; interpretación confirmada). Sus palabras: "escoger donde poner el modelo para despegar, puede ser como la opción que tenemos en el multijugador, con opción predeterminadas, así podemos tener unas 3 o 4 opciones en el suelo (en el caso de que sea multijugador tendríamos que encontrar la forma de meter 8) y otras 3 o 4 opciones en el agua (igual que lo anterior en el caso de multijugador), y en un escenario sin agua, tener las 8 opciones de spawn también estaría bien [...] me gustaría rodar así que en escenarios con pista más clara, como el de campo verde, que cada estación tenga su spawn y poder rodar el avión a la pista o bien escoger spawnear en pista (en multijugador debemos de hacer una verificación para no spawnear dos aviones en el mismo punto)". Confirmado: «campo verde» es el Club del Valle; al reiniciar se vuelve al punto elegido; en multijugador la pista admite "varios pero con suficiente espacio para no chocar apenas aceleren", así que la separación debe contar la envergadura mayor y la desviación al acelerar, no solo el avión parado. Propuesta aún sin confirmar: elegir el punto en un mapa pequeño y recordar el último por escenario.
- [ ] **Afinar el modelo de la PA-18 Super Cub** con fotos y planos reales, como se hizo con los Ranger de 850 y 1800 mm (22 dic 2026).
- [ ] **Vuelo nocturno con luces reales.** "Vuelo nocturno y funcionalidad real de los focos de los modelos que tengan" (22 dic 2026). Los focos deben alumbrar de verdad en los modelos que los tienen de serie, como el Ranger de 1800 mm, además de luces de navegación y estrobos.
- [x] **Silenciador exterior del motor nitro.** En la versión local, el silenciador metálico gris se ve junto al morro en el taller y en vuelo. El humo sale del tubo. No se instala con motor eléctrico.
- [ ] Pulido menor del Cub clásico, el T-28 y el Acrobático. Aspecto aprobado por el piloto.
