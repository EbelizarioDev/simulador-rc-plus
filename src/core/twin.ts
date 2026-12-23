/**
 * Two engines beside the centreline, for an airframe with a `twin` group.
 *
 * `FlightState.thrust` stays the whole pull and `FlightState.leftShare` says how much of it is the left
 * engine's, so everything that reads the thrust of a single keeps reading the right number. The thrust
 * lines are the two motors' own point masses. Both engines answer one lever and drain one battery.
 *
 * With both pulling alike nothing here adds anything: the terms are differences and come out at exactly
 * zero. With one stopped or its propeller gone, the other yaws the nose towards the dead engine, and rolls
 * it that way too, because the wing behind it is still blown.
 *
 * The two propellers turn opposite ways, as the kit's do: their reactions cancel and neither engine is the
 * critical one. Declared limits: with one engine stopped the other's reaction is left out, as on every
 * airframe without a propwash group. A stopped propeller has no drag of its own. The lift the wash adds with both engines
 * running is left out and stays inside the estimate of CLmax.
 */

import { liftCoefficient } from './aero';
import { flownDeflectionRad, meanChord, propellerDiscAreaM2, thrustAvailableNewtons, type Aircraft } from './aircraft';
import { stabilityDerivatives } from './derivatives';
import { angleOfAttack, cross, vec3, type Vec3 } from './frames';
import { SEA_LEVEL_DENSITY } from './units';

export type EngineSide = 'left' | 'right';
export const ENGINE_SIDES: readonly EngineSide[] = ['left', 'right'];

export const isTwin = (aircraft: Aircraft): boolean => aircraft.twin !== undefined;

/** Where each engine pulls, left first, from the CG. */
export function engineOffsets(aircraft: Aircraft): readonly [Vec3, Vec3] {
  const at = (label: string): Vec3 => {
    const motor = aircraft.pointMasses.items.find((item) => item.label === label);
    if (motor === undefined) throw new Error(`invalid aircraft parameters: a twin needs the "${label}" station`);
    return motor.offset;
  };
  return [at('motorLeft'), at('motorRight')];
}

/** The pull of each engine, left first. A state that does not say shares it evenly. */
export function enginePulls(state: { readonly thrust: number; readonly leftShare?: number }): readonly [number, number] {
  const left = state.thrust * (state.leftShare ?? 0.5);
  return [left, state.thrust - left];
}

/** How much of its thrust each engine can still make, 0..1: the switch and the propeller's damage together. */
export function engineHealth(aircraft: Aircraft, out?: EngineSide): readonly [number, number] {
  const [left, right] = aircraft.twin?.propellerLoss ?? [0, 0];
  return [out === 'left' ? 0 : 1 - left, out === 'right' ? 0 : 1 - right];
}

/** What the difference between the two engines adds to the moment about the CG. Exactly zero when they pull alike. */
export function unevenThrustMoment(
  aircraft: Aircraft, airspeedBody: Vec3, pulls: readonly [number, number], flap: number, density: number,
): Vec3 {
  const { twin } = aircraft;
  if (twin === undefined || pulls[0] === pulls[1]) return vec3(0, 0, 0);
  const offsets = engineOffsets(aircraft);
  const yaw = cross(offsets[0], vec3(pulls[0], 0, 0)).z + cross(offsets[1], vec3(pulls[1], 0, 0)).z;
  // Wake over freestream dynamic pressure is thrust over disc area. It lifts the strip of wing behind it.
  const lift = twin.wingWash * liftCoefficient(aircraft, angleOfAttack(airspeedBody), flap) *
    (airspeedBody.x > 0 ? 1 : 0) * density / SEA_LEVEL_DENSITY;
  const strip = aircraft.prop.diameter * meanChord(aircraft) / propellerDiscAreaM2(aircraft);
  const roll = -lift * strip * (offsets[0].y * pulls[0] + offsets[1].y * pulls[1]);
  return vec3(roll, 0, yaw);
}

/**
 * Minimum control speed in the air: below it a full rudder cannot hold the live engine at full throttle,
 * wings level and without slip. Still air at sea level.
 */
export function minimumControlSpeed(aircraft: Aircraft): number {
  const { wingArea, wingspan } = aircraft.geometry;
  const arm = engineOffsets(aircraft)[1].y;
  const power = stabilityDerivatives(aircraft).rudderYawPerRad * flownDeflectionRad(aircraft, 'rudder');
  let low = 0, high = 100;
  for (let i = 0; i < 60; i++) {
    const v = (low + high) / 2;
    const short = thrustAvailableNewtons(aircraft, 1, v) / 2 * arm > 0.5 * SEA_LEVEL_DENSITY * v * v * wingArea * wingspan * power;
    if (short) low = v; else high = v;
  }
  return high;
}
