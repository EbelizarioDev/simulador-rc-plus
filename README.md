# Simulador RC Plus

Fork local de `simulador-rc` desde `cd5a493`. Incluye el Ranger V2 1220, el Twin Otter bimotor de 1450 mm, el Super Cub V2, el Extra 300 de 2000 mm, el Cub clásico de 1300 mm, el Warbird T-28 de 1400 mm, el F-16 de 740 mm, el Mustang P-51D de 1450 y 800 mm y otros dos tamaños del Ranger, de 850 y 1800 mm, con la simulación física original de 250 Hz.

[Abrir en GitHub Pages](https://ebelizariodev.github.io/simulador-rc-plus/) · [Guía de mandos y novedades](docs/primer-vuelo.md) · [Plan de Plus](docs/plan-plus.md) · [Estado del desarrollo](odd/HANDOFF.md) · [Validación](docs/validacion-plus.md)

## Volar con amigos

[Abre el multijugador en Sites](https://ranger-rc-plus.jokeybutterfly4.chatgpt.site). Elige un nombre y el avión que vas a volar. Si es un Ranger, elige también uno de los ocho colores. En **Crear sala** selecciona el campo y desmarca **Mostrar en salas públicas** si prefieres compartir el acceso solo por enlace o código. Quien tenga ese enlace o código puede entrar. La sala sigue abierta mientras quede algún piloto conectado.

- Pulsa **Copiar invitación** y comparte el enlace. Tus amigos también pueden usar **Usar código**, entrar desde **Salas públicas** o crear su propia sala.
- Cada piloto elige sus controles. Hay ocho plazas y un color por plaza. Si el color ya está en uso, la sala asigna otro y lo indica antes de volar. Los aviones que no son Ranger conservan su pintura y la sala les da un color para la etiqueta y el mapa.
- Busca el número, el nombre y la distancia sobre cada compañero, o su color en el mapa. En **Sala** ves qué avión vuela cada piloto y puedes enviar avisos de pista, copiar la invitación y salir.
- El contacto entre aviones puede romper ambos en vuelo o durante el rodaje. Un golpe fuerte contra el suelo también puede separar las piezas. **R** devuelve el avión a su posición de salida. El servidor compara trayectorias en intervalos de tiempo compartidos. La calidad de la conexión y la frecuencia de cuadros afectan la precisión. Las piezas sueltas son visuales y no causan daños posteriores. Si un avión pierde una punta, un ala o una rueda, los demás pilotos lo ven sin ella. Quien entra después lo ve igual, sin los restos en el suelo.
- Las salas aceptan todos los aviones, siempre con sus piezas de serie. El avión se elige antes de entrar y no cambia dentro de la sala. Al salir recuperas tu avión con sus piezas y su color. El Mustang se elige con su decoración, y los demás ven cómo sube y baja el tren.
- Pulsa **Aspecto de tu piloto** antes de entrar para elegir cómo se ve tu figura. Cada plaza tiene su propia estación: ahí ves a los demás pilotos, con su aspecto, desde que entran en la sala, aunque aún no hayan sacado el avión. Siguen a su avión con la mirada y no son obstáculos. Si alguien mueve a su piloto con **K**, los demás lo siguen viendo en su estación.
- En **Guamúchil** los pilotos están de pie, uno al lado del otro, delante de las gradas y fuera de su techo. Los aviones salen frente a ellos y ruedan en línea recta hasta la cancha. En **Sala → Salir desde** puedes elegir **Cancha**.
- **Volar solo** conserva las lecciones y todos los aviones. En el HTML portátil puedes cambiar la pintura del Ranger sin conexión. El botón **Multijugador** abre Sites y requiere internet.

Para probar salas locales con Node 22.18 o superior ejecuta `npm run multijugador` y abre dos sesiones en el puerto 5194. El servidor usa SQLite en memoria. `npm run test:multijugador` verifica el protocolo y las colisiones. `npm run build:sites` genera el Worker con el mismo protocolo para el enlace D1 `DB` y las migraciones de `drizzle/`, que se aplican en orden.

## Primer vuelo

Si es tu primera vez, pulsa **Actividades → Aprende los controles** o **E** en el tablero inicial. Prueba potencia, elevador, alerones y timón con el modelo en el hangar. Puedes repetir el tutorial desde **Práctica → Escuela** con el avión que tengas seleccionado. El control activo se muestra y se cambia con el botón **Control: Teclado** del encabezado.

1. Abre **dist/Simulador-RC-Plus.html** en un navegador con WebGL 2. El archivo incluye los modelos y texturas. Puedes copiarlo solo y usarlo sin conexión.
2. Pulsa **Vuelo libre** en el tablero y pulsa **T** una vez. Con el Ranger de serie, sin viento ni freno, espera a que despegue. Corrige con toques breves de las flechas. La flecha abajo levanta el morro. **V** limita las flechas y el timón al 40 % de recorrido.
3. Con pantalla táctil, elige **Táctil**. Desliza la palanca izquierda hacia arriba para acelerar. El motor conserva su posición cuando sueltas el dedo. El eje horizontal mueve el timón. En la derecha, tira hacia ti para subir y mueve a los lados para inclinar las alas.
4. Un mando de Xbox (o cualquiera que el navegador reconozca con el mapeo estándar) vuela al conectarlo, en Mode 2: stick izquierdo para motor y timón, derecho para alerones y profundidad. Para otra radio o mando, abre **Dispositivos**, mueve una palanca y busca el eje que cambia. Asigna los cuatro canales, captura los recorridos y revisa los valores antes de aplicarlos. La calibración dura la sesión salvo que decidas guardar el perfil local. Al volver, revísalo y aplícalo. Si el navegador limita los mandos o el almacenamiento en archivos locales, usa el servidor de desarrollo.

## Recorrido de la demo

Para ver el **Super Cub V2** con matrícula **N3817Z**, abre el **Taller**, pulsa la flecha derecha y elige **Inspeccionar → Perfil** o **Vientre**. Está dibujado desde el manual y las fotos de su kit de 1700 mm: fuselaje de 103 mm de ancho en la cabina y llantas de 159 mm ([medidas](docs/supercub-referencias.md)). En el mismo **Taller** eliges blanco y gris o amarillo y negro. Con otra flecha llegas al **Extra 300**: acrobático de ala media y puntas cuadradas, cabina larga, deriva alta y cubrerruedas. Se pinta de blanco, rojo y azul o de azul y naranja. Vuela en 3D: sostiene el estacionario colgado de la hélice y el vuelo a cuchillo ([cómo hacerlo](docs/primer-vuelo.md#una-vuelta-con-el-extra-300)). La escuela sigue en el Ranger. Para ver el **Accord Coupé negro** y el **Vento blanco**, abre **Práctica → Campo → Ver estacionamiento** y arrastra para girar la cámara. Sal con **Esc**. El vuelo seguirá en pausa.

El **F-16** es un jet eléctrico con ventilador entubado (EDF) de 64 mm y 12 palas. En el **Taller** elige **Gris de combate** con depósitos y misiles decorativos o **Exhibición tricolor** sin cargas. Ambos vuelan con la misma [calibración del kit gris](docs/calibration/f16-64.md). Para el primer vuelo, [anticipa el gas](docs/primer-vuelo.md#el-primer-jet-f-16).

El **Twin Otter** es un bimotor de 1450 mm con hélices que giran en sentidos opuestos, flaps y luces. Es el último avión del **Taller**, en **Rojo y blanco** o **Azul del Caribe** ([medidas y vuelo](docs/calibration/twin-otter-1450.md)). Puedes [practicar con un motor parado](docs/primer-vuelo.md#el-bimotor-twin-otter).

La primera vez que entras a vuelo libre, al **Taller** o a **Actividades** se te ofrece un tutorial guiado. **?** repite el recorrido por los menús, y todos están en **☰ Opciones → Práctica → Tutoriales**.

1. Pulsa **Taller**. Con las flechas de la pantalla o del teclado recorres los aviones y ves su crucero, pérdida, empuje, alabeo y peso. En el Ranger eliges **Versión** (850, 1220 o 1800 mm), **Tren**, **Flaps**, **Estructura**, **Motor** y color; en la Super Cub, el Cub clásico y el Extra 300, el **Motor**. Las cifras se actualizan y muestran la diferencia con la versión de serie. **Inspeccionar** abre las vistas **Perfil**, **Tren**, **Morro**, **Cotas** y **Mandos**, que mueve las superficies con el motor detenido, y la **Ficha de vuelo**. **Volar** empieza el vuelo libre con ese avión. En vuelo, **M**, **H** o **☰ Menú → Cambiar avión** vuelven al taller; un cambio de avión o de piezas reinicia el vuelo.
2. En **Práctica → Campo** elige **Mesa Colorada** y **Atardecer / amanecer**. También están disponibles **Club del Valle**, **Guamúchil · COBAES** (cancha de 96 × 58 m con porterías, gradas, árboles y estacionamiento), luz de mañana, nublado, noche, pasto y asfalto. La mañana, el atardecer y la noche se eligen también en el inicio, en **Hora del día**. El **Volumen** está en **☰ Opciones** y se recuerda. El avión se elige en **Taller** y el campo con el botón **Escenario** del tablero inicial. Puedes regular dirección, intensidad y ráfagas. Las alas, el fuselaje, la hélice, la cola y las ruedas pueden chocar con los obstáculos del campo. Las copas de los árboles usan volúmenes redondeados. En Guamúchil puedes entrar por la boca de las porterías, pero los postes, el travesaño y las redes pueden dañarlo. Cuenta la velocidad perpendicular al contacto: un roce puede no dejar marca, un golpe lateral puede dañar solo el ala y una toma brusca puede romper el tren sin terminar el vuelo. La resistencia depende del modelo y el material; la balsa cede antes que la espuma. Son estimaciones, no ensayos reales. Volcado o de lado, el avión descansa sobre el ala, la cabina o la deriva. Tras un impacto, pulsa **R** o toca **Volver a la pista**. El mismo botón aparece cuando el avión queda quieto en el suelo, volcado o sin hélice, ala o ruedas; mientras siga en movimiento, no aparece.
3. En **Práctica → Escuela** elige **Eslalon**. Observa los mandos, cambia a cabina con **C** o el selector y pulsa **Tomar el mando**. **Espacio** continúa desde la muestra elegida. También hay aterrizaje, rizo y tonel. Los cuatro ejemplos se vuelan con el Ranger de serie, sin viento.
4. En **Práctica → Volar** prueba **Pasada de precisión** y **Eslalon**. Cruza los ocho aros en orden. El ámbar es el siguiente. Se compara por aciertos, puntos y tiempo. El récord es por configuración y recorrido durante la sesión. Retroceder o tomar un ejemplo permite practicar sin sustituir el récord. En **Práctica → Misiones** prueba **Contrarreloj**: diez aros con cuenta atrás de 3 s, cronómetro, parciales en cada aro y +3 s por aro fallado; el récord es por menor total. También está **Concurso de toma**: cinco intentos desde el mismo inicio y con las mismas condiciones, puntuación por distancia de la primera toma a la diana, −25 por rebotar y −50 por irse al aire, con tabla de clasificación y mejor total de la sesión. Y **Limbo**: una barra cada vez más baja entre dos postes; si la tocas, el avión se rompe con el despiece, y la mejor marca de la sesión se ordena por niveles superados y menor margen en el último. Y **Revienta globos**: doce globos repartidos por el campo que estallan al tocarlos, con contador, cronómetro y pista hacia el globo más cercano; la mejor marca de la sesión es la de más globos y, con los doce, la de menor tiempo. Y **Bombardeo de saquito**: cinco saquitos para soltar con la tecla **N** (o el botón **Soltar** en pantalla táctil) sobre una diana en la hierba junto a la pista; puntúa 100, 50 o 20 puntos según la distancia al centro (anillos de 2, 5 y 10 m) y la mejor marca de la sesión es el mayor total.
5. Pulsa **L** para ver hasta 30 s con seis vistas, trazado, palancas, altura, velocidad y saltos a eventos. Las flechas avanzan por muestras, **Espacio** reproduce y **CSV** descarga los datos. **Esc** conserva el vuelo pausado. **Volver a este punto** recupera una muestra física y descarta el futuro.
6. En vuelo libre, **J** cambia al puesto de piloto y **O** alterna el visor de aumento para vistas desde tierra. **K** abre la posición del piloto: elige el punto en el mapa, camina o mira desde ahí. La cámara J, el visor y el sonido usan ese punto. Si no lo mueves, el piloto está en la estación desde la que sale tu avión, o en su puesto habitual cuando sale de la pista. En **Práctica → Ajustes**, **Conservar suelo en vista J** mantiene la pista en el encuadre durante la aproximación; viene desactivado. Aparece a distancia en pantallas compatibles, sin palancas táctiles ni gráficos ligeros. En **Práctica → Ajustes** puedes activar la respuesta progresiva. **RePág** y **AvPág** ajustan el trim de profundidad y **Inicio** lo centra. **0–9** fijan el motor entre 0 y 90 %.

## Ver los prototipos al compilar

Con Node instalado, desde la raíz del repositorio ejecuta `npm run prototipo` en tu terminal de WSL. Se abrirá el HTML portátil actual en el navegador predeterminado de Windows. Deja la terminal abierta para ver cada versión distinta que se termine de compilar. Detén la vista previa con Ctrl+C. Para abrirlo una sola vez usa `npm run abrir`.

Estos comandos usan el archivo local, sin servidor. Si aún no existe, ejecuta `npm run build` con las dependencias instaladas. También puedes abrir directamente `dist/Simulador-RC-Plus.html`.

## Aterrizaje guiado

En **Práctica → Volar → Aterrizaje guiado** empiezas en pausa a 12 m, con la cámara de seguimiento. Pulsa Espacio o Continuar. Cruza el marco amarillo con el centro del avión. Las siguientes puertas son turquesas. Busca una toma suave en el centro de los anillos de la pista.

Al tocar verás la distancia al centro y la velocidad de descenso justo antes del contacto. **Repetir** dibuja en blanco discontinuo los últimos 30 s de la trayectoria anterior, hasta la primera toma. La línea describe lo que volaste, incluso si te saliste de la pista. Puedes cambiar viento y efecto suelo entre intentos. El botón × quita la guía sin reiniciar. Con **Ver toma** puedes comparar las dos últimas aproximaciones y saltar a cada puerta. Retroceder conserva el ejercicio. Reiniciar, cambiar de avión o entrar en una lección termina la guía.

Para revisar el Ranger abre el taller con **H**, pulsa **Inspeccionar** y elige **Perfil**. [Comparación de perfiles a la misma escala](docs/ranger-perfil.png).

## Práctica libre

| Acción | Cómo se usa |
| --- | --- |
| Repetir una aproximación | En **Práctica** elige aterrizaje a 12 m, crucero a 40 m o pista. Los dos inicios aéreos aparecen en pausa. Conservan tu avión y viento. El crucero usa el equilibrio de cada avión en calma. En final, el Ranger parte a 11 m/s con motor cerrado y la Super Cub a 14 m/s con un 15 % de potencia. |
| Pausar | **Espacio** o **Pausa**, siempre a la vista arriba a la derecha. Al ocultar la pestaña se pausa el vuelo. Para continuar vuelve a pulsar el botón. |
| Repetir los últimos segundos | **Z** vuelve hasta 5 s y deja el vuelo en pausa. **X** alterna velocidad normal y media. |
| Elegir un instante | En pausa o tras un impacto, abre **Revisar vuelo**. Explora hasta 30 s con muestras cada 0,1 s y muestras adicionales al cruzar puertas, aros y al cambiar el contacto con el suelo. Cada curva tiene su propia escala. **Volver a este punto** recupera el estado y descarta el tramo posterior. |
| Volar con menos carga gráfica | En **Práctica**, activa **Gráficos ligeros** para reducir la resolución interna y quitar el humo. **U** silencia el sonido. |
| Volar con motor nitro | El tanque dura unos 8 minutos a fondo. Al vaciarse, el motor se para y toca planear. **R** lo llena. En **☰ Opciones** puedes activar la lectura de combustible o batería, y también la de los flaps y los frenos. El motor empuja en ralentí y tarda en acelerar. En **Práctica → Ajustes**, **El nitro se puede ahogar** hace que se apague si abres el gas de golpe desde ralentí; arranca otra vez en el suelo, parado y con el gas cerrado. Viene desactivado y no actúa en lecciones, escuela ni salas. |
| Volar con motor eléctrico | La batería pierde algo de fuerza en el último 20 % y, al agotarse, el motor se corta. **R** la carga. |
| Probar una parada de motor | **Práctica → Ajustes → Combustible o batería al salir → Casi vacío**. El avión sale con un 10 %: algo menos de un minuto a fondo con nitro y unos 20 s con batería. |
| Usar los flaps | **F** o el botón **Flaps** en el Super Cub V2, el T-28, el Mustang de 1450 mm, el Twin Otter, el Ranger de 1800 mm y los Ranger con kit. Tardan unos 2 segundos en extenderse, levantan el morro y frenan el avión. |
| Subir y bajar el tren | **,** (coma) o el botón **Tren abajo**, que también dice dónde está. Solo en el Mustang de 1450 mm. Tarda 4 segundos, no se recoge en tierra y sin ruedas se aterriza de panza: se rompe la hélice. |
| Volar de noche | **Práctica → Campo → Luz del día → Noche**. Las balizas marcan los bordes de la pista, así que puedes despegar y aterrizar con cualquier avión. Al elegirla se encienden las luces del avión. **Q** o el botón **Luces**, en **☰ Opciones**, las apaga y las enciende, también de día. El F-16, los Ranger de 850 y 1800 mm, el Super Cub V2 y el Twin Otter llevan focos que alumbran el campo. El de 1800 mm lleva además luces de navegación y estrobos; el Super Cub V2, el Twin Otter, el Cub clásico, el T-28 y el Extra 300, luces de navegación. El Ranger de 1220 mm no tiene luces y el botón lo indica. Un foco se apaga si se rompe el ala que lo lleva. En una sala, cada piloto elige su propia luz del día. Durante una lección no se pueden cambiar. |
| Orientarse | El mapa sigue el norte, la franja representa la pista y la flecha amarilla el avión. La distancia se mide desde la salida. La flecha verde indica hacia dónde sopla el viento horizontal. **G** cambia el viento. |
| Practicar emergencias | **Y** corta el motor en vuelo libre y lo devuelve a la posición actual de las palancas. En **Práctica → Fallos** hay además motor limitado al 35 %, alerones bloqueados y planeo desde 21 m con corte a los 3 s. La repetición y el CSV marcan cada cambio. |
| Reiniciar | **R** regresa al suelo, **M** abre el taller para cambiar de avión y **C** cambia de vista. |
| Vestir a tu piloto | En el inicio, **Piloto**. Elige sexo, color de piel, cabello, color de cabello y uno de seis atuendos. Arrastra la figura o usa las flechas para girarla, y **Ver de cerca** para la cara. El navegador recuerda tu aspecto. |
| Elegir dónde sale el avión | En el inicio, **Salida**. En vuelo, **Práctica → Campo → Punto de salida**. Hay ocho lugares por campo y cuatro más en Guamúchil, frente a las gradas, donde empieza el vuelo si no eliges otro; desde una estación o desde las gradas, rueda hasta la pista o la cancha. **R** vuelve al lugar elegido. El navegador lo recuerda para la próxima vez. Lecciones y misiones usan su propia salida. En una sala, **Salir desde** elige pista o estaciones y tu número de piloto te reserva un lugar propio. |

El historial se guarda en memoria y comienza de nuevo al cambiar de avión, configuración o punto de partida. Recupera daños, viento, potencia, flaps y frenos. Los mandos momentáneos se centran. Si hay una emisora conectada, su posición actual vuelve a mandar al continuar.

Las cinco lecciones conservan sus criterios y bloqueos. Durante un intento, el mapa, la cámara lenta, el teclado suave y el retroceso quedan desactivados. El progreso se guarda en la base local `simulador-rc-plus`, separada del original. Para traer tus resultados, exporta el progreso del original e impórtalo en **Lección**. El panel se cierra con **Cerrar ×** o **Esc**; si hay un intento en curso, la lección sigue. El progreso depende del navegador y del origen de la página.

## Desarrollo

Con Node 22.18 o superior y pnpm, ejecuta `pnpm install --frozen-lockfile` y `pnpm run dev`. El puerto predeterminado es 5193. Usa `pnpm run build` para preparar el sitio y el HTML portátil, o `pnpm run portable` para generar solo el archivo. Los resultados en `dist/` se regeneran y quedan fuera de Git.

Verifica los cambios con `pnpm run typecheck`, `pnpm test` y `pnpm run sign-off`. Consulta la [guía de validación](docs/validacion-plus.md) para interpretar el informe y probar el archivo portátil. La referencia técnica heredada que sigue documenta etapas anteriores.

## Referencia técnica heredada

A flight simulator for RC pilots, built from the physics up. What exists today is the
**headless flight core** — a deterministic 6DOF model of one real airframe that can explain a
crash instead of hiding it — and the first slice of milestone M2: a 3D viewer in the browser that
flies that same model with no second physics path anywhere (see [Fly it](#fly-it)). The five-lesson
training arc is in the viewer too (see [Try the lesson arc](#try-the-lesson-arc-m7)); there is no airframe
editor yet; what M3 adds is the input layer — a radio and a console
controller, calibrated by the owner on the page itself. The owner judges the model by flying it, so
both ways of flying it exist and they fly the same model.

The reference airframe is the owner's **FMS Ranger V2 1220 mm** (EPO foam, electric, tricycle
gear, no flaps), the way he flies it: 3S 2200 mAh pack, no gyro. Beside it — never instead of it —
sits his second model, the **Super Cub V2 1700 mm** (taildragger, flaps, 6.25 in balloon
tyres): two data files read by the same typed accessors, and the garage (`M`) chooses which one you fly. Every
coefficient in the model is either published, derived from geometry in code, or an estimate with
the assumption written down next to it.

The Ranger is drawn as the V2 is, from its manual's drawings and photographs of the red one: red
over a white belly, a navy stripe with chequers at the nose and the tips, and a sprung nose leg. Its
flight numbers predate that drawing and are untouched, so the wheels stay where the model touches the
strip, closer together and on shorter legs than the real ones.

The Ranger's other two sizes are separate airframes, each drawn as the real model: the **850 mm**,
white with orange, black and grey strokes, is light, quick to roll and easily moved by the wind, and
the **1800 mm**, white with green bands and chequers, is the steady one and the only one with factory flaps.
Picking a paint replaces the red, the orange or the green and leaves the rest of the scheme. Many of their numbers are provisional, each with its basis in
`src/data/aircraft/ranger-850.json` and `ranger-1800.json`
([decision](docs/adr/0008-ranger-family-of-three-airframes.md)).

The three sizes take parts: a tail wheel conversion, a balsa structure and, on the 850 and the 1220, a
flap kit. The 1220, the 1800, both Cubs and the Extra 300 can be flown with an electric or a nitro engine. `composeAircraft` in `src/data/config/parts.ts` builds the airframe and `partOptions` says what
each one takes ([decision](docs/adr/0010-parts-and-the-flap-position.md)).

## Run it

Node 22.18+ and pnpm (developed on Node 26 / pnpm 12): `node` strips TypeScript types on its
own from 22.18, and `tools/demo/hooks.mjs` completes the core's extensionless imports so
`npm run demo` needs no bundler and no extra dependency.

```
pnpm install
pnpm test          # suite covering unit, calibration, geometry, audio, perf, render and demo
pnpm run typecheck
pnpm run dev       # the 3D viewer, at the URL Vite prints (http://localhost:5193 by default)
pnpm run build     # the same viewer as a static bundle in dist/ — no runtime download of anything
```

The 3D viewer needs `three` and Vite; the flight core still imports no framework, reads no clock
and touches no DOM, and `tests/unit/simulation.test.ts` fails if anything under `src/` ever reads
one. The viewer's real time comes from `index.html`, which is the only file in the program that
knows what time it is.

## Fly it

Two ways to fly the same aircraft, and the same 250 Hz core step behind both.

### The 3D viewer (M2, slice 1)

The page opens on the start board: a large **Vuelo libre** tile with the live 3D preview of the
selected aircraft, **Taller** (the garage, with a photograph of that aircraft in its present colour and
parts), the three activity
sections (**Entrenamiento**, **Arcade** and **Competencia**) and the **Escenario** and **Control:
Teclado** buttons. The field button cycles every field; the control button opens the device choice
(**Teclado**, **Mando**, **Radio**), and choosing Mando or Radio opens the calibration panel with that
class chosen. **Multijugador** stays on the board and the colour picker is shown for every size of the
Ranger, each keeping its own colour; **De fábrica** is the model's own scheme. The twelve activities launch their existing features, and the entries limited to the Ranger
say so, are flown with the default Ranger and give the pilot's own aircraft and parts back on the way out.

In flight, use the top-right arrow. **☰ Menú** opens **Continuar**, **Volver a la pista**, **Cambiar avión**, **Actividades**
and **Volver al inicio**; returning home ends the lesson, mission, replay or room cleanly and resets
the flight without reloading. The arrow opens ten optional readings: speed, height, motor, map,
heading, climb, horizon, fuel or battery, instruments and the control guide. None are selected
initially. They remain visible when the drawer closes and are saved locally when available.
The drawer also contains the flight actions, practice and garage. Warnings
(a stall, a lost device, a diagnosis), lesson/mission cards and the frame test stay reachable.

```
npm run dev        # then open http://localhost:5193
```

A ground plane with a 180 m runway strip running north from the origin, a horizon in fog, a sun
with a shadow, and the owner's aircraft built from the dimensions in its own data file — the Ranger
from `src/data/aircraft/ranger-v2-1220.json`, the Super Cub V2 from
`src/data/aircraft/pa18-super-cub-v2-1700.json` or the Extra 300 from
`src/data/aircraft/extra-300-2000.json`, whichever he selected: tapered fuselage, high or low wing with
the published span and area, tailplane, fin, propeller disc at the published diameter, three wheels
on the published stations and a canopy. The Extra 300 is a mid-wing aerobatic monoplane with a
round cowl, bubble canopy, large control surfaces and taildragger gear with wheel pants; the school
and the multiplayer rooms stay on the Ranger. The finish is generated in code and **shipped as versioned
images for the airframe**: `src/assets/airframe/` holds a livery, a roughness map and a bump map per
aircraft, painted by `tools/art/generate.ts`, reproducible byte for byte, each file beside a
`.provenance.md` sidecar that names the generator and records that no third-party asset went into it
(ADR 0005). The **airfield** is still code: the grass is a `DataTexture` generated at runtime, the
runway markings are geometry, and no image file is loaded for it from anywhere. No CDN, no GLTF, no
download at runtime: `three` is the only dependency the scene adds.

The aircraft is placed from `FlightState` — position, attitude and nothing else — and the physics
runs at the core's fixed 1/250 s step behind the same real-time accumulator the terminal demo uses.
There is no rotation animation and no "feel better" fudge: the model's known takeoff MISS (late,
flat rotation: see `docs/calibration/ranger-v2-1220.md` §7.8) is what you will see.

The page also makes a sound, and **every bit of it is synthesised in code**: no sample, no
recording, no fetched asset, no new dependency. Three voices follow the state the core returned.
The motor's tone sits on the propeller shaft's own rate — the same derivation the mesh's propeller
turns by — so it is `designRpm / 60` times the throttle the model is being handed: 150 Hz on the
Ranger and 138 Hz on the Cub at full throttle. The propeller adds a blade-pass tone at the blade
count times that rate (300 Hz and 277 Hz), which is what two blades passing a point *means*. The
wind's level follows the **indicated** airspeed, the air-relative speed the HUD shows and not the
ground speed, so an airframe parked in a gale still hears the wind. Close the throttle and the motor and the
propeller fall to nothing while the wind stays: that is the glide, and it is the one thing the sound
exists to say that the numbers do not.

**A combustion engine replaces the motor's tone.** The data names the voice: a raspy two-stroke on the
Rangers, a slower four-stroke on the Cubs, a large twin on the Extra 300 and a radial on the T-28.
Each is two seeded loops of exhaust pulses from `src/core/engine-voice.ts`, one for idle and one for
full rpm. Their timbre was checked as spectra, not against a recording. Its lever is the engine's own
speed (`propellerLever` in `src/app/engine-status.ts`), which idles, lags and stops, and the drawn propeller
turns at the same one. A nitro engine also leaves a smoke trail (`src/render/exhaust.ts`).

**The wind is heard from where you are watching it.** Its level follows the indicated airspeed and
then the listener's *actual distance* from the model: full from `chase` (2.56 m behind and above, and
its own placement's station rather than a camera still catching up, so that view's wind is exactly
full at every speed) and from `cockpit` (the listener sits at the model), about a third of that from
`side` — the external ground observer standing beside the strip, at a declared floor of
0.32 = 2.56 m / 8 m — and in `free` whatever the orbit's own distance makes it, so zooming in is
heard as getting closer and pulling out as moving away. That is one inverse-distance rule with two
declared references in `src/core/audio.ts`, not a gain per view, and the motor and the propeller are
not attenuated by it at all: they are the model's voice, not the camera's.

**The sound starts on a real gesture.** Browsers refuse to start audio outside one, so nothing is
played until the first key press or mouse click on the page, and it stays on from there. It is
silenced on `R` (back on the strip at rest, on that frame) and retuned on an aircraft change to the one you
switched to, at that aircraft's own rpm and blade count. **A browser without Web Audio flies exactly
as it did — silently**; the rig reports itself unavailable and does nothing at all.

Where those frequencies come from is stated rather than dressed up: they are the **kinematics of
derived data**. `designRpm` is itself an estimate for the Ranger (9 000 rpm) and arithmetic for the
Cub (8 300 rpm, from its data file), there is no tachometer reading and no acoustic measurement of
either model in this repository, so 150 Hz / 300 Hz are what that number and that blade count
describe — not a claim about how the owner's aeroplane sounds. The three levels, the wind's filter
and the envelope (a first-order spool with an 80 ms time constant, stepped from the same 0.25 s
frame cap the physics uses) are declared **timbre choices** in `src/core/audio.ts`, kept as named
constants so they can be changed in one place.

| Key | What it does |
|---|---|
| `W` / `S` | throttle up / down |
| `UP` / `DOWN` | elevator: `UP` pitches the nose down (stick forward), `DOWN` pitches it up |
| `LEFT` / `RIGHT` | aileron left / right (roll) |
| `A` / `D` | rudder left / right (yaw, and the nose wheel on the strip) |
| `F` | flaps: clean, then each setting the aircraft declares, then clean again |
| `,` | gear up / down, on the aircraft whose gear folds (the Mustang 1450); refused on the ground |
| `B` | brakes on / off (ramps to the full pedal) |
| `G` | wind and seeded gusts on / off |
| `N` | drop a saquito during the bag-drop mission |
| `R` | reset to the strip, at rest, sticks centred, flaps up |
| `M` or `H` | open the garage: aircraft, parts, colour, figures and inspection |
| `C` | cycle the camera: chase, cockpit, side, free |
| `P` | measure 8 s of frame time — the protocol is [below](#measure-the-frame-rate-s7) |
| `I` | calibrate a radio or controller for this session only, with [optional local copies](#calibrate-a-radio-or-controller-s4) |

The garage picks which aircraft you fly: one stop per family (`aircraftFamilies`), with a version row when
a family has several sizes, bars computed from the flight model (`src/app/garage-stats.ts`) and the parts
`partOptions` offers for that airframe, with their texts in `src/app/selector.ts`. Each version remembers the parts
picked on it while the page is open. The list lives in `src/data/aircraft/registry.ts`, keyed by a stable
id and loaded through the same validation the flight model uses, so adding another model is a row
there plus its data file — nothing in the app names an airframe. Switching is not a reskin: the new
aircraft's own data, gear, HUD and physics, back on the strip at rest with the sticks centred and the
flaps up, and the model rebuilt from the new dimensions. Its HUD row says which aircraft you are
flying, and a second row says whose **shapes** are on the screen: each airframe is drawn from its own
profile in `src/render/geometry.ts` — the Ranger's, whose visible shapes come from
`src/render/ranger-drawings.ts`, the Cub's drawing-measured ones and the Extra 300's, off a three-view of the type — and that row reads
the profile the model was built from, so a model that ever
fell back on another aircraft's shapes would be named as such instead of passed off as its own.

The three sticks are **digital and spring-loaded** on a keyboard: a key puts its channel at full
deflection and letting go springs it back to centre, the way a transmitter stick does, because a key
has no proportional travel and there is no half stick to give it. The elevator keys are the elevator
stick itself: `UP` is the stick pushed forward and the nose goes **down**, `DOWN` is the stick pulled
back and the nose goes up. The throttle is a lever and not a stick — `W`/`S` move it one notch per
press and it ramps while a key is held, and it stays where you leave it — and `B` ramps the brake to
the pedal. A device, when there is one, hands over an absolute position, and the keyboard
arbitrates one channel at a time, reversibly (see the note in `src/app/input.ts`): a stick key owns
its channel **only while it is held**, and on release the channel falls back to the device's own
position; `W`/`S` own the throttle only while held, and letting go hands it back to the device's
lever, which has kept moving underneath. A **radio's** throttle axis is that lever, mapped directly;
a **console controller's** throttle is a virtual ratchet — the stick sweeps it at one full throttle
per second and it **holds** where it was left when the stick springs back to centre (S6). A pad the
browser reports with the `standard` mapping (an Xbox controller, for example) is adopted on connection
with a built-in **Mode 2** profile — left stick up/down for the motor and sideways for the rudder, right
stick for ailerons and elevator, with a 12 % dead zone so a resting stick does not creep the throttle.
A copy saved from `I` for that pad wins over it, calibrating replaces it, and choosing **Teclado** on the
panel keeps the pad off for the session. Any other pad is read only once `I` has calibrated it. A device lost mid-flight is the failsafe (S7):
the sticks centre, the throttle closes, the HUD announces which device went, and the session and the
keyboard keep flying — a key that was already held when the device went has to be pressed again.

### Compare Ranger aerobatics

In still air and with room to recover, settle the Ranger in level cruise at about 50% throttle
and 13.6 m/s. Hold `Down` and add power with `T` (full throttle at once) or `W` (the normal ramp) as
the climb starts; do not dive to build speed. In a separate run at the same cruise entry, hold
`Right` to measure the roll. Both keys already command the same surface travel as a fully deflected
calibrated stick. A full roll from level cruise takes about **3 s** at 50% throttle, measured about
the body's roll axis, and it descends noticeably if the nose is not corrected — both as the owner
flies it. The loop now closes from level cruise with either key: **4.14 s and 14.6 m tall with `T`**,
4.19 s with the `W` ramp, against 5.78 s and 18.4 m before the elevator calibration. Inverted, hold
`UP` (push) and the model sustains inverted level flight on about **80 % of the push** — it flies the
outside loop from inverted level flight in 8.0 s of path — as the owner describes it. See the
[calibration runs and trial instructions](docs/calibration/ranger-v2-1220.md#ranger-aerobatics-viewer-keyboard-diagnosis-s1s3)
for before/after measurements, the owner's approximate 3 s reference, the inverted-flight section,
and why the elevator **effectiveness** (A11, 0.5 → 0.70) is fitted to the owner's qualitative
answers rather than measured: it is the smallest value at which his inverted-flight observations
hold, and no throw, thrust, trim or other aircraft was touched.

### Try the lesson arc (M7)

Open **Lección** (top left). The menu lists the five lessons in order and **Práctica libre**:

1. Despegue controlado · 2. Vuelo recto y nivelado · 3. Viraje coordinado con altura constante ·
4. Aproximación y aterrizaje · 5. Circuito completo: despegue, circuito y aterrizaje.

**Cerrar ×**, at the top of the panel, or `Esc` closes it. A running attempt goes on until you finish or cancel it.

Only lesson 1 is open at the start; each next lesson shows 🔒 *(bloqueada)* until you pass the one before
it, and the pass is remembered by this browser. **Práctica libre** is open from the
start and is the ordinary free flight: the garage (**Taller**) offers every aircraft and all eight Ranger
configurations, and nothing is graded there.

Pick a lesson to read its provisional pass criteria before flying, then press **Empezar**. Every lesson is
flown with the **default Ranger** (foam / electric / tricycle), in still air, from the pilot-station view:
starting an attempt switches the selector to that configuration for you, and a pass is never recorded in any
other one (the attempt is declared invalid if the conditions change). Lessons 1 and 5 start on the runway;
lessons 2–4 start in the air at the placement their criteria describe (heading north, over the threshold,
or on final 80 m out). Lesson 2 opens **already at cruise power**: the throttle is at the Ranger's own
cruise setting (0,5) and the aircraft starts trimmed there, so you only correct heading and height.
Lessons 3 and 4 open with the throttle closed and you open it yourself (`W`/`T`). The brakes (`B`) work
in every lesson.

Press **Finalizar** when you have flown the exercise and the debrief compares each phase with its target using
the measured numbers (e.g. runway run vs. climb for lesson 1; approach, touchdown and rollout for 4 and 5).
Landing lessons (4 and 5) end by themselves once the aircraft has stopped after touching down, because the
rollout is part of the grade. **Cancelar y salir** abandons an attempt without a pass. After either action,
free flight resumes on the runway with your previous settings.

**The debrief explains the attempt (M8).** When an attempt has been graded, the debrief ends with a
`Diagnóstico` section: every diagnosis rule the lesson asks for that fired on the flight's own last five
seconds — the wing stalling, a touchdown with too much sink, an approach that arrived too slow, thrust lost
to damage — earliest cause first and never more than three lines. A flight no rule explains has no such
section at all, and a cancelled attempt is not explained, because it was not graded. The explanation is read
from the same recording the grade is, so it can never change the grade.

**Your progress is kept in this browser (M9).** The line above the lesson list summarises it
(`N de 5 lecciones aprobadas`), and every lesson you have flown shows `Intentos` and its best result under
its title — `Mejor intento: aprobado`, or e.g. `Mejor intento: 1 de 2 criterios cumplidos` (the raw measures
stay in the debrief). Progress is stored in this browser's IndexedDB, so it survives a reload, and a lesson
passed under criteria that later changed still counts as passed and says `con criterios anteriores` beside
its status. It is per browser: another browser, another profile or private mode starts at zero.

**Export it, and carry it to another browser (M9).** **Exportar progreso**, beside the summary, downloads
the whole record as `simulador-rc-progreso-AAAA-MM-DD.json` (today's date, taken by the page — the flight
core never reads a clock). **Importar progreso** opens a picker for a JSON file and reads it strictly: a
malformed, unsupported or oversized file is refused with its reason and nothing at all is touched. For a
file it accepts, an in-page confirmation names both sides — `Tu progreso actual: 3 de 5 lecciones aprobadas,
12 intentos.` / `El archivo: 1 de 5 lecciones aprobadas, 4 intentos.` — and **Reemplazar** replaces this
browser's progress with the file's: a lesson the file does not hold as passed stops being passed, and a
lesson it holds opens the next one. **Cancelar** or `Esc` changes nothing, and **Exportar el actual primero**
downloads what you have before you decide. Importing waits while a lesson attempt is running, and when this
browser's stored progress could not be read at all the confirmation says so and an import is the way to
replace it. The export works even when the browser keeps nothing (the HUD's `Progreso` row says so), so the
file is what carries your progress between browsers.

### Try impact damage (M5)

Take off, then touch a fence, a goalpost or a tree. A slow touch breaks nothing: the wing stops
and the nose swings toward the obstacle. A harder hit tears off the wing tip, and a fast one the
whole wing. Without a tip the model still flies, but it rolls toward the missing side and needs
opposite aileron. Without a wing it falls. A tail strike can take one half of the stabilizer and
part of the elevator control. Wheels come off against an obstacle or in a very hard landing, and
the model slides on its belly. Pieces fall, stay on the field and never touch the aircraft again.
A direct and very fast impact still destroys everything. Other pilots in a room see the aircraft without them.

Propeller damage reduces thrust. If the propeller is destroyed, the blades disappear,
the HUD says “Propeller lost — glide and land,” and opening the throttle produces no thrust.
Keep enough airspeed to glide to a landing; the flight ends only if the motor mount is destroyed.
Press `R` to return to the strip with a whole aircraft and a clean field.
Changing aircraft also starts a clean flight. Impact thresholds are provisional, not measured
failure loads for either model.

### Aircraft configurations (M4)

The Ranger is one of **eight generated configurations**, not eight authored aircraft. Three axes each
contribute deltas to the base trainer (`src/data/config/{structure,power,gear}.json`), and
`src/data/config/index.ts` crosses them and validates every result with the core's own loader.

| Axis | Items | What moves |
| --- | --- | --- |
| Structure | foam (default) / balsa | balsa is lighter, rolls quicker, is faster at the same throttle and glides further, and breaks sooner |
| Power | electric (default) / nitro | nitro pulls more and weighs more, burns its tank, idles with some thrust and answers late from idle (see **Engines**; provisional) |
| Gear | tricycle (default) / conventional | conventional is a taildragger: other contact points, ground handling and rest attitude |

The default, **foam / electric / tricycle**, is a named constant and is the base trainer bit for bit,
because lessons are graded in it. The garage (**Taller** on the start board, `M` in flight)
picks the model and, for the Ranger, one item per axis, so any of the eight combinations is a few
clicks. Each change puts the aircraft back on the strip at rest, and the other aircraft show their
fixed features because they have no parts yet. The HUD rows `Config` and `Derived` show the selection and the values
computed from its geometry at load (wing loading, stall speed): the structure and power axes change
them. The CG drift of a nitro tank and most of balsa's stiffness have no seam in the rigid-body core and are
recorded as `unmodelled` in the data files, not faked.

### Engines

`src/data/config/powerplants.ts` says which engines an airframe takes and fits one to its data file
(`applyPowerplant`). The Ranger 1220 and 1800 and both Cubs come electric and take nitro. The
Extra 300 comes with nitro and takes electric. The Ranger 850, the T-28, the F-16 and both Mustangs are electric only. Every
figure below is provisional; nothing was measured. See `docs/adr/0009-engine-and-fuel-state.md`.

- **Electric** answers at once and weighs the same all flight. The battery gives its full thrust for
  the first 80 % of the charge, then loses up to 20 % and never cuts out. On the T-28 it loses none.
- **Nitro** has about eight minutes of fuel at full throttle. The aircraft gets lighter as it burns
  it, and glides when it runs out. The closed lever still pulls a little, so the aircraft floats and
  rolls further: plan the approach and use the brakes. It picks up slowly from idle.
- **Flooding** is an option, off by default (`AppFlight.setFlooding`). With it on, opening the
  throttle abruptly from idle stops the engine. It starts again on the ground, stopped, at idle.

A reset, a new start or another aircraft fills the tank. A rewind brings back what was left.

### Calibrate a radio or controller (S4)

`I` opens the calibration screen, and `I` — or `Esc`, or the panel's own buttons — closes it. It is
a **right-hand panel over the scene, not a modal dialog**: the simulation, the HUD and the
disconnect failsafe keep running behind it, and the keyboard keeps flying while it is open. The
panel draws at the HUD's own 25 Hz from the same gamepad snapshot the flight polls, so it adds no
animation frame, no timer and no clock.

Four steps, one explanation at a time, with the live raw and applied numbers always visible:

1. **Connect a device.** Plug in or pair the radio or the controller, switch it on and move a stick:
a browser only reports a pad after it has sent at least one input. Both classes are explained here.
2. **Find each channel.** Choose the **raw axis index** for aileron, elevator, rudder and throttle
(labeled *throttle stick* on a console, whose throttle is a virtual ratchet, not a lever). Move one
stick at a time; the axis whose raw number changes is the one to assign. Nothing is read from
`Gamepad.mapping`, from an array position or from a controller's model.
3. **Invert and set endpoints.** Invert any channel whose applied number moves the wrong way, then
hold each stick at its low end, its centre and its high end and press **Set** beside that endpoint.
A radio's throttle is a lever: it has a low and a high end and **no centre**, because a phantom
midpoint would fold a deadzone into a direct throttle.
4. **Review and use.** A table of every channel's raw and applied value, updated live. **Applied**
is the channel value the pilot receives; expo (30 %), dual rate and trim shape it afterwards, and
the HUD's `Sticks` row shows the result.

**Use this device** validates the mapping with the same validator the flight uses
(`GamepadAdapter`, and through it the recorded-report rules of `src/io/reports.ts`) and hands the
registration to the pilot, which flies it on the next poll through the existing keyboard/device
arbitration. A broken mapping is refused with that validator's own message — a duplicate axis, a
missing channel or endpoints that are not strictly increasing — and **never replaces a working
registration**. `Cancel` or `Esc` puts the previous device back; `Close` keeps what was applied.

**Local profiles are optional.** After applying a calibration you can use *Guardar en este navegador*
to store the device ID, class, axis count and mapping in your browser. On your next visit, connect
the device, select its class, choose *Revisar copia*, check the live axes and press *Usar dispositivo*.
Replacing or deleting a profile requires confirmation. Cancel restores the previous pilot while
preserving changes to stored copies. Storage for local files depends on the browser and file path.
Calibration still works when storage is blocked. Devices reporting the same ID share one profile
per class. Check every channel before applying a copy, especially after changing a radio mix.

**Re-entering starts from the device's last values**, not from a synthetic guess: the panel seeds
itself from the registration the page is flying, and a *different* pad starts empty rather than
inheriting one transmitter's endpoints. And **no real device has been calibrated in this
repository** — the recorded fixtures under `tests/fixtures/hid/` are synthetic and say so; the first
real calibration is the owner's (T7). The [acceptance procedure](#accept-a-real-radio-and-a-console-controller-s3)
below is how he takes it.

### Accept a real radio and a console controller (S3)

S3's acceptance is two real devices flying this trainer in a browser — a radio **and** a console
controller — the console's ratchet holding throttle with no input, and a device leaving mid-flight
without losing the session. **None of it has been run in this repository.** The recorded streams
under `tests/fixtures/hid/` are synthetic and say so, `GAMEPAD_PROFILES` in `src/app/main.ts` is
empty on purpose, and no browser here has ever been handed a real transmitter. This procedure is the
owner's to run, and what he records is its evidence. Run it once per device class and keep the two
records separate: a transmitter and a gamepad are two calibrations, not one result.

1. **Start the trainer.** `pnpm install`, then `pnpm run dev`, and open the URL Vite prints. Click
the page once (or press a key): no browser starts the sound without a gesture, and the page must
have focus to hear the keys; the pads are polled once per animation frame while it runs.
2. **Connect the device.** For the **radio**, plug the trainer cable into the transmitter and the
computer, switch the transmitter on, and select its USB/HID trainer mode if it has one. For the
**console controller**, pair it or plug it in. Then **move a stick** (or press a button): a browser
only lists a pad after it has sent at least one input, so a connected but untouched pad may not
appear yet.
3. **Open calibration and choose the class.** Press `I`, then `Radio` or `Console pad`. The panel
names the pad the browser reported and says whether the page is already flying it. `I` closes it and
keeps what was applied; `Esc` closes it and puts the previous registration back.
4. **Assign the four axes.** Move one stick at a time — aileron, elevator, rudder, and throttle (a
radio's lever, a console's throttle stick) — and give each channel the raw axis index whose number
changed. Nothing is inferred from the pad's model, its standard mapping or an array position.
5. **Invert and capture endpoints.** Invert any channel whose applied number moves the wrong way.
Hold each stick at its low end, its centre and its high end and press **Set** beside each endpoint;
a radio's throttle is a lever, so it has a low and a high end and no centre. Read the live table:
raw is what the browser reported, applied is what the pilot receives, and the HUD's `Sticks` row
shows it after expo (30 %), dual rate and trim.
6. **Apply and fly it.** Keep both hands off the flight keys when you press **Use this device**, then
press them again once it is applied: applying rebuilds the pilot, so a key that was held through it
is no longer held. A refused mapping leaves the previous one working. Then fly: each stick must move
the surface its label says, in the direction the keys give it, and the throttle must follow the
radio's lever or the console's ratchet. Put a keyboard key down and release it and confirm the
channel falls back to the device instead of to centre.
7. **Verify the ratchet (console).** With the throttle stick, sweep the lever up and return the
stick to centre: the throttle must **stay** where it was left, with no input, and the motor must keep
the note it had. Sweep down and it holds the lower value the same way; full deflection moves one full
throttle per second.
8. **Verify the disconnect failsafe (both classes), in flight.** Unplug the radio, switch it off, or
remove the console controller's battery or pairing. Within a frame the sticks must centre, the
throttle must read zero, and the HUD must carry one announcement naming the device, ending
`sticks centred · throttle closed · keyboard available`. The session must keep running, the keyboard
must fly it again (a key held at the moment of the loss has to be pressed again), and the
announcement must stay until `R` or `M`. Reconnect and, if the browser reports it under a new id,
calibrate it again.
9. **Record the run.** Write down the **browser and version**, the **operating system**, the
**device model** and how it was connected (cable, or wireless with its adapter), the axis indices,
inversions and endpoints that were applied, and what was observed at each step above — pass or fail
in your own words, with the exact announcement the HUD showed. That record, one per device class, is
S3's evidence; this repository holds none of it.

`F` is a **ratchet**, not a spring: one press steps the flap lever to the next setting the airframe
itself declares, and past its longest setting back to clean, so the stops come from the data file
and never from an angle written in the code. Flaps are only on the aircraft that have them — the
1220 and 850 mm Rangers leave the factory with none, so without the kit `F` does nothing at all and the HUD has no flap row, rather than a row
that would say `clean` forever about an aircraft with no flaps to lower.

The panels take 1.8 s from clean to the last setting. Putting them out raises the nose and gives a small
climb while the drag takes the speed away. The nose drops afterwards, because of the lost speed, and
bringing them in does the opposite.

The four views are `chase` (behind and above the model), `cockpit` (at the pilot's eye, banking
with it), `side` (the **external ground observer**: a fixed point beside the strip that turns to keep
the model in frame — the one to judge a flare from, and the one whose wind is the quieter mix) and
`free`, an orbit rig you drive yourself: **left-drag** orbits the aircraft
around a focus point, the **wheel** changes the distance between 0.5 m and 200 m, and
**right-drag** slides the focus point so you can look at the model off-centre. `free` is fixed to
the world, not to the airframe, so a banked aircraft stays banked in frame, and the focus follows
the model as you fly it on the keyboard. The first time you select it, it opens from the `side`
view, so the switch is not a jump to somewhere meaningless.

The HUD shows airspeed
both in m/s and as a multiple of the **derived** 1 g stall speed, height of the lowest wheel above
the strip, vertical speed, pitch, bank, heading, angle of attack, throttle and thrust, the three
control positions, the flap setting and its deflection in degrees when the airframe has flaps,
per-wheel gear state (`ON THE STRIP`, `ROTATING`, `AIRBORNE`, or
`BELOW THE STRIP` after a tumble), the brake, the wind, the camera in use, the aircraft being
flown and the model whose shapes are actually drawn.

**In free flight the HUD also explains** (M8, S5): about four times a second, the five diagnosis rules read
the flight's last five seconds and whatever fired becomes a flagged warning row — at most three, earliest
cause first — so a message stays on screen while its cause is inside that five-second buffer and disappears
with it, without a timer the pilot has to dismiss. During a graded lesson attempt those rows stay off the
panel: the debrief owns the explanation there, and it is the one the lesson's own rules give.

### Measure the frame rate (S7)

S7's budget is **60 fps at 1080p on the owner's machine**, and this repository cannot measure it: the
software rasteriser under `tools/` shades a picture on the CPU and knows nothing about a browser, a
compositor or a GPU. So the browser measures itself, through a protocol declared in `src/app/perf.ts`
so that two runs compare the same thing, and it reports a **p95-equivalent** frame rate because a
percentile divided into 1000 ms is an equivalent, not a rate anybody observed. `P` is the whole
interface: no GPU timer, no new dependency, no panel.

1. Fly to the view and the aircraft you want to measure and **let the scene settle**. After an aircraft change the
   new airframe's livery and roughness maps are uploaded and its shaders compiled, so the frames
   straight after a switch are upload cost rather than aeroplane.
2. Set the **actual drawing buffer** to 1920 x 1080. The row prints both numbers —
   `1512 x 864 CSS   1920 x 1080 drawing buffer` — because the second pair is the WebGL buffer
   (CSS size times the device pixel ratio), and a CSS window size is not 1080p. Zoom the browser out
   or set the pixel ratio until the second pair reads `1920 x 1080`.
3. Press **`P`**. It measures 8 s: the first 2000 ms are discarded (uploads, shader compile, the
   environment bake), the next 6000 ms are collected, and the run finalises on the first frame after
   8000 ms. `P` again restarts it. **Resizing the window, changing the aircraft or `R` cancels a run in flight**, because
   the frames would no longer be the ones being measured; an aircraft change after a completed run leaves the result
   on screen, labelled with the aircraft it measured, until the next `P`.
4. Run it on **each aircraft** — the Ranger V2 1220, the Super Cub V2 and the Extra 300 — and record, next to
   the numbers, the machine: browser and version, GPU and driver, CPU, and the two resolutions the row
   printed. Record every number the row reports: `n`, mean frame time, the nearest-rank `p50`/`p95`/`max`
   in milliseconds, the mean fps (`1000 / mean`), the p95-equivalent fps (`1000 / p95`, labelled as
   such) and the interruption count.
5. A **stutter is not an outlier to delete**. An interval that is not finite or not positive, or that
   is longer than the loop's own 250 ms frame cap, invalidates the run and is counted; fewer than 100
   collected frames, or a buffer that filled, invalidates it too. The row then says why and publishes
   no number — report it as interrupted and take the run again once the machine is quiet. Never quote
   the mean of a run that was invalidated.

Two limits, stated rather than implied. It is **not GPU time**: a frame interval contains the browser's
work, the compositor, the display's vertical sync and whatever else the machine was doing. And it is
**not a supported minimum**: one run on one machine at one buffer size is the claim, and no supported
hardware list is derived from it. **No 60 fps at 1080p has been measured in this repository yet** —
that measurement is the owner's to take with the protocol above, and until he takes it S7 is an open
measurement and not a result.

### The terminal demo

The other way is a terminal one, and it is the one that runs headless: the airframe, the strip and
the keyboard, plus the instruments and a text horizon, so "does it feel right" can be judged by
eye and not only by numbers. Its smoke mode is what `tests/demo.test.ts` runs.

```
npm run demo              # fly it: raw-mode keyboard, 250 Hz physics, 25 Hz display
npm run demo -- --wind    # the same, with the model's wind and seeded gusts on
npm run demo -- --smoke   # no TTY needed: scripted takeoff, one line per simulated second
```

The airframe starts at rest on its wheels at the origin, nose down a strip that runs north
(heading 360/000). No wind by default; `--wind` (or `G` in the air) turns on the model's
steady 2.5 m/s wind with the seeded gusts, and the HUD then shows the wind it is flying in.

Keys — hold a key to ramp a control, release and it stays where you left it, the way a
transmitter's gimbal does. A terminal has no key-release event, so a held key repeats and a
single press is one notch of travel:

| Key | What it does |
|---|---|
| `W` / `S` | throttle up / down |
| `UP` / `DOWN` | elevator up / down (pitch) |
| `LEFT` / `RIGHT` | aileron left / right (roll) |
| `A` / `D` | rudder left / right (yaw, and the nose wheel on the strip) |
| `F` | flaps: clean, each setting the aircraft declares, clean again |
| `B` | brakes on / off (ramps to the full pedal) |
| `G` | wind and seeded gusts on / off |
| `R` | reset to the strip, at rest, sticks centred, flaps up |
| `M` | next aircraft: the registry's other model, back on the strip at rest |
| `Q` or `Ctrl-C` | quit |

The HUD shows airspeed (with the 1 g stall speed as `Vs`), height of the lowest wheel above
the strip, vertical speed, pitch, bank, heading, angle of attack, throttle, the three control
positions, the flap setting and its deflection (`FLAPS takeoff 16.6 deg`) on an airframe that has
flaps, the brake, thrust, per-wheel gear state (`nose`/`mains` on the Ranger, `tail`/`mains` on the
Cub, and whether that is `ON THE STRIP`, `ROTATING` or `AIRBORNE`), the wind when it is on, the
name of the aircraft being flown (`AIRCRAFT`, with `M` to change it), and a text attitude
indicator: nine rows of sky and ground around a horizon that tilts with bank and drops with
pitch, against a fixed wing reference. A `*** STALL ***` flag appears when the angle of
attack is past the wing's own `CL_max` angle; angle of attack reads `--` while parked,
because a crosswind at rest has no flight path to measure.

The loop advances the core's own `step()` at the fixed 1/250 s step from accumulated real
time and redraws at 25 Hz: the simulation never runs faster than the clock, never silently
drops steps, and there is no second integration path anywhere in the demo. The terminal is
restored (cursor shown, raw mode off, alternate screen left) on quit, on Ctrl-C and on
`SIGINT`/`SIGTERM`.

`--smoke` is the same flight without a human: a scripted takeoff (full throttle, rotate at
1.15 x the derived stall speed, climb, a left turn), one summary line per simulated second,
no TTY required, and it exits `0` — or `1` if the scripted takeoff never leaves the strip.
Two runs print byte-identical output, because the core has no clock and the demo adds none.
`tests/demo.test.ts` runs it end to end and asserts the airframe really leaves the ground.

## Publish it

`.github/workflows/pages.yml` publishes every push to `main`: it installs with the lockfile, runs
the typecheck and the tests, builds, and deploys `dist/` to GitHub Pages. `vite build` uses the
base path `/simulador-rc-plus/` (the dev server keeps `/`), so `pnpm run build && pnpm run preview`
shows the bundle exactly as Pages serves it. Pages has to be enabled once in the repository
settings with **GitHub Actions** as the source.

The acceptance check for a release is a real person, not a test: `docs/newcomer-trial.md`.

## Licence

The code, data and documents are MIT (`LICENSE`). The airframe textures in `src/assets/airframe/`
are CC-BY 4.0; each one's provenance sidecar carries the attribution line. See
`docs/adr/0006-publication-licence.md`.

## Layout

| Path | What lives there |
|---|---|
| `src/core/aero.ts` | lift, drag, the stall break, thrust falloff |
| `src/core/derivatives.ts` | stability and control derivatives, derived from tail and wing geometry |
| `src/core/forces.ts` | body-frame forces and moments, rate damping, thrust lag |
| `src/core/rigid-body.ts` | the rotational equation with the full inertia tensor |
| `src/core/simulation.ts` | the fixed 1/250 s 6DOF integrator and `FlightState` |
| `src/core/atmosphere.ts` | still air, wind, seeded gusts as a function of simulated time |
| `src/core/audio.ts` | the sound as numbers: shaft and blade-pass frequencies, the wind from the airspeed, the envelope, seeded noise |
| `src/core/trim.ts` | the trim point the airframe holds hands-off, solved once per airframe, and `Cm0` derived from it |
| `src/sim/telemetry.ts` | the telemetry frame and its 5 s ring buffer at 100 Hz |
| `src/sim/replay.ts` | replay from an input script on the core's own fixed step; ten minutes of flight takes ~0.4 s here against M1's one-second criterion |
| `src/data/aircraft/` | the airframe parameters, each value with provenance and assumption |
| `src/render/` | the 3D scene: airframe geometry from the data file, world, cameras, viewer |
| `src/app/` | the browser app: the one physics path, the input ramp, the fixed-step clock, the HUD, the synthesised sound, and the frame-time sampler |
| `index.html` | the page, and the only place in the program that reads a clock |
| `tools/demo/` | the terminal demo: fixed-step real-time loop, keyboard, HUD, smoke mode |
| `tests/unit/` | one module at a time, plus the conventions they pin |
| `tests/scenario/` | calibration scenarios: each one flies the aircraft and asserts what it measures |
| `tests/render/` | the airframe's own dimensions, the frame mapping, the cameras, the HUD and the loop |

## Where the truth lives, in reading order

1. `GLOSSARY.md` — the vocabulary. Use these words.
2. `docs/plan.md` — the milestones, and what is deliberately out of scope.
3. `docs/calibration/ranger-v2-1220.md` — §2 the derived numbers, §3 the targets, §8 what the
   model actually measured, and where it misses.
4. `odd/tasks/flight-core.md` — the tasks of the flight core and the log of why each decision
   went the way it did.
5. `odd/tasks/render-3d.md` — the same, for the 3D viewer.
6. `docs/adr/` — the decisions that are expensive to reverse.

## Rules the code follows

- **Nothing derivable is stored.** Tail volume, static margin, thrust falloff, `Cm0`: derived in
  code from geometry, so two numbers cannot silently disagree.
- **No wall clock in the core.** Wind and gusts are functions of the state's own simulated time,
  so a replay lands on the same gust at the same instant.
- **Body frame: X forward, Y right, Z down** (right-handed, aligned with NED). Angle of attack is
  `atan2(w, u)`. Sign conventions are pinned by tests, not by comments.
- **Units are SI everywhere.** Newtons, metres, radians, seconds.
- **A scenario that cannot be measured honestly does not get written.** Takeoff and landing are
  waiting on a ground model, not faked.
