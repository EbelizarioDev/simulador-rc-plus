/** The retractable gear (S2 of `odd/tasks/modelos-y-presa.md`): where it is, when it may move and what that does. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { validateAircraft, type Aircraft } from '../../src/core/aircraft';
import { createDamageState, hasCriticalDamage, hasLostPropeller, stepWithDamage } from '../../src/core/damage';
import { NEUTRAL_CONTROLS, type ControlInputs } from '../../src/core/forces';
import { magnitude } from '../../src/core/frames';
import { gearAt, hasRetracts } from '../../src/core/gear';
import { clearances, contactOffsets, restHeight, resolveGround, ROLLING_FREE } from '../../src/core/ground';
import { step, type FlightState } from '../../src/core/simulation';
import { trimPoint } from '../../src/core/trim';
import { stripState } from '../../src/app/flight';
import { readingsFrom } from '../../src/app/readings';
import { STILL_AIR } from '../../src/core/atmosphere';
import { trimmedState } from '../scenario/harness';

const payload = (id: string) => JSON.parse(readFileSync(new URL(`../../src/data/aircraft/${id}.json`, import.meta.url), 'utf8'));
const mustang = validateAircraft(payload('p51d-1450'));
const others = ['ranger-v2-1220', 'pa18-super-cub-1700', 'extra-300-2000', 'j3-1300', 't28-1400', 'ranger-850', 'ranger-1800', 'p51d-800'];

const UP: ControlInputs = { ...NEUTRAL_CONTROLS, gearUp: true };
function run(aircraft: Aircraft, state: FlightState, controls: ControlInputs, seconds: number): FlightState {
  for (let i = 0; i < Math.round(seconds * 250); i++) state = step(aircraft, state, controls);
  return state;
}
const high = (): FlightState => trimmedState(mustang);
const cruise = { ...UP, throttle: trimPoint(mustang).throttle };

describe('the gear’s travel', () => {
  it('starts down, takes its own time and reaches both ends exactly', () => {
    expect(gearAt(high())).toBe(1);
    const { travelSeconds } = mustang.gear.retract!;
    const half = run(mustang, high(), cruise, travelSeconds / 2);
    expect(half.gear).toBeCloseTo(.5, 2);
    const up = run(mustang, half, cruise, travelSeconds / 2 + .05);
    expect(up.gear).toBe(0);
    expect(run(mustang, up, { ...cruise, gearUp: false }, travelSeconds + .05).gear).toBe(1);
  });

  it('does not leave the ground position while the aircraft stands on it', () => {
    const parked = run(mustang, stripState(mustang), UP, 3);
    expect(parked.gear).toBe(1);
    expect(clearances(mustang, parked).mainLeft).toBeCloseTo(0, 4);
    // Rolling with the tail up is still standing on the mains.
    const rolling = run(mustang, stripState(mustang), { ...UP, throttle: .4 }, 1);
    expect(rolling.gear).toBe(1);
  });

  it('holds instead of lifting an aircraft that lies on its belly', () => {
    const up = run(mustang, high(), cruise, 5);
    const lying: FlightState = { ...up, gear: 0, thrust: 0, velocity: { x: 0, y: 0, z: 0 }, rates: { x: 0, y: 0, z: 0 },
      position: { x: 0, y: 0, z: -.13 } };
    const after = run(mustang, lying, NEUTRAL_CONTROLS, 5);
    expect(after.gear).toBeLessThan(1);
    expect(-after.position.z).toBeLessThan(.16);
  });
});

describe('the gear up', () => {
  it('drags less, by the share the file declares', () => {
    const state = high();
    const down = step(mustang, state, cruise), up = step(mustang, { ...state, gear: 0 }, cruise);
    const gained = magnitude(up.velocity) - magnitude(down.velocity);
    expect(gained).toBeGreaterThan(0);
    const q = .5 * 1.225 * magnitude(state.velocity) ** 2 * mustang.geometry.wingArea;
    const { cd0Share } = mustang.gear.retract!;
    expect(gained).toBeCloseTo(q * mustang.drag.cd0 * cd0Share / mustang.mass.allUpMass / 250, 5);
  });

  it('is faster over half a minute at the same throttle', () => {
    const controls = { ...NEUTRAL_CONTROLS, throttle: .8 };
    const level = (gearUp: boolean) => {
      let state = { ...high(), gear: gearUp ? 0 : 1 };
      for (let i = 0; i < 30 * 250; i++) {
        // Hold the height so that the drag shows as speed and not as climb.
        const elevator = Math.max(-1, Math.min(1, .05 * (state.position.z + 400) + .2 * state.velocity.z));
        state = step(mustang, state, { ...controls, gearUp, elevator }) as typeof state;
      }
      return magnitude(state.velocity);
    };
    expect(level(true)).toBeGreaterThan(level(false) + .5);
  });

  it('has no wheel to stand on: nothing touches where the wheels would', () => {
    const height = restHeight(mustang);
    const state: FlightState = { ...stripState(mustang), gear: 0 };
    expect(-state.position.z).toBeCloseTo(height, 9);
    const next = step(mustang, state, UP);
    // Free fall: the legs hold nothing.
    expect(next.velocity.z).toBeCloseTo(9.80665 / 250, 4);
    const contact = resolveGround(mustang, { ...state, velocity: { x: 0, y: 0, z: 1 } }, ROLLING_FREE, 1 / 250);
    expect(contact.inContact, 'the same pose with the legs down does stand').toBe(true);
  });

  it('reads the height from the belly', () => {
    const at = { ...high(), position: { x: 0, y: 0, z: -10 }, attitude: { w: 1, x: 0, y: 0, z: 0 } };
    const read = (gear: number) => readingsFrom(mustang, { ...at, gear }, NEUTRAL_CONTROLS, 0, STILL_AIR).altitude;
    expect(read(1)).toBeCloseTo(10 - contactOffsets(mustang).mainLeft.z, 9);
    expect(read(0)).toBeCloseTo(10 - mustang.gear.retract!.bellyDropM, 9);
  });
});

describe('a belly landing', () => {
  const land = (sink: number) => {
    let state: FlightState = { ...stripState(mustang), gear: 0, position: { x: 0, y: 0, z: -.3 },
      attitude: { w: 1, x: 0, y: 0, z: 0 }, velocity: { x: 12, y: 0, z: sink } };
    let damage = createDamageState();
    for (let i = 0; i < 6 * 250 && !hasCriticalDamage(damage); i++) ({ state, damage } = stepWithDamage(mustang, state, UP, damage));
    return { state, damage };
  };

  it('breaks the propeller, slides to a stop and leaves the rest in one piece', () => {
    const { state, damage } = land(.4);
    expect(hasLostPropeller(damage)).toBe(true);
    expect(hasCriticalDamage(damage)).toBe(false);
    expect(damage.gear).toBe(0);
    expect(damage.lost).toBeUndefined();
    expect(magnitude(state.velocity)).toBeLessThan(.05);
    expect(-state.position.z).toBeGreaterThan(.05);
    expect(-state.position.z).toBeLessThan(.2);
  });
});

describe('an aircraft without retracts', () => {
  it('ignores the lever: the same flight, bit for bit, and no gear in its state', () => {
    for (const id of others) {
      const aircraft = validateAircraft(payload(id));
      expect(hasRetracts(aircraft), id).toBe(false);
      for (const start of [stripState(aircraft), trimmedState(aircraft)]) {
        const plain = { ...NEUTRAL_CONTROLS, throttle: .7, aileron: .05 };
        const flown = run(aircraft, start, plain, 2);
        expect(run(aircraft, start, { ...plain, gearUp: true }, 2), id).toEqual(flown);
        expect('gear' in flown, id).toBe(false);
      }
    }
  });
});

describe('the data', () => {
  const broken = (change: (retract: Record<string, unknown>) => void) => {
    const file = payload('p51d-1450');
    change(file.gear.retract);
    return () => validateAircraft(file);
  };
  it('is refused by name when it makes no sense', () => {
    expect(broken((r) => { r.travelSeconds = 0; })).toThrow(/gear retract travelSeconds/);
    expect(broken((r) => { r.cd0Share = 1; })).toThrow(/gear retract cd0Share/);
    expect(broken((r) => { r.bellyDropM = 1; })).toThrow(/gear retract bellyDropM/);
    expect(broken((r) => { delete r.assumption; })).toThrow(/gear retract/);
  });
});
