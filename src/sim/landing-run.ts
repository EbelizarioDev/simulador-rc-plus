import type { FlightState } from '../core/simulation';

// Practice targets in world metres. Each opening is 6 m wide by 3 m high.
export const gates = [-60, -40, -20, 0].map(x => ({ x, height: (20 - x) * .12 }));
export const halfWidth = 3;
export const halfHeight = 1.5;
export const targetX = 20;
export interface Touchdown {
  x: number;
  offset: number;
  sink: number;
  hits: number;
}

export interface GateCrossing {
  readonly time: number;
  readonly height: number;
  readonly offset: number;
  readonly speedKmh: number;
  readonly hit: boolean;
}

/** A practice score only. It has no effect on damage or the five graded lessons.
 * Five points per gate, up to 50 for proximity and 30 for arresting the descent. */
export function landingScore(t: Touchdown) {
  const distance = Math.hypot(t.x - targetX, t.offset);
  const precision = Math.max(0, Math.round(50 - 5 * distance));
  const softness = Math.max(0, Math.round(30 - 20 * Math.max(0, t.sink - .35)));
  const alignment = 5 * t.hits;
  return { distance, precision, softness, alignment, total: precision + softness + alignment };
}

/** Measure the CG at each plane crossing, once, even if the pilot goes around. */
export class LandingRun {
  readonly crossings: GateCrossing[] = [];
  get next(): number { return this.crossings.length; }
  get hits(): number { return this.crossings.filter(g => g.hit).length; }
  touchdown?: Touchdown;
  contactTime?: number;
  private previous: FlightState;

  constructor(start: FlightState) { this.previous = start; }

  /** Keep crossings on the retained branch, including a gate at the chosen checkpoint. */
  rewind(state: FlightState): void {
    this.previous = state;
    while (this.crossings.length && this.crossings.at(-1)!.time > state.time) this.crossings.pop();
    if (this.contactTime !== undefined && this.contactTime > state.time) {
      delete this.touchdown;
      delete this.contactTime;
    }
  }

  observe(state: FlightState, grounded: boolean): void {
    if (this.touchdown) return;
    const a = this.previous.position;
    const b = state.position;
    while (this.next < gates.length && b.x >= gates[this.next]!.x) {
      const gate = gates[this.next]!;
      const t = a.x >= gate.x ? 0 : (gate.x - a.x) / (b.x - a.x);
      const east = a.y + t * (b.y - a.y);
      const height = -a.z - t * (b.z - a.z);
      const v = this.previous.velocity;
      this.crossings.push({
        time: state.time, height, offset: east,
        speedKmh: 3.6 * Math.hypot(v.x + t * (state.velocity.x - v.x), v.y + t * (state.velocity.y - v.y)),
        hit: a.x < gate.x && Math.abs(east) <= halfWidth && Math.abs(height - gate.height) <= halfHeight,
      });
    }
    if (grounded) {
      this.touchdown = { x: b.x, offset: b.y, sink: Math.max(0, this.previous.velocity.z), hits: this.hits };
      this.contactTime = state.time;
    }
    this.previous = state;
  }
}
