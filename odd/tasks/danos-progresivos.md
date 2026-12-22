# Daños progresivos y nitro
Rama plus · base cca350b · límite 17:50 CST. Sin publicar.

## Specs
S1. «no puede ser que con cualquier cosa que golpeé el avión, explote. Debemos de corregirla que sea dependiendo de la velocidad de contacto». Roce leve no destructivo, golpe lateral localizado en ala y vuelo posible con control suficiente.
S2. «en general todos son más frágiles de lo que deberían, el tren de aterrizaje de cada uno no alcanza ni a romperse para cuando explotan». Resistencia por avión, incluida la del Acrobático; distinguir balsa de espuma. Un aterrizaje brusco puede romper solo el tren.
S3. «Un pequeño feedback, al escoger motor nitro, debería de verse [Image#8] esa cosita gris que está por fuera, no sé como se llama la verdad, pero para distinguirse que es nitro.» Silenciador metálico gris exterior junto al morro en taller y vuelo solo con nitro.
S4. «procura que no se acabe el uso y acabar antes de las 5:50, para tener esos últimos 10 min para subir todo al repo». Puntos de aparición solo si queda cuota y margen suficientes.

## Tasks
T1 S1-S2 · worker · hecho · 0a79247 · Risk: item 3 (vuelo compartido)
T2 S3 · worker · hecho · b808838 y 4e7e485 · Risk: item 3 (renderizado compartido)
T3 S4 · parent · hecho · verificación independiente y HTML local · commit de cierre

## Log
L1. Muy bien, me parecen buenas funcionalidades, procura que no se acabe el uso y acabar antes de las 5:50, para tener esos últimos 10 min para subir todo al repo
L2. Respaldo verificado build/revision/pre-danos-eQLd/dist. No incluir cambios previos de docs/plan-plus.md ni odd/HANDOFF.md en commits de código.
L3. Corte independiente de renderizado b808838: 24 pruebas de escape y montaje aprobadas. Copia de J3 y T-28 en build/revision/pre-danos-eQLd/aviones.tar.gz.
L4. La vista inicial ocultaba el escape. 4e7e485 mueve pieza y humo al lado visible. Chromium: build/revision/danos/{electric,nitro,flight}.png. Daños en corte separado 0a79247, 33 pruebas dirigidas aprobadas y trayectoria de referencia idéntica. Sin margen de cuota confirmado para los puntos de aparición.
L5. Revisor independiente: 40 pruebas y TypeScript sin bloqueos. Prueba adicional en la portería de Guamúchil: intacto a 1 m/s, destruido a 16 m/s. El daño no simula rebote contra obstáculos. Umbrales provisionales.
L6. TypeScript y servidor 11/11. Primer Vitest: 2123 aprobadas, 3 condicionales omitidas; salida 1 por timeout de onTaskUpdate. Repetición con hilos y sin compilaciones simultáneas. HTML idéntico al de Chromium: dist/Simulador-RC-Plus.html, SHA-256 c118e47c6c55f5a451f28e9965dcd404b0d00f1e09de5e2e63c2dd8e04fa65d9.
L7. Repetición de la suite sin tareas en paralelo: 148 archivos, 2123 aprobadas, 3 omitidas, salida 0. El timeout anterior no se repitió. Puntos de aparición sin empezar.
