# Modelos nuevos y presa

Orden del 23 de diciembre de 2026, en la rama `plus`. Cada punto se prueba y se publica en Sites y GitHub antes de seguir con el próximo.

## Specs

- S1. «hacerle un revamp al supercub que se vea como el original».
- S2. P-51 Mustang de 1450 y 800 mm con cinco decoraciones compartidas; tren retráctil en el de 1450 y depósitos opcionales. Detalle en la sección 5 de `docs/plan-plus.md`.
- S3. F-16 con ducted fan (referencia FMS de 64 mm), con al menos dos decoraciones.
- S4. Twin Otter DHC-6, bimotor, con al menos dos decoraciones.
- S5. Presa Eustaquio Buelna (Guamúchil) como escenario nuevo con agua. El piloto confirma el lugar.
- S7. Extra 300: «quiero ajustar el acrobático, vamos a hacerlo como un extra 300, le pones ese nombre también. Y vamos a tocar un poco la física del mismo, necesito que tenga un propwash muy marcado, para poder hacer las caracteríticas 3D».
- S8. Super Cub V2: «Siento que el Supercub se mira demasiado alto y ancho, en las imágenes se mira como más delgado del fuselaje. Deja ese y empieza uno de 0, supercub v2.»
- S6. «cada vez que acabemos un punto necesito que ya que esté probado subirlo directamente a sites y github».

## Tasks

- [x] T1. Super Cub (S1, S6). Referencias: fotos `build/diseno/pa18/ref-*` y `recortes.png`; visor `build/revision/modelos/visor.mjs`; estado anterior en `cub-antes-cerca.png`
- [ ] T2. P-51 (S2, S6)
- [ ] T3. F-16 (S3, S6)
- [ ] T4. Twin Otter (S4, S6)
- [ ] T5. Presa (S5, S6)
- [ ] T7. Super Cub V2 desde cero (S8, S6)
- [ ] T6. Extra 300 (S7, S6), después del Super Cub

## Log

L1. «Hoy vamos a trabajar exclusivamente en los modelos y el nuevo escenario, además de hacerle un revamp al supercub que se vea como el original. De ahí trabajaremos con los issues, y por último todos los demás. En resumen, vamos a hacer el punto 6, 7, 8, 9 y 12. Toma el orden que quieras pero cada vez que acabemos un punto necesito que ya que esté probado subirlo directamente a sites y github.» Autoriza publicar cada punto (Sites, `plus` y `main`). Después: issues #3, #4 y #5, y luego el resto.
L2. Orden elegido: Super Cub, P-51, F-16, Twin Otter, presa. La primera publicación incluye la hora del día y el volumen (`80b596e`).
L3. T1, comparación con las fotos del modelo de FMS (el «original» de la decoración N3817Z). Diferencias a corregir en `src/render/cub*.ts`, sin tocar física ni datos: (a) capó gris mate y liso, con el límite gris/blanco curvo que llega al parabrisas por arriba, sin caras ni ranuras; tomas ovaladas más grandes a los lados del cono; flecha negra lateral sobre el límite; (b) parabrisas negro continuo hasta el borde del ala, sin la esquina blanca, separado de la primera ventana por un pilar blanco inclinado y paralelo; tres ventanas y la trasera en D; (c) borde de ataque negro más ancho, cerca de 36 mm, con un filete gris detrás y las puntas negras solo por delante; (d) cuervo lateral y de la deriva más grandes y limpios: pico grueso, ojo blanco con ceja y plumas afiladas hacia atrás; (e) montañas en facetas grises claras y definidas sobre un campo gris claro que llega hasta la panza; la franja negra termina nítida en la cola; (f) matrícula N3817Z condensada y gruesa, negra con contorno blanco; (g) quitar los tornillos que sobresalen del ala y poner blancas las abrazaderas de los montantes. La segunda pintura amarilla se conserva. Fin plano y proporciones contra `build/diseno/pa18/plano.png`.
L4. «Uno de los issues que tengo yo es que quiero ajustar el acrobático, vamos a hacerlo como un extra 300, le pones ese nombre también. Y vamos a tocar un poco la física del mismo, necesito que tenga un propwash muy marcado, para poder hacer las caracteríticas 3D. Sigue con todo lo demás que estabas haciendo vuelve a poner a los agentes a trabajar donde quedaron, se me acabó el uso». El nombre visible «Extra 300» queda pedido por el piloto, como excepción a la regla de no usar marcas.
L5. Los agentes de T1 y T2 se detuvieron por el límite de uso de la cuenta y se reanudaron en su misma sesión.
L6. Referencias de T3, T4 y T5. F-16 de 64 mm: 740 o 712 mm de envergadura, largo 1090, 1350 o 1070 g, 15,8 dm², CG 75–85 mm, 4S, turbina de 12 palas y 3150 KV, sin flaps, tren fijo con rueda de nariz direccional; mandos altos 20/12/22 mm; gris y acrobático de exhibición. Manual: https://device.report/m/582f41e1db5ea1fb7bdc99e3971952f005bdbd9dcebc8c0fe823e2d8655205b1_optim.pdf. Fotos: turbines-rc.com, páginas 4245 y 4244. Twin Otter: no se halló de FMS; el mejor documentado es el XFly de 1800 mm (largo 1457, 3700 g, 40 dm², CG 61 mm, dos motores 3541 de 550 KV, 10×7 de tres palas, 6S, flaps, amarillo y azul): xfly-model.eu, 3932. Presa: cortina de unos 2,1 km (OSM 509514555, 1464175856 y 1464163721; embalse, relación 6797218), 29 m de alto, nivel mediano 60,9 m, ciudad al oeste, islas 509741766 y 507503261, rampa 25.48002,-108.06208. Fotos y fuentes en `build/diseno/presa/`.
L7. T5. El piloto confirmó las fotos de `build/diseno/presa/presa.html`: «Se ven bien, es una entrada y es como un parque mirador, arriba es como un mirador y bajando unas escaleras hay un parque infantil con una pista para caminar, bajando más de ahí está la orilla del mar y un pedazo algo libre con el cual se podría aterrizar algo pequeño o algo tipo bush. Si tienes alguna otra duda me dices». «Orilla del mar» se entiende como la orilla de la presa. La foto 9 es del parque y la 10 de la entrada. Diseño: agua a nivel normal, compuertas naranjas, mirador arriba, escaleras, parque infantil con andador y, junto al agua, una franja corta de tierra para aviones pequeños o de campo.
L8. T5. Zonas de aterrizaje: «Ambos de esos terrenos podrían usarse dependiendo del tamaño de cada avión». A: terreno al norte del parque, entre la cortina y el agua (unos 200 × 150 m, maleza baja). B: claro junto al agua al este del parque infantil (unos 90 m, cruzado por caminos). Ambas serán puntos de salida; por defecto, B para los aviones pequeños o de despegue corto y A para los medianos. Propuesta sin objeción del piloto: los rápidos o pesados (F-16, P-51 de 1450) salen del camino de la corona de la cortina. Satélite de detalle: `build/diseno/presa/sat3.png` (0,54 m por píxel, norte arriba, esquina noroeste en el mosaico z18 52381/111872).
L9. T1. Cinco pasadas contra las fotos; comparación en `build/revision/modelos/cub-comparacion.png`, revisada por el agente principal, también la pintura amarilla. RED de los tornillos sobre el ala y GREEN; suite completa: 2403 aprobadas y 3 omitidas, `tsc` limpio. Límites: el morro es más corto y la cabina va más adelantada que en el modelo real (corregirlo mueve el ala y el CG); las tomas de aire son pintadas; sin probar en una tarjeta gráfica real.
L10. T1 publicado: Pages en `8bac674` y Sites versión 6, comprobados.
L11. «Siento que el Supercub se mira demasiado alto y ancho, en las imágenes se mira como más delgado del fuselaje. Deja ese y empieza uno de 0, supercub v2.» Interpretación: el Super Cub actual se queda como está y el V2 es un avión aparte en el taller, para compararlos. Antes de modelar se miden las proporciones del fuselaje en las fotos y el plano; la geometría no hereda la del actual.
L12. «A las 2 saldré a comer (3 para ti) sigue trabajando durante la hora de comida para que cuando vuelva vea un avance considerable». T2 y T6 se cortaron por una caída de la red a las 14:55; se reanudaron a las 15:00 sin perder cambios. Material listo: F-16 en `build/diseno/f16/` (f12, f14 y f16–f22: lateral, superior y ambas decoraciones; f00–f11: dibujos del manual), Twin Otter real en `build/diseno/twin-otter/` y mapa de la presa en `build/diseno/presa/osm.json` (447 elementos de OSM).
