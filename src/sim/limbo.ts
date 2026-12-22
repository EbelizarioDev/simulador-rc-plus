import type { FlightState } from '../core/simulation';

/** North coordinate of the gate plane over the runway, metres. */
export const LIMBO_GATE_X = 40;
/** Half-width between the two posts, metres: a 14 m opening outside the 12 m runway. */
export const LIMBO_HALF_WIDTH = 7;
/** Height of the bar on the first level, metres above the strip. */
export const LIMBO_START_HEIGHT_M = 6;
/** Each cleared level lowers the bar by this many metres. */
export const LIMBO_LEVEL_DROP_M = .75;
/** The bar never goes below this height, metres. */
export const LIMBO_FLOOR_HEIGHT_M = 1.5;

/** Bar height for a level index: 6, 5.25, ... down to a floor of 1.5 m. */
export function limboBarHeight(level: number): number {
  return Math.max(LIMBO_FLOOR_HEIGHT_M, LIMBO_START_HEIGHT_M - LIMBO_LEVEL_DROP_M * Math.max(0, level));
}

export type LimboFail = 'above' | 'outside';

export interface LimboCrossing {
  /** 1-based level of this crossing. */
  readonly level: number;
  /** Bar height at the moment of crossing. */
  readonly barHeight: number;
  /** Interpolated CG east coordinate at the gate plane. */
  readonly east: number;
  /** Interpolated CG height at the gate plane. */
  readonly height: number;
  /** Highest point of the airframe: CG height plus the supplied half-height. */
  readonly highest: number;
  /** Bar height minus the highest point: positive clears under the bar. */
  readonly clearance: number;
  readonly time: number;
  readonly passed: boolean;
  readonly reason: LimboFail | undefined;
}

export interface LimboRecord {
  /** Levels cleared in the run. */
  readonly cleared: number;
  /** Clearance recorded on the last cleared level. */
  readonly lastClearance: number | undefined;
}

/** More levels wins; equal levels are ranked by the smallest last clearance. */
export function beatsLimbo(a: LimboRecord, b: LimboRecord): boolean {
  if (a.cleared !== b.cleared) return a.cleared > b.cleared;
  if (a.cleared === 0) return false;
  return (a.lastClearance ?? Infinity) < (b.lastClearance ?? Infinity);
}

/** One limbo run: gate crossings northbound, scored by the CG and a supplied
 * airframe half-height. Touching the bar is left to the physical obstacle index. */
export class LimboRun {
  readonly crossings: LimboCrossing[] = [];
  private previous: FlightState;
  private attemptStart = 0;

  constructor(start: FlightState, readonly halfHeight = 0) {
    this.previous = start;
  }

  get level(): number { return this.crossings.reduce((sum, crossing) => sum + Number(crossing.passed), 0); }
  get cleared(): number { return this.level; }
  get barHeight(): number { return limboBarHeight(this.level); }
  get last(): LimboCrossing | undefined { return this.crossings.at(-1); }
  get lastClearance(): number | undefined {
    for (let i = this.crossings.length - 1; i >= 0; i--) {
      const crossing = this.crossings[i]!;
      if (crossing.passed) return crossing.clearance;
    }
    return undefined;
  }
  get done(): boolean { return this.last !== undefined && !this.last.passed; }
  get score(): LimboRecord { return { cleared: this.cleared, lastClearance: this.lastClearance }; }

  /** Measure the crossing at the gate plane, interpolating the CG between samples. */
  observe(state: FlightState): LimboCrossing | undefined {
    const a = this.previous.position, b = state.position;
    this.previous = state;
    if (this.done) return undefined;
    if (!(a.x < LIMBO_GATE_X && b.x >= LIMBO_GATE_X)) return undefined;
    const t = (LIMBO_GATE_X - a.x) / (b.x - a.x);
    const east = a.y + (b.y - a.y) * t;
    const height = -(a.z + (b.z - a.z) * t);
    const barHeight = this.barHeight;
    const highest = height + this.halfHeight;
    const clearance = barHeight - highest;
    const inside = Math.abs(east) < LIMBO_HALF_WIDTH;
    const passed = inside && clearance > 0;
    const reason: LimboFail | undefined = passed ? undefined : inside ? 'above' : 'outside';
    const crossing: LimboCrossing = {
      level: this.level + 1, barHeight, east, height, highest, clearance, time: state.time, passed, reason,
    };
    this.crossings.push(crossing);
    return crossing;
  }

  /** The aircraft was placed at the start for a new attempt; keep earlier levels. */
  reposition(state: FlightState): void {
    this.previous = state;
    this.attemptStart = this.crossings.length;
  }

  /** Rewind only the current attempt, keeping crossings from earlier placements. */
  rewind(state: FlightState): void {
    this.previous = state;
    while (this.crossings.length > this.attemptStart
      && this.crossings.at(-1)!.time > state.time) this.crossings.pop();
  }
}
