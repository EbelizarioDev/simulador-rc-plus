/** The composed Rangers in the air and on the strip (S7, S10 of `odd/tasks/selector-y-piezas.md`). */
import { describe, expect, it } from 'vitest';

import { AppFlight } from '../../src/app/flight';
import { bestGlideRatio } from '../../src/core/aero';
import { stallSpeed } from '../../src/core/aircraft';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { restHeight, restingPitchRad } from '../../src/core/ground';
import { initialState } from '../../src/core/simulation';
import { RANGER_1800_ID, RANGER_850_ID, RANGER_ID } from '../../src/data/aircraft/registry';
import { composeAircraft, type PartSelection } from '../../src/data/config/parts';
import { describeFlaps } from './flaps-response';
import {
  STEPS_PER_SECOND, airspeed, climbRateOf, controls, fly, headingOf, lowestClearance, pitchOf, trimOf, trimmedState,
} from './harness';

const DEG = Math.PI / 180;
const rangers = [RANGER_850_ID, RANGER_ID, RANGER_1800_ID];

for (const id of [RANGER_850_ID, RANGER_ID]) describeFlaps(`${id} with the kit`, composeAircraft(id, { flaps: 'kit' }).aircraft);

const conversions: [string, Partial<PartSelection>][] = [
  ...rangers.map((id): [string, Partial<PartSelection>] => [id, { gear: 'conventional' }]),
  [RANGER_850_ID, { gear: 'conventional', flaps: 'kit' }], [RANGER_ID, { gear: 'conventional', flaps: 'kit', structure: 'balsa' }],
];
describe.each(conversions)('%s on a tail wheel %o', (id, parts) => {
  const plane = composeAircraft(id, parts).aircraft;
  const vs = stallSpeed(plane);
  const parked = initialState({
    position: vec3(0, 0, -restHeight(plane)), attitude: quatFromAxisAngle(vec3(0, 1, 0), restingPitchRad(plane)),
  });

  it('sits still on its three wheels', () => {
    const end = fly(plane, parked, () => controls(), 3);
    expect(pitchOf(end)).toBeCloseTo(restingPitchRad(plane), 4);
    expect(Math.abs(lowestClearance(plane, end))).toBeLessThan(0.001);
    expect(airspeed(end)).toBeLessThan(0.01);
  });

  it('lifts its tail, takes off and climbs without going over', () => {
    let lift = Number.NaN, low = 99;
    const up = fly(plane, parked, (_, s) => controls({
      throttle: 1, elevator: airspeed(s) > vs ? Math.max(-0.3, Math.min(0.6, 0.3 - pitchOf(s))) : 0,
    }), 5, (_, s) => {
      low = Math.min(low, pitchOf(s));
      if (Number.isNaN(lift) && lowestClearance(plane, s) > 0.05) lift = s.position.x;
    });
    expect(low).toBeGreaterThan(-5 * DEG);
    expect(low).toBeLessThan(restingPitchRad(plane) - 2 * DEG);
    expect(lift).toBeLessThan(30);
    expect(climbRateOf(up)).toBeGreaterThan(1);
  });

  it('lands, rolls straight and stops on the tail wheel', () => {
    let worst = 0;
    const end = fly(plane, {
      ...trimmedState(plane), position: vec3(0, 0, -restHeight(plane) - 0.5), velocity: vec3(1.2 * vs, 0, 0.5), thrust: 0,
    }, (_, s) => controls({ elevator: Math.max(0, Math.min(0.5, (0.12 - pitchOf(s)) * 2)) }), 10,
    (_, s) => { worst = Math.max(worst, Math.abs(pitchOf(s))); }, 0.3);
    expect(worst).toBeLessThan(15 * DEG);
    expect(pitchOf(end)).toBeCloseTo(restingPitchRad(plane), 2);
    expect(airspeed(end)).toBeLessThan(0.1);
  });

  it('turns the way the pedal is pressed', () => {
    const rolling = { ...parked, velocity: vec3(0.5 * vs, 0, 0) };
    const turn = (rudder: number) => headingOf(fly(plane, rolling, () => controls({ throttle: 0.2, rudder }), 1));
    expect(turn(0.5)).toBeGreaterThan(5 * DEG);
    expect(turn(-0.5)).toBeLessThan(-5 * DEG);
  });
});

describe.each(rangers)('balsa against foam on %s', (id) => {
  const foam = composeAircraft(id), balsa = composeAircraft(id, { structure: 'balsa' });
  const pair = <T,>(measure: (entry: typeof foam) => T): [T, T] => [measure(foam), measure(balsa)];

  it('is lighter, rolls quicker, and stalls slower', () => {
    const [m0, m1] = pair(({ aircraft }) => aircraft.mass.allUpMass);
    expect(m1 / m0).toBeGreaterThan(0.84);
    expect(m1 / m0).toBeLessThan(0.9);
    const [i0, i1] = pair(({ derived }) => derived.inertia.ixx);
    expect(i1).toBeLessThan(0.75 * i0);
    expect(balsa.derived.stallSpeed).toBeLessThan(0.95 * foam.derived.stallSpeed);
    const [r0, r1] = pair(({ aircraft }) =>
      fly(aircraft, trimmedState(aircraft), () => controls({ throttle: 0.5, aileron: 1 }), 0.5).rates.x);
    expect(r1).toBeGreaterThan(1.12 * r0);
  });

  it('is faster at the same throttle and glides further', () => {
    const level = (throttle: number) => pair(({ aircraft }) => {
      const hold = trimOf(aircraft).alphaRad;
      return airspeed(fly(aircraft, trimmedState(aircraft), (_, s) => controls({
        throttle, elevator: Math.max(-1, Math.min(1, -0.15 * climbRateOf(s) - 0.6 * (pitchOf(s) - hold))),
      }), 15));
    });
    for (const throttle of [0.5, 1]) {
      const [v0, v1] = level(throttle);
      expect(v1).toBeGreaterThan(1.03 * v0);
      expect(v1).toBeLessThan(1.15 * v0);
    }
    expect(bestGlideRatio(balsa.aircraft)).toBeGreaterThan(1.1 * bestGlideRatio(foam.aircraft));
    // With the stick let go too, over the last twenty seconds of a long glide.
    const [g0, g1] = pair(({ aircraft }) => {
      const entry = fly(aircraft, { ...trimmedState(aircraft), thrust: 0 }, () => controls(), 20);
      const end = fly(aircraft, entry, () => controls(), 20);
      return (end.position.x - entry.position.x) / (end.position.z - entry.position.z);
    });
    expect(g1).toBeGreaterThan(g0);
  });

  it('breaks a wing in a lower drop in the app’s own flight', () => {
    const drop = (entry: typeof foam): number => {
      for (let height = 0.01; height < 8; height *= 1.08) {
        const flight = new AppFlight(false, entry.aircraft);
        flight.state = initialState({
          position: vec3(0, 0, -entry.aircraft.geometry.wingspan * 0.5 * Math.sin(60 * DEG) - height),
          attitude: quatFromAxisAngle(vec3(1, 0, 0), 60 * DEG),
        });
        // Up to the first touch of the tip: what the model does afterwards is another blow.
        for (let i = 0; i < 2 * STEPS_PER_SECOND; i += 1) {
          flight.stepOnce();
          if (flight.impacts.some(({ zone }) => zone === 'wing')) break;
        }
        if (flight.damage.wing > 0) return height;
      }
      return Number.POSITIVE_INFINITY;
    };
    const [h0, h1] = pair(drop);
    expect(h0).toBeLessThan(8);
    expect(h1).toBeLessThan(h0);
  });
});
