# Retomar Simulador RC Plus

Revisión del 12 de diciembre de 2026 sobre `main` en `ccb57eb`. La copia anterior de este archivo describía M6. Se puede consultar con `git show ccb57eb:odd/HANDOFF.md`.

## Dónde continuar

**Cierre del 12 de diciembre de 2026, hora de Chihuahua.** Última petición del piloto cumplida en la demo local. Se detalló la Super Cub de 1700 mm, se añadieron el Honda Accord Coupé 1999 negro y el Volkswagen Vento 2016 blanco al lado de la pista y se creó el tutorial previo al vuelo. [Guía e imágenes](../docs/primer-vuelo.md) · [Recorrido de la demo](../README.md#recorrido-de-la-demo) · [Plan actualizado](../docs/plan-plus.md).

La entrega comprobada está en `dist/Simulador-RC-Plus.html`, archivo único de 1 123 319 bytes. Respaldo idéntico en `build/revision/Plus-Cub-escuela.html`. La anterior permanece en `build/revision/Plus-demo.html`. Ambas carpetas se excluyen de Git. Para regenerar, instalar con `pnpm install --frozen-lockfile` y ejecutar `npm run build`.

El piloto pidió publicar en GitHub Pages. El flujo existente `.github/workflows/pages.yml` despliega `dist` al subir `main`. Esta sesión no pudo resolver `github.com` al consultar el remoto. Al retomar, comprobar si el último commit ya está en `origin/main` y revisar [Actions](https://github.com/EbelizarioDev/simulador-rc-plus/actions). Si falta, usar `git push origin main` desde una terminal con conexión y credenciales. Confirmar **Aprende los controles** en [Pages](https://ebelizariodev.github.io/simulador-rc-plus/).

**Apertura**. Desde el repositorio, `npm run abrir` pide abrir el HTML al navegador predeterminado. Si el piloto ya ejecuta `npm run prototipo`, esa terminal vigila cambios y abre cada versión nueva. Guardar las pruebas en otra carpeta y escribir en `dist` solo al entregar. En la sesión aislada WSL bloqueó tanto PowerShell como Explorer con `UtilBindVsockAnyPort: socket failed 1`. La solicitud de mostrar el HTML en Codex quedó en cola. Falta confirmar la apertura en Windows.

### Cambios incluidos

- **Super Cub N3817Z**. Montañas, cuervo, matrícula y ventanas, tren con amortiguadores y neumáticos de tundra. Las alas tienen huecos para los mandos y las varillas siguen sus bisagras. La pintura anterior amarilla y azul se puede elegir en Avión. Se mantienen la geometría de referencia del simulador y sus datos físicos.
- **Estacionamiento**. Ambos vehículos son decorativos en Club del Valle y Mesa Colorada. En Práctica → Campo se abre la visita, con cuatro encuadres y giro mediante arrastre. Esc devuelve la cámara de vuelo y conserva la pausa.
- **Primer vuelo**. E o Aprende los controles en el inicio y Práctica → Escuela en vuelo libre. El alumno prueba motor, elevador, alerones y timón por separado con teclado, palancas táctiles o perfil calibrado. Usa otra instancia de Pilot y el modelo del hangar. Al salir vuelve al selector o al vuelo en pausa.

- **Ranger**. El piloto observó el tren corto y el morro largo. La distancia de la panza al eje principal pasó de 44 a 58 mm y se adelantó el pie del parabrisas 14 mm. Se ajustaron horquilla, soportes, anclajes y cristal. Se conservan ejes, hélice, longitud, CG y física. Las fotos originales ignoradas por Git no estaban disponibles. Se usaron las notas L18 y la tabla de estaciones de [fidelidad](tasks/airframe-fidelity.md). Los 14 mm son una propuesta pendiente de contraste. [Comparación lateral](../docs/ranger-perfil.png).
- **Super Cub**. Nuevo modelo de vuelo y hangar a partir de las estaciones del proyecto. El hangar con H incluye vistas, cotas y mandos. La cabina virtual incorpora instrumentos. J activa el puesto de piloto y O el visor a distancia.
- **Práctica**. En Volar hay dos recorridos de ocho aros y aterrizaje guiado con cuatro puertas, comparación de tomas y puntuación. En Escuela hay aterrizaje, rizo, tonel y eslalon calculados con el integrador del Ranger de serie. Se puede tomar el mando. Los ejercicios conservan su guía al retroceder. Marcas y tomas duran la sesión. Se mantienen los criterios de las cinco lecciones.
- **Repetición**. L abre hasta 30 s con seis cámaras, mandos, gráficas, eventos y CSV. El cursor usa milisegundos para incluir muestras de contacto y cruces irregulares. Solo se restaura un estado registrado. Z retrocede hasta 5 s.
- **Campo y controles**. Club del Valle y Mesa Colorada, tres luces, dos acabados visuales y viento con ráfagas reproducibles. Edificios y relieve decorativos. Perfil de radio local opcional, teclado progresivo, trim y acceso a porcentajes de motor. Selector en español y regreso al Ranger de serie.
- **Últimos ajustes**. Crucero libre desde el equilibrio calculado por `trimPoint` para cada configuración. La Super Cub en final libre o guiada comienza a 14 m/s y 15 % de motor. Se conserva el inicio publicado de cada lección.

### Verificación y próximo paso

Tipos, compilación, 1664 pruebas aprobadas en 97 archivos, tres omitidas y 17 comprobaciones del informe físico aprobadas. Las tres discrepancias conocidas siguen abiertas. La [validación](../docs/validacion-plus.md) distingue el ensayo del HTML en Mesa de una prueba en el navegador del piloto. Registros en `build/vuelo/candidato1/` y capturas en `build/vuelo/dist-e2e/` y `build/vuelo/dist-web/`. El montaje local en `build/vuelo/lab/` usa Node 26, linkedom y Mesa, y queda fuera de Git.

Al retomar, revisar con el piloto las proporciones del Ranger en H, el paso por aros y la visibilidad de mandos en su navegador. Contrastar la Super Cub con su equipo y medir rendimiento a 1080p en ambos modelos. Antes de otra serie de cambios largos, conservar la demo anterior y actualizar esta memoria al cierre.

## Estado comprobado en el historial

- La base original llega hasta `cd5a493`. Incluye cinco lecciones, diagnóstico, progreso persistente, accesibilidad y contacto de cola del Ranger. El despliegue de M10 documentado en [el registro](tasks/polish-delivery.md) corresponde al proyecto original.
- `d98a8eb` añadió práctica con historial, instrumentos, controles táctiles y HTML portátil. `8a2c099` corrigió la visibilidad del temporizador y el botón de finalizar.
- `a2a2af2` renovó el Ranger y añadió el hangar de inspección. `ccb57eb` cambió la posición de cabina e incorporó el efecto suelo opcional.
- La calibración sigue mostrando diferencias en 7.2, 7.6 y 7.8. El ensayo comparativo está en [validación](../docs/validacion-plus.md#comparación-del-efecto-suelo). No se han cambiado los parámetros físicos ni las bandas.
- Quedan por documentar pruebas con radio y mando físicos, latencia, rendimiento a 1080p en ambos modelos y [prueba con una persona nueva](../docs/newcomer-trial.md).

## Acuerdos y referencias del piloto

Conversar en español y explicar el comportamiento observado. El piloto prefiere delegar las decisiones técnicas y consultar el plan antes de apartarse de él. Para M1–M6 prefirió una sola solicitud de cambios.

El piloto utiliza teclado en el simulador. Vuela su Ranger V2 1220 real con recorridos bajos de 10 mm de profundidad y 8 mm de alerones. Entra al rizo desde vuelo nivelado, acelerando y tirando simultáneamente. El tonel real tarda unos 3 s. Los ajustes de efectividad de alerón (0,57) y profundidad (0,70) se basan en observaciones cualitativas. Identificarlos como ajustes y conservar las bandas de referencia.

## Observaciones históricas por reproducir

El registro anterior menciona pérdida en la cima del rizo exterior, rotación excesiva con media palanca, volteo en picado invertido con teclado y sensibilidad a la autoridad de profundidad cerca de 0,698. No se han confirmado en esta revisión. Consultar [acrobacia](tasks/ranger-aerobatics.md) antes de intervenir.
