# Qué podemos aprender de RealFlight y Aerofly RC

13 de diciembre de 2026, Chihuahua · Investigación para Simulador RC Plus · Demo base `01916dd`

**Propuesta para el próximo bloque — Tres tomas con el Ranger.** Desde el puesto de piloto, mantener la pista en el encuadre, repetir la misma aproximación tres veces y recibir una sola corrección con acceso al instante correspondiente de la repetición. Se conservarían el vuelo libre y los criterios de las cinco lecciones.

Revisé 16 páginas de reseñas y conversaciones de usuarios de RealFlight, sobre todo Evolution, y de Aerofly RC, sobre todo RC 10. Incluí comentarios favorables, críticas, preguntas y consejos entre pilotos. Cada experiencia depende de la versión, el equipo y los ajustes. Esta selección no estima cuántas personas comparten una opinión. Las propuestas y las pruebas del Ranger son trabajo propio.

## Prioridades y comentarios que las motivan

| Orden | Qué cuentan los pilotos | Qué añadir en Plus |
| --- | --- | --- |
| 1. Pista a la vista | Un usuario de Aerofly vuela cerca para distinguir su modelo y termina entrando muy empinado. En RealFlight recomiendan conservar el suelo y usar una vista ampliada. [Aerofly · RC-Network](https://www.rc-network.de/threads/aerofly-rc10.11976273/page-5#post-12720952) · [RealFlight · Orientación](https://www.reddit.com/r/RCPlanes/comments/1ap9g30) | Encuadre opcional en la vista J. Limitar el aumento según altura y distancia, apuntar más abajo y recuperar la vista habitual al tocar. Conservar el visor O y probar una opción compacta para móvil. |
| 2. Tres tomas | Piden ejercicios con objetivos medibles, practican con viento y preguntan cómo configurar un día de vuelo. [RealFlight · Ejercicios](https://www.reddit.com/r/RCPlanes/comments/1wr7gia/realflight_simulator_exercises_for_absolute/) · [RealFlight · Carbon Cub](https://www.reddit.com/r/RCPlanes/comments/zsg0bq) · [RealFlight · Viento](https://steamcommunity.com/app/2069310/discussions/0/592909223871992035/) · [RealFlight · Menús](https://steamcommunity.com/app/2069310/discussions/0/3469487093568601109/) | Guardar una aproximación más allá del historial de 30 s. Encadenar tres intentos con las mismas ráfagas. Comparar desviación lateral, distancia al blanco y descenso al contacto. Una segunda serie añadiría viento cruzado. |
| 3. Instructor por etapas | Se aprecia poder practicar orientación, pero hay críticas a la dificultad de algunos desbloqueos. Recomiendan ochos en ambos sentidos. [RealFlight · Steam](https://steamcommunity.com/app/2069310/reviews/?browsefilter=toprated) · [RealFlight · Ejercicios](https://www.reddit.com/r/RCPlanes/comments/1wr7gia/realflight_simulator_exercises_for_absolute/) | Después del tutorial en tierra, el instructor mantiene altura y potencia. El alumno maneja los alerones alejándose y viniendo de frente, practica un ocho y asume los demás mandos gradualmente. Todo el hangar sigue disponible. |
| 4. Probar la radio antes de volar | Usuarios de Aerofly describen problemas de timón y de alerones que se mueven junto con el elevador. También hay configuraciones que funcionaron. [Aerofly · Steam](https://steamcommunity.com/app/2394350/negativereviews/?browsefilter=toprated) · [Aerofly · App Store](https://apps.apple.com/us/app/aerofly-rc-10-r-c-simulator/id6475686268?mt=12&platform=mac&see-all=reviews) | Al terminar la calibración, pedir un gesto por canal y mostrar en el avión qué se mueve. Avisar de mezclas, inversión o falta de centrado. Permitir confirmar una mezcla deliberada y recuperar el perfil anterior. |
| 5. Mi Ranger | Valoran reproducir los recorridos de su avión, encontrar un entrenador equivalente y tener ayuda visual para ajustar la física. [RealFlight · RC-Network](https://www.rc-network.de/threads/suche-nach-einem-m%C3%B6glichst-realistischen-rc-flugsimulator.12133122/) · [Aerofly · EasyStar](https://steamcommunity.com/app/2394350/discussions/0/691998565820573007/) · [Aerofly · Ajustes](https://www.reddit.com/r/RCPlanes/comments/1orqxf2) | Dibujar los recorridos en milímetros y el centro de gravedad en el hangar. Comparar serie y perfil propio en un mismo tonel. Conservar como referencias del piloto 8 mm de alerón, 10 mm de profundidad y un tonel de unos 3 s. |
| 6. Una oportunidad con la Cub | Varios pilotos distinguen practicar reflejos de afrontar los nervios de un vuelo real. Hay interés por la variedad y las emergencias simuladas. [RCPlanes · Nervios](https://www.reddit.com/r/RCPlanes/comments/1bg9kh6/aerofly_8_vs_10_vs_realflight_evo/) · [Aerofly · Variedad](https://steamcommunity.com/app/2394350/positivereviews/?browsefilter=toprated) · [RealFlight · RC-Network](https://www.rc-network.de/threads/suche-nach-einem-m%C3%B6glichst-realistischen-rc-flugsimulator.12133122/) | Un circuito puntuado con la Super Cub de 1700 mm tras una ronda libre. Permitir abortar la aproximación y volver a intentarla. Retroceder pasa el vuelo a práctica. Una variante avanzada incluiría un corte simulado del motor. |
| 7. Mi campo | Destacan la edición de escenarios y pinturas. Al importar modelos surgen dudas sobre los archivos necesarios. [IPACS · Campos](https://www.aerofly.com/community/forum/index.php?pageNo=2&user-post-list%2F63624-mayven%2F=) · [RealFlight · Importación](https://steamcommunity.com/app/2069310/discussions/0/7428213661356529273/) | Mover el puesto de piloto, la manga, mesas, Accord Coupé 1999 negro y Vento 2016 blanco fuera de la pista. Exportar un archivo local con base, versión y vista previa. |

## Lo que medimos en Plus

### Encuadre de la aproximación

Usé la trayectoria del [instructor](../src/app/instructor.ts) con el Ranger de serie en calma y la cámara fija del [puesto de piloto](../src/render/cameras.ts). Hasta el primer contacto transcurrieron **8,932 s**. Recorté la proyección de la pista de 180 × 12 m contra el encuadre principal en 224 intervalos de hasta 40 ms. El visor y los controles pueden ocultar referencias dentro del encuadre. La prueba mide la presencia de parte de la pista, sin evaluar qué tan fácil resulta verla.

| Resolución | Tiempo sin pista con zoom actual | Sin zoom | Propuesta |
| --- | ---: | ---: | ---: |
| 1920 × 1080 y 1280 × 720 | 5,80 s | 0,00 s | 0,00 s |
| 812 × 375 | 5,80 s | 0,00 s | 0,00 s |
| 390 × 844 | 3,72 s | 0,00 s | 0,00 s |

A los cinco segundos y a 1280 × 720, la distancia proyectada entre puntas de ala es de unos **117 px con el zoom actual, 22 px sin zoom y 76 px con la propuesta**. El encuadre propuesto inclina la mirada hacia el suelo y limita el aumento en función de la altura. Se conserva la escala física. El avión se ve más pequeño que con el zoom actual y el visor auxiliar suele ocultarse en móvil. Probar con personas en pantallas pequeñas, la Cub y viento antes de sugerir un cambio por defecto.

### Cómo explicar una toma al piloto

Usé el [cálculo de contacto de práctica](../src/sim/landing-run.ts). Hice nueve vuelos programados y repetí cada uno. Desplacé el inicio del redondeo en pasos de 25 cm desde un metro antes hasta un metro después del punto del instructor. El mando de elevador pasa de −19 % a +26 % y permanece ahí hasta tocar. Estos tres casos muestran el centro y los extremos del ensayo.

| Inicio de la maniobra | Tiempo de inicio | Puertas | Primer contacto | Descenso al tocar |
| --- | ---: | ---: | --- | ---: |
| 1 m antes | 7,716 s | 4/4 | 23,00 m después del blanco | 1,25 m/s |
| Instructor | 7,804 s | 4/4 | 0,07 m después del blanco | 0,28 m/s |
| 1 m después | 7,892 s | 4/4 | 4,53 m antes del blanco | 1,42 m/s |

En el primer caso el avión vuelve a ganar altura cerca del suelo. Al terminar, la escuela podría indicar «Volviste a subir antes de tocar. Revisa el último tramo» y abrir la repetición ahí. La diferencia entre resultados aconseja revisar la sensibilidad con entradas graduales. Una persona puede seguir corrigiendo la palanca durante el redondeo. Las cifras solo describen esta secuencia simulada.

## Qué debería poder probar el piloto en la siguiente demo

1. Pulsar **Tres tomas** e iniciar la misma aproximación con vista de piloto y una opción para alternar el encuadre.
2. Repetir desde una marca con el mismo avión, ajustes, viento y fase de las ráfagas. Mantener las tres trayectorias aunque caduquen los 30 segundos del historial.
3. Ver una observación sustentada por el vuelo y saltar al instante correspondiente. Separar resultados por condiciones.
4. Terminar la serie, intentar otra con viento lateral o volver al vuelo libre. Comprobar teclado y táctil, ambos aviones y una pantalla estrecha.

El informe local autónomo se guarda en `build/revision/Feedback-RC-Plus.html`. Incluye cinco instantes, tres encuadres y las curvas de altura. Sus capturas proceden del renderizador del proyecto con Mesa. El informe y sus ensayos viven fuera de la demo jugable.
