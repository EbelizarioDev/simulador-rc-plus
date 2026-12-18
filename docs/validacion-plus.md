# Validación de Simulador RC Plus

El punto de partida es `cd5a493`. El fork utiliza el mismo integrador, los mismos datos de aeronaves y las mismas reglas de calificación. El historial y los controles nuevos pertenecen a la aplicación. El progreso tiene una base IndexedDB propia y conserva el formato de intercambio.

## Super Cub, estacionamiento y primer vuelo

La entrega del 12 de diciembre de 2026, hora de Chihuahua, incluye la [guía de los cuatro mandos](primer-vuelo.md). El HTML portátil ocupa 1 123 319 bytes. Su SHA-256 es `8009a9939691688ad16bad707a00269dc4ff72039b34f8fe0e43eba6db859b76`.

- Se exportó el contenido del índice de Git a un directorio limpio. Con Node 26.14.0 y pnpm 10.34.10 se instaló desde la caché con el archivo de bloqueo congelado, se verificaron los tipos y se ejecutaron las pruebas y la compilación. Los resultados del HTML portátil y de los archivos web coincidieron byte a byte con los de la carpeta de trabajo. Actions usa Node 24.
- Pasaron 1 664 pruebas en 97 archivos. Tres quedan omitidas por la variante de cabina. También pasaron las 17 comprobaciones del informe físico. Las discrepancias de 7.2, 7.6 y 7.8 siguen abiertas y se explican más abajo.
- Con eventos sintéticos se completaron los cuatro ejercicios por teclado, palancas táctiles y un perfil de radio. Se ensayaron la desconexión, la salida con el motor al máximo, la vuelta al selector de dispositivo y la recuperación del vuelo pausado. También se recorrieron las cuatro vistas del estacionamiento, las dos pinturas y las dos aeronaves.
- El mismo ensayo gráfico local cargó el módulo incrustado del HTML a 1280 × 720 y 1920 × 1080, y el paquete de Pages a 812 × 375 y 390 × 844 bajo el prefijo `/simulador-rc-plus/`. Se usaron un DOM de prueba y OpenGL ES 3.2 por software con Mesa. Se comprobó el lienzo 3D, sin componer los estilos de un navegador. Queda probar el rendimiento y la interfaz en equipos físicos.
- Con los dos coches en una sola malla, el escenario estático necesita 16 llamadas de dibujo en ambos campos. Club del Valle usa 36 180 triángulos y Mesa Colorada 39 701. Estos recuentos excluyen el avión, las guías y las vistas auxiliares.

## Demo anterior del 12 de diciembre de 2026

Se comprobaron tipos, compilación web y portátil, 95 archivos con 1653 pruebas aprobadas y 3 omitidas por la variante de cabina, además de las 17 verificaciones del informe físico. Permanecen cinco de ocho mediciones dentro de banda. Los resultados históricos se detallan más abajo.

- La prueba de interacción con DOM local y mandos simulados recorrió 60,62 s de vuelo. Incluyó despegue, pausa, restauración, hangar, cambio de avión, comparación de tomas, aros y vuelos de ejemplo.
- Se cargó el módulo del HTML autónomo con DOM local y renderización OpenGL ES 3.2 de Mesa por software a 1920 × 1080, 812 × 375 y 390 × 844. Se revisaron los identificadores, la ausencia de recursos externos y los errores gráficos en catorce vistas por tamaño. La prueba de 1080p usó directamente el archivo de `dist`. Las otras dos copias son idénticas.
- Este ensayo representa el lienzo 3D. La composición CSS, rendimiento del navegador, pantalla táctil, radio y mando físicos siguen pendientes de validación en el equipo del piloto.
- El inicio de crucero libre mantiene 40 m en calma durante 10 s en las ocho variantes del Ranger y la Super Cub. En la prueba de final sin intervención, el Cub atravesó las cuatro puertas y tocó a unos 16 m del origen. Estos son resultados del simulador y las condiciones de las lecciones siguen intactas.

HTML final de 1 066 270 bytes. SHA-256 `053b899f5033615151d4dce900549992be49a0522924a2b9f84fded04d7a084c`.

## Comprobación reproducible

Desde la raíz del fork, con las dependencias del archivo de bloqueo instaladas, ejecuta lo siguiente.

```sh
pnpm run typecheck
pnpm test
pnpm run sign-off
pnpm run build
```

La suite de `tests/render/plus.test.ts` comprueba el despegue, la respuesta táctil y el teclado suave. También compara el estado completo tras repetir cinco segundos con ráfagas y verifica el descarte de la trayectoria futura, los límites de memoria y la restauración después de un impacto. Tres pruebas de geometría de cabina se ejecutan únicamente con la variante `spoken`.

## Prueba del archivo portátil

Abre `dist/Simulador-RC-Plus.html` con WebGL 2 y la red desactivada. En un perfil sin datos previos se pueden comprobar estos recorridos.

| Acción | Resultado esperado |
| --- | --- |
| Elegir teclado y pulsar T | El Ranger acelera y despega. El avión sigue visible al consultar la guía breve. |
| Pausar en ascenso y esperar | Las lecturas de posición y el tiempo del modelo permanecen fijos. |
| Abrir Revisar vuelo y mover el selector al inicio | Las lecturas muestran el punto elegido. El avión permanece en el estado actual hasta confirmar. |
| Volver a ese punto y continuar | El vuelo empieza desde el estado recuperado. La parte descartada ya no puede seleccionarse. |
| Cambiar a crucero y luego a aterrizaje | Se inicia en pausa a 40 o 12 m de altura del centro de gravedad. El panel muestra la altura de la rueda inferior, ligeramente menor. |
| Iniciar la primera lección | El mapa se oculta, el teclado vuelve al recorrido normal y quedan bloqueados los cambios de escenario, la cámara lenta y el retroceso. |
| Finalizar o cancelar la lección | Se recuperan el avión y la vista de práctica. Cancelar no acredita el intento. |
| Cambiar a la Super Cub y accionar F | El instrumento de flaps refleja las posiciones de despegue, aterrizaje y retracción. |
| Usar una pantalla táctil | Una palanca por dedo. Al soltar, el motor conserva potencia y las superficies vuelven al centro. |
| Conectar una radio o un mando | Las barras muestran los ejes disponibles antes de asignarlos. Al desconectar, las lecturas dejan de actualizarse y el piloto recibe un aviso si el dispositivo estaba activo. |

La comprobación histórica en Chromium usó emulación táctil y ejes simulados. El manejo físico, la latencia en el equipo del piloto y la prueba con una persona nueva requieren una sesión real.

## Lectura del informe físico

El comando de calibración genera un informe aunque haya resultados fuera de banda. Estas tres filas ya están documentadas en [la referencia del Ranger](calibration/ranger-v2-1220.md).

| Fila | Resultado calculado | Referencia |
| --- | --- | --- |
| 7.2 · Ascenso hasta 100 m | 67,6 s | 51 a 54 s |
| 7.6 · Pérdida dinámica sin motor | 6,27 m/s | 5,4 a 5,9 m/s |
| 7.8 · Pista | Carrera de 9,2 m y radio de giro de 0,62 m | 6,1 a 7,6 m y 0,37 a 0,41 m, provisionales |

La maniobra programada de la fila 7.8 incluye una orden de rotación. El despegue con solo T usa una entrada diferente. Los valores del informe son resultados del simulador. La referencia explica dónde faltan mediciones reales.

## Revisión del 12 de diciembre de 2026

Base `ccb57eb` con los cambios locales de esta revisión, Node 26.14.0 y pnpm 10.34.10. Pasaron el chequeo de tipos, 85 archivos de pruebas (1602 aprobadas y tres omitidas por la variante de cabina), las 17 comprobaciones del informe y la compilación web y portátil. La demo en modo `--smoke` ahora escribe cada línea de forma síncrona porque en esta sesión la captura mediante `spawnSync` recibía una salida vacía. No se realizó una sesión de vuelo en navegador.

Las ocho filas del informe dieron cinco resultados dentro de banda y tres fuera. Las 17 comprobaciones verifican la coherencia de las mediciones. Las bandas se evalúan por separado.

## Comparación del efecto suelo

Ejecutar desde la raíz con Node 22.18 o posterior.

```sh
node --import ./tools/demo/hooks.mjs scripts/compare-ground-effect.mjs
```

Se usó el Ranger de serie en aire quieto, a plena potencia desde reposo. El mando de profundidad se aplica al alcanzar 1,15 veces la velocidad de pérdida a 1 g. Se registra el primer paso en el que todas las ruedas superan 1 mm de separación. La altura del ala sobre el centro de gravedad se fijó en 0,0972469 m, el valor redondeado de la prueba unitaria.

| Profundidad | Sin efecto | Con efecto | Diferencia | Tiempo en ambos casos |
| --- | ---: | ---: | ---: | ---: |
| 50 % | 9,2255 m | 9,2278 m | +2,2 mm | 1,656 s |
| 100 % | 7,4868 m | 7,4880 m | +1,2 mm | 1,472 s |

El factor inicial es 0,90117. Se aplica al término de resistencia inducida. La sustentación y la resistencia parásita conservan sus fórmulas. La corrección se atenúa con la inclinación, desaparece en vuelo invertido y termina a dos envergaduras de altura del ala. El historial recupera la selección, cambiar de avión la borra y las lecciones la suspenden hasta salir.

La diferencia de milímetros queda por debajo del avance del avión durante un paso de 4 ms cerca del despegue. No permite concluir que la carrera real se alargue. Con el mismo mando, el efecto suelo no explica la diferencia de 1,63 m respecto del límite superior provisional. Cambiar el mando sí modifica la carrera en unos 1,74 m. El ensayo al 100 % es una comparación adicional. Se conserva el 50 % en la referencia de 7.8.

## Interpretación de las diferencias del Ranger

- **7.2**. El ascenso estabilizado de 1,48 m/s equivale a 67,6 s para 100 m. La [calibración, nota 1](calibration/ranger-v2-1220.md) atribuye la variación histórica al flujo de la hélice sobre la cola y al nuevo equilibrio de vuelo. Comparar el ascenso real a velocidad conocida antes de cambiar la curva de empuje A12.
- **7.6**. Los 6,27 m/s corresponden a un tirón dinámico. La pérdida calculada a 1 g es de 7,27 m/s. El ajuste de profundidad de 0,50 a 0,70 adelantó el instante en que se alcanza el límite de sustentación. Revisar la maniobra de entrada y la recuperación antes de tocar la curva de sustentación.
- **7.8**. Además de la rotación, separar el giro de rodaje de la carrera. La referencia del radio se deriva de la batalla y del ángulo de dirección. Para contrastar los 0,62 m simulados hacen falta el recorrido real de la rueda, la superficie, la velocidad y el radio observado. El descenso al tocar pista, 0,43 m/s, sí está dentro de banda.

## Prototipo de aterrizaje guiado y perfil

El 12 de diciembre de 2026 pasaron los 86 archivos de pruebas, con 1607 pruebas aprobadas y tres omitidas, el chequeo de tipos, la compilación y las 17 comprobaciones del informe. Se mantienen los resultados fuera de banda de 7.2, 7.6 y 7.8.

La [comparación de perfiles](ranger-perfil.png) proyecta los triángulos del modelo de vuelo en reposo a 1 píxel por milímetro. La separación entre el punto más bajo del fuselaje y el eje pasa de 44 a 58 mm. No cambia la distancia del eje al suelo. El inicio del parabrisas pasa de 110 a 124 mm por delante del CG. Hace falta contrastar estas proporciones con una foto perpendicular al costado.

Comprobaciones manuales pendientes en el HTML portátil

1. Elegir Teclado y pulsar H. Inspeccionar el lateral, los anclajes del tren y la unión de la cabina con el ala. Salir con Esc.
2. Abrir Práctica y Aterrizaje guiado. Comprobar la pausa inicial a 12 m y reanudar. Cada puerta mide 6 × 3 m. Su apertura evalúa el centro de gravedad al cruzar el plano. El marco carece de colisión.
3. Al tocar, revisar la distancia horizontal del CG al blanco y la velocidad vertical del paso anterior al contacto de rueda. Los rebotes no reemplazan la primera lectura. Estas medidas son independientes de la calificación de las lecciones.
4. Pulsar Repetir. La línea blanca muestra el recorrido anterior muestreado a 10 Hz. Cambiar de avión o entrar en una lección y comprobar que no se ven guías.
