/**
 * An aircraft on its back, on its side or on its nose lies on what it has there, instead of sinking to
 * its CG (#5): nothing drawn under the ground, no energy out of nowhere, and still in the end.
 */
import { afterAll, describe, expect, it } from 'vitest';

import { AppFlight } from '../../src/app/flight';
import { inertiaTensor, type Aircraft } from '../../src/core/aircraft';
import { createDamageState, shed, type DamageState, type LostPart } from '../../src/core/damage';
import { dot, magnitude, quatFromAxisAngle, quatMultiply, rotateWorldToBody, vec3, type Quat, type Vec3 } from '../../src/core/frames';
import { inertiaProduct } from '../../src/core/rigid-body';
import { initialState, type FlightState } from '../../src/core/simulation';
import { AIRCRAFT_REGISTRY } from '../../src/data/aircraft/registry';
import { disposeAirframe } from '../../src/render/airframe';
import { buildFlightModel } from '../../src/render/ranger';
import { drawnPoints, hullOf, reach } from '../helpers/drawn-hull';

const turn = (x: number, y: number, z: number, degrees: number): Quat => quatFromAxisAngle(vec3(x, y, z), degrees * Math.PI / 180);
const FALLS: Readonly<Record<string, Quat>> = {
  'on its back': turn(1, 0, 0, 180),
  'on its left side': turn(1, 0, 0, -90),
  'on its right side': turn(1, 0, 0, 90),
  'on its nose': turn(0, 1, 0, -90),
  'on its back, nose low': quatMultiply(turn(0, 1, 0, -30), turn(1, 0, 0, 160)),
};
const LOSSES: Readonly<Record<string, readonly LostPart[] | 'propeller'>> = {
  whole: [], 'without its propeller': 'propeller', 'without a wing': ['leftWing'], 'without its wheels': ['mainLeft', 'mainRight'],
};

function lose(aircraft: Aircraft, loss: readonly LostPart[] | 'propeller'): DamageState {
  if (loss === 'propeller') return { ...createDamageState(), propeller: 1 };
  return loss.reduce((damage, part) => shed(aircraft, damage, part), createDamageState());
}

function energy(aircraft: Aircraft, state: FlightState): number {
  return 0.5 * aircraft.mass.allUpMass * dot(state.velocity, state.velocity)
    + 0.5 * dot(state.rates, inertiaProduct(inertiaTensor(aircraft), state.rates)) - aircraft.mass.allUpMass * 9.81 * state.position.z;
}

describe.each(AIRCRAFT_REGISTRY.map(({ id, aircraft }) => ({ id, aircraft })))('$id', ({ aircraft }) => {
  const model = buildFlightModel(aircraft);
  const hulls = new Map<string, readonly Vec3[]>();
  const hull = (lost: readonly LostPart[] = []) => {
    const key = lost.join();
    if (!hulls.has(key)) hulls.set(key, hullOf(drawnPoints(model, lost).values()));
    return hulls.get(key)!;
  };
  afterAll(() => disposeAirframe(model));

  it.each(Object.keys(LOSSES).flatMap((loss) => Object.keys(FALLS).map((fall) => ({ loss, fall }))))(
    '$loss, falling $fall, lies on the ground and stays', async ({ loss, fall }) => {
      await new Promise((done) => { setTimeout(done); }); // Hundreds of flights in a row would leave the runner without news.
      const flight = new AppFlight(false, aircraft);
      const state = initialState({ position: vec3(0, 0, -Math.max(1, aircraft.geometry.wingspan * 0.7)), velocity: vec3(1, 0, 3), attitude: FALLS[fall]! });
      const damage = lose(aircraft, LOSSES[loss]!);
      flight.restore({ state, damage, commanded: flight.controls, brakes: 0, emergency: 'normal', windOn: false, wingAboveCg: undefined, weather: flight.weather } as never);
      let held = Infinity, gained = 0, deepest = -Infinity, still = 0;
      for (let index = 0; index < 2500 && still < 250 && !flight.crashed; index += 1) {
        flight.stepOnce();
        still = magnitude(flight.state.velocity) + magnitude(flight.state.rates) === 0 ? still + 1 : 0;
        const now = energy(aircraft, flight.state);
        // What the wind of the fall does is small; a launch is not.
        gained = Math.max(gained, now - held);
        held = Math.min(held, now);
        const down = rotateWorldToBody(flight.state.attitude, vec3(0, 0, 1));
        // Back on its wheels or its belly it is the landing model that holds it, which this leaves alone.
        if ((index >= 750 || still === 1) && (index % 25 === 0 || still === 1) && down.z < Math.cos(35 * Math.PI / 180)) {
          deepest = Math.max(deepest, reach(hull(flight.damage.lost), down) + flight.state.position.z);
        }
      }
      // A destroyed aircraft is a wreck, drawn as loose pieces.
      if (flight.crashed) return;
      expect(gained / (aircraft.mass.allUpMass * 9.81), 'height it could climb with the energy it gained').toBeLessThan(0.05);
      expect(deepest, 'metres under the ground').toBeLessThan(0.02);
      expect(magnitude(flight.state.velocity)).toBe(0);
      expect(magnitude(flight.state.rates)).toBe(0);
    }, 30_000);

  it('still breaks when it comes down hard on its back', () => {
    const flight = new AppFlight(false, aircraft);
    flight.state = initialState({ position: vec3(0, 0, -0.6 * aircraft.geometry.wingspan), velocity: vec3(5, 0, 12), attitude: FALLS['on its back']! });
    for (let index = 0; index < 500 && !flight.crashed; index += 1) flight.stepOnce();
    expect(flight.crashed).toBe(true);
  });
});
