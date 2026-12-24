import type { ControlInputs } from '../../core/forces';

type Sticks = Pick<ControlInputs, 'elevator' | 'aileron' | 'rudder' | 'throttle'>;
const AXES = ['elevator', 'aileron', 'rudder'] as const;
const STICK = .15;
const LEVER = .04;

/** Tells the pilot's first move from a control he was already holding, whatever he flies with. */
export class Hands {
  private readonly held: Record<typeof AXES[number], number>;
  private throttle: number;

  constructor(controls: Sticks) {
    this.held = { elevator: controls.elevator, aileron: controls.aileron, rudder: controls.rudder };
    this.throttle = controls.throttle;
  }

  /** The lever was put here by the help, not by the pilot. */
  lever(position: number): void { this.throttle = position; }

  moved(controls: Sticks): boolean {
    let moved = Math.abs(controls.throttle - this.throttle) > LEVER;
    for (const axis of AXES) {
      const now = controls[axis];
      // Letting go is not taking over: from there on the centre is where the stick rests.
      if (Math.abs(now) < Math.abs(this.held[axis]) && now * this.held[axis] >= 0) this.held[axis] = now;
      if (Math.abs(now) > STICK && Math.abs(now - this.held[axis]) > STICK) moved = true;
    }
    return moved;
  }
}
