import type { ControlInputs } from '../core/forces';
import { FIXED_STEP_SECONDS, type FlightState } from '../core/simulation';
import { magnitude } from '../core/frames';
import { AppFlight } from './flight';
import { RingRun, type RingReview } from '../sim/rings';
import { ringStart } from './ring-practice';
import { slalomExample } from './slalom';
import { snapshot, type Checkpoint } from './history';
import approach from '../lessons/definitions/approach-and-landing.json' with { type: 'json' };
import cruise from '../lessons/definitions/straight-and-level.json' with { type: 'json' };

export type Example = 'landing' | 'loop' | 'roll' | 'slalom';

interface Cue {
  at: number;
  message: string;
}

export interface Demonstration {
  kind: Example;
  title: string;
  frames: readonly Checkpoint[];
  cues: readonly Cue[];
  rings?: RingReview;
}

const examples: Record<Example, { title: string; duration: number; cues: Cue[] }> = {
  slalom: {
    title: 'Ocho aros en eslalon', duration: 18.9,
    cues: [
      { at: 0, message: 'Entrada a 18 m y media potencia. Sigue el aro ámbar y mira también el siguiente.' },
      { at: 2, message: 'Vira un poco a la derecha. Para salir del viraje, aplica alerón al lado opuesto.' },
      { at: 4.6, message: 'Anticipa el giro a la izquierda antes de cruzar el tercer aro.' },
      { at: 7.6, message: 'El siguiente aro está a menor altura. Observa las correcciones de profundidad.' },
      { at: 10.2, message: 'Empieza a volver a la derecha. La potencia se mantiene al 50% durante todo el recorrido.' },
      { at: 13.5, message: 'Nivela las alas y prepara la última corrección hacia el eje de pista.' },
      { at: 16.9, message: 'Fin del recorrido. Puedes volver a un aro anterior y tomar el mando.' },
    ],
  },
  landing: {
    title: 'Aterrizaje de precisión', duration: 13.5,
    cues: [
      { at: 0, message: 'Motor cerrado. Mira cómo cambia la pendiente con pequeños movimientos de profundidad.' },
      { at: 1.8, message: 'El primer ajuste frena el descenso. La altura que ves se mide desde la rueda más baja.' },
      { at: 4.9, message: 'Sigue el eje de la pista y vigila la velocidad. Observa la palanca derecha.' },
      { at: 7.75, message: 'Redondeo. Tira suavemente para reducir el descenso antes de tocar las ruedas.' },
      { at: 8.94, message: 'Contacto. La profundidad vuelve al centro y el freno entra de forma progresiva.' },
    ],
  },
  loop: {
    title: 'Rizo desde crucero', duration: 8.8,
    cues: [
      { at: 0, message: 'Entrada en vuelo nivelado a media potencia. El Ranger empieza a 40 m.' },
      { at: 1, message: 'Potencia y profundidad a fondo a la vez. En teclado, T y flecha abajo.' },
      { at: 2.6, message: 'En la cima baja la velocidad. Mantén la profundidad mientras el avión pasa invertido.' },
      { at: 3.85, message: 'La velocidad aumenta al bajar. Observa cómo se cierra el trazado.' },
      { at: 5.12, message: 'Suelta la profundidad y reduce el motor. La salida lleva más velocidad que la entrada.' },
      { at: 6.9, message: 'Recupera potencia suavemente y nivela. Compara la altura con los 40 m de entrada.' },
    ],
  },
  roll: {
    title: 'Tonel a la derecha', duration: 8.8,
    cues: [
      { at: 0, message: 'Entra con las alas niveladas y reserva altura. Fíjate en el horizonte.' },
      { at: 1, message: 'Sube la potencia y levanta un poco el morro. Después aplica alerón derecho.' },
      { at: 2.47, message: 'Al pasar invertido, empuja la profundidad para sostener el morro. El alerón sigue a la derecha.' },
      { at: 4.27, message: 'Recupera con profundidad y suelta el alerón antes de que las alas queden horizontales.' },
      { at: 5, message: 'Alas niveladas. Usa la velocidad de salida para recobrar la altura de entrada.' },
      { at: 6.9, message: 'Vuelve a media potencia. Revisa la coordinación de los mandos a ¼×.' },
    ],
  },
};

// Stick schedules fitted to this simulated stock Ranger in still air. No position or attitude
// is prescribed after release. Changes to the aerodynamics must be tested against the results.
function command(kind: Exclude<Example, 'slalom'>, time: number, state: FlightState, sinceTouch: number): ControlInputs {
  const centred = { throttle: 0, elevator: 0, aileron: 0, rudder: 0, flap: 0 };
  if (kind === 'landing') {
    const { x } = state.position;
    const elevator = sinceTouch >= 0 ? Math.max(0, .26 - sinceTouch / .8)
      : x < -60 ? .06 : x < -40 ? .21 : x < -20 ? .03 : x < 0 ? .19 : x < 7.1 ? -.19 : .26;
    return { ...centred, elevator };
  }
  if (time < 1) return { ...centred, throttle: .5 };
  if (time >= (kind === 'loop' ? 5.12 : 5)) {
    // Trade excess speed for height and damp the climb through the sticks alone.
    const below = cruise.start.heightM + state.position.z;
    const slow = cruise.start.airspeedMs - magnitude(state.velocity);
    return { ...centred, throttle: Math.max(0, Math.min(1, .5 + .03 * below + .21 * slow)),
      elevator: Math.max(-1, Math.min(1, .12 * below + .15 * state.velocity.z)) };
  }
  if (kind === 'loop') return { ...centred, throttle: 1, elevator: 1 };
  const t = time - 1;
  return { ...centred, throttle: .91,
    elevator: t < .47 ? .4 : t < 1.47 ? 0 : t < 3.27 ? -1 : t < 3.49 ? .99 : 0,
    aileron: t >= .47 && t < 3.81 ? 1 : 0,
    rudder: t < .47 ? 0 : t < 2.14 ? -.13 : t < 3.81 ? -.02 : 0 };
}

/** Record a fresh flight through the same 250 Hz, damage-aware integrator as free practice. */
export function flyExample(kind: Example): Demonstration {
  const { title, duration, cues } = examples[kind];
  const f = new AppFlight();
  f.startAt(kind === 'slalom' ? ringStart(false) : kind === 'landing' ? approach.start : cruise.start);
  const rings = kind === 'slalom' ? new RingRun('slalom', f.state) : undefined;
  const frames = [snapshot(f, false)];
  let touch: number | undefined;
  for (let i = 0; i < Math.round(duration / FIXED_STEP_SECONDS); i++) {
    const t = i * FIXED_STEP_SECONDS;
    const sinceTouch = touch === undefined ? -1 : t - touch;
    f.controls = kind === 'slalom' ? slalomExample(f) : command(kind, t, f.state, sinceTouch);
    f.brakes = Math.max(0, Math.min(1, (sinceTouch - .32) / .24));
    f.stepOnce();
    const contact = touch === undefined && kind === 'landing' && !f.readings().airborne;
    if (contact) touch = f.state.time;
    const pass = rings?.observe(f.state);
    if ((i + 1) % 10 === 0 || pass || contact || f.crashed) frames.push(snapshot(f, f.brakes > 0));
    if (f.crashed) break;
  }
  if (frames.at(-1)!.state !== f.state) frames.push(snapshot(f, f.brakes > 0));
  return { kind, title, frames, cues, ...(rings ? { rings: { course: rings.course, passes: rings.passes } } : {}) };
}
