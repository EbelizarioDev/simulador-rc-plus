import type { Aircraft } from '../core/aircraft';
import { Vector3 } from 'three';
import { readGamepads, type GamepadRegistration, type GamepadSource } from '../io/gamepad';
import type { Viewer } from '../render/viewer';
import { Pilot } from './input';
import { IntroLesson, controlSteps, type ControlStep } from './intro-lesson';
import { cycleDialogFocus } from './dialog-focus';

const byId = (id: string) => document.getElementById('intro-'+id)!;
const button = (id: string) => byId(id) as HTMLButtonElement;
const write = (element: Element, text: string) => {
  if (element.textContent !== text) element.textContent = text;
};

/** The intro and the hangar share the model. Leaving either restores the
 * aircraft to the flying scene without advancing the clock. */
export class IntroPanel {
  private readonly root = document.getElementById('intro')!;
  private readonly lesson = new IntroLesson();
  private readonly window = byId('window');
  private readonly markers = this.window.querySelectorAll<HTMLElement>('i');
  private readonly point = new Vector3();
  private lastDisplay = NaN;
  private lastPose = NaN;
  private lastArea: DOMRect | undefined;
  private lastWidth = 0;
  private lastHeight = 0;
  private readonly marks = this.root.querySelectorAll<HTMLElement>('.intro-steps i');
  private readonly inputs = [button('first'), button('second')];
  private readonly sticks = [byId('left'),byId('right')];
  private readonly value = byId('value');
  private readonly bar = byId('bar');
  private readonly goal = byId('goal');
  private readonly next = button('next');
  private readonly controller = button('device');
  private physical: Pilot | undefined;
  private usePhysical = false;
  private pointer: number | undefined;
  private inputKey: string | undefined;
  private progress = -1;

  constructor(private viewer: Viewer, private gamepads: GamepadSource | undefined, private leave: () => void) {
    button('close').addEventListener('click', () => this.close());
    this.next.addEventListener('click', () => this.advance());
    button('back').addEventListener('click', () => {
      this.release();
      this.lesson.back();
      this.step();
    });
    this.controller.addEventListener('click', () => {
      this.device(!this.usePhysical);
      this.lesson.restart();
      this.step();
    });
    this.sticks.forEach((stick,i) => this.bindStick(stick,i === 0 ? 'left' : 'right'));
    this.inputs.forEach((input,index) => {
      input.addEventListener('pointerdown', event => {
        const code = this.lesson.current?.commands[index];
        if (!code || !this.begin(input,event)) return;
        this.inputKey = code;
        this.lesson.press(code);
      });
      this.bindRelease(input);
      // Switch devices and keyboard activation can send a click without
      // pointerdown. A normal pointer click was handled during the hold.
      input.addEventListener('click', event => {
        const code = this.lesson.current?.commands[index];
        if (!code || event.detail || this.usePhysical) return;
        this.lesson.press(code);
        this.lesson.release(code);
      });
    });
  }

  get active(): boolean { return !this.root.hidden; }

  open(aircraft: Aircraft, registration: GamepadRegistration | undefined, fromStart: boolean): void {
    this.lesson.restart();
    this.physical = registration ? new Pilot(aircraft,[registration]) : undefined;
    this.controller.hidden = !registration;
    this.device(false);
    this.viewer.inspect(aircraft);
    this.root.hidden = false;
    this.root.dataset.origin = fromStart ? 'start' : 'flight';
    this.step();
  }

  private close(): void {
    this.release();
    this.root.hidden = true;
    this.physical = undefined;
    this.viewer.leaveStudio();
    this.leave();
  }

  private device(enabled: boolean): void {
    this.release();
    this.usePhysical = enabled;
    this.controller.setAttribute('aria-pressed', String(enabled));
    this.controller.textContent = enabled ? 'Usar teclas o pantalla' : 'Usar radio o mando calibrado';
    for (const input of this.inputs) input.disabled = enabled;
    this.root.classList.toggle('physical',enabled);
  }

  private begin(element: HTMLElement, event: PointerEvent): boolean {
    if (this.pointer !== undefined || this.usePhysical || event.button !== 0) return false;
    this.pointer = event.pointerId;
    element.setPointerCapture(event.pointerId);
    return true;
  }

  private bindRelease(element: HTMLElement): void {
    for (const name of ['pointerup','pointercancel','lostpointercapture'] as const) {
      element.addEventListener(name, event => {
        if (event.pointerId !== this.pointer) return;
        this.lesson.release(this.inputKey);
        this.pointer = this.inputKey = undefined;
      });
    }
  }

  private bindStick(element: HTMLElement, side: ControlStep['side']): void {
    const move = (event: PointerEvent) => {
      if (this.pointer !== event.pointerId) return;
      const rect = element.getBoundingClientRect();
      const scale = 2 / Math.max(1,rect.width);
      this.lesson.drag(side,(event.clientX-rect.left)*scale-1,(event.clientY-rect.top)*scale-1);
    };
    element.addEventListener('pointerdown', event => {
      if (side === this.lesson.current?.side && this.begin(element,event)) move(event);
    });
    element.addEventListener('pointermove',move);
    this.bindRelease(element);
  }

  release(code?: string): void {
    if (!code) this.pointer = this.inputKey = undefined;
    this.lesson.release(code);
  }

  key(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.repeat && (event.code === 'Enter' || event.code === 'Space')) {
      event.preventDefault();
    } else if (event.code === 'Escape') {
      event.preventDefault();
      this.close();
    } else if (event.code === 'Enter' && !(event.target instanceof Element && event.target.closest('button'))) {
      event.preventDefault();
      this.advance();
    } else if (event.code === 'Tab') {
      cycleDialogFocus(this.root,event);
    } else if (!this.usePhysical && !event.repeat && this.lesson.press(event.code)) {
      event.preventDefault();
    } else if (event.code.startsWith('Arrow')) event.preventDefault();
  }

  private advance(): void {
    if (!this.lesson.current) return this.close();
    if (!this.lesson.ready) return;
    this.release();
    this.lesson.next();
    this.step();
  }

  private step(): void {
    const { current, number } = this.lesson;
    const done = !current;
    this.root.classList.toggle('finished',done);
    byId('task').hidden = done;
    byId('checklist').hidden = !done;
    byId('radio').hidden = done;
    button('back').disabled = number === 1;
    this.marks.forEach((node,i) => {
      node.classList.toggle('reached',i < number);
      node.classList.toggle('now',i === number-1);
    });
    byId('count').textContent = current
      ? `${number} de ${controlSteps.length} · Palanca ${current.side === 'left' ? 'izquierda' : 'derecha'}`
      : '4 de 4 · Ejercicios completos';
    byId('title').textContent = current?.title ?? 'Antes de despegar';
    byId('text').textContent = current?.explanation ??
      'Al salir, los mandos de práctica se desconectan. Para tu primer vuelo, elige el Ranger y deja el viento apagado.';
    this.next.textContent = done ? (this.root.dataset.origin === 'start' ? 'Elegir dispositivo' : 'Volver al vuelo')
      : number === controlSteps.length ? 'Antes de despegar' : 'Siguiente';
    if (current) {
      this.inputs.forEach((input,i) => {
        input.querySelector('kbd')!.textContent = current.keys[i]!;
        input.querySelector('span')!.textContent = current.labels[i]!;
      });
      byId('channel').textContent = current.title;
      this.root.dataset.axis = current.axis;
      this.sticks.forEach((stick,i) => stick.classList.toggle('lit', (i === 0) === (current.side === 'left')));
    }
    this.progress = -1;
    this.lastDisplay = done ? 0 : NaN;
    this.lastPose = NaN;
    this.lastArea = undefined;
    this.feedback();
    byId('card').scrollTop = 0;
    byId('title').focus({ preventScroll:true });
  }

  private feedback(): void {
    const { current, completed, ready, position } = this.lesson;
    if (this.progress !== completed) {
      this.next.disabled = !!current && !ready;
      this.progress = completed;
      if (!current) return;
      this.goal.textContent = ready ? '✓ '+current.success : current.goals[completed]!;
      this.goal.classList.toggle('success',ready);
      this.inputs.forEach((input,i) => {
        input.classList.toggle('goal', completed === i);
        input.classList.toggle('checked',completed > i);
      });
    }
    if (!current || position === this.lastDisplay) return;
    this.lastDisplay = position;
    const gas = current.axis === 'throttle';
    const reading = Math.round(position * 100);
    write(this.value, (gas || reading <= 0 ? '' : '+') + reading + ' %');
    this.bar.style.width = Math.abs(reading) * (gas ? 1 : .5) + '%';
    this.bar.style.left = gas ? '0' : Math.min(50,50 + reading*.5) + '%';
    this.sticks.forEach((stick,i) => {
      const knob = stick.querySelector('i')!;
      const vertical = i === 0 ? gas ? 1-2*position : 1 : current.axis === 'elevator' ? position : 0;
      const horizontal = current.axis === (i === 0 ? 'rudder' : 'aileron') ? position : 0;
      const radius = 39/Math.max(1,Math.hypot(horizontal,vertical));
      knob.style.top = (50+vertical*radius)+'%';
      knob.style.left = (50+horizontal*radius)+'%';
    });
  }

  /** Project the centre of the actual hinge mesh, including the rotation of
   * its parent. Both wings get a cue when learning roll. */
  private locate(width: number, height: number): void {
    const axis = this.lesson.current?.axis;
    const { surfaces, propeller } = this.viewer.airframe;
    this.markers.forEach((marker,i) => {
      marker.hidden = !axis || (axis !== 'aileron' && i !== 0);
      if (!axis || marker.hidden) return;
      if (axis === 'throttle') propeller.getWorldPosition(this.point);
      else {
        const part = axis === 'aileron' ? (i ? surfaces.aileronRight : surfaces.aileronLeft) : surfaces[axis];
        if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
        part.localToWorld(part.geometry.boundingBox!.getCenter(this.point));
      }
      this.point.project(this.viewer.studio!.camera);
      marker.style.left = (this.point.x+1)*width/2+'px';
      marker.style.top = (1-this.point.y)*height/2+'px';
    });
  }

  draw(seconds: number): void {
    if (this.physical && this.usePhysical) {
      this.physical.pollGamepads(readGamepads(this.gamepads));
      if (this.physical.gamepadActive) {
        this.physical.tick(seconds);
        this.lesson.sample(this.physical.controls());
      } else {
        this.device(false);
        this.lesson.restart();
        this.step();
        this.goal.textContent = 'Dispositivo sin señal. Prueba con las teclas o la pantalla.';
      }
    }
    this.lesson.tick(seconds);
    const changed = this.lastDisplay !== this.lesson.position;
    this.feedback();
    const studio = this.viewer.studio!;
    const area = this.window.getBoundingClientRect();
    const old = this.lastArea;
    const { clientWidth:w, clientHeight:h } = this.viewer.renderer.domElement;
    // A stationary model can stay on screen without redrawing all the
    // geometry at idle. Repaint for a control input, an animation or a resize.
    if (old && !changed && this.lesson.controls.throttle === 0 &&
        Math.abs(this.lesson.pose-this.lastPose)<.0001 &&
        w === this.lastWidth && h === this.lastHeight && area.width === old.width &&
        area.height === old.height && area.left === old.left && area.top === old.top) return;
    this.lastArea = area;
    this.lastWidth = w;
    this.lastHeight = h;
    this.lastPose = this.lesson.pose;
    studio.demonstrate(this.viewer.airframe,this.lesson.current?.axis,this.lesson.controls,
      this.lesson.pose,seconds,area);
    studio.draw(this.viewer.renderer);
    this.locate(w,h);
  }
}
