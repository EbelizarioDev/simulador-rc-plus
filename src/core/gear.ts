/**
 * The retractable gear: one number carried by the flight state, like the flaps.
 *
 * `ControlInputs.gearUp` is the pilot's switch and `FlightState.gear` is where the legs are, 1 locked
 * down and 0 up. The travel is the same for every leg. Only an airframe whose file declares
 * `gear.retract` has the number: any other ignores the switch and its state carries nothing.
 *
 * A leg that is not locked holds nothing, so the ground solver is handed the airframe `ground.ts`
 * already knows for one that lost its wheels: the belly, the ends of the wings and the spinner. No
 * second contact model.
 */

import {
  gearStations, meanChord, thrustAxisOffset, wheelIds, type Aircraft,
} from './aircraft';
import { add, rotateBodyToWorld, vec3, type Quat, type Vec3 } from './frames';

/** The wheels count as standing up to this height: a skip on the grass is not a take-off. Metres. */
export const STANDING_CLEARANCE_M = 0.02;

// Provisional: the rear of the tip, with the CG behind the leading edge, and a spinner a third of a
// propeller radius ahead of the motor. Not a render mesh.
const TIP_CHORD_FRACTION = 0.75;
const SPINNER_LENGTH_PER_RADIUS = 0.33;

export function hasRetracts(aircraft: Aircraft): boolean {
  return aircraft.gear.retract !== undefined;
}

/** Where the legs are: 1 locked down, 0 up. An airframe without retracts is always 1. */
export function gearAt(state: { readonly gear?: number }): number {
  return state.gear ?? 1;
}

/** What an airframe without its wheels can touch besides the belly: the end of each wing, a share of the half span out, and the spinner. */
export function restPoints(aircraft: Aircraft, left = 1, right = 1): readonly [Vec3, Vec3, Vec3] {
  const x = aircraft.mass.cgFromLeadingEdge.nominal - TIP_CHORD_FRACTION * meanChord(aircraft);
  const halfSpan = aircraft.geometry.wingspan / 2;
  return [
    vec3(x, -halfSpan * left, 0),
    vec3(x, halfSpan * right, 0),
    aircraft.twin ? vec3(aircraft.twin.nose.x, 0, aircraft.twin.nose.z) : add(thrustAxisOffset(aircraft), vec3(SPINNER_LENGTH_PER_RADIUS * aircraft.prop.diameter / 2, 0, 0)),
  ];
}

const bellied = new WeakMap<Aircraft, Aircraft>();

/** The airframe the ground meets with the legs at a position: itself while they are locked down. */
export function standingAirframe(aircraft: Aircraft, position: number): Aircraft {
  const { retract, torn } = aircraft.gear;
  if (retract === undefined || position >= 1) return aircraft;
  let result = bellied.get(aircraft);
  if (result === undefined) {
    result = Object.freeze({
      ...aircraft,
      gear: Object.freeze({
        ...aircraft.gear,
        torn: { wheels: wheelIds(aircraft), bellyDrop: retract.bellyDropM, rests: torn?.rests ?? restPoints(aircraft) },
      }),
    });
    bellied.set(aircraft, result);
  }
  return result;
}

/** Height of the lowest wheel over the strip, were the legs down. */
export function wheelRoom(aircraft: Aircraft, at: { readonly position: Vec3; readonly attitude: Quat }): number {
  return Math.min(...gearStations(aircraft).map(({ armX, armY, axleDrop, tyreRadius }) =>
    -(at.position.z + rotateBodyToWorld(at.attitude, vec3(armX, armY, axleDrop + tyreRadius)).z)));
}

/** Whether the switch does anything now: the legs stay locked while the aircraft stands on them. */
export function canRetract(aircraft: Aircraft, at: { readonly position: Vec3; readonly attitude: Quat }): boolean {
  return hasRetracts(aircraft) && wheelRoom(aircraft, at) > STANDING_CLEARANCE_M;
}

/**
 * The position one step later, or `undefined` on an airframe without retracts. Reaches both ends exactly.
 * The legs do not leave the lock while the aircraft stands on them, and they stop, instead of lifting it,
 * when the ground is where the wheels would go.
 */
export function advanceGear(
  aircraft: Aircraft,
  state: { readonly gear?: number; readonly position: Vec3; readonly attitude: Quat },
  up: boolean | undefined,
  dt: number,
): number | undefined {
  const { retract } = aircraft.gear;
  if (retract === undefined) return undefined;
  const position = gearAt(state);
  const target = up ? 0 : 1;
  if (position === target) return position;
  if (up ? position === 1 && !canRetract(aircraft, state) : wheelRoom(aircraft, state) <= 0) return position;
  const travel = dt / retract.travelSeconds;
  const left = target - position;
  return Math.abs(left) <= travel ? target : position + Math.sign(left) * travel;
}
