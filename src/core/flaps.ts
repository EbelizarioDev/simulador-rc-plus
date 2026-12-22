/**
 * The flap position: one number, carried by the flight state.
 *
 * `ControlInputs.flap` is the lever, which jumps from stop to stop. `FlightState.flap` is where the
 * panels are, and it runs after the lever at the pace of a slow servo. Lift, drag, pitching moment
 * and the drawing all read this position, so they cannot disagree, and restoring a state restores it.
 *
 * A state with no position has not been flown yet: its flaps are where the lever is. That is the
 * hangar, a state built by hand, and the first step of a flight started with the lever already down.
 */

import { flapPosition, type Aircraft } from './aircraft';

/** Seconds from clean to the last setting. */
export const FLAP_TRAVEL_SECONDS = 1.8;

/** Where the flaps are, 0..1: the flown position, or the lever's for a state never flown. */
export function flapsAt(state: { readonly flap?: number }, controls: { readonly flap?: number }): number {
  return state.flap ?? controls.flap ?? 0;
}

/**
 * The position one step later. Reaches the lever exactly and never passes it.
 * A lever the airframe cannot place is refused by `flapPosition`, as everywhere else.
 */
export function advanceFlaps(
  aircraft: Aircraft,
  position: number | undefined,
  lever: number | undefined,
  dt: number,
): number {
  const target = flapPosition(aircraft, lever ?? 0);
  if (position === undefined) return target;
  const travel = Math.max(0, dt) / FLAP_TRAVEL_SECONDS;
  const left = target - position;
  return Math.abs(left) <= travel ? target : position + Math.sign(left) * travel;
}
