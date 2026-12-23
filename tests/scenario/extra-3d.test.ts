/**
 * The Extra 300 flown as a 3D aeroplane (S7 of `odd/tasks/modelos-y-presa.md`): hover, torque roll,
 * harrier, knife edge and tight loops, and the ordinary flying that has to survive them.
 *
 * Everything goes through the public simulation. Each autopilot here is a proportional and rate law on
 * the state, with the sticks held inside their own travel, so what passes is what a pilot's hands could do.
 */
import { describe, expect, it } from 'vitest';

import { maxStaticThrust, stallSpeed, weight, type Aircraft } from '../../src/core/aircraft';
import { aerodynamicMoment, thrustForce, type ControlInputs } from '../../src/core/forces';
import { quatFromAxisAngle, quatMultiply, rotateBodyToWorld, rotateWorldToBody, vec3, type Vec3 } from '../../src/core/frames';
import { restHeight, restingPitchRad } from '../../src/core/ground';
import { initialState, type FlightState } from '../../src/core/simulation';
import { SEA_LEVEL_DENSITY } from '../../src/core/units';
import { composeAircraft } from '../../src/data/config/parts';
import { shapeStick, type StickAxis } from '../../src/io/channels';
import { airspeed, alphaOf, bankAngleOf, climbRateOf, controls, fly, lowestClearance, pitchOf, trimmedState, trimOf } from './harness';

const DEG = 180 / Math.PI;
const EXTRA = 'extra-300-2000';
const ENGINES = (['nitro', 'electric'] as const).map((power) => ({ power, plane: composeAircraft(EXTRA, { power }).aircraft }));
const STILL = vec3(0, 0, 0);
const hold = (value: number): number => Math.max(-1, Math.min(1, value));
const NOSE = vec3(1, 0, 0);

/** Lever that holds the weight on the propeller at rest. */
const hoverLever = (plane: Aircraft): number => {
  const idle = plane.powerplant?.idleThrustFraction ?? 0;
  return (weight(plane) / maxStaticThrust(plane) - idle) / (1 - idle);
};

/** Point the nose along a world direction: elevator and rudder from the error seen in body axes. */
function aim(state: FlightState, direction: Vec3, gain = 1.6, rate = 0.35): { elevator: number; rudder: number } {
  const seen = rotateWorldToBody(state.attitude, direction);
  const length = Math.hypot(direction.x, direction.y, direction.z);
  return {
    elevator: hold((-gain * seen.z) / length - rate * state.rates.y),
    rudder: hold((gain * seen.y) / length - rate * state.rates.z),
  };
}

function hanging(plane: Aircraft, tilt = 0): FlightState {
  return initialState({
    position: vec3(0, 0, -100),
    attitude: quatFromAxisAngle(vec3(0, 1, 0), Math.PI / 2 + tilt),
    thrust: weight(plane),
  });
}

/** Hold the place on the propeller: lean against the drift, and work the lever for height. */
const hovering = (plane: Aircraft, damp = 0.25) => (_: number, s: FlightState): ControlInputs => {
  const lean = (at: number, speed: number) => Math.max(-0.25, Math.min(0.25, -0.05 * at - 0.12 * speed));
  const sink = s.position.z + 100;
  return controls({
    ...aim(s, vec3(lean(s.position.x, s.velocity.x), lean(s.position.y, s.velocity.y), -1)),
    aileron: hold(-damp * s.rates.x),
    throttle: Math.max(0, Math.min(1, hoverLever(plane) + 0.08 * sink + 0.12 * s.velocity.z)),
  });
};

describe.each(ENGINES)('the propeller wash of the Extra 300, $power', ({ plane }) => {
  const at = (stick: Partial<ControlInputs>, thrust: number): Vec3 =>
    aerodynamicMoment(plane, STILL, STILL, controls(stick), SEA_LEVEL_DENSITY, thrust);

  it('gives elevator and rudder a moment at zero airspeed that follows the thrust', () => {
    const full = maxStaticThrust(plane);
    for (const [stick, axis] of [['elevator', 'y'], ['rudder', 'z']] as const) {
      const authority = (thrust: number) => at({ [stick]: 1 }, thrust)[axis] - at({}, thrust)[axis];
      expect(authority(0)).toBe(0);
      expect(authority(full / 2) / authority(full / 4)).toBeCloseTo(2, 6);
      expect(authority(full) / authority(full / 4)).toBeCloseTo(4, 6);
      // At the hover this is a real arm on the tail: ten newtons of it at a metre, at least.
      expect(authority(weight(plane))).toBeGreaterThan(10);
      expect(at({ [stick]: -1 }, full)[axis] - at({}, full)[axis]).toBeCloseTo(-authority(full), 9);
    }
  });

  it('gives the ailerons only part of it, enough to stop the torque and no more than that', () => {
    const thrust = weight(plane);
    const torque = at({}, thrust).x;
    const right = at({ aileron: 1 }, thrust).x;
    expect(torque).toBeLessThan(0);
    expect(right).toBeGreaterThan(0);
    expect(right - torque).toBeLessThan(at({ rudder: 1 }, thrust).z / 2);
  });

  it('has nothing at all at rest with the motor stopped', () => {
    expect(at({ elevator: 1, aileron: 1, rudder: 1 }, 0)).toEqual(vec3(0, 0, 0));
  });
});

describe.each(ENGINES)('3D flight in the Extra 300, $power', ({ plane }) => {
  it('hovers twenty seconds inside a small circle with small corrections, and climbs away', () => {
    let drift = 0;
    let height = 0;
    let stick = 0;
    const fly3d = hovering(plane);
    const end = fly(plane, hanging(plane, 0.12), (i, s) => {
      const sticks = fly3d(i, s);
      if (i > 500) stick = Math.max(stick, Math.abs(sticks.elevator), Math.abs(sticks.rudder));
      return sticks;
    }, 20, (_, s) => {
      drift = Math.max(drift, Math.hypot(s.position.x, s.position.y));
      height = Math.max(height, Math.abs(s.position.z + 100));
    });
    expect(drift).toBeLessThan(3);
    expect(height).toBeLessThan(2);
    expect(stick).toBeLessThan(0.4);
    expect(airspeed(end)).toBeLessThan(1);

    const away = fly(plane, end, (i, s) => ({ ...fly3d(i, s), throttle: 1 }), 2);
    expect(climbRateOf(away)).toBeGreaterThan(6);
    expect(away.position.z).toBeLessThan(end.position.z - 6);
  });

  it('falls out of the hover when the throttle closes', () => {
    const fly3d = hovering(plane);
    const settled = fly(plane, hanging(plane), fly3d, 3);
    const cut = fly(plane, settled, (i, s) => ({ ...fly3d(i, s), elevator: 1, throttle: 0 }), 1);
    expect(climbRateOf(cut)).toBeLessThan(-5);
  });

  it('torque rolls to the left with the ailerons centred, at a rate a pilot can follow', () => {
    const fly3d = hovering(plane, 0);
    let drift = 0;
    const end = fly(plane, hanging(plane), fly3d, 10, (_, s) => { drift = Math.max(drift, Math.hypot(s.position.x, s.position.y)); });
    expect(end.rates.x * DEG).toBeLessThan(-60);
    expect(end.rates.x * DEG).toBeGreaterThan(-240);
    expect(drift).toBeLessThan(5);
  });

  it('comes down in a steady harrier, nose high and below its stalling speed', () => {
    const attitude = 45 / DEG;
    const start = initialState({
      position: vec3(0, 0, -200), velocity: vec3(7, 0, 1),
      attitude: quatFromAxisAngle(vec3(0, 1, 0), attitude), thrust: 0.6 * weight(plane),
    });
    const sinks: number[] = [];
    fly(plane, start, (_, s) => {
      const nose = aim(s, vec3(Math.cos(attitude), 0, -Math.sin(attitude)), 4);
      return controls({
        ...nose, aileron: hold(-1.2 * bankAngleOf(s) - 0.3 * s.rates.x),
        throttle: Math.max(0, Math.min(1, 0.45 + 0.12 * (s.velocity.z - 1.5))),
      });
    }, 12, (i, s) => {
      if (i < 1250) return;
      sinks.push(-climbRateOf(s));
      expect(alphaOf(s) * DEG).toBeGreaterThan(35);
      expect(airspeed(s)).toBeLessThan(stallSpeed(plane));
      expect(Math.abs(bankAngleOf(s)) * DEG).toBeLessThan(10);
    });
    expect(Math.min(...sinks)).toBeGreaterThan(0.3);
    expect(Math.max(...sinks)).toBeLessThan(3);
    expect(Math.max(...sinks) - Math.min(...sinks)).toBeLessThan(0.5);
  });

  /** Fly on the right wing: rudder holds the nose, elevator the heading and aileron the bank. */
  const knife = (noseUp: number, throttle: (s: FlightState) => number, seconds: number, sample: (i: number, s: FlightState) => void) => {
    const speed = 20;
    const start = initialState({
      position: vec3(0, 0, -100), velocity: vec3(speed, 0, 0),
      attitude: quatFromAxisAngle(NOSE, Math.PI / 2), thrust: thrustForce(plane, 0.8, speed),
    });
    return fly(plane, start, (_, s) => controls({
      ...aim(s, vec3(Math.cos(noseUp), 0, -Math.sin(noseUp)), 3, 0.3),
      aileron: hold(-1.5 * (bankAngleOf(s) - Math.PI / 2) - 0.3 * s.rates.x),
      throttle: throttle(s),
    }), seconds, sample);
  };

  it('holds its height on the knife edge, and climbs in it with more rudder', () => {
    let lowest = -Infinity;
    const level = knife(28 / DEG, () => 0.85, 6, (_, s) => {
      lowest = Math.max(lowest, s.position.z);
      expect(Math.abs(bankAngleOf(s) * DEG - 90)).toBeLessThan(15);
    });
    expect(level.position.z).toBeLessThan(-100);
    expect(lowest).toBeLessThan(-97);
    const climb = knife(38 / DEG, () => 1, 6, () => {});
    expect(climbRateOf(climb)).toBeGreaterThan(2);
    expect(climb.position.z).toBeLessThan(-110);
  });

  it('turns over in its own length: a full loop inside twelve metres', () => {
    let turned = 0;
    let top = -Infinity;
    let bottom = Infinity;
    let seconds = 0;
    fly(plane, trimmedState(plane), () => controls({ elevator: turned < 2 * Math.PI ? 1 : 0, throttle: 1 }), 3, (i, s) => {
      if (turned >= 2 * Math.PI) return;
      turned += s.rates.y / 250;
      seconds = i / 250;
      top = Math.max(top, -s.position.z);
      bottom = Math.min(bottom, -s.position.z);
    });
    expect(turned).toBeGreaterThan(2 * Math.PI);
    expect(seconds).toBeLessThan(2.2);
    expect(top - bottom).toBeLessThan(12);
  });

  const rollRate = (aileron: number): number => {
    const start = { ...trimmedState(plane), thrust: thrustForce(plane, 0.6, trimOf(plane).speedMs) };
    let sum = 0;
    fly(plane, start, () => controls({ aileron, throttle: 0.6 }), 1, (i, s) => { if (i > 125) sum += s.rates.x; });
    return (sum / 125) * DEG;
  };

  it('rolls once a second at least with full stick, and half as fast on low rates', () => {
    const low = (axis: StickAxis) => shapeStick(plane, axis, 1, { rate: { [axis]: 'low' } });
    expect(rollRate(1)).toBeGreaterThan(330);
    expect(rollRate(1)).toBeLessThan(450);
    expect(rollRate(low('aileron'))).toBeGreaterThan(110);
    expect(rollRate(low('aileron'))).toBeLessThan(190);
  });
});

describe.each(ENGINES)('ordinary flying in the Extra 300, $power', ({ plane }) => {
  const low = (axis: StickAxis, raw: number) => shapeStick(plane, axis, raw, { rate: { [axis]: 'low' } });

  it('flies level hands off in the cruise', () => {
    const trim = trimOf(plane);
    const end = fly(plane, trimmedState(plane), () => controls({ throttle: trim.throttle }), 30);
    // The nitro one climbs a little as it burns its fuel; the battery weighs the same all along.
    expect(Math.abs(end.position.z + 400)).toBeLessThan(plane.powerplant!.fuelMassKg > 0 ? 0.6 : 0.1);
    expect(Math.abs(bankAngleOf(end)) * DEG).toBeLessThan(0.5);
    expect(airspeed(end)).toBeCloseTo(trim.speedMs, 1);
  });

  it('does not stall on half of the low-rate elevator', () => {
    let highest = 0;
    fly(plane, trimmedState(plane), () => controls({ elevator: low('elevator', 0.5), throttle: 0.6 }), 1.5,
      (_, s) => { highest = Math.max(highest, alphaOf(s)); });
    expect(highest).toBeLessThan(plane.lift.alphaStall);
  });

  it('drops its nose out of a stall and flies on with the sticks centred', () => {
    const start = trimmedState(plane);
    let stalled = false;
    const slow = fly(plane, start, (_, s) => controls({ elevator: hold(3 * (0.5 - pitchOf(s)) - 0.4 * s.rates.y), throttle: 0 }), 4,
      (_, s) => { stalled ||= alphaOf(s) > plane.lift.alphaStall; });
    expect(stalled).toBe(true);
    const after = fly(plane, slow, () => controls({ throttle: 0.5 }), 3);
    expect(alphaOf(after)).toBeLessThan(plane.lift.alphaStall / 2);
    expect(Math.abs(bankAngleOf(after)) * DEG).toBeLessThan(10);
    // Measured 24 m with nitro and 30 m on the battery, from a stall held to the end with the motor idling.
    expect(after.position.z - slow.position.z).toBeLessThan(35);
  });

  it('runs straight down the strip at full throttle with the sticks centred', () => {
    const start = initialState({
      position: vec3(0, 0, -restHeight(plane)), attitude: quatFromAxisAngle(vec3(0, 1, 0), restingPitchRad(plane)),
    });
    const end = fly(plane, start, () => controls({ throttle: 1 }), 4);
    expect(end.position.x).toBeGreaterThan(50);
    expect(Math.abs(end.position.y)).toBeLessThan(0.5);
  });

  it('takes off with the wings nearly level and small sticks', () => {
    const stall = stallSpeed(plane);
    const start = initialState({ position: vec3(0, 0, -plane.gear.axleHeightBelowCg - plane.gear.wheelRadius) });
    let bank = 0;
    const end = fly(plane, start, (_, s) => controls({
      throttle: 0.7, elevator: airspeed(s) > stall ? low('elevator', hold(1.5 * (0.2 - pitchOf(s)))) : 0,
      aileron: lowestClearance(plane, s) > 0.05 ? low('aileron', hold(-bankAngleOf(s))) : 0,
    }), 6, (_, s) => { bank = Math.max(bank, Math.abs(bankAngleOf(s))); });
    expect(lowestClearance(plane, end)).toBeGreaterThan(5);
    expect(bank * DEG).toBeLessThan(10);
  });

  it('lands softly from a normal glide path', () => {
    const vs = stallSpeed(plane);
    const pitch = 0.05;
    const start = initialState({
      position: vec3(0, 0, -6), velocity: vec3(1.35 * vs, 0, 1),
      attitude: quatMultiply(quatFromAxisAngle(vec3(0, 1, 0), pitch), quatFromAxisAngle(NOSE, 0)),
      thrust: 0.05 * weight(plane),
    });
    let touch: number | undefined;
    const end = fly(plane, start, (_, s) => {
      const height = lowestClearance(plane, s);
      const want = Math.min(1.2, 0.1 + 0.35 * height);
      return controls({
        throttle: 0,
        elevator: touch === undefined ? low('elevator', hold(0.9 * (s.velocity.z - want) + 2 * (0.14 - alphaOf(s)) - 0.25 * s.rates.y)) : 0,
      });
    }, 12, (_, s) => { if (touch === undefined && lowestClearance(plane, s) < 0.002) touch = s.velocity.z; }, 0.2);
    expect(touch).toBeDefined();
    expect(touch!).toBeLessThan(0.8);
    expect(airspeed(end)).toBeLessThan(0.7 * vs);
    expect(Math.abs(bankAngleOf(end)) * DEG).toBeLessThan(5);
    expect(rotateBodyToWorld(end.attitude, NOSE).x).toBeGreaterThan(0.9);
  });
});
