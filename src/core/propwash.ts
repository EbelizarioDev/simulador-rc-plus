/**
 * A tail and ailerons that fly on the propeller's own air, for an airframe that declares them.
 *
 * `tailSlipstreamFactor` multiplies the freestream's dynamic pressure, so it has nothing to multiply
 * when the aeroplane stands still, and it leaves the rudder and the ailerons out. That is enough for a
 * trainer. An aerobatic aeroplane hovers on exactly what is missing there, so an airframe with a
 * `slipstream.propwash` group gets this model instead, and every other airframe never enters this file.
 *
 * It is the same actuator disc, written as what the wake **adds** to the freestream:
 *
 * - dynamic pressure: `1/2 rho ((V + 2 v_i)^2 - V^2) = T / A`, whatever the airspeed. Control power in
 *   the wash is therefore proportional to thrust and gone with it, with no division by the airspeed.
 * - damping and stiffness: `1/2 rho (2 v_i) w` per unit of cross-flow `w` at the tail, which includes the
 *   speed the tail itself has when the aeroplane turns.
 * - the propeller's reaction rolls the airframe to the left. Hanging on the propeller only the ailerons
 *   answer it. An airframe is rigged against it in flight, so it is faded out up to half the stalling speed,
 *   a declared choice.
 *
 * Declared limits: no lift from the wash on the wing, no force (only moment) from a blown surface, no
 * swirl on the fin, no propeller gyroscopics.
 */

import {
  flownDeflectionRad, inducedVelocityMs, propellerDiscAreaM2, stallSpeed, type Aircraft,
} from './aircraft';
import { horizontalTailVolume, stabilityDerivatives, tailPitchStiffnessPerRad, verticalTailVolume } from './derivatives';
import { vec3, type Vec3 } from './frames';
import { SEA_LEVEL_DENSITY } from './units';

/** Surface positions, already held inside +-1. */
interface Sticks { readonly aileron: number; readonly elevator: number; readonly rudder: number }

/** What the wake adds to the pitching moment at the tail per unit of downward speed there, N m per m/s. */
function tailLoadPerMetrePerSecond(aircraft: Aircraft, induced: number, density: number, immersion: number): number {
  const { wingArea, wingspan } = aircraft.geometry;
  return immersion * density * induced * wingArea * (wingArea / wingspan);
}

/** The pitching moment the wash makes on a fixed tail in a steady cross-flow. The trim solve needs it alone. */
export function washPitchStiffnessMoment(
  aircraft: Aircraft,
  thrustNewtons: number,
  axialSpeedMs: number,
  downSpeedMs: number,
  density: number = SEA_LEVEL_DENSITY,
): number {
  const wash = aircraft.slipstream.propwash;
  if (wash === undefined) return 0;
  const induced = inducedVelocityMs(aircraft, thrustNewtons, axialSpeedMs, density);
  return tailLoadPerMetrePerSecond(aircraft, induced, density, wash.elevatorImmersion) *
    tailPitchStiffnessPerRad(aircraft) * downSpeedMs;
}

/** The rolling moment of the propeller's reaction, to the left. On its wheels the gear carries it (`simulation.ts`). */
export function propellerTorque(aircraft: Aircraft, velocityBody: Vec3, thrustNewtons: number): number {
  const wash = aircraft.slipstream.propwash;
  if (wash === undefined) return 0;
  const speedSquared = velocityBody.x ** 2 + velocityBody.y ** 2 + velocityBody.z ** 2;
  const unrigged = Math.max(0, 1 - speedSquared / (0.5 * stallSpeed(aircraft)) ** 2);
  return -wash.torquePerNewtonM * thrustNewtons * unrigged;
}

/** Everything the propeller adds to the moment of an airframe with a propwash group. Zero without thrust. */
export function propwashMoment(
  aircraft: Aircraft,
  velocityBody: Vec3,
  ratesBody: Vec3,
  sticks: Sticks,
  density: number,
  thrustNewtons: number,
): Vec3 {
  const wash = aircraft.slipstream.propwash;
  if (wash === undefined || !(thrustNewtons > 0)) return vec3(0, 0, 0);
  const { wingArea, wingspan } = aircraft.geometry;
  const derivatives = stabilityDerivatives(aircraft);
  const induced = inducedVelocityMs(aircraft, thrustNewtons, velocityBody.x, density);
  const force = (thrustNewtons / propellerDiscAreaM2(aircraft)) * wingArea;
  const slope = aircraft.derivatives.tailLiftSlopePerRad;

  const pitch =
    wash.elevatorImmersion * force * (wingArea / wingspan) *
      derivatives.elevatorPitchPerRad * flownDeflectionRad(aircraft, 'elevator') * sticks.elevator +
    washPitchStiffnessMoment(aircraft, thrustNewtons, velocityBody.x, velocityBody.z, density) -
    tailLoadPerMetrePerSecond(aircraft, induced, density, wash.elevatorImmersion) *
      slope * horizontalTailVolume(aircraft) * aircraft.tailGeometry.horizontalTailMomentArm * ratesBody.y;

  const yaw =
    wash.rudderImmersion * wingArea * wingspan *
      ((force / wingArea) * derivatives.rudderYawPerRad * flownDeflectionRad(aircraft, 'rudder') * sticks.rudder +
        density * induced * slope * verticalTailVolume(aircraft) *
          (velocityBody.y - aircraft.tailGeometry.verticalTailMomentArm * ratesBody.z));

  const roll =
    wash.aileronImmersion * wingspan *
      (force * derivatives.aileronRollPerRad * flownDeflectionRad(aircraft, 'aileron') * sticks.aileron +
        0.5 * density * induced * wingArea * wingspan * aircraft.lateral.rollDampingPerRad * ratesBody.x) +
    propellerTorque(aircraft, velocityBody, thrustNewtons);

  return vec3(roll, pitch, yaw);
}
