import type { FlightState } from '../core/simulation';

export type Circuit = 'level' | 'slalom' | 'sprint';
export interface Ring {
  readonly x: number;
  readonly east: number;
  readonly height: number;
  readonly radius: number;
}

function line(radius: number, offsets: readonly [number, number][]): Ring[] {
  return offsets.map(([east, height], i) => ({ x: -64 + 28 * i, east, height, radius }));
}

/** Two one-way courses parallel to the runway. Openings are scored by CG,
 * keeping the same challenge for both spans. No collisions or invisible rails. */
export const courses: Record<Circuit, { name: string; rings: readonly Ring[] }> = {
  level: {
    name: 'Pasada de precisión',
    rings: line(3.5, [[0,18], [0,19.5], [0,21.8], [0,22.4], [0,20], [0,17], [0,15.6], [0,18]]),
  },
  slalom: {
    name: 'Eslalon',
    rings: line(3.1, [[0,18], [3,18.8], [5.3,19.5], [1,18.1], [-4.5,16.4], [-3.4,16.6], [2.3,19.4], [0,19]]),
  },
  sprint: {
    name: 'Contrarreloj',
    rings: line(3.2, [[0,18], [2.5,19], [4.2,20], [-1,19.4], [-3.5,17.8],
      [0,17], [3,18.2], [2,20], [-2,19], [0,18]]),
  },
};

export interface RingPass {
  readonly eastError: number;
  readonly heightError: number;
  readonly distance: number;
  readonly points: number;
  readonly time: number;
  readonly index: number;
}

export type RingReview = { course: Circuit; passes: readonly RingPass[] };

export function rankPasses(passes: readonly RingPass[]) {
  const hits = passes.reduce((sum, p) => sum + Number(p.points > 0), 0);
  const points = passes.reduce((sum, p) => sum + p.points, 0);
  return { hits, points, time: passes.at(-1)?.time ?? 0 };
}

export function beats(passes: readonly RingPass[], previous: readonly RingPass[]): boolean {
  const a = rankPasses(passes), b = rankPasses(previous);
  if (a.hits !== b.hits) return a.hits > b.hits;
  if (a.points !== b.points) return a.points > b.points;
  return a.time < b.time;
}

export class RingRun {
  readonly passes: RingPass[] = [];
  readonly rings: readonly Ring[];
  private previous: FlightState;

  constructor(readonly course: Circuit, start: FlightState) {
    this.rings = courses[course].rings;
    this.previous = start;
  }

  get next(): Ring | undefined { return this.rings[this.passes.length]; }
  get done(): boolean { return !this.next; }

  /** Lateral and height errors are interpolated at the plane of each ring.
   * Keep the first real physics sample at or after crossing for replay and rewind. */
  observe(state: FlightState): boolean {
    const a = this.previous.position, b = state.position;
    const before = this.passes.length;
    this.previous = state;
    while (this.next && a.x < this.next.x && b.x >= this.next.x) {
      const ring = this.next;
      const t = (ring.x - a.x) / (b.x - a.x);
      const eastError = a.y + (b.y - a.y) * t - ring.east;
      const heightError = -(a.z + (b.z - a.z) * t) - ring.height;
      const distance = Math.hypot(eastError, heightError);
      const points = distance <= ring.radius + 1e-9 ? Math.round(100 - 50 * distance / ring.radius) : 0;
      this.passes.push({ eastError, heightError, distance, points, time: state.time, index: this.passes.length });
    }
    return before !== this.passes.length;
  }

  rewind(state: FlightState): void {
    this.previous = state;
    while (this.passes.length && this.passes.at(-1)!.time > state.time) this.passes.pop();
  }
}
