import type { FlightState } from '../core/simulation';

export interface Balloon {
  readonly id: number;
  /** North coordinate of the balloon centre, metres. */
  readonly x: number;
  /** East coordinate of the balloon centre, metres. */
  readonly east: number;
  /** Height of the balloon centre above the strip, metres. */
  readonly height: number;
  readonly radius: number;
}

/** Twelve balloons spread around the field. No balloon sits over the runway. */
export const BALLOON_COUNT = 12;
/** Radius of every balloon's contact sphere, metres. */
export const BALLOON_RADIUS_M = 1;
/** Fixed airframe reach added to the radius when no dimensions are supplied:
 * half the Ranger's 1.22 m wingspan, rounded to 0.6 m. The app passes the
 * active airframe's own half span instead. */
export const BALLOON_REACH_M = .6;
export const BALLOON_MIN_HEIGHT_M = 8;
export const BALLOON_MAX_HEIGHT_M = 30;
export const BALLOON_NORTH_RANGE = { min: -80, max: 160 } as const;
export const BALLOON_EAST_RANGE = { min: -90, max: 90 } as const;

/** Hand-picked deterministic layout: north, east, height. Every balloon is at
 * least 26 m to the side of the strip and above the 6 m clearance line. */
const LAYOUT: readonly (readonly [number, number, number])[] = [
  [-70, -30, 12], [-55, 35, 18], [-35, -62, 24], [-10, 52, 10],
  [15, -28, 16], [35, 72, 28], [55, -55, 14], [75, 26, 22],
  [95, -78, 30], [115, 58, 12], [135, -38, 20], [152, 82, 26],
];

export const BALLOONS: readonly Balloon[] = LAYOUT.map(([x, east, height], id) => ({
  id, x, east, height, radius: BALLOON_RADIUS_M,
}));

export interface BalloonPop {
  readonly id: number;
  /** Physics time of the first sample at or after contact. */
  readonly time: number;
}

export interface BalloonResult {
  readonly popped: number;
  /** Seconds from the run's start to the last pop, or to `now` while running. */
  readonly elapsed: number;
  readonly done: boolean;
}

export interface BalloonAim {
  readonly balloon: Balloon;
  /** Straight-line distance from the CG to the balloon centre, metres. */
  readonly distance: number;
  /** North, east and vertical offsets from the CG to the balloon centre, metres. */
  readonly north: number;
  readonly east: number;
  readonly height: number;
}

/** More popped balloons wins; a full set is ranked by the least time. A tie
 * below the full set keeps the earlier record. */
export function beatsBalloons(a: BalloonResult, b: BalloonResult): boolean {
  if (a.popped !== b.popped) return a.popped > b.popped;
  if (!a.done) return false;
  return a.elapsed < b.elapsed;
}

/** One balloon run. Contact is the swept segment between two physics samples
 * against each balloon's sphere of radius plus the airframe reach, so a fast
 * pass that tunnels between samples still pops it. Each balloon pops once. */
export class BalloonField {
  readonly pops: BalloonPop[] = [];
  private previous: FlightState;
  private readonly hit = new Set<number>();

  constructor(readonly start: FlightState,
    readonly reach = BALLOON_REACH_M,
    readonly balloons: readonly Balloon[] = BALLOONS) {
    this.previous = start;
  }

  get popped(): number { return this.pops.length; }
  get done(): boolean { return this.pops.length === this.balloons.length; }
  get startTime(): number { return this.start.time; }

  /** Returns the ids of the balloons popped by this sample, in layout order. */
  observe(state: FlightState): readonly number[] {
    const a = this.previous.position, b = state.position;
    this.previous = state;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const lengthSq = dx * dx + dy * dy + dz * dz;
    const popped: number[] = [];
    for (const balloon of this.balloons) {
      if (this.hit.has(balloon.id)) continue;
      // Balloon centre in NED: north, east, down (height is above the strip).
      const cx = balloon.x - a.x, cy = balloon.east - a.y, cz = -balloon.height - a.z;
      const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, (cx * dx + cy * dy + cz * dz) / lengthSq));
      const ex = cx - dx * t, ey = cy - dy * t, ez = cz - dz * t;
      const contact = balloon.radius + this.reach;
      if (ex * ex + ey * ey + ez * ez <= contact * contact) {
        this.hit.add(balloon.id);
        this.pops.push({ id: balloon.id, time: state.time });
        popped.push(balloon.id);
      }
    }
    return popped;
  }

  /** Restore every balloon popped after the restored sample's time. */
  rewind(state: FlightState): void {
    this.previous = state;
    while (this.pops.length && this.pops.at(-1)!.time > state.time) {
      this.hit.delete(this.pops.pop()!.id);
    }
  }

  result(now: number): BalloonResult {
    const last = this.pops.at(-1);
    const elapsed = Math.max(0, (this.done && last ? last.time : now) - this.start.time);
    return { popped: this.pops.length, elapsed, done: this.done };
  }

  /** Nearest remaining balloon to the CG, for the card's pointer. */
  nearest(state: FlightState): BalloonAim | undefined {
    let best: BalloonAim | undefined;
    for (const balloon of this.balloons) {
      if (this.hit.has(balloon.id)) continue;
      const north = balloon.x - state.position.x;
      const east = balloon.east - state.position.y;
      const height = balloon.height + state.position.z;
      const distance = Math.hypot(north, east, height);
      if (!best || distance < best.distance) best = { balloon, distance, north, east, height };
    }
    return best;
  }
}
