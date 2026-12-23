# Modelos nuevos y presa

Orden del 23 de diciembre de 2026, en la rama `plus`. Cada punto se prueba y se publica en Sites y GitHub antes de seguir con el próximo.

## Specs

- S1. «hacerle un revamp al supercub que se vea como el original».
- S2. P-51 Mustang de 1450 y 800 mm con cinco decoraciones compartidas; tren retráctil en el de 1450 y depósitos opcionales. Detalle en la sección 5 de `docs/plan-plus.md`.
- S3. F-16 con ducted fan (referencia FMS de 64 mm), con al menos dos decoraciones.
- S4. Twin Otter DHC-6, bimotor, con al menos dos decoraciones.
- S5. Presa Eustaquio Buelna (Guamúchil) como escenario nuevo con agua. El piloto confirma el lugar.
- S6. «cada vez que acabemos un punto necesito que ya que esté probado subirlo directamente a sites y github».

## Tasks

- [ ] T1. Super Cub (S1, S6). Referencias: fotos `build/diseno/pa18/ref-*` y `recortes.png`; visor `build/revision/modelos/visor.mjs`; estado anterior en `cub-antes-cerca.png`
- [ ] T2. P-51 (S2, S6)
- [ ] T3. F-16 (S3, S6)
- [ ] T4. Twin Otter (S4, S6)
- [ ] T5. Presa (S5, S6)

## Log

L1. «Hoy vamos a trabajar exclusivamente en los modelos y el nuevo escenario, además de hacerle un revamp al supercub que se vea como el original. De ahí trabajaremos con los issues, y por último todos los demás. En resumen, vamos a hacer el punto 6, 7, 8, 9 y 12. Toma el orden que quieras pero cada vez que acabemos un punto necesito que ya que esté probado subirlo directamente a sites y github.» Autoriza publicar cada punto (Sites, `plus` y `main`). Después: issues #3, #4 y #5, y luego el resto.
L2. Orden elegido: Super Cub, P-51, F-16, Twin Otter, presa. La primera publicación incluye la hora del día y el volumen (`80b596e`).
L3. T1, comparación con las fotos del modelo de FMS (el «original» de la decoración N3817Z). Diferencias a corregir en `src/render/cub*.ts`, sin tocar física ni datos: (a) capó gris mate y liso, con el límite gris/blanco curvo que llega al parabrisas por arriba, sin caras ni ranuras; tomas ovaladas más grandes a los lados del cono; flecha negra lateral sobre el límite; (b) parabrisas negro continuo hasta el borde del ala, sin la esquina blanca, separado de la primera ventana por un pilar blanco inclinado y paralelo; tres ventanas y la trasera en D; (c) borde de ataque negro más ancho, cerca de 36 mm, con un filete gris detrás y las puntas negras solo por delante; (d) cuervo lateral y de la deriva más grandes y limpios: pico grueso, ojo blanco con ceja y plumas afiladas hacia atrás; (e) montañas en facetas grises claras y definidas sobre un campo gris claro que llega hasta la panza; la franja negra termina nítida en la cola; (f) matrícula N3817Z condensada y gruesa, negra con contorno blanco; (g) quitar los tornillos que sobresalen del ala y poner blancas las abrazaderas de los montantes. La segunda pintura amarilla se conserva. Fin plano y proporciones contra `build/diseno/pa18/plano.png`.
L4. T2, P-51 en la rama `plus-p51`. Manuales oficiales de los dos tamaños encontrados: recorridos, CG, superficie y plano de tres vistas. Publicado, derivado y estimado en `docs/calibration/p51d.md`. Tren retráctil en el núcleo (`src/core/gear.ts`), con la coma o el botón, reutilizando el apoyo en la panza del modelo de daños. Cinco decoraciones compartidas en el selector de colores de siempre; depósitos como pieza. En las salas, tren y decoración viajan como dos números más de la posición guardada, sin migración: el servidor necesita la versión nueva.
L5. T2, comprobado: los otros siete aviones vuelan, chocan y se dibujan igual que en `d077ef6`, bit a bit. Vuelo real en Chromium con despegue, tren arriba y abajo y toma sobre las ruedas; circuito completo en `tests/scenario/mustang-circuit.test.ts`. Láminas en `build/revision/modelos/p51-*.png` del árbol de trabajo. Pendiente del piloto: volarlo, decir si se parece y si el faro del ala izquierda es el real.
