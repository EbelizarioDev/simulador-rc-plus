import type { FlightState } from '../core/simulation';

/** Three laps of the pylon course over the runway. */
export const RACE_LAPS = 3;

/** Start/finish line: across the runway at north x = 0, east -25..+25 m. */
export const RACE_START_X = 0;
export const RACE_LINE_HALF_WIDTH = 25;

/** Turn pylons: north of the line and south of it, on the runway axis. */
export const RACE_NORTH_PYLON_X = 170;
export const RACE_SOUTH_PYLON_X = -50;

/** The grid sits this far behind the start line, on the runway. */
export const RACE_START_NORTH_M = -12;

/** Rewinding is disabled while a race is under way; the run cannot be undone. */
export const RACE_REWIND = 'disabled' as const;

/** Server-driven synchronized start: five seconds holding the grid. */
export const RACE_COUNTDOWN_MS = 5000;

export type RaceStage = 'north' | 'south' | 'finish';

export interface RaceLap {
  /** 1-based lap number just completed. */
  readonly lap: number;
  /** Interpolated physics time at the crossing, same units as `FlightState.time`. */
  readonly time: number;
}

/** The 5-4-3-2-1-¡Ya! labels before the synchronized release. */
export function raceCountdownLabel(remainingMs: number): string | undefined {
  if (remainingMs > RACE_COUNTDOWN_MS) return undefined;
  if (remainingMs > 0) return String(Math.min(5, Math.ceil(remainingMs / 1000)));
  if (remainingMs > -1000) return '¡Ya!';
  return undefined;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/** One lap. A lap only counts after the CG has gone beyond the north pylon,
 * then beyond the south pylon, in that order, and finally crosses the start
 * line northbound inside its 50 m width. Crossing the line northbound outside
 * the width cancels the approach and requires the whole loop again. */
export class RaceRun {
  readonly laps: RaceLap[] = [];
  private previous: FlightState;
  private stage: RaceStage = 'north';

  constructor(start: FlightState, readonly totalLaps = RACE_LAPS) {
    this.previous = start;
  }

  get completed(): number { return this.laps.length; }
  get done(): boolean { return this.laps.length >= this.totalLaps; }
  get nextStage(): RaceStage { return this.stage; }

  observe(state: FlightState): RaceLap | undefined {
    const previous = this.previous;
    this.previous = state;
    if (this.done) return undefined;
    const a = previous.position, b = state.position;
    if (this.stage === 'north') {
      if (a.x <= RACE_NORTH_PYLON_X && b.x > RACE_NORTH_PYLON_X) this.stage = 'south';
      return undefined;
    }
    if (this.stage === 'south') {
      if (a.x >= RACE_SOUTH_PYLON_X && b.x < RACE_SOUTH_PYLON_X) this.stage = 'finish';
      return undefined;
    }
    if (a.x < RACE_START_X && b.x >= RACE_START_X) {
      const t = (RACE_START_X - a.x) / (b.x - a.x);
      const east = a.y + (b.y - a.y) * t;
      const time = previous.time + (state.time - previous.time) * t;
      this.stage = 'north';
      if (Math.abs(east) > RACE_LINE_HALF_WIDTH) return undefined;
      const lap = { lap: this.laps.length + 1, time };
      this.laps.push(lap);
      return lap;
    }
    return undefined;
  }
}

/** Fraction of the current lap estimated from a shared pose. The pose has no
 * lap stage, so the estimate uses position and north velocity: outbound to the
 * north pylon, inbound south, then the short leg north across the finish. It
 * is a coarse position estimate for the HUD, never a scoring input. */
export function lapProgress(north: number, _east: number, northVelocity: number): number {
  if (northVelocity < 0) {
    const leg = (RACE_NORTH_PYLON_X - north) /
      (RACE_NORTH_PYLON_X - RACE_SOUTH_PYLON_X);
    return 1 / 3 + clamp01(leg) / 3;
  }
  if (north < RACE_START_X) {
    const leg = (north - RACE_SOUTH_PYLON_X) /
      (RACE_START_X - RACE_SOUTH_PYLON_X);
    return 2 / 3 + clamp01(leg) / 3;
  }
  return clamp01(north / RACE_NORTH_PYLON_X) / 3;
}

export function raceProgress(laps: number, pose: readonly number[] | null): number {
  if (!pose) return laps;
  return laps + lapProgress(pose[0] ?? 0, pose[1] ?? 0, pose[8] ?? 0);
}
