# Tutoriales guiados

Pedidos y aprobados por el piloto el 23 de diciembre de 2026. Rama `plus-tutoriales`, desde `plus-errores`. Solo local, sin publicar.
Textos y orden aprobados: `docs/diseno/tutorial/` (`crear.mjs` primer vuelo, `crear-menus.mjs` menús, Taller y Actividades; las imágenes `.png` muestran el resultado).

## Specs

- S1. «Tengo la idea de un tutorial guíado, con pequeños mensajes mostrando que cosas se pueden hacer, lo quiero para mi papá y la gente que no haya probado el juego antes, por ejemplo, un mensaje de Veo que es tu primera vez aquí ¿Quieres comenzar un tutorial guiado?» «podría ser más de un tutorial, por ejemplo uno para el primer vuelo en libre, otro en entrenamiento y actividades y otro en taller, que tenga un trigger la primera vez que abren ese menú». Su papá juega en celular y en computadora.
- S2. Primer vuelo: «Con primer vuelo me refiero a la primera vez que alguien entra al vuelo libre. Después de seleccionar su avión». Ocho pasos y avisos A–H del diagrama: cada paso avanza al hacer la acción; sin viento y con mando suave mientras dura, y al salir se recupera lo que la persona tenía; si choca se repite solo ese paso, en el aire si ya volaba; contador «3 de 8» y «Saltar tutorial» siempre visibles; pausa entre los pasos importantes para leer; con un avión difícil se sugiere el Ranger sin obligar.
- S3. Final: «al final del tutorial ya en el aire que salga un texto de globo flotante apuntando a como entrar a los tutoriales ya desde la pantalla de vuelo».
- S4. Menús: «también se necesita continuar con el globo de texto flotante que te vaya explicando los menús que hay ya estando en el vuelo libre, algunas personas mehan mencionado que no pueden encontrar o no saben como moverse por los menús». Ocho globos del diagrama. Mientras se leen, una ayuda mantiene el avión nivelado dando vueltas; termina en cuanto la persona toma el mando.
- S5. Pantalla de vuelo, propuesta A aprobada («si dale»): la flecha pasa a ser «☰ Opciones», y «Pausa» y «?» quedan siempre visibles, en computadora y en celular vertical y horizontal. «?» repite el recorrido de menús.
- S6. Taller y Actividades: seis globos cada uno, ofrecidos la primera vez que se abre ese menú.
- S7. «Ahora no» no vuelve a preguntar. Todos se repiten desde Opciones → Práctica → Tutoriales. Cada tutorial recuerda por separado si ya se ofreció.
- S8. Aterrizar es un tutorial aparte; si no existe todavía, el globo final lleva al aterrizaje guiado actual.

## Tasks

- [x] T1. Barra de vuelo con Opciones, Pausa y ? (S5)
- [x] T2. Motor de globos, memoria y menú Tutoriales (S1, S7)
- [x] T3. Primer vuelo (S2, S3, S8)
- [x] T4. Recorrido de menús (S4)
- [x] T5. Taller y Actividades (S6)

## Log

L1. Pedido original: el texto de S1. Correcciones y aprobación: S2 a S5 y «si dale» sobre la propuesta A y los globos.
L2. T1: barra fija con `?`, `Pausa` y `☰ Opciones`; una sola `#pause`, movida desde el panel; en celular vertical la barra ocupa la primera fila y las lecturas la segunda. Los tres botones responden a un segundo dedo.
L3. T2: `src/app/tutorial/`: `balloon.ts` (recorrido), `placement.ts` (posición sin tapar destino, avión ni palancas), `view.ts` (globo, flecha, anillo), `guide.ts` (preguntar, avanzar, pausar, devolver), `memory.ts` (clave `tutorials-v1`). Lista en Práctica → Tutoriales. La pregunta queda respondida al contestarla; irse sin contestar no cuenta. Quien tiene progreso guardado no recibe ofertas. El texto «Tócala» de la flecha pasa a «Toca este botón», porque ya no es una flecha.
L4. T3: ocho pasos completados con teclado por un piloto automático de prueba en todos los aviones; en el navegador, a teclado (1280x720) y a toques (390x844 y 844x390), con un choque recuperado en el aire. En el paso 7 el avión se recoloca en el aire, inclinado y visto desde el puesto del piloto.
L5. T4: ayuda de vuelo en `assist.ts`, probada con todos los aviones y piezas, con viento y en los tres campos. Si no puede sostener el avión, pausa.
L6. T5: Taller y Actividades, seis globos cada uno; se omite lo que el avión no tiene.
