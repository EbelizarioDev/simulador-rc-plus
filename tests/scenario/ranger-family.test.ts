/** The 850 and 1800 mm Rangers fly a whole circuit's worth of manoeuvres (S6). */
import { describe, expect, it } from 'vitest';

import { constantWind } from '../../src/core/atmosphere';
import { stallSpeed } from '../../src/core/aircraft';
import { step } from '../../src/core/simulation';
import { vec3 } from '../../src/core/frames';
import {
  RANGER_1800_ID, RANGER_850_ID, RANGER_ID, aircraftById,
} from '../../src/data/aircraft/registry';
import {
  STEPS_PER_SECOND, airspeed, alphaOf, bankAngleOf, bankedCruiseState, climbRateOf, controls, fly,
  groundedState, lowestClearance, pitchOf, trimOf, trimmedState,
} from './harness';

const DEG = Math.PI / 180;
const planes = [RANGER_850_ID, RANGER_1800_ID].map((id) => ({ id, plane: aircraftById(id).aircraft }));
const large = aircraftById(RANGER_1800_ID).aircraft;

describe.each(planes)('$id', ({ plane }) => {
  const vs = stallSpeed(plane);
  const trim = trimOf(plane);

  it('trims level at half throttle, well above the stall', () => {
    expect(trim.throttle).toBe(0.5);
    expect(trim.speedMs).toBeGreaterThan(1.4 * vs);
    const end = fly(plane, trimmedState(plane), () => controls({ throttle: 0.5 }), 10);
    expect(end.position.z).toBeCloseTo(-400, 1);
    expect(Math.abs(pitchOf(end) - trim.alphaRad)).toBeLessThan(0.2 * DEG);
  });

  it('settles by itself after a pitch and a roll pulse', () => {
    let steepest = 0;
    const end = fly(plane, trimmedState(plane), (index) => controls({
      throttle: 0.5,
      elevator: index < 0.3 * STEPS_PER_SECOND ? 0.3 : 0,
      aileron: index < 0.2 * STEPS_PER_SECOND ? 0.3 : 0,
    }), 20, (_, s) => { steepest = Math.max(steepest, Math.abs(pitchOf(s))); });
    expect(steepest).toBeLessThan(35 * DEG);
    expect(Math.abs(alphaOf(end))).toBeLessThan(8 * DEG);
    expect(Math.abs(bankAngleOf(end))).toBeLessThan(35 * DEG);
    // A bank left alone does not wind up.
    const banked = fly(plane, bankedCruiseState(plane, 15 * DEG), () => controls({ throttle: 0.5 }), 6);
    expect(Math.abs(bankAngleOf(banked))).toBeLessThan(20 * DEG);
  });

  it('takes off, climbs, lands and stops upright', () => {
    let lift = Number.NaN;
    const up = fly(plane, groundedState(plane), (_, s) => controls({
      throttle: 1, elevator: airspeed(s) > vs ? Math.max(-0.3, Math.min(0.6, 0.3 - pitchOf(s))) : 0,
    }), 5, (_, s) => {
      if (Number.isNaN(lift) && lowestClearance(plane, s) > 0.05) lift = s.position.x;
    });
    expect(lift).toBeGreaterThan(0.5);
    expect(lift).toBeLessThan(25);
    expect(lowestClearance(plane, up)).toBeGreaterThan(2);
    expect(climbRateOf(up)).toBeGreaterThan(1);
    expect(Math.abs(pitchOf(up))).toBeLessThan(40 * DEG);

    const approach = trimmedState(plane);
    let worst = 0;
    const end = fly(plane, {
      ...approach, position: vec3(0, 0, -0.6), velocity: vec3(1.2 * vs, 0, 0.5), thrust: 0,
    }, () => controls(), 9, (_, s) => { worst = Math.max(worst, Math.abs(pitchOf(s))); }, 0.3);
    expect(worst).toBeLessThan(20 * DEG);
    expect(Math.abs(lowestClearance(plane, end))).toBeLessThan(0.003);
    expect(airspeed(end)).toBeLessThan(0.6 * vs);
  });
});

it('is thrown about more by the same gust, and rolls quicker, at 850 mm', () => {
  const upset = (id: string, wind: ReturnType<typeof vec3>) => {
    const { aircraft } = aircraftById(id);
    let state = trimmedState(aircraft);
    // The first push, before the tail has turned any of them into the wind.
    for (let i = 0; i < 0.04 * STEPS_PER_SECOND; i += 1) {
      state = step(aircraft, state, controls({ throttle: 0.5 }), constantWind(wind));
    }
    return state.velocity;
  };
  const updraught = (id: string) => -upset(id, vec3(0, 0, -1)).z;
  const crosswind = (id: string) => upset(id, vec3(0, 3, 0)).y;
  for (const push of [updraught, crosswind]) {
    for (const other of [RANGER_ID, RANGER_1800_ID]) {
      expect(push(RANGER_850_ID)).toBeGreaterThan(1.15 * push(other));
    }
  }
  const roll = (id: string) => {
    const { aircraft } = aircraftById(id);
    return Math.abs(fly(aircraft, trimmedState(aircraft), () => controls({ throttle: 0.5, aileron: 1 }), 0.8).rates.x);
  };
  expect(roll(RANGER_850_ID)).toBeGreaterThan(roll(RANGER_ID));
  expect(roll(RANGER_ID)).toBeGreaterThan(roll(RANGER_1800_ID));
});

it('slows the 1800 down when the flaps come out at the same power', () => {
  const settle = (flap: number) => {
    let speed = 0;
    fly(large, trimmedState(large), (_, s) => controls({
      // A pilot holding level flight.
      throttle: 0.5, flap,
      elevator: Math.max(-1, Math.min(1, 0.25 * climbRateOf(s) * -1 - 0.6 * (pitchOf(s) - trimOf(large).alphaRad))),
    }), 12, (index, s) => { if (index > 10 * STEPS_PER_SECOND) speed += airspeed(s) / (2 * STEPS_PER_SECOND); });
    return speed;
  };
  const clean = settle(0);
  const half = settle(0.5);
  const full = settle(1);
  expect(half).toBeLessThan(clean - 0.5);
  expect(full).toBeLessThan(half - 0.5);
  expect(full).toBeGreaterThan(stallSpeed(large));
});
