/** The F-16's flight: a long run, speed, a high angle of attack and a landing with power on. */
import { expect, it } from 'vitest';
import { stallSpeed, thrustAvailableNewtons } from '../../src/core/aircraft';
import { SEA_LEVEL_DENSITY } from '../../src/core/units';
import { dragForce, liftCoefficient } from '../../src/core/aero';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';
import { AIRCRAFT_REGISTRY, F16_ID, aircraftById } from '../../src/data/aircraft/registry';
import { airspeed, alphaOf, bankAngleOf, climbRateOf, controls, fly, groundedState, lowestClearance, pitchOf, trimmedState, trimOf } from './harness';

const f16 = aircraftById(F16_ID).aircraft;
const vs = stallSpeed(f16);
const clamp = (v: number, low = -1, high = 1) => Math.min(high, Math.max(low, v));

it('trims in cruise and flies level with the sticks alone', () => {
  const trim = trimOf(f16);
  expect(trim.speedMs).toBeGreaterThan(21);
  expect(trim.speedMs).toBeLessThan(27);
  const end = fly(f16, trimmedState(f16), () => controls({ throttle: trim.throttle }), 30);
  expect(end.position.z).toBeCloseTo(-400, 1);
  expect(bankAngleOf(end)).toBeCloseTo(0, 6);
});

function takeoff() {
  let run = 0;
  const end = fly(f16, groundedState(f16), (_, s) => controls({ throttle: 1,
    elevator: airspeed(s) > 1.05 * vs ? clamp(3 * (.35 - pitchOf(s))) : 0 }), 6, (_, s) => {
    if (run === 0 && lowestClearance(f16, s) > .02) run = s.position.x;
  });
  return { run, end };
}

it('needs a longer takeoff run than any propeller, and still leaves from a 58 m pitch', () => {
  const { run, end } = takeoff();
  expect(run).toBeGreaterThan(15);
  expect(run).toBeLessThan(25);
  expect(-end.position.z).toBeGreaterThan(8);
  expect(end.position.x).toBeLessThan(110);
  expect(Math.abs(bankAngleOf(end))).toBeLessThan(.01);
});

it('is the fastest of the hangar in level flight', () => {
  const top = (aircraft: typeof f16) => {
    let held = 0;
    return airspeed(fly(aircraft, trimmedState(aircraft), (_, s) => {
      held += -climbRateOf(s) / 250;
      return controls({ throttle: 1, elevator: clamp(-.12 * climbRateOf(s) + .1 * held) });
    }, 30));
  };
  const jet = top(f16);
  expect(jet).toBeGreaterThan(32);
  expect(jet).toBeLessThan(36.5);
  for (const { id, aircraft } of AIRCRAFT_REGISTRY) if (id !== F16_ID) expect(jet, id).toBeGreaterThan(top(aircraft));
});

it('keeps its lift at angles where every other wing has let go, and pays for it in drag', () => {
  expect(vs).toBeGreaterThan(10);
  expect(vs).toBeLessThan(12);
  const angle = .4;
  expect(liftCoefficient(f16, angle)).toBeCloseTo(f16.lift.clMax, 6);
  for (const { id, aircraft } of AIRCRAFT_REGISTRY) {
    if (id !== F16_ID) expect(aircraft.lift.alphaStall, id).toBeLessThan(angle);
  }
  // Slow with the nose high it needs more thrust than in cruise.
  const level = (speed: number) => {
    const lift = 2 * f16.mass.allUpMass * 9.80665 / (SEA_LEVEL_DENSITY * f16.geometry.wingArea * speed ** 2);
    return dragForce(f16, (lift - f16.lift.cl0) / f16.lift.clAlphaPerRad, speed);
  };
  expect(level(1.05 * vs)).toBeGreaterThan(1.2 * level(1.7 * vs));
});

it('comes out of the stall when the stick is let go', () => {
  const { throttle } = trimOf(f16);
  let highest = 0;
  const slow = fly(f16, trimmedState(f16), (_, s) => controls({ elevator: clamp(4 * (.42 - pitchOf(s))) }), 4, (_, s) => { highest = Math.max(highest, alphaOf(s)); });
  expect(highest).toBeGreaterThan(.3);
  expect(airspeed(slow)).toBeLessThan(1.1 * vs);
  const out = fly(f16, slow, () => controls({ throttle }), 8);
  expect(Math.abs(alphaOf(out))).toBeLessThan(.12);
  expect(airspeed(out)).toBeGreaterThan(1.4 * vs);
});

/** Down a glide path at 1.3 times the stall with the lever holding it, and a flare over the ground. */
function approach(lever: (s: FlightState) => number) {
  const speed = 1.3 * vs, slope = .07;
  let sink = 0, touched = false;
  const start = initialState({ position: vec3(0, 0, -12), velocity: vec3(speed * Math.cos(slope), 0, speed * Math.sin(slope)),
    attitude: quatFromAxisAngle(vec3(0, 1, 0), .14), thrust: thrustAvailableNewtons(f16, .5, speed) });
  const end = fly(f16, start, (_, s) => {
    const height = lowestClearance(f16, s);
    const wanted = height < 1 ? .2 : .13;
    return controls({ throttle: touched ? 0 : lever(s), elevator: touched ? 0 : clamp(4 * (wanted - pitchOf(s)) - .4 * s.rates.y) });
  }, 20, (_, s) => {
    if (!touched) sink = -climbRateOf(s);
    if (lowestClearance(f16, s) < .002) touched = true;
  }, .3);
  return { end, sink, touched };
}

/** The lever that keeps one metre per second of descent. */
const powered = (s: FlightState) => clamp(.25 + .15 * (s.velocity.z - 1), 0, 1);

it('lands with some power on and rolls out straight', () => {
  const { end, sink, touched } = approach(powered);
  expect(touched).toBe(true);
  expect(sink).toBeLessThan(1.2);
  expect(Math.abs(lowestClearance(f16, end))).toBeLessThan(.003);
  expect(airspeed(end)).toBeLessThan(.6 * vs);
  expect(Math.abs(bankAngleOf(end))).toBeLessThan(.02);
});

it('hits hard on the same approach with the lever closed', () => {
  expect(approach(() => 0).sink).toBeGreaterThan(2 * approach(powered).sink);
});
