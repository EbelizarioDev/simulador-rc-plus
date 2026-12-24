import type { ControlInputs } from '../core/forces';
import type { Pilot } from './input';

export function stickAxis(value: number): number {
  // Gentle response near centre, full travel at the edge.
  const x = Math.min(1, Math.max(-1, value));
  return 0.4 * x + 0.6 * x ** 3;
}

/**
 * A button the pilot may need with a thumb still down on a stick. A browser makes no click out of a second
 * finger, so a touch answers when it lifts from the button, and the click that may follow is ignored.
 */
export function onPress(target: HTMLElement, action: () => void): void {
  let touched = -Infinity;
  target.addEventListener('pointerup', event => {
    if (event.pointerType !== 'touch') return;
    const { left, right, top, bottom } = target.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) return;
    touched = event.timeStamp;
    action();
  });
  target.addEventListener('click', event => {
    target.blur();
    if (event.timeStamp - touched > 700) action();
  });
}

interface Position { x: number; y: number }

class Stick {
  private pointer: number | undefined;
  position: Position | undefined;
  private readonly knob: HTMLElement;

  constructor(root: HTMLElement, moved: (position: Position) => void) {
    this.knob = root.querySelector('i')!;
    const move = (event: PointerEvent): void => {
      if (this.pointer !== event.pointerId) return;
      const rect = root.getBoundingClientRect();
      const axis = (offset: number) => Math.min(1, Math.max(-1, 2 * offset / rect.width - 1));
      this.position = { x: axis(event.clientX - rect.left), y: axis(event.clientY - rect.top) };
      moved(this.position);
    };
    root.addEventListener('pointerdown', event => {
      if (this.pointer !== undefined || event.button !== 0) return;
      this.pointer = event.pointerId;
      root.setPointerCapture(event.pointerId);
      move(event);
    });
    root.addEventListener('pointermove', move);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      root.addEventListener(name, event => {
        if (this.pointer === event.pointerId) this.release();
      });
    }
  }

  release(): void {
    this.pointer = undefined;
    this.position = undefined;
  }

  draw(restY = 0): void {
    const { x, y } = this.position ?? { x: 0, y: restY };
    const scale = 1 / Math.max(1, Math.hypot(x, y));
    this.knob.style.left = (50 + x * 44 * scale) + '%';
    this.knob.style.top = (50 + y * 44 * scale) + '%';
  }
}

/** Mode 2. The throttle stays where it was released. A connected physical
 * controller takes precedence, including its disconnect handling. */
export class TouchSticks {
  private left: Stick;
  private right: Stick;
  /** Share of the sticks' travel that reaches the surfaces. The lever keeps all of its own. */
  gain = 1;
  constructor(private root: HTMLElement, pilot: () => Pilot) {
    this.left = new Stick(root.querySelector('#left-stick')!, ({ y }) => {
      if (!pilot().gamepadActive) pilot().setThrottle((1 - y) / 2);
    });
    this.right = new Stick(root.querySelector('#right-stick')!, () => {});
  }

  release(): void { this.left.release(); this.right.release(); }

  apply(controls: ControlInputs): ControlInputs {
    const left = this.left.position;
    const right = this.right.position;
    if (!left && !right) return controls;
    return {
      ...controls,
      rudder: left ? this.gain * stickAxis(left.x) : controls.rudder,
      aileron: right ? this.gain * stickAxis(right.x) : controls.aileron,
      elevator: right ? this.gain * stickAxis(right.y) : controls.elevator,
    };
  }

  draw(throttle: number, visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) return this.release();
    this.left.draw(1 - 2 * throttle);
    this.right.draw();
  }
}
