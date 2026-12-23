# Daño por piezas y choques que mueven el avión
Rama `feat/dano-por-piezas` · base `0fb84f0` · entrega `ask-on-risk` (sin push ni PR sin permiso) · `npm run typecheck`, `npx vitest run <archivo>`, `npm test`.
Sustituye el modelo visible de [danos-progresivos](danos-progresivos.md). Lámina: `docs/img/dano-por-piezas.png`.

## Specs
S1. «lo que ahora noté es que la colisión solamente te marca el carte[l], pero quiero que realmente se detenga el ala, o sea tocas con un ala y se mueve la dirección del avión, si golpeas a la izquierda con la punta despacio, simplemente va hacer que el avión tome el rumbo contra una cerca si es que chocó contra eso». Toque lento: nada se rompe y el avión gira hacia el obstáculo.
S2. «Quiero que el daño en lugar de verse la esfera roja, sea modular por pieza, por ejemplo si un ala se daña en la punta, que se pueda romper por partes». «pero si chocó muy rápido, probablemente la pieza se arranque o el ala completa». Golpe medio: se arranca la punta. Rápido: el ala completa. Sin esferas rojas.
S3. «la cola igual, se podría arrancar el estabilizador completo», con la corrección «solo en el golpe de cola, no perderías el control de profundidad completo, solo parcial». Se arranca el estabilizador del lado golpeado y el control de profundidad baja sin perderse del todo.
S4. «las llantas se arrancan si golpeas un obstáculo». Ruedas: se arrancan y el avión cae de panza.
S5. «si el golpe es muy fuerte la destrucción como está, es correcta». Directo y muy fuerte: destrucción total, como hoy.
S6. Confirmado por el piloto el 22 dic 2026: sin la punta, «Sí, vuela con dificultad»; pierde sustentación y alerón de ese lado y tiende a girar hacia él; sin el ala completa, cae.
S7. Confirmado por el piloto el 22 dic 2026: las piezas arrancadas quedan «Sí, hasta reiniciar con R»; caen, se detienen y quedan visibles, sin volver a chocar con el avión.
S8. Suposición: un avión sin contacto vuela exactamente igual que antes, y Z y la repetición muestran las piezas del instante mostrado.
S9. Decisiones técnicas del agente (umbrales provisionales, por ajustar con el piloto). Todo sale de `DamageState.lost` (`LostPart`, `TIP_BREAK_FRACTION` en `src/core/damage.ts`). `K = energyJ / participatingMass[zona]`, en unidades de `scale`; en el Ranger de 1220 mm, K = 66 equivale a unos 11 m/s perpendiculares.
  - a. Respuesta: impulso puntual sin rebote apreciable, con fricción de Coulomb cercana a 0,5, sobre la masa e inercia completas, orientado hacia fuera del obstáculo; se aplica en cada tick mientras el punto se acerque. Sin contacto, el estado vuelve intacto (misma referencia o mismos valores).
  - b. Rotura por contacto: punta K ≥ 14 (~5 m/s) si se golpea la zona exterior; ala completa K ≥ 36 (~8 m/s); estabilizador del lado golpeado K ≥ 14; rueda golpeada K ≥ 16. La pieza que se rompe limita el impulso que recibe el avión.
  - c. Destrucción total: K ≥ 66 en hélice, bancada o fuselaje, o si se golpean las dos alas a la vez; K ≥ 125 (~15 m/s) si solo se golpea un ala o la cola. Un golpe solo de rueda no destruye el avión.
  - d. En vuelo: el lado que falta quita su parte de sustentación con su brazo, añade algo de resistencia en ese lado y quita mando de alerón: queda la mitad por punta perdida y un cuarto por ala perdida. Sin punta se puede mantener nivelado con mando; sin un ala no. Cada medio estabilizador perdido baja a la mitad la profundidad, nunca a cero. El efecto simétrico anterior de esa zona no se suma al de la pieza perdida.
  - e. Apoyo: una rueda perdida deja de rodar, frenar y guiar; su estación pasa a ser un patín en la panza con mucho rozamiento. Un aterrizaje que lleva el tren a 1 arranca la rueda más cercana al golpe, y un golpe de punta contra el suelo que lleva el ala a 1 arranca esa punta.
  - f. Dibujo: la punta se corta en `TIP_BREAK_FRACTION` y se lleva el alerón entero, las luces y los adornos de ese tramo; el ala completa se corta junto al fuselaje; el estabilizador, por el centro, con su mitad de profundidad. Los cortes se ven cerrados.
  - g. Al retroceder con Z a antes de la rotura, los restos desaparecen y la pieza vuelve al avión.

## Tasks
T1 S1, S5, S8, S9a-c · worker física y ajustes del agente principal · hecho · respuesta física al contacto con obstáculos
T2 S2-S6, S8, S9b-e · worker física y ajustes del agente principal · hecho · piezas perdidas y su efecto en vuelo y apoyo
T3 S2-S4, S7, S8, S9f-g · worker dibujo · hecho · dibujo por piezas y restos, sin esferas
T4 S1-S8 · agente principal · hecho · suite 2252 aprobadas y 3 omitidas, servidor 11 de 11, dos verificaciones independientes, HTML en `dist`

## Log
L1. «Necesito revises el repo público de este mismo proyecto, hagas otro fork para agregar nuevas funcionalidades y luego mergear desde la cuenta dueña del repo. Ve haciendo el fork para ir trabajando en las cosas que vienen que tenemos que hacer en el documento, lee el repo.» Después: «Okay comienza con eso, antes de eso, pásame el link del host de github».
L2. Fork `FastaRequiem/simulador-rc-plus` sincronizado con `EbelizarioDev` en `0fb84f0`. Perfil: el piloto eligió seguir con la configuración actual.
L3. Mapa previo: el detector devuelve un contacto por tick solapado y solo se filtra el evento por etiqueta; la normal puede venir por cualquiera de las dos caras; no hay profundidad ni paneles aerodinámicos por lado; las semialas se fusionan en una malla. Fuera de alcance: los demás pilotos en una sala no ven piezas perdidas, porque exigiría cambiar el protocolo del servidor.
L4. Física y dibujo escritos por dos agentes en paralelo. RED 18 de 24 y 72 de 72; GREEN 26 y 72. Comparación con `0fb84f0` en 7 aviones × 4 vuelos sin choque: estado, daños e impactos idénticos hasta la primera pieza perdida.
L5. `TIP_BREAK_FRACTION` pasó de 0,72 a 0,8: con 0,72 el J3 no podía nivelarse solo con alerones y el Ranger de 1220 pedía el 87 % del mando. Con 0,8 los siete se sostienen. Un ala entera deja un cuarto del alerón y no la mitad, porque con la mitad el Acrobático volaba nivelado con una sola ala.
L6. Límites conocidos: el Acrobático con una sola ala aún puede sostenerlo un piloto automático con alerón y timón; en la repetición no se dibujan los restos; las piezas atraviesan obstáculos; los demás pilotos de una sala no ven piezas perdidas. La estela de la hélice no tiene tope con velocidad axial casi nula: se acotó solo en aviones golpeados para no cambiar los vuelos normales.
L7. Primera verificación independiente: 70 recorridos (7 aviones × 10 escenarios) sin diferencias con la base antes de la primera pieza perdida; sin NaN ni ganancia de energía en 140 choques. Hallazgos corregidos: columna nueva del CSV que nadie pidió (retirada), un evento de impacto por tick al deslizarse con el ala rota (RED 1294 eventos) y giro excesivo tras un toque lento (hasta 260° a 4 m/s; el choque conserva ahora la mitad del giro añadido). A 2 m/s el avión gira entre 28° y 90°; a 4 m/s, entre 95° y 205°.
L8. Segunda verificación independiente sobre `488cc3e`: correcciones confirmadas, S3, S5, S6 y S7 en los siete aviones, sin defectos nuevos. Bordillo delante de cada rueda a 8 m/s en los siete: se arrancan y el avión termina quieto. Si el obstáculo es más alto que la hélice, pega antes la hélice o el morro. No se ejecutó en el visor real la limpieza de restos al cambiar de avión o de campo.
L9. Hallazgo ajeno a este cambio, idéntico en `0fb84f0`: el Acrobático en el suelo con un giro inicial de 6 rad/s a 6 m/s sale despedido a 94 m/s.
L10. «toma las funcionalidades que se hicieron». Unido a `plus` en `37f244d`; código idéntico al del fork, único conflicto en las notas de relevo. Suite 2252 aprobadas y capturas en `build/revision/piezas/`.
