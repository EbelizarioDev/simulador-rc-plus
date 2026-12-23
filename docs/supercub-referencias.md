# Super Cub 1700 mm: referencias para corregir el modelo 3D

14 de diciembre de 2026, Chihuahua. Investigación previa a corregir el modelo. El piloto aún no tiene el avión, así que no hay medidas propias.

## Qué pidió el piloto

Le gustan los colores y el estampado de la N3817Z. Le parecen exageradas las llantas y raro el fuselaje. Se decidió **corregir el modelo existente**, no rehacerlo: se conservan pintura, marcas, ala, montantes, varillas, cola y física.

## Fuentes

- Manual FMS 1700mm PA-18 Super Cub V2: `https://cdn-files.myshopline.com/file/store/1772248208561/1700mm.pdf`.
- Manual Horizon FMM110PF: `https://assets.horizonhobby.com/on/demandware.static/-/Sites-horizon-master/default/dw16790e29/Manuals/FMM110PF-Manual-MULTI.pdf`.
- [Ficha FMS](https://fmshobby.com/products/fms-1700mm-pa-18-super-cub-v2-rtf-pnp) · [Wikipedia, avión real](https://en.wikipedia.org/wiki/Piper_PA-18_Super_Cub).

Copias locales, recortes, trazos y scripts en `build/supercub-ref/` (fuera de Git). Los scripts usan el paquete npm `mupdf`, instalado aparte, no en el proyecto; ajustar las rutas antes de usarlos.

## Datos publicados

| Dato | Valor | Fuente |
| --- | --- | --- |
| Envergadura / largo | 1700 / 1136 mm | Manual y ficha FMS |
| CG | 80–85 mm desde el borde de ataque | Manual, p. 12 |
| Recorridos bajo/alto | Alerón 12/16, elevador 14/18, timón 20/28 mm | Manual, tabla de recorridos (confirma el cambio de Codex) |
| Llanta principal | 6,25 in = 159 mm de **diámetro** | Texto en el flanco del dibujo, p. 5, y versión francesa: «Pneus ballons … de 159 mm» |
| Ancho de fuselaje, ancho de llanta, rueda de cola, vía | No publicados | — |

El simulador ya usa 159 mm de diámetro (`gear.wheelRadius` 0.0794). El tamaño es fiel al FMS. Lo que puede exagerarse es el **ancho**: `WHEEL_WIDTH_TO_RADIUS` 0.9 en `src/render/geometry.ts` da 71,5 mm, el 45 % del diámetro, y un buje grande. El ancho real no está publicado.

Como referencia a escala: una llanta estándar 8.00-6 de unas 22 in sobre 35 ft de envergadura equivaldría a unos 89 mm en este modelo. Una tundra de 31 in equivaldría a unos 124 mm. Son cálculos aproximados con medidas de llanta comunes, no datos de FMS.

## Fuselaje: silueta FMS contra el modelo actual

Se trazó la silueta lateral del kit (manual, p. 3, figura A, fuselaje en dos piezas) columna por columna y se comparó con los vértices de `fuselage` y `cabin` del modelo. Escala ≈ 0,99 mm por píxel, ajustada al largo total. Alineación por la línea de empuje. Error estimado de unos ±5 mm por el grosor del trazo y la escala.

| mm desde el morro | FMS arriba / abajo / alto | Modelo arriba / abajo / alto |
| ---: | --- | --- |
| 100 | 37 / −69 / 106 | 54 / −70 / 124 |
| 150 | 40 / −70 / 110 | 72 / −73 / 145 |
| 250 | 95 / −84 / 179 | 128 / −77 / 205 |
| 350 | 119 / −83 / 202 | 128 / −76 / 204 |
| 450 | 105 / −69 / 174 | 127 / −70 / 196 |
| 550 | 90 / −55 / 146 | 108 / −56 / 164 |
| 650 | 81 / −42 / 123 | 93 / −41 / 134 |
| 750 | 78 / −29 / 107 | 88 / −26 / 114 |
| 850 | 81 / −15 / 96 | 85 / −12 / 97 |

La parte de abajo coincide bien. Las diferencias están arriba:

1. **Capó**. En el FMS es bajo y largo, con la parte superior a unos 37–40 mm hasta los 150 mm. El modelo sube 17–32 mm antes, por eso el morro se ve chato.
2. **Parabrisas**. En el FMS sube entre 200 y 350 mm. El modelo alcanza la altura completa de la cabina hacia los 250 mm, demasiado pronto y demasiado vertical.
3. **Techo y lomo**. En el FMS el techo culmina cerca de 350 mm y baja de forma continua hacia la cola. El modelo mantiene el techo plano a 127–128 mm hasta unos 450 mm y queda 15–22 mm más alto entre 450 y 650 mm.

Alto máximo similar (unos 205 mm). Ancho máximo del modelo: 137 mm, sin dato FMS para contrastar.

## Corrección aplicada (14 de diciembre de 2026)

El piloto eligió conservar los 159 mm con una llanta más delgada y corregir el fuselaje. Sin cambios en vuelo: ala, CG, tren, cola y datos físicos son los mismos.

- **Llantas**: nuevo campo `wheelWidthToRadius` del perfil (0.64 en el Cub). El ancho pasa de 71,5 a 50,8 mm. El diámetro y el contacto con el suelo siguen en 159 mm. El Ranger no cambia.
- **Fuselaje** (`src/render/geometry.ts`):
  - `CUB_KIT_NOSE_TOP`: capó bajo, de unos 38 mm.
  - `CUB_KIT_SPINE_TOP`: lomo trasero de la silueta FMS.
  - Base del parabrisas a 0.152 L (antes 0.1695).
  - Rampa trasera a 0.53 L (antes 0.6245).
  - Techo a 120 mm (`riseToFuselageDepth` 0.322, antes 0.343). El ala baja 8 mm con el techo.
  - Sill a 0.07.
  - La sección pasa de redonda a plana en dos filas.
  - Las tablas del plano de tres vistas (`CUB_SIDE_TOP`, etc.) se conservan como registro.
- **Resultado contra la silueta FMS**: de 600 a 850 mm coincide a ±4 mm. El techo bajo el ala quedó a 120 mm, frente a 118–120 en el kit. Al bajar el lomo, la deriva quedó unos 7 mm más baja que en el plano, cerca de la altura del kit.
- **Pruebas**: se actualizaron las cifras fijadas en `tests/fit.test.ts`, `tests/presentation.test.ts`, `tests/render/geometry.test.ts` y `tests/render/airframe.test.ts`. Los comentarios explican cada cambio. Resultado: 1684 aprobadas y 3 omitidas.
- **Capturas** antes y después en `build/supercub-ref/antes/` y `build/supercub-ref/despues/`. El script de capturas es `build/guamuchil/browser/cub.mjs`: `node build/guamuchil/browser/browse.mjs cub ../supercub-ref/despues`, con `HTML=` para otra compilación.
- **Entrega**: `dist/Simulador-RC-Plus.html`, respaldada en `build/revision/Plus-Cub-FMS.html`.

### Ventanas según las fotos del piloto (14 de diciembre de 2026)

El piloto compartió dos fotos de producto del FMS 1700 (lateral y tres cuartos). Coinciden con las ventanas del dibujo del kit, que se midieron sobre una ampliación de la figura A, alineadas por el ala del modelo (29 mm hacia delante):

| Detalle | Kit | Modelo antes | Modelo ahora |
| --- | --- | --- | --- |
| Alféizar sobre el eje del motor | 14 mm | 38–45 mm, inclinado | 14,5 mm |
| Cabecero | 81 mm, bajo el asiento del ala | hasta el techo (119 mm) | 80,5 mm |
| Final de la ventana trasera | «D» a 130 mm tras el CG | cápsula a 194 mm, pasado el borde de salida | «D» a 130 mm |
| Paneles laterales | triángulo, dos puertas, «D» | cuatro y cuarto trasero | como el kit |
| Parabrisas | baja hasta el capó | empezaba 28 mm sobre él | baja hasta el capó |

Solo cambia la pintura de `src/render/cub-skin.ts`. El águila lateral baja 22 mm bajo la cabina; detrás, el estampado queda igual.

### Decoración y capó según las fotos (23 de diciembre de 2026)

Solo cambia lo visible en `src/render/cub*.ts`; ala, cola, bisagras, tren y física siguen igual. Esta nota sustituye lo anterior sobre cabecero, parabrisas y águila lateral.

- **Capó**: gris mate y liso, con el límite curvo hasta el parabrisas, dos tomas ovaladas y la flecha negra. El capó sube de forma continua hasta 52 mm en la base del parabrisas.
- **Ventanas**: el cabecero pasa de 80,5 a 108,5 mm para llegar al ala, como en las fotos. El parabrisas es negro continuo y un pilar blanco inclinado lo separa de los tres paneles y la «D». Los postes se inclinan hacia atrás. El alféizar (14,5 mm) y el final de la «D» (130 mm tras el CG) no cambian.
- **Estampado**: cuervo, montañas y franja se trazaron de nuevo sobre las fotos (`build/revision/modelos/traza.mjs`) y se guardan como polígonos en `cub-markings.ts`. La matrícula va en la misma lámina y se lee bien en los dos lados.
- **Ala**: borde de ataque negro de 36 mm con filete gris. Se quitaron los tornillos que sobresalían y las abrazaderas de los montantes son blancas.
- Comparación con las fotos: `build/revision/modelos/cub-comparacion.png`.

### Pendiente

- **La cabina del kit está unos 60 mm más atrás respecto al capó**, y el morro es más largo. Corregirlo exige mover el ala y el CG respecto al morro, o acortar la cola. Eso cambia brazos físicos, así que no se hizo. Consultar con el piloto si el morro le sigue pareciendo corto.
- El parabrisas sube a 38° y el del kit a unos 32°, por la misma razón.
- El ancho real de la llanta y del fuselaje no están publicados.
- No se pudieron descargar las fotos del producto en Horizon: el permiso fue denegado en la sesión.

## Plan original

1. Rehacer la sección superior del fuselaje del Cub en `src/render/geometry.ts` (perfil `cabin`, `roofRear`, capó) siguiendo `build/supercub-ref/profile.json`. Mantener el vientre, la cola, el ala y las estaciones físicas.
2. Comprobar que `cub-skin.ts` y `cub-markings.ts` siguen colocando montañas, cuervo y N3817Z en su sitio.
3. Llantas: decidir con el piloto entre conservar 159 mm (fiel a FMS) con una llanta más delgada, o reducir el diámetro por gusto. Reducir el diámetro cambia `gear.wheelRadius` y la actitud en reposo, y obliga a actualizar pruebas.
4. Capturas de perfil y 3D antes y después en `build/supercub-ref/`, pruebas completas y luego compilar `dist`.
