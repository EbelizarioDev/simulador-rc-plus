# Validación de Simulador RC Plus

El punto de partida es `cd5a493`. El fork utiliza el mismo integrador, los mismos datos de aeronaves y las mismas reglas de calificación. El historial y los controles nuevos pertenecen a la aplicación. El progreso tiene una base IndexedDB propia y conserva el formato de intercambio.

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
| En crucero y en pausa, activar y desactivar **Práctica → Gráficos ligeros** | En modo ligero desaparecen las nubes y se simplifican el pasto y los árboles. Al volver se recupera la misma vista con todos los detalles. El avión, la pista y los instrumentos mantienen su posición. |
| Volver a la pista y pulsar **C** para mirar desde la cabina | El terreno se ve verde hasta los árboles y la pista conserva las franjas de corte. En vista de seguimiento se ve la sombra bajo el avión. La consola del navegador queda libre de errores de WebGL. |
| Iniciar la primera lección | El mapa se oculta, el teclado vuelve al recorrido normal y quedan bloqueados los cambios de escenario, la cámara lenta y el retroceso. |
| Finalizar o cancelar la lección | Se recuperan el avión y la vista de práctica. Cancelar no acredita el intento. |
| Cambiar a la Super Cub y accionar F | El instrumento de flaps refleja las posiciones de despegue, aterrizaje y retracción. |
| Usar una pantalla táctil | Una palanca por dedo. Al soltar, el motor conserva potencia y las superficies vuelven al centro. |
| Conectar una radio o un mando | Las barras muestran los ejes disponibles antes de asignarlos. Al desconectar, las lecturas dejan de actualizarse y el piloto recibe un aviso si el dispositivo estaba activo. |

La comprobación automatizada en Chromium usó emulación táctil y ejes simulados. El manejo físico, la latencia en el equipo del piloto y la prueba con una persona nueva requieren una sesión real.

## Lectura del informe físico

El comando de calibración genera un informe aunque haya resultados fuera de banda. Estas tres filas ya están documentadas en [la referencia del Ranger](calibration/ranger-v2-1220.md).

| Fila | Resultado calculado | Referencia |
| --- | --- | --- |
| 7.2 · Ascenso hasta 100 m | 67,6 s | 51 a 54 s |
| 7.6 · Pérdida dinámica sin motor | 6,27 m/s | 5,4 a 5,9 m/s |
| 7.8 · Pista | Carrera de 9,2 m y radio de giro de 0,62 m | 6,1 a 7,6 m y 0,37 a 0,41 m, provisionales |

La maniobra programada de la fila 7.8 incluye una orden de rotación. El despegue con solo T usa una entrada diferente. Los valores del informe son resultados del simulador. La referencia explica dónde faltan mediciones reales.
