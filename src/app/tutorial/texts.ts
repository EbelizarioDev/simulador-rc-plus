import { AIRCRAFT_TARGET, type Balloon } from './balloon';
import { J3_ID, PA18_ID, PA18_V2_ID, RANGER_1800_ID, RANGER_850_ID, RANGER_ID } from '../../data/aircraft/registry';
import type { TutorialId } from './memory';

// The words and their order were approved by the pilot: docs/diseno/tutorial.
const BOTH_STICKS = ['#left-stick', '#right-stick'];
const LEFT = { keyboard: [], console: [], touch: ['#left-stick'] };
const RIGHT = { keyboard: [], console: [], touch: ['#right-stick'] };

const FIRST_FLIGHT: readonly Balloon[] = [
  { id: 'sticks', title: 'Las palancas', text: 'Este es tu avión, listo en la pista. Con estos mandos lo controlas.',
    how: {
      keyboard: '**W** **S** gas · **A** **D** timón · **↓** **↑** morro · **←** **→** alas',
      touch: 'Izquierda: gas y timón. Derecha: morro y alas.',
      console: 'Palanca izquierda: gas y timón. Palanca derecha: morro y alas.',
    },
    targets: { keyboard: [AIRCRAFT_TARGET], console: [AIRCRAFT_TARGET], touch: BOTH_STICKS } },
  { id: 'throttle', title: 'Acelera', text: 'Sube el gas poco a poco hasta el máximo.',
    how: { keyboard: 'Mantén **W**', touch: 'Palanca izquierda hacia arriba', console: 'Palanca izquierda hacia arriba' },
    targets: LEFT },
  { id: 'steer', title: 'Mantén el rumbo', text: 'Si se va de lado, corrige con toques cortos.',
    how: { keyboard: '**A** y **D**', touch: 'Palanca izquierda, a los lados', console: 'Palanca izquierda, a los lados' },
    targets: LEFT },
  { id: 'lift', title: 'Despega', text: '¡Ya tiene velocidad! Levanta el morro con suavidad.',
    how: { keyboard: 'Mantén **↓** un poco', touch: 'Palanca derecha hacia ti', console: 'Palanca derecha hacia ti' },
    targets: RIGHT },
  { id: 'level', title: 'Nivela y baja el gas', text: 'Ya vuelas. Suelta la palanca y deja el gas a la mitad.',
    how: { keyboard: '**S** para bajar gas', touch: 'Palanca izquierda a la mitad', console: 'Palanca izquierda a la mitad' },
    targets: LEFT },
  { id: 'turn', title: 'Gira', text: 'Inclina un poco las alas, suelta y tira apenas del morro.',
    how: { keyboard: '**←** o **→**, luego **↓**', touch: 'Palanca derecha, de lado', console: 'Palanca derecha, de lado, y luego hacia ti' },
    targets: RIGHT },
  { id: 'towards', title: 'Cuando viene hacia ti',
    text: 'Ahora izquierda y derecha se ven al revés. Truco: mueve la palanca hacia el ala que está baja.',
    how: { keyboard: '**←** **→**', touch: 'Palanca derecha', console: 'Palanca derecha, de lado' },
    targets: { ...RIGHT, keyboard: [AIRCRAFT_TARGET], console: [AIRCRAFT_TARGET] } },
  { id: 'rescue', title: 'Si algo sale mal',
    text: 'Con este botón pausas y con este vuelves a la pista. Pruébalo: pausa y continúa.',
    how: {
      keyboard: '**Espacio** y **R**', touch: 'Botones **Pausa** y **Volver a la pista**',
      console: 'Botones **Pausa** y **Volver a la pista**',
    },
    targets: ['#pause', '#respawn'], assist: true },
  { id: 'bravo', title: '¡Ya sabes volar!',
    text: 'Aquí tienes más tutoriales: aterrizar, taller y actividades. Entra cuando quieras.',
    targets: ['#hud-more-toggle'], assist: true, closing: true },
];

const MENUS: readonly Balloon[] = [
  { id: 'options', title: 'Opciones', text: 'Aquí está todo. Toca este botón para abrir las opciones.', targets: ['#hud-more-toggle'], assist: true },
  { id: 'pause', title: 'Pausa', text: 'Detiene el vuelo cuando quieras. Tócala otra vez para seguir.', targets: ['#pause'], assist: true },
  { id: 'camera', title: 'Cámara', text: 'Mira el avión desde otro lugar: detrás, en la cabina o desde la pista.', targets: ['#camera'], drawer: true, assist: true },
  { id: 'garage', title: 'Taller', text: 'Cambia de avión, de pintura o de piezas.', targets: ['#open-garage'], drawer: true, assist: true },
  { id: 'practice', title: 'Práctica', text: 'Elige el lugar, la hora, el viento y las misiones. Aquí se repiten los tutoriales.', targets: ['#practice-toggle'], drawer: true, assist: true },
  { id: 'readings', title: 'Mostrar en vuelo', text: 'Marca lo que quieres ver en pantalla: velocidad, altura, mapa.', targets: ['#toolbar fieldset'], narrow: ['#toolbar legend'], drawer: true, assist: true },
  { id: 'volume', title: 'Volumen', text: 'Sube o baja el sonido.', targets: ['#volume-row'], drawer: true, assist: true },
  { id: 'menu', title: 'Menú', text: 'Vuelve al inicio cuando termines.', targets: ['#menu-open'], drawer: true, assist: true },
];

const GARAGE: readonly Balloon[] = [
  { id: 'arrows', title: 'Las flechas', text: 'Pasa de un avión a otro.', targets: ['#hangar-next', '#hangar-prev'] },
  { id: 'numbers', title: 'Los números', text: 'Dicen cómo vuela. Más pérdida significa que hay que aterrizarlo más rápido.', targets: ['.garage-stats'] },
  { id: 'parts', title: 'Versión y piezas', text: 'Cambia tamaño, ruedas, flaps, material o motor. Pruébalo: toca una.',
    targets: ['.garage-parts'], narrow: ['.garage-parts > :first-child'] },
  { id: 'colour', title: 'Color', text: 'Elige la pintura que más te guste.', targets: ['#garage-colour'] },
  { id: 'inspect', title: 'Inspeccionar', text: 'Acércate y míralo por todos lados.', targets: ['#garage-inspect'] },
  { id: 'fly', title: 'Volar', text: 'Cuando te guste, sal a la pista.', targets: ['#garage-fly'] },
];

const heading = (section: string) => [`#activities [data-activity-section="${section}"] h2`];
const ACTIVITIES: readonly Balloon[] = [
  { id: 'training', title: 'Entrenamiento', text: 'Para aprender sin puntos ni prisa. Empieza aquí.', targets: heading('training') },
  { id: 'controls', title: 'Aprende los controles', text: 'El mejor primer paso: ni siquiera despegas.', targets: ['#activities [data-activity="learn-controls"]'] },
  { id: 'arcade', title: 'Arcade', text: 'Juegos cortos: pasar bajo una barra, reventar globos y soltar saquitos.', targets: heading('arcade') },
  { id: 'competition', title: 'Competencia', text: 'Aquí sí hay puntos, tiempo y récords.', targets: heading('competition') },
  { id: 'aircraft', title: 'Qué avión sirve', text: 'Algunas actividades prestan el Ranger. Al salir recuperas el tuyo.', targets: ['#activities [data-activity="lessons"] small'] },
  { id: 'home', title: 'Inicio', text: 'Regresa cuando quieras.', targets: ['#activities-back'] },
];

export const TUTORIALS: Readonly<Record<TutorialId, readonly Balloon[]>> = {
  'first-flight': FIRST_FLIGHT, menus: MENUS, garage: GARAGE, activities: ACTIVITIES,
};

export const FIRST_TIME = 'Veo que es tu primera vez aquí. ¿Quieres un tutorial guiado?';
export const HARD_AIRCRAFT = 'Este avión es exigente para empezar. Te sugiero el Ranger, pero tú eliges.';
export const SHOW_ME = '¿Te muestro cómo funciona?';
export const NEVER_MIND = 'No pasa nada, a todos nos pasa';
export const ONCE_MORE = 'Repetimos solo este paso.';

/** Gentle enough for a first flight. Any other one is offered the Ranger, without insisting. */
export const EASY_AIRCRAFT: ReadonlySet<string> = new Set([RANGER_ID, RANGER_850_ID, RANGER_1800_ID, PA18_ID, PA18_V2_ID, J3_ID]);
