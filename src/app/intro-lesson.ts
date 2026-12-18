import { NEUTRAL_CONTROLS, type ControlInputs } from '../core/forces';
import { KEY_ACTIONS, Pilot } from './input';
import { stickAxis } from './touch';

export type Channel = 'throttle' | 'elevator' | 'aileron' | 'rudder';

export interface ControlStep {
  axis: Channel;
  side: 'left' | 'right';
  title: string;
  explanation: string;
  commands: readonly [string,string];
  keys: readonly [string,string];
  labels: readonly [string,string];
  goals: readonly [string,string];
  success: string;
}

export const controlSteps: readonly ControlStep[] = [
  {
    axis: 'throttle', side: 'left', title: 'Potencia',
    explanation: 'El motor impulsa el avión. Al soltar la palanca, la potencia se queda donde la dejaste.',
    commands: ['KeyW','KeyS'], keys: ['W','S'], labels: ['Acelerar','Reducir'],
    goals: ['Sube la potencia al 20 % o más.', 'Ahora bájala hasta el 0 %.'],
    success: 'Motor en cero. En el teclado, T da toda la potencia y 0 la corta.',
  },
  {
    axis: 'elevator', side: 'right', title: 'Elevador',
    explanation: 'Mira la cola. Al tirar de la palanca hacia ti, el elevador sube y el morro se levanta.',
    commands: ['ArrowDown','ArrowUp'], keys: ['↓','↑'], labels: ['Subir morro','Bajar morro'],
    goals: ['Tira de la palanca hacia abajo.', 'Empuja hacia arriba para bajar el morro.'],
    success: 'Probaste ambos sentidos. En vuelo, usa toques suaves para controlar el cabeceo.',
  },
  {
    axis: 'aileron', side: 'right', title: 'Alerones',
    explanation: 'Desde atrás, mira cómo baja un ala y sube la otra. La inclinación te ayuda a virar.',
    commands: ['ArrowLeft','ArrowRight'], keys: ['←','→'], labels: ['Ala izquierda','Ala derecha'],
    goals: ['Inclina el avión a la izquierda.', 'Ahora inclínalo a la derecha.'],
    success: 'Soltar centra el mando. Para nivelar las alas en vuelo, corrige hacia el lado contrario.',
  },
  {
    axis: 'rudder', side: 'left', title: 'Timón',
    explanation: 'El timón gira el morro a los lados. En la pista sirve para mantenerte en la línea central.',
    commands: ['KeyA','KeyD'], keys: ['A','D'], labels: ['Izquierda','Derecha'],
    goals: ['Apunta el morro a la izquierda.', 'Apunta el morro a la derecha.'],
    success: 'Ya conoces los cuatro mandos. En el aire, combina el timón con los alerones.',
  },
];

/** A second, isolated set of inputs. Only the current exercise's channel can
 * move. Neither the flying Pilot nor the simulation is stepped by this lesson. */
export class IntroLesson {
  private readonly keys = new Pilot();
  private index = 0;
  private phase = 0;
  private held = new Set<string>();
  private stick: number | undefined;
  private device: number | undefined;
  private value = 0;
  private target = 0;
  private holdTime = 0;
  private angle = 0;

  get current(): ControlStep | undefined { return controlSteps[this.index]; }
  get number(): number { return this.index+1; }
  get completed(): number { return this.phase; }
  get ready(): boolean { return this.phase === 2; }
  get position(): number { return this.value; }
  get pose(): number { return this.angle; }
  get controls(): ControlInputs {
    return this.current ? { ...NEUTRAL_CONTROLS, [this.current.axis]: this.value } : NEUTRAL_CONTROLS;
  }

  next(): void {
    if (this.current && this.ready) this.start(this.index+1);
  }

  back(): void { this.start(Math.max(0,this.index-1)); }
  restart(): void { this.start(0); }

  private start(index: number): void {
    this.release();
    this.keys.centre();
    this.index = index;
    this.phase = this.angle = this.value = this.target = this.holdTime = 0;
  }

  /** Letters and arrow signs come from the same mapping used in flight. */
  press(code: string): boolean {
    const step = this.current;
    if (!step) return false;
    const cut = code === 'Digit0' || code === 'Numpad0';
    if (!step.commands.includes(code) && !(step.axis === 'throttle' && (code === 'KeyT' || cut))) {
      return false;
    }
    if (this.held.has(code)) return true;
    this.held.add(code);
    this.device = this.stick = undefined;
    if (cut) this.keys.setThrottle(0);
    else this.keys.press(code);
    this.observe();
    return true;
  }

  release(code?: string): void {
    for (const key of this.held) {
      if (!code || code === key) {
        this.keys.release(key);
        this.held.delete(key);
      }
    }
    if (!code) this.stick = this.device = undefined;
    this.observe();
  }

  drag(side: ControlStep['side'], x: number, y: number): void {
    const step = this.current;
    if (!step || side !== step.side) return;
    this.device = undefined;
    if (step.axis === 'throttle') this.keys.setThrottle(y > .94 ? 0 : (1-y)/2);
    else this.stick = stickAxis(step.axis === 'elevator' ? y : x);
    this.observe();
  }

  /** A calibrated controller may be used instead of the on-screen radio. */
  sample(controls: ControlInputs | undefined): void {
    this.device = controls && this.current ? controls[this.current.axis] : undefined;
    this.observe();
  }

  tick(seconds: number): void {
    const dt = Math.max(0,Math.min(.1,seconds));
    this.keys.tick(dt);
    this.observe();
    this.holdTime -= dt;
    if (this.holdTime <= 0) this.target = this.value;
    this.angle += (this.target-this.angle)*(1-Math.exp(-11*dt));
  }

  private observe(): void {
    const step = this.current;
    if (!step) return;
    const raw = this.device ?? this.stick ?? this.keys.controls()[step.axis];
    this.value = step.axis === 'throttle' && raw < .015 ? 0 : raw;
    if (step.axis === 'throttle') {
      if (this.phase === 0 && this.value >= .2) this.phase = 1;
      if (this.phase === 1 && this.value === 0) this.phase = 2;
      // Opening the throttle again also requires closing it before advancing.
      if (this.phase === 2 && this.value > 0) this.phase = 1;
      return;
    }
    // Keep a short tap visible long enough to see it on the model.
    if (Math.abs(this.value) >= .1) {
      this.holdTime = .32;
      this.target = this.value;
    }
    const action = KEY_ACTIONS[step.commands[0]];
    const sign = action?.kind === 'stick' ? action.position : 1;
    if (this.phase === 0 && this.value*sign >= .32) this.phase = 1;
    if (this.phase === 1 && this.value*sign <= -.32) this.phase = 2;
  }
}
