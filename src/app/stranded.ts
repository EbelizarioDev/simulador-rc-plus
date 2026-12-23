import type { Aircraft } from '../core/aircraft';
import { hasLostPropeller, type DamageState } from '../core/damage';
import { magnitude, rotateBodyToWorld, vec3 } from '../core/frames';
import type { FlightState } from '../core/simulation';

/** Slower than this is lying there, not rolling out or flying: m/s and rad/s. */
const STILL_SPEED = 0.3;
const STILL_TURN = 0.5;
/** A hovering aircraft is as still as a wreck, so the CG has to be this near the ground, over the wingspan. */
const LYING_HEIGHT = 0.35;
/** Tilted past 60 degrees it is on its side, its nose or its back. */
const CAPSIZED = 0.5;
const PATIENCE_S = 1;

export interface Watched {
  readonly aircraft: Aircraft;
  readonly state: FlightState;
  readonly damage: DamageState;
  readonly crashed: boolean;
  readonly generation: number;
}

/**
 * Tells an aircraft that can go no further from one that still flies. It speaks only once the aircraft
 * has lain still on the ground for a second, so it never comes up over a damaged one that glides or rolls.
 */
export class StrandedWatch {
  private since: number | undefined;
  private generation: number | undefined;

  /** What happened, in a few words, or nothing. */
  text({ aircraft, state, damage, crashed, generation }: Watched): string | undefined {
    const broken = hasLostPropeller(damage) ? 'Sin hélice' : damage.lost?.length ? 'Avión dañado' : undefined;
    const capsized = rotateBodyToWorld(state.attitude, vec3(0, 0, 1)).z < CAPSIZED;
    const reason = capsized ? 'Avión volcado' : broken;
    const lying = magnitude(state.velocity) < STILL_SPEED && magnitude(state.rates) < STILL_TURN
      && -state.position.z < LYING_HEIGHT * aircraft.geometry.wingspan;
    if (crashed || !reason || !lying) {
      this.since = undefined;
      return undefined;
    }
    if (this.since === undefined || this.generation !== generation || state.time < this.since) {
      this.since = state.time;
      this.generation = generation;
    }
    return state.time - this.since >= PATIENCE_S ? reason : undefined;
  }
}

// A phone has no keys to name.
export const crashText = (touch: boolean): string => touch ? 'Impacto' : 'Impacto · Z para retroceder';
export const returnLabel = (touch: boolean): string => touch ? 'Volver a la pista' : 'Volver a la pista · R';
export const reviewLabel = (touch: boolean): string => touch ? 'Revisar vuelo' : 'Revisar vuelo · L';
