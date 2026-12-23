# Puntos de aparición
Rama plus · base 267252f · límite 17:50 del piloto (18:50 en esta máquina). Sin publicar.

## Specs
S1. «escoger donde poner el modelo para despegar, puede ser como la opción que tenemos en el multijugador, con opción predeterminadas». «en un escenario sin agua, tener las 8 opciones de spawn también estaría bien». Los tres campos actuales no tienen agua: 8 puntos en tierra cada uno.
S2. «en escenarios con pista más clara, como el de campo verde, que cada estación tenga su spawn y poder rodar el avión a la pista o bien escoger spawnear en pista». «Campo verde» es el Club del Valle.
S3. Al reiniciar se vuelve al punto elegido (confirmado por el piloto).
S4. «en multijugador debemos de hacer una verificación para no spawnear dos aviones en el mismo punto». La pista admite «varios pero con suficiente espacio para no chocar apenas aceleren».
S5. Escuela, misiones, prácticas y carrera conservan su salida propia. Sin elegir nada, el avión sale donde salía.

## Tasks
T1 S1-S3, S5 · inline · puntos por campo, reinicio y selector · hecho · Risk: item 3 (reinicio compartido)
T2 S4 · inline · salas sin puntos repetidos · hecho, mismo commit que T1 · Risk: item 4 (dos pilotos a la vez)
T3 S1-S5 · parent · verificación, HTML y notas · hecho, commit de cierre

## Log
L1. Sigue, aquí son las 4:47.
L2. Palabras completas del piloto sobre la idea en la sección 5 de docs/plan-plus.md. Sin confirmar: elegir en un mapa pequeño y recordar el último punto por campo.
L3. «Una cosa, si se queda sin batería o sin combustible, el motor no se corta en ninguno de los 2, debe de hacerlo.» Reproducido: la batería nunca cortaba; con nitro el empuje cesaba, pero la lectura de motor seguía la palanca y también la hélice y el sonido a mucha velocidad. Corregido en ba9f523. Vuelo con carga idéntico a la referencia.
L4. Salas: el lugar depende del número de piloto, único en el servidor, sin cambios en el servidor ni en la base de datos. Si alguien está parado encima, se usa el lugar propio de la otra zona. La carrera conserva sus lugares.
L5. Prueba con dos navegadores y el servidor local: pista en (0, -1,6) y (0, 1,6), estaciones en (-12, -8,2) y (-4, -8,2). Capturas en build/revision/aparicion.
L6. TypeScript, servidor 11/11 y suite: 2140 aprobadas, 3 omitidas. Revisor independiente sin bloqueos; aviso menor: con cuatro aviones parados justo en los lugares de reserva, una sala podría repetir punto. HTML idéntico al probado, SHA-256 0f816dbabeca820f8934e81a53f80c3819dc84d30d8a6cd24619b9d5bbb84257. Copia anterior en build/revision/pre-aparicion-zX3B/dist.
L7. «1. SI 2. SI 3. SI» a abrir la versión, subir `plus` a GitHub y recordar el punto al cerrar. Guardado en `simulador-rc-plus:start-v1`.
L8. 2141 aprobadas, 3 omitidas, servidor 11/11. Recarga comprobada en Chromium. HTML final SHA-256 5405ea277ba870c0df5d925db65d921734dbc84cebef630b475ec723ecac875a.
L9. «El muffler está mal, debería de estar por un lado del cowling [...] En el de 1800 está bien, pero en el Ranger 1220mm no». «¿Hay alguna forma de comenzar a volar con poco combustible?» El capó dibujado del 1220 empieza 7 cm detrás de la hélice; el codo quedaba delante. Una prueba mide ahora que haya capó junto a todo el codo en cada avión con nitro. Opción de carga al salir en Práctica → Ajustes.
L10. «la posición de los flaps como una casilla marcable para ver en vuelo así como también quiero lo mismo para los frenos». Pidió subir todo a GitHub al terminar. Sonido de motores, para después.
L11. 2146 aprobadas, 3 omitidas, servidor 11/11, vuelo de referencia idéntico. Chromium: con 3 % de batería el motor llega a 0 y avisa; flaps y frenos visibles en PC y celular. El nuevo modelo de daños queda en docs/plan-plus.md sección 5, sin implementar.
