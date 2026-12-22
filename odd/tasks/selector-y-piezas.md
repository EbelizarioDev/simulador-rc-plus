# Inicio, actividades, HUD, taller y piezas del Ranger

Pedido del 22 de diciembre de 2026, rama `plus`. Lee hasta `## Log`. Propuestas visuales en `design/inicio-taller-hud/`.

## Specs

- **S1** Inicio: "necesito que haya una opción para vuelo libre, unbotón claro porque ya me han dado feedback de que no saben donde aplastarle para iniciar, además otro botón para las "actividades"".
- **S2** Actividades: "tenemos que agregar secciones como de entrenamiento, arcade, competencia".
- **S3** "necesitamos un botón para volver al inicio, usualmente tengo que reiniciar la página".
- **S4** HUD: "En móviles los instrumentos tapan al avión, hay que corregir eso también". "Además siento muy lleno de cosas el HUD."
- **S5** Taller: "quiero que sea un menú, estilo Need For Speed Underground, en el cual teníamos el carro en el medio y flechas para cambiar entre carros e irlos viendo, sus estadísticas y personalizarlos de ahí mismo". "solo el Ranger va tener las modificaciones que te menciono, pero los demás aviones si quiero que aparezcan ahí y sus características". Sustituye al botón que rota y al panel «Elige un avión». El color del inicio se conserva: "Escoger el color ahí me parece perfecto".
- **S6** Ranger: "hay 3 versiones del Ranger, 850mm 1220mm y 1800mm, vamos a añadir las otras 2 versiones". "la más grande tiene flaps pero las otras 2 no".
- **S7** Piezas generales: "la conversión a taildragger y el añadido de flaps". "si necesito que los flaps tengan su modelo y se extiendan gradualmente, no que instantáneamente aparezcan completamente desplegados".
- **S8** Efecto de los flaps, al terminar lo anterior y en la misma sesión: "necesito que no apunten hacia abajo, en la vida real es literalmente lo contrario, apuntan la nariz hacia arriba y reducen la velocidad, lo que apunta la nariz hacia abajo es la reducción de velocidad, no la aerodinámica como tal. También sucede con el supercub."

- **S9** Diseño elegido: "El tablero es el diseño que más me gusta, pero no olvides añadir un botón para cambiar el escenario. Que la pantalla inicial sea el tablero y cuando entres al taller se vea como la propuesta de taller, junta lo mejor de ambos mundos." Inicio, actividades y HUD de `03-tablero`; taller de `02-garaje`.
- **S10** Estructura y Motor: "Déjalas, pero tienen que tener una razón de ser, de momento se comportan exactamente igual los motores y la estructura, necesito que tengan una diferencia real con la versión estandar."
- **S11** Sonido: "en los aviones ya diseñados debemos también agregar sonidos de motores diferentes, el acrobático quiero que por defecto sea nitro."
- **S12** Nitro aprobado: "Completo, con apagón opcional": más empuje (empuje/peso 1,15 en el Ranger), más peso con el tanque lleno, combustible con indicador en el HUD (unos 8 minutos a fondo) que aligera el avión, ralentí que sigue empujando, respuesta con retraso y humo. "Que se pueda ahogar se activa en Ajustes": desactivado de serie. El eléctrico es inmediato y silencioso, y su batería pierde algo de fuerza al final. Cifras de partida, sin medir.
- **S13** Motor en las Cub: "Ambas opciones, eléctrico y nitro, para que sea el gusto de cada uno". Super Cub y Cub clásico eligen motor en el taller, eléctrico de serie. T-28 con sonido radial.
- **S14** Ranger de 1220 mm: "ambas versiones del ranger están mucho mejor modeladas que el ranger original. si te das cuenta las proporciones son bastante distintas, ¿será que puedes también afinar el ranger normal y el pa18? el pa18 dejalo para después pero el ranger normal si lo quiero de una vez, ya que es el que usamos como entrenador principal." Solo aspecto y proporciones: el vuelo no cambia.
- **S15** HUD desplegable: "que haya un botón tipo una flecha que lo despliegue, sin el desplegado, ya desplegado poder palomear que es lo que se quiere ver (instrumentos, mapa, rumbo, etc)." Sustituye a «Más». Lo palomeado sigue visible al cerrar el desplegable. Además: "no me gusta ver la barra negra arriba, siento que contrasta feo, prefiero tener solo la flechita". Sin barra: de inicio solo se ve la flecha. Velocidad, altura y motor son casillas como las demás, y flotan sobre el paisaje con sombra, sin fondo negro. «Menú», pausa, cámara y práctica pasan al desplegable. La elección se recuerda. Los avisos importantes (emergencia, sin combustible, lección o misión) aparecen siempre.

## Tasks

| ID | Specs | Estado | Commit |
|---|---|---|---|
| T1 Propuestas visuales y elección del piloto | S1–S5, S9 | hecho | 43227f3 |
| T2 Inicio, actividades y volver al inicio | S1–S3, S9 | hecho | a0f72e7 |
| T3 HUD despejado y móvil | S4, S9 | hecho | a0f72e7 |
| T4 Taller con flechas y estadísticas | S5, S9 | hecho | e7fe73a |
| T5 Ranger de 850 y 1800 mm | S6 | hecho | 8f00f2f, c50d266 |
| T6 Rueda de cola y flaps como piezas | S7 | hecho | 6b09c33, 10b9808 |
| T7 Diferencias reales de nitro y balsa, sonidos por avión, Acrobático nitro | S10–S13 | hecho | ea6b30e, 10b9808 |
| T8 Efecto de los flaps | S8 | hecho | 6b09c33 |
| T9 Afinar el aspecto del Ranger de 1220 mm | S14 | hecho | cf1c09c |
| T10 HUD sin barra, solo flecha y casillas para elegir qué se ve | S15 | hecho | 599228e, 4415916, 4c2575e |

## Log

- **L1** (piloto): "Escoger el color ahí me parece perfecto, pero volvemos a lo mismo, tenemos que volver al taller para escoger las modificaciones."
- **L2** (piloto): "sigue con las propuestas visuales tu."
- **L3** `design/inicio-taller-hud/`: 01-pista, 02-garaje, 03-tablero y sus versiones de celular 04, 05 y 06. Estructura y Motor del Ranger aparecen como piezas, pendiente de confirmar.
- **L4** (piloto): "Dime que podemos hacer con el motor nitro además del sonido para que sea diferente".
- **L5** (piloto): "Para las siguientes tareas, necesito que uses el nuevo perfil. Es uno más potente y traete la skill de profile advisory también de bush pilot. Aunque lo más probable es que solo usemos full opus porque ya no hay sub de gpt hasta las 3pm". Perfil: `Premium-Full-Opus`, desde T4. T2 y T3 empezaron con `Full-Eco`.
- **L6** T2 y T3: 1841 pruebas aprobadas, 3 omitidas; multijugador 11. La versión web abre el inicio y no la lista de salas, salvo con invitación. Salida de sala comprobada en navegador con servidor simulado, no con el real.
- **L7** (piloto): "Busca el ranger FMS 850 mm, es diferente su dseño, replicalo." Reabre T5 solo para el aspecto del 850 mm, que hoy usa las formas y la pintura del 1220.
- **L8** (piloto): "Haz lo mismo con el de 1800mm". Reabre T5 también para el aspecto del 1800 mm: replicar el modelo real en lugar de adaptar el 1220.
- **L9** Referencias reales en `build/diseno/r850` y `build/diseno/r1800` (sin versionar). 850: blanco con trazos naranjas, negros y grises. 1800: blanco con verde, negro y cuadros. Se replica al terminar T6, porque comparte archivos. El selector de color cambia el naranja o el verde; de fábrica, el color real.
- **L10** Réplica real del 850 y 1800 en `plus-ranger` (a0e5685), comparada con fotos y planos del manual: 2013 pruebas aprobadas en esa rama. Pendiente de decisión del piloto: el 850 real tiene un estabilizador más grande y su manual pide unas tres veces más recorrido de mandos; no se aplicó porque cambia el manejo.
- **L11** (piloto): "parece que rompiste el hud, necesito que lo arregles. Si quieres regrésalo a como estaba antes." Causa: Práctica conservaba `bottom` y recibía `top`, y se estiraba sobre el mapa. Corregido en la rama `plus-hud` (2a9b09b): Práctica pasa a la barra y todo cuelga de su borde medido. Se une junto con T10.
- **L12** (piloto): "Tengo una idea para solucionar el problema del hud, que haya un botón tipo una flecha que lo despliegue, sin el desplegado, ya desplegado poder palomear que es lo que se quiere ver (instrumentos, mapa, rumbo, etc)."
- **L13** (piloto): "Además no me gusta ver la barra negra arriba, siento que contrasta feo, prefiero tener solo la flechita"
- **L14** (piloto): "Cambié al perfil premium full, para abaratar los gastos de claude. Imagino que los agents que estaban trabajando no van a tener problema. Y si estoy de acuerdo con la tabla que me diste, continúa cuando puedas, quiero ver pronto el como queda, para poder mandarlo a testear con usuarios."
- Tabla aprobada: velocidad, altura, motor, mapa, rumbo, ascenso, horizonte, combustible o batería, instrumentos y guía; pausa, cámara, cámara lenta, retroceso, práctica, taller, lección e inicio. Ninguna casilla activa por defecto.
- Revisión: separar los cambios de conexión, HUD y réplica 1220; no publicar la rama completa sin elegir el alcance de la revisión.
- **L15** T10 reemplaza la disposición provisional de `plus-hud` sin incorporar su repintado experimental. Chromium: diez casillas, persistencia, Práctica y cierre en 1280×800, 390×844 y 844×390. Respaldo anterior en `build/revision/dist-anterior-5lDc/`.
- **L16** `db5906a`: integración del 1220. Referencia de vuelo idéntica, TypeScript y compilación correctos, 2104 aprobadas y 3 omitidas de cabina, 11 de servidor. Revisión independiente sin bloqueos. En Chromium con servidor simulado, la entrada pendiente permanece en el vestíbulo y tres respuestas tardías tras salir no reabren la sala. Sonido sin escuchar.
