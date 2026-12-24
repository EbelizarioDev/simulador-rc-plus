# Twin Otter de 1450 mm

Primer bimotor del simulador: el DHC-6 de espuma de E-flite (EFL32050 y EFL32075), con dos hélices que giran en sentidos opuestos. Datos en [twin-otter-1450.json](../../src/data/aircraft/twin-otter-1450.json); cada grupo indica si es publicado, derivado o estimado, su margen y cómo contrastarlo. El kit manda en todo. Las fotos del avión real solo sirven para la segunda pintura.

## Publicado

Manual del kit y ficha del fabricante.

- Envergadura de 1450 mm y largo de 1044 mm.
- 1895 g con la batería 4S de 2200 mAh y 1666 g sin ella. CG a 51 mm del borde de ataque, entre 42 y 60 mm.
- Dos motores 2830 de 950 KV, variador doble de 25 A, hélices tripala de 8 × 6,5 pulgadas, una para cada sentido. Admite 3S o 4S; se vuela con 4S.
- Recorridos normales, los que pide el manual para los primeros vuelos: alerón 14 mm arriba y 12 abajo, elevador 11, timón 15.
- Recorridos altos: alerón 20 mm arriba y 18 abajo (media de 19), elevador 16, timón 22. Flaps de 10 y 20 mm, en unos 2 s.
- Rueda de nariz con el timón, luces de navegación y de aterrizaje.

## Medido en las imágenes

La silueta en planta del fabricante da largos y anchos, a 0,8837 mm por píxel. Las alturas salen de la foto lateral con su cámara recuperada. Medidas en mm: `s` desde la punta del morro hacia atrás, `h` sobre ella.

| Parte | Medida | Fuente |
| --- | --- | --- |
| Ala | cuerda 175, borde de ataque en s 328,5, diedro 2,5°, raíz a h 74 y punta a h 104 | planta; lateral y frontal |
| Superficie alar | 24,85 dm², con la franja bajo el fuselaje. No publicada | planta, ±2 % |
| Flaps y alerones | cuerda 37; flap de 59 a 335 del eje, alerón de 335 a 693 | planta |
| Fuselaje, ancho | 50 en s 36, 81 en s 93, 104 en s 181, 114 de s 287 a 340, 106 en s 517, 73 en s 693, 39 en s 835, 18 en s 925 | planta |
| Fuselaje, alto | 47 en s 36, 85 en s 125, 128 en s 205, 131 en s 330, 125 en s 551, 103 en s 695, 72 en s 851 | lateral |
| Morro | 145 hasta el parabrisas, que va de s 145 a 173 en el eje y se cierra hacia atrás en los lados | planta y lateral |
| Góndolas | a 179,5 del eje, 43 de ancho, de s 248 a 431, línea de empuje a h 77 | planta y lateral |
| Hélices | en s 238; cono desde s 217 | planta |
| Estabilizador | 518 × 125, de s 865 a 990, a h 101; 6,41 dm² | planta y lateral |
| Deriva y timón | hasta h 279; borde de ataque de s 861 a 940; timón de s 924–1002 al pie y 1003–1044 arriba; 3,05 dm² | lateral |
| Tren | ruedas de 61 mm en s 423,5 y semivía de 123; rueda de nariz de 36 mm en s 118 | lateral, frontal y trasera |

## Derivado

- **Empuje.** 950 KV × 14,8 V × 0,81 da 11 400 rpm con carga. Una tripala de 8 × 6,5 con un coeficiente estático cercano a 0,14 tira entonces 10,4 N; las dos, 20,8 N, 1,12 veces el peso. Concuerda con el ascenso vertical ilimitado que anuncia el fabricante. Margen del 15 %.
- **Hélices opuestas.** Sus pares se anulan y ningún motor es el crítico. Con uno parado no se modela el par del otro.
- **Pendientes de sustentación.** 4,9 por radián en el ala (alargamiento de 8,5) y 3,9 en la cola (4,2): 0,96 y 0,92 de la teoría de la línea sustentadora.

## Estimado

- **CG vertical** a 40 mm sobre la punta del morro, por el reparto de pesos. La línea de empuje queda 37 mm por encima: al dar gas el morro tiende a bajar.
- **Resistencia** de 0,058, un quinto más que el Super Cub por góndolas, montantes, tren y aletas. Margen del 25 %. Se fija con un planeo cronometrado.
- **CLmax** de 1,35. Se fija con una pasada lenta con registro.
- **Compensación** a medio gas, como los demás aviones. El manual pide compensar a tres cuartos de gas.
- **Soplado.** Un tercio de la estela sustenta el ala que hay detrás de cada hélice. Se fija parando un motor en vuelo y anotando alabeo y timón.
- **Alerones.** Se vuela con el recorrido normal del manual, 13 mm de media, y eficacia de 0,25, la del entrenador de 1800 mm, de alerones igual de largos. Con el recorrido alto y 0,42 daba 405 °/s, impropio de un transporte. Se fija cronometrando un tonel.
- **Batería.** 80 % de 2200 mAh a unos 34 A son 190 s a todo gas.

## Medido en simulación

| Cifra | Valor |
| --- | --- |
| Empuje sobre peso | 1,12 |
| Pérdida a 1 g | 9,5 m/s (34 km/h) |
| Crucero de equilibrio, medio gas | 19,9 m/s (72 km/h) |
| Punta en vuelo nivelado | 23,3 m/s (84 km/h) |
| Carrera en pasto, a fondo | 17,3 m sin flaps, 15,3 m con el primer punto, 14,7 m con todos |
| Velocidad mínima de control con un motor | 12,9 m/s (46 km/h), 1,35 veces la pérdida |
| Un motor parado, medio gas, vuelo nivelado | 15,6 m/s con el 31 % del timón |
| Un motor parado, a fondo, vuelo nivelado | 19,9 m/s con el 27 % del timón |
| Un motor parado sin corregir, a los 2 s | 12° de rumbo y 21° de alabeo hacia ese motor |
| Alabeo a fondo en crucero | 161 °/s |
| Toma con todos los flaps | 11,3 m/s, 0,66 m/s de descenso, sobre el tren principal |

La rotación tarda porque la línea de empuje, alta, carga la rueda de nariz: hay que tirar cerca de 50 km/h.

## Contraste de las formas

Se recuperó una cámara por foto a partir de 8 a 12 puntos conocidos y se proyectó el modelo sobre ella. Distancia de cada punto del contorno del modelo al contorno más próximo de la imagen:

| Vista | Media | Percentil 98 |
| --- | --- | --- |
| Planta, silueta del fabricante | 1,4 mm (0,10 % de la envergadura) | 8,0 mm (0,55 %) |
| Lateral | 3,7 mm (0,26 %) | 15,7 mm (1,1 %) |
| Frontal | 3,2 mm (0,22 %) | 9,1 mm (0,63 %) |
| Trasera | 3,7 mm (0,25 %) | 12,0 mm (0,83 %) |

Es una medida en un solo sentido: sobre fondo blanco, la espuma blanca del kit no deja un contorno completo con el que medir el inverso. La posición de las palas entra en la cuenta. El ajuste de la cámara lateral es el peor, con 10 mm de error cuadrático medio: ahí el morro sale unos 10 mm más largo que en la foto, y manda la planta.

Láminas en `build/revision/modelos/`: `otter-calco.png` (contornos), `otter-comparacion.png` (mismo ángulo) y `otter-app.png` (la página). Los guiones son `otter-camaras.mjs`, `otter-calco.mjs` y `otter-app.mjs`.

Diferencias que quedan: el emblema y los rótulos son trazos simplificados, faltan las tomas y rótulos pequeños del vientre, las palas son más rectas que las del kit y las bisagras no llevan sus herrajes completos.

Los flotadores del kit y el empuje diferencial con el timón no están incluidos.

Los ensayos están en `tests/scenario/twin-otter.test.ts`.
