import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  inertiaTensor, maxStaticThrust, stallSpeed, validateAircraft, weight, type Aircraft,
} from '../../src/core/aircraft';
import { createDamageState, stepWithDamage } from '../../src/core/damage';
import { NEUTRAL_CONTROLS, thrustForce } from '../../src/core/forces';
import { RIGHT, quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { restHeight, restingPitchRad } from '../../src/core/ground';
import { FUEL_LABEL, engineCondition, weighed, type EngineSwitches } from '../../src/core/powerplant';
import { FIXED_STEP_SECONDS, initialState, step, type FlightState } from '../../src/core/simulation';
import { trimPoint } from '../../src/core/trim';
import {
  AIRCRAFT_REGISTRY, EXTRA_ID, J3_ID, PA18_ID, PA18_V2_ID, RANGER_1800_ID, RANGER_850_ID, RANGER_ID, T28_ID, aircraftById,
} from '../../src/data/aircraft/registry';
import { aircraftForConfiguration } from '../../src/data/config';
import { applyPowerplant, availablePowerplants, factoryPowerplant } from '../../src/data/config/powerplants';

function payload(id: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`../../src/data/aircraft/${id}.json`, import.meta.url), 'utf8')) as Record<string, unknown>;
}
const built = (id: string, power: 'electric' | 'nitro') => validateAircraft(applyPowerplant(id, payload(id), power));
const NITRO_IDS = [RANGER_ID, RANGER_1800_ID, PA18_ID, PA18_V2_ID, J3_ID, EXTRA_ID];
const stick = (throttle: number, more: EngineSwitches = {}) => ({ ...NEUTRAL_CONTROLS, throttle, ...more });

/** Level at the trim speed, 400 m up, with the thrust its lever gives there. */
function cruising(plane: Aircraft, throttle: number, used?: number): FlightState {
  const speed = trimPoint(plane).speedMs;
  return initialState({
    position: vec3(0, 0, -400), velocity: vec3(speed, 0, 0), thrust: thrustForce(plane, throttle, speed),
    ...(used === undefined ? {} : { engine: { used, flooded: false } }),
  });
}
function run(plane: Aircraft, start: FlightState, controls: ReturnType<typeof stick>, seconds: number): FlightState {
  let state = start;
  for (let i = 0; i < Math.round(seconds / FIXED_STEP_SECONDS); i++) state = step(plane, state, controls);
  return state;
}
const strip = (plane: Aircraft) => initialState({
  position: vec3(0, 0, -restHeight(plane)), attitude: quatFromAxisAngle(RIGHT, restingPitchRad(plane)),
});

describe('which powerplants an aircraft offers', () => {
  it('offers both on the approved airframes and one on the rest', () => {
    for (const id of [RANGER_ID, RANGER_1800_ID, PA18_ID, PA18_V2_ID, J3_ID]) {
      expect(availablePowerplants(id)).toEqual(['electric', 'nitro']);
      expect(factoryPowerplant(id)).toBe('electric');
    }
    expect(availablePowerplants(EXTRA_ID)).toEqual(['electric', 'nitro']);
    expect(factoryPowerplant(EXTRA_ID)).toBe('nitro');
    for (const id of [RANGER_850_ID, T28_ID]) {
      expect(availablePowerplants(id)).toEqual(['electric']);
      expect(factoryPowerplant(id)).toBe('electric');
      expect(() => applyPowerplant(id, payload(id), 'nitro')).toThrow(`"${id}" has no nitro powerplant`);
    }
    expect(() => availablePowerplants('nadie')).toThrow('"nadie"');
  });

  it('flies the factory engine from the registry', () => {
    for (const { id, aircraft } of AIRCRAFT_REGISTRY) {
      expect(aircraft).toEqual(built(id, factoryPowerplant(id)));
      expect(aircraft.powerplant?.kind).toBe(factoryPowerplant(id));
    }
  });

  it('leaves the payload it is given alone and refuses to stack engines', () => {
    const source = payload(PA18_ID);
    const before = JSON.stringify(source);
    const nitro = applyPowerplant(PA18_ID, source, 'nitro');
    expect(JSON.stringify(source)).toBe(before);
    expect(applyPowerplant(PA18_ID, source, 'electric')).toEqual(source);
    expect(() => applyPowerplant(PA18_ID, nitro, 'nitro')).toThrow('factory electric payload');
  });

  it('gives the existing nitro configuration the same engine', () => {
    expect(aircraftForConfiguration('foam-nitro-tricycle')).toEqual(built(RANGER_ID, 'nitro'));
  });

  it('gives each airframe its own voice', () => {
    const voice = (id: string, power: 'electric' | 'nitro') => built(id, power).powerplant?.voice;
    expect(voice(RANGER_ID, 'electric')).toBe('outrunner');
    expect(voice(RANGER_ID, 'nitro')).toBe('two-stroke');
    expect(voice(RANGER_1800_ID, 'nitro')).toBe('two-stroke');
    expect(voice(PA18_ID, 'nitro')).toBe('four-stroke');
    expect(voice(PA18_V2_ID, 'nitro')).toBe('four-stroke');
    expect(voice(J3_ID, 'nitro')).toBe('four-stroke');
    expect(voice(EXTRA_ID, 'nitro')).toBe('aerobatic');
    expect(voice(T28_ID, 'electric')).toBe('radial');
  });

  it('marks every figure as an estimate with its basis', () => {
    for (const id of NITRO_IDS) for (const power of ['electric', 'nitro'] as const) {
      const plane = built(id, power);
      expect(plane.powerplant?.provenance).toBe('estimated');
      expect(plane.powerplant?.assumption).toMatch(/provisional/i);
    }
  });
});

describe('nitro thrust and mass', () => {
  it('has more pull and more weight than the electric one with the tank full', () => {
    const ratio = (plane: Aircraft) => maxStaticThrust(plane) / weight(plane);
    expect(ratio(built(RANGER_ID, 'nitro'))).toBeCloseTo(1.15, 6);
    for (const id of NITRO_IDS) {
      const electric = built(id, 'electric');
      const nitro = built(id, 'nitro');
      expect(nitro.mass.allUpMass).toBeGreaterThan(electric.mass.allUpMass * 1.05);
      if (id === EXTRA_ID) expect(ratio(nitro)).toBeCloseTo(ratio(electric), 6);
      else expect(ratio(nitro) / ratio(electric)).toBeCloseTo(1.15 / 0.93, 1);
      // The same propeller makes that pull by turning faster, with the square root of the thrust.
      expect(nitro.thrust.designRpm / electric.thrust.designRpm)
        .toBeCloseTo(Math.sqrt(maxStaticThrust(nitro) / maxStaticThrust(electric)), 2);
    }
  });

  it('keeps the mass distribution and the total together, full and empty', () => {
    for (const id of NITRO_IDS) {
      const full = built(id, 'nitro');
      const empty = weighed(full, { used: 1, flooded: false });
      for (const plane of [full, empty]) {
        expect(plane.pointMasses.items.reduce((sum, item) => sum + item.mass, 0)).toBeCloseTo(plane.mass.allUpMass, 9);
      }
      const fuel = full.powerplant!.fuelMassKg;
      expect(full.mass.allUpMass - empty.mass.allUpMass).toBeCloseTo(fuel, 12);
      const tank = full.pointMasses.items.find((item) => item.label === FUEL_LABEL)!;
      expect(inertiaTensor(full).iyy - inertiaTensor(empty).iyy).toBeCloseTo(fuel * tank.offset.x ** 2, 12);
    }
  });

  it('loads an already loaded airframe without adding the engine twice', () => {
    const nitro = built(RANGER_ID, 'nitro');
    expect(validateAircraft(JSON.parse(JSON.stringify({ ...nitro, gear: payload(RANGER_ID).gear }))).mass).toEqual(nitro.mass);
  });

  it('refuses a powerplant that cannot be one', () => {
    const broken = (patch: Record<string, unknown>) => () => {
      const source = payload(RANGER_ID);
      validateAircraft({ ...source, powerplant: { ...(source.powerplant as object), ...patch } });
    };
    expect(broken({ kind: 'steam' })).toThrow('powerplant kind');
    expect(broken({ voice: 'kazoo' })).toThrow('voice "kazoo"');
    expect(broken({ fullThrottleSeconds: 0 })).toThrow('fullThrottleSeconds');
    expect(broken({ fuelMassKg: -1 })).toThrow('fuelMassKg');
    expect(broken({ idleThrustFraction: 1 })).toThrow('idleThrustFraction');
    expect(broken({ lateThrustLoss: 1 })).toThrow('lateThrustLoss');
    expect(broken({ idleLagFactor: 0.5 })).toThrow('idleLagFactor');
    expect(broken({ assumption: '' })).toThrow('states no assumption');
  });
});

describe('fuel', () => {
  it('lasts about eight minutes at full throttle and longer at half', () => {
    for (const id of NITRO_IDS) {
      const plane = built(id, 'nitro');
      const full = run(plane, cruising(plane, 1), stick(1), 10).engine!.used;
      expect(10 / full / 60).toBeCloseTo(8, 1);
      expect(run(plane, cruising(plane, 0.5), stick(0.5), 10).engine!.used).toBeLessThan(full * 0.65);
      expect(run(plane, cruising(plane, 0), stick(0), 10).engine!.used).toBeGreaterThan(0);
    }
  });

  it('makes the aircraft lighter: less weight on the same wing climbs', () => {
    const plane = built(RANGER_ID, 'nitro');
    const throttle = trimPoint(plane).throttle;
    const climb = (used: number) => -run(plane, cruising(plane, throttle, used), stick(throttle), 5).position.z;
    expect(climb(0.9)).toBeGreaterThan(climb(0) + 1);
  });

  it('stops the engine for good when the tank is empty, and the aircraft glides', () => {
    const plane = built(RANGER_ID, 'nitro');
    let state = run(plane, cruising(plane, 1, 0.999), stick(1), 3);
    expect(state.engine).toEqual({ used: 1, flooded: false });
    expect(engineCondition(plane, state.engine)).toBe('empty');
    expect(state.thrust).toBeLessThan(0.05);
    const height = -state.position.z;
    state = run(plane, state, stick(1), 20);
    expect(state.thrust).toBeLessThan(1e-6);
    expect(-state.position.z).toBeLessThan(height);
    expect(Math.hypot(state.velocity.x, state.velocity.z)).toBeGreaterThan(6);
  });

  it('cuts every electric motor when its battery is spent, on every airframe', () => {
    for (const { id } of AIRCRAFT_REGISTRY) {
      const plane = built(id, 'electric');
      let state = run(plane, cruising(plane, 1, 0.9999), stick(1), 3);
      expect(state.engine, id).toEqual({ used: 1, flooded: false });
      expect(engineCondition(plane, state.engine), id).toBe('empty');
      state = run(plane, state, stick(1), 5);
      expect(state.thrust, id).toBeLessThan(1e-3);
    }
  });

  it('is part of the state: the same start and sticks burn the same fuel', () => {
    const plane = built(PA18_ID, 'nitro');
    const halfway = run(plane, cruising(plane, 0.7), stick(0.7), 2);
    expect(run(plane, halfway, stick(0.4), 2)).toEqual(run(plane, halfway, stick(0.4), 2));
    expect(run(plane, cruising(plane, 0.7), stick(0.7), 2)).toEqual(halfway);
  });
});

describe('idle and response', () => {
  it('keeps pulling at idle in the air but does not pull the aircraft off its wheels', () => {
    for (const id of NITRO_IDS) {
      const plane = built(id, 'nitro');
      const speed = trimPoint(plane).speedMs;
      expect(thrustForce(plane, 0, speed * 0.8)).toBeGreaterThan(0.005 * weight(plane));
      expect(thrustForce(built(id, 'electric'), 0, speed)).toBe(0);
      // Nearly dry is the lightest the wheels ever carry with the engine still turning.
      const standing = run(plane, { ...strip(plane), engine: { used: 0.98, flooded: false } }, stick(0), 8);
      expect(standing.engine!.used).toBeLessThan(1);
      expect(Math.hypot(standing.velocity.x, standing.velocity.y)).toBeLessThan(0.02);
    }
  });

  it('touches down at idle and stops with the brakes, further on than the electric one', () => {
    const roll = (plane: Aircraft, brakes: number, seconds: number) => {
      let state: FlightState = { ...strip(plane), velocity: vec3(1.1 * stallSpeed(plane), 0, 0) };
      state = { ...state, thrust: thrustForce(plane, 0, state.velocity.x) };
      for (let i = 0; i < seconds * 250; i++) state = step(plane, state, stick(0), undefined, brakes);
      return state;
    };
    for (const id of NITRO_IDS) {
      const stopped = roll(built(id, 'nitro'), 0.5, 9);
      expect(Math.abs(stopped.velocity.x), id).toBeLessThan(0.05);
      expect(stopped.position.x).toBeLessThan(35);
      expect(roll(built(id, 'nitro'), 0, 9).position.x).toBeGreaterThan(roll(built(id, 'electric'), 0, 9).position.x * 1.1);
    }
  });

  it('stops when the ignition is cut, which a closed lever does not do', () => {
    const plane = built(RANGER_ID, 'nitro');
    const idling = run(plane, cruising(plane, 0.5), stick(0), 4);
    const cut = run(plane, cruising(plane, 0.5), stick(0, { ignition: false }), 4);
    expect(idling.thrust).toBeGreaterThan(0.1);
    expect(cut.thrust).toBeLessThan(1e-3);
    expect(run(plane, cut, stick(0, { ignition: false }), 1).engine).toBe(cut.engine);
  });

  it('answers later from idle than from half power, and much later than the electric one', () => {
    const plane = built(RANGER_ID, 'nitro');
    const reach = (aircraft: Aircraft, from: number) => {
      let state = cruising(aircraft, from);
      const goal = () => thrustForce(aircraft, 1, Math.hypot(state.velocity.x, state.velocity.z));
      const first = state.thrust;
      let steps = 0;
      while (state.thrust < first + 0.63 * (goal() - first)) { state = step(aircraft, state, stick(1)); steps++; }
      return steps * FIXED_STEP_SECONDS;
    };
    expect(reach(plane, 0)).toBeGreaterThan(reach(plane, 0.5) * 1.3);
    expect(reach(plane, 0)).toBeGreaterThan(0.4);
    expect(reach(plane, 0)).toBeLessThan(1.2);
    expect(reach(built(RANGER_ID, 'electric'), 0)).toBeLessThan(0.05);
  });
});

describe('flooding', () => {
  const plane = built(RANGER_ID, 'nitro');
  const slam = stick(1, { canFlood: true });

  it('never happens with the option off, however abrupt the lever', () => {
    let state = cruising(plane, 0);
    for (let i = 0; i < 20; i++) state = run(plane, state, stick(i % 2 ? 0 : 1), 1.5);
    expect(state.engine?.flooded).toBe(false);
  });

  it('happens on a slam from idle with the option on, the same way every time', () => {
    const once = run(plane, cruising(plane, 0), slam, 2);
    expect(once.engine?.flooded).toBe(true);
    expect(once.thrust).toBeLessThan(0.01);
    expect(engineCondition(plane, once.engine)).toBe('flooded');
    expect(run(plane, cruising(plane, 0), slam, 2)).toEqual(once);
  });

  it('forgives a lever opened over a second, and an opening from half power', () => {
    let state = cruising(plane, 0);
    for (let i = 1; i <= 250; i++) state = step(plane, state, stick(i / 250, { canFlood: true }));
    expect(run(plane, state, slam, 2).engine?.flooded).toBe(false);
    expect(run(plane, cruising(plane, 0.5), slam, 2).engine?.flooded).toBe(false);
  });

  it('starts again only on the ground, stopped, with the lever at idle', () => {
    const flooded = { used: 0.3, flooded: true };
    const idle = stick(0, { canFlood: true });
    expect(run(plane, cruising(plane, 0, 0.3), slam, 1).engine?.flooded).toBe(true);
    expect(run(plane, { ...cruising(plane, 0), engine: flooded }, idle, 2).engine?.flooded).toBe(true);
    const parked = { ...strip(plane), engine: flooded };
    expect(run(plane, parked, slam, 1).engine?.flooded).toBe(true);
    expect(run(plane, { ...parked, velocity: vec3(5, 0, 0) }, idle, 0.1).engine?.flooded).toBe(true);
    const restarted = run(plane, parked, idle, 0.1).engine!;
    expect(restarted.flooded).toBe(false);
    expect(restarted.used).toBeGreaterThanOrEqual(0.3);
  });

  it('cannot happen to an electric motor', () => {
    const electric = built(RANGER_ID, 'electric');
    expect(run(electric, cruising(electric, 0), slam, 2).engine?.flooded).toBe(false);
  });
});

describe('battery', () => {
  const plane = built(RANGER_ID, 'electric');
  const bare = (id: string) => {
    const source = payload(id);
    delete source.powerplant;
    return validateAircraft(source);
  };
  const flown = (state: FlightState) => { const { engine: _used, ...rest } = state; return rest; };

  it('flies bit for bit as without a battery until its last fifth', () => {
    for (const id of [RANGER_ID, RANGER_850_ID, RANGER_1800_ID, PA18_ID, PA18_V2_ID, J3_ID, T28_ID, EXTRA_ID]) {
      const model = built(id, 'electric');
      const old = bare(id);
      for (const used of [undefined, 0.75]) {
        const sticks = { ...stick(0.8), elevator: 0.1, aileron: 0.05 };
        let a = cruising(model, 0.8, used);
        let b = cruising(old, 0.8);
        for (let i = 0; i < 1000; i++) { a = step(model, a, sticks); b = step(old, b, sticks); }
        expect(a.engine!.used).toBeLessThan(0.8);
        expect(flown(a)).toEqual(b);
      }
    }
  });

  it('then loses some thrust gently until it is spent, which cuts the motor', () => {
    const thrust = (used: number, model = plane) => {
      const start = cruising(model, 1, used);
      return run(model, start, stick(1), 0.2).thrust / run(bare(RANGER_ID), cruising(bare(RANGER_ID), 1), stick(1), 0.2).thrust;
    };
    expect(thrust(0.85)).toBeLessThan(1);
    expect(thrust(0.85)).toBeGreaterThan(0.97);
    expect(thrust(0.95)).toBeLessThan(thrust(0.85));
    expect(thrust(0.998)).toBeGreaterThan(0.7);
    expect(thrust(0.998)).toBeLessThan(0.9);
    expect(engineCondition(plane, { used: 0.998, flooded: false })).toBe('running');
    expect(thrust(1)).toBeLessThan(0.05);
    expect(engineCondition(plane, { used: 1, flooded: false })).toBe('empty');
    expect(weighed(plane, { used: 1, flooded: false })).toBe(plane);
  });

  it('keeps the T-28 at its present thrust while it has any charge', () => {
    const trojan = built(T28_ID, 'electric');
    expect(flown(run(trojan, cruising(trojan, 1, 0.95), stick(1), 4))).toEqual(run(bare(T28_ID), cruising(trojan, 1), stick(1), 4));
  });

  it('uses the published five minutes of the smallest Ranger in mixed flight', () => {
    const small = built(RANGER_850_ID, 'electric');
    const used = run(small, cruising(small, 0.6), stick(0.6), 10).engine!.used;
    expect(10 / used / 60).toBeCloseTo(5, 0);
    expect(run(small, cruising(small, 0), stick(0), 10).engine!.used).toBe(0);
  });
});

describe('damage and the engine', () => {
  it('stops the combustion engine when the propeller is gone', () => {
    const plane = built(RANGER_ID, 'nitro');
    const damage = Object.freeze({ ...createDamageState(), propeller: 1 });
    let state = cruising(plane, 0.5);
    for (let i = 0; i < 500; i++) state = stepWithDamage(plane, state, stick(0), damage).state;
    expect(state.thrust).toBe(0);
    expect(state.engine!.used).toBe(0);
  });
});
