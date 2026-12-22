import { vec3, type Vec3 } from '../core/frames';
import type { FlightState } from '../core/simulation';

/** Bags carried on one mission run. */
export const BAG_COUNT = 5;

/** The fixed diana on the grass beside the runway: north, east (metres). The
 * 25 m east offset clears the 12 m strip corridor. */
export const BAG_TARGET = { x: 60, east: 25 } as const;

/** Gravity used by the bag's own free fall, m/s². */
export const BAG_GRAVITY_MS2 = 9.81;

/** Terminal speed of the quadratic drag model, m/s. */
export const BAG_TERMINAL_SPEED_MS = 15;

/** Quadratic drag coefficient `g / vt²`, 1/m: `a = -k |v| v`. */
export const BAG_DRAG_COEFFICIENT = BAG_GRAVITY_MS2 / (BAG_TERMINAL_SPEED_MS ** 2);

/** Fixed integration substep of the falling bag, seconds. */
export const BAG_SUBSTEP_SECONDS = 1 / 250;

/** Scoring rings around the diana centre, smallest first (inclusive radius). */
export const BAG_RINGS = [
  { radius: 2, points: 100 },
  { radius: 5, points: 50 },
  { radius: 10, points: 20 },
] as const;

/** Points for a landing at `distance` from the diana centre: 100/50/20 inside
 * the 2/5/10 m rings and 0 beyond. */
export function bagScore(distance: number): number {
  for (const ring of BAG_RINGS) {
    if (distance <= ring.radius) return ring.points;
  }
  return 0;
}

export interface BagLanding {
  readonly id: number;
  readonly releasedAt: number;
  readonly landedAt: number;
  /** Release position in NED, metres. */
  readonly origin: Vec3;
  /** Release velocity in NED, m/s. */
  readonly velocity: Vec3;
  /** Landing point in NED (z = 0), metres. */
  readonly position: Vec3;
  /** Horizontal distance from the landing point to the diana centre, metres. */
  readonly distance: number;
  readonly points: number;
}

export interface BagInFlight {
  readonly id: number;
  readonly releasedAt: number;
  /** Current NED position, metres. */
  readonly position: Vec3;
  /** Current NED velocity, m/s. */
  readonly velocity: Vec3;
}

export interface BagResult {
  readonly score: number;
  readonly dropped: number;
  readonly done: boolean;
}

/** Highest total wins; a tie keeps the earlier record. */
export function beatsBag(a: BagResult, b: BagResult): boolean {
  return a.score > b.score;
}

interface FallingBag {
  readonly id: number;
  readonly releasedAt: number;
  readonly origin: Vec3;
  readonly velocity: Vec3;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  time: number;
}

/** One bag's semi-implicit Euler substep with gravity and quadratic drag. */
function stepBag(bag: FallingBag, dt: number): void {
  const speed = Math.hypot(bag.vx, bag.vy, bag.vz);
  const drag = BAG_DRAG_COEFFICIENT * speed;
  bag.vx += -drag * bag.vx * dt;
  bag.vy += -drag * bag.vy * dt;
  bag.vz += (BAG_GRAVITY_MS2 - drag * bag.vz) * dt;
  const z = bag.z;
  const nx = bag.x + bag.vx * dt;
  const ny = bag.y + bag.vy * dt;
  const nz = z + bag.vz * dt;
  if (nz >= 0) {
    // Interpolate the ground crossing inside the substep.
    const f = z >= 0 ? 0 : Math.max(0, Math.min(1, -z / (nz - z)));
    bag.x += (nx - bag.x) * f;
    bag.y += (ny - bag.y) * f;
    bag.z = 0;
    return;
  }
  bag.x = nx;
  bag.y = ny;
  bag.z = nz;
}

/** One bomb-drop run: five bags, one in flight at a time, scored by the landing
 * distance to the diana. Rewinding restores the bags released after the
 * restored time and keeps the rest. */
export class BagRun {
  readonly drops: BagLanding[] = [];
  private bag: FallingBag | undefined;
  private nextId = 1;

  constructor(
    readonly startTime: number,
    readonly target: { readonly x: number; readonly east: number } = BAG_TARGET,
    readonly bagCount = BAG_COUNT,
  ) {}

  get released(): number { return this.drops.length + (this.bag ? 1 : 0); }
  get remaining(): number { return Math.max(0, this.bagCount - this.released); }
  get score(): number { return this.drops.reduce((sum, drop) => sum + drop.points, 0); }
  get last(): BagLanding | undefined { return this.drops.at(-1); }
  get done(): boolean { return this.released >= this.bagCount && !this.bag; }

  get falling(): BagInFlight | undefined {
    const bag = this.bag;
    if (!bag) return undefined;
    return {
      id: bag.id,
      releasedAt: bag.releasedAt,
      position: vec3(bag.x, bag.y, bag.z),
      velocity: vec3(bag.vx, bag.vy, bag.vz),
    };
  }

  /** Drop a bag from the aircraft's position and velocity at this sample. A bag
   * already falling or an empty rack ignores the request. */
  release(state: FlightState): boolean {
    if (this.bag || this.remaining <= 0) return false;
    const p = state.position, v = state.velocity;
    this.bag = {
      id: this.nextId++,
      releasedAt: state.time,
      origin: vec3(p.x, p.y, p.z),
      velocity: vec3(v.x, v.y, v.z),
      x: p.x, y: p.y, z: p.z,
      vx: v.x, vy: v.y, vz: v.z,
      time: state.time,
    };
    return true;
  }

  /** Advance the falling bag to the sample's time. Returns the landing when the
   * bag reaches the ground on this sample. */
  observe(state: FlightState): BagLanding | undefined {
    const bag = this.bag;
    if (!bag) return undefined;
    if (bag.z >= 0) return this.land(bag.time);
    while (bag.time < state.time) {
      const dt = Math.min(BAG_SUBSTEP_SECONDS, state.time - bag.time);
      stepBag(bag, dt);
      bag.time += dt;
      if (bag.z >= 0) return this.land(bag.time);
    }
    return undefined;
  }

  /** Rewind to the restored sample: bags released after its time return to the
   * rack, and a bag still in the air at that time falls again from its release. */
  rewind(state: FlightState): void {
    const time = state.time;
    if (this.bag) {
      if (this.bag.releasedAt > time) {
        this.bag = undefined;
      } else {
        restore(this.bag);
        advance(this.bag, time);
      }
    }
    while (this.drops.length > 0 && this.bag === undefined) {
      const last = this.drops.at(-1)!;
      if (last.landedAt <= time) break;
      this.drops.pop();
      if (last.releasedAt <= time) {
        this.bag = {
          id: last.id, releasedAt: last.releasedAt,
          origin: last.origin, velocity: last.velocity,
          x: last.origin.x, y: last.origin.y, z: last.origin.z,
          vx: last.velocity.x, vy: last.velocity.y, vz: last.velocity.z,
          time: last.releasedAt,
        };
        advance(this.bag, time);
        break;
      }
    }
    this.nextId = this.released + 1;
  }

  result(): BagResult {
    return { score: this.score, dropped: this.drops.length, done: this.done };
  }

  private land(landedAt: number): BagLanding {
    const bag = this.bag!;
    bag.z = 0;
    const distance = Math.hypot(bag.x - this.target.x, bag.y - this.target.east);
    const landing: BagLanding = {
      id: bag.id,
      releasedAt: bag.releasedAt,
      landedAt,
      origin: bag.origin,
      velocity: bag.velocity,
      position: vec3(bag.x, bag.y, 0),
      distance,
      points: bagScore(distance),
    };
    this.bag = undefined;
    this.drops.push(landing);
    return landing;
  }
}

/** Put a falling bag back at its release snapshot. */
function restore(bag: FallingBag): void {
  bag.x = bag.origin.x;
  bag.y = bag.origin.y;
  bag.z = bag.origin.z;
  bag.vx = bag.velocity.x;
  bag.vy = bag.velocity.y;
  bag.vz = bag.velocity.z;
  bag.time = bag.releasedAt;
}

function advance(bag: FallingBag, time: number): void {
  while (bag.time < time) {
    const dt = Math.min(BAG_SUBSTEP_SECONDS, time - bag.time);
    stepBag(bag, dt);
    bag.time += dt;
  }
}
