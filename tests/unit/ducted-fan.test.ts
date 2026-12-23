import { describe, expect, it } from 'vitest';
import {
  maxStaticThrust, pitchSpeed, tailSlipstreamFactor, thrustAvailableNewtons, validateAircraft, weight,
} from '../../src/core/aircraft';
import { createDamageState, stepWithDamage } from '../../src/core/damage';
import { aerodynamicMoment } from '../../src/core/forces';
import { vec3 } from '../../src/core/frames';
import { useRate } from '../../src/core/powerplant';
import { AIRCRAFT_REGISTRY, F16_ID, aircraftById, aircraftLabel, aircraftPayload } from '../../src/data/aircraft/registry';
import { availablePowerplants } from '../../src/data/config/powerplants';
import { initialState } from '../../src/core/simulation';
import { controls, fly, groundedState } from '../scenario/harness';

const f16 = aircraftById(F16_ID).aircraft;
const payload = () => JSON.parse(JSON.stringify(aircraftPayload(F16_ID)));

describe('the F-16 and its ducted fan', () => {
  it('is in the list with the published figures of the kit', () => {
    expect(aircraftLabel(f16)).toBe('F-16');
    expect(f16.geometry).toMatchObject({ wingspan: .74, wingArea: .158, overallLength: 1.09 });
    expect(f16.mass.allUpMass).toBe(1.35);
    expect(f16.mass.cgFromLeadingEdge).toMatchObject({ min: .075, max: .085 });
    expect(f16.prop).toMatchObject({ diameter: .064, blades: 12 });
    expect(f16.control.maxDeflectionMm).toMatchObject({ aileron: { high: 20 }, elevator: { high: 12 }, rudder: { high: 22 } });
    expect(f16.control.flaps).toBeUndefined();
    expect(availablePowerplants(F16_ID)).toEqual(['electric']);
  });

  it('balances its masses on the published CG', () => {
    const { items } = f16.pointMasses;
    expect(items.reduce((sum, { mass }) => sum + mass, 0)).toBeCloseTo(1.35, 6);
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(items.reduce((sum, { mass, offset }) => sum + mass * offset[axis], 0)).toBeCloseTo(0, 5);
    }
  });

  it('blows on no surface and rolls nothing, at any lever', () => {
    const still = vec3(0, 0, 0), pull = controls({ elevator: 1, rudder: 1, aileron: 1 });
    expect(aerodynamicMoment(f16, still, still, pull, 1.225, 10)).toEqual(still);
    for (const speed of [3, 12, 30]) {
      expect(tailSlipstreamFactor(f16, 10, speed)).toBe(1);
      const air = vec3(speed, 0, 1);
      expect(aerodynamicMoment(f16, air, still, pull, 1.225, 10)).toEqual(aerodynamicMoment(f16, air, still, pull, 1.225, 0));
    }
  });

  it('loses thrust with speed until it flies at the speed of its own jet', () => {
    const jet = pitchSpeed(f16);
    expect(jet).toBeGreaterThan(50);
    expect(jet).toBeLessThan(62);
    expect(thrustAvailableNewtons(f16, 1, 0)).toBeCloseTo(maxStaticThrust(f16), 9);
    expect(thrustAvailableNewtons(f16, 1, jet / 2)).toBeCloseTo(maxStaticThrust(f16) / 2, 9);
    expect(thrustAvailableNewtons(f16, 1, jet)).toBeCloseTo(0, 9);
    // At a quarter of the thrust the rotor turns at half speed, and so does its jet.
    expect(thrustAvailableNewtons(f16, .25, 0)).toBeCloseTo(maxStaticThrust(f16) / 4, 9);
    expect(thrustAvailableNewtons(f16, .25, jet / 2)).toBeCloseTo(0, 9);
    expect(thrustAvailableNewtons(f16, .1, jet)).toBe(0);
  });

  it('spools up much later than any electric propeller, and from idle later still', () => {
    const reach = (aircraft: typeof f16) => {
      let time = Infinity;
      fly(aircraft, groundedState(aircraft), () => controls({ throttle: 1 }), 3, (i, s) => {
        if (time === Infinity && s.thrust > .63 * thrustAvailableNewtons(aircraft, 1, s.velocity.x)) time = i / 250;
      }, 1);
      return time;
    };
    const propellers = AIRCRAFT_REGISTRY.filter(({ id, aircraft }) => id !== F16_ID && aircraft.powerplant?.kind === 'electric')
      .map(({ aircraft }) => reach(aircraft));
    expect(reach(f16)).toBeGreaterThan(3 * Math.max(...propellers));
    expect(reach(f16)).toBeGreaterThan(.4);
    expect(reach(f16)).toBeLessThan(1);
  });

  it('keeps its lag when the battery runs low', () => {
    const at = (used: number) => fly(f16, { ...groundedState(f16), engine: { used, flooded: false } }, () => controls({ throttle: 1 }), .2, undefined, 1).thrust;
    expect(at(.81)).toBeCloseTo(at(0), 1);
  });

  it('flies about three minutes on a charge', () => {
    const minutes = (lever: number) => 1 / useRate(f16.powerplant!, lever) / 60;
    expect(minutes(1)).toBeGreaterThan(2);
    expect(minutes(.8)).toBeGreaterThan(2.8);
    expect(minutes(.8)).toBeLessThan(3.7);
  });

  it('touches the ground with its radome and its intake, not with a propeller', () => {
    const drop = (pitch: number, height: number, sink: number) => {
      let state = initialState({ position: vec3(0, 0, -height), velocity: vec3(10, 0, sink), attitude: { w: Math.cos(pitch / 2), x: 0, y: Math.sin(pitch / 2), z: 0 } });
      let damage = createDamageState();
      for (let i = 0; i < 100; i++) ({ state, damage } = stepWithDamage(f16, state, controls(), damage));
      return damage;
    };
    expect(drop(-1.2, .7, 4).motorMount).toBe(1);
    expect(drop(0, .2, .3).propeller).toBe(0);
    // Down on its belly without wheels, a little nose low, the lip of the intake scrapes.
    let state = initialState({ position: vec3(0, 0, -.12), velocity: vec3(11, 0, .4), attitude: { w: Math.cos(.04), x: 0, y: -Math.sin(.04), z: 0 } });
    let damage = { ...createDamageState(), lost: ['nose', 'mainLeft', 'mainRight'] as const } as ReturnType<typeof createDamageState>;
    for (let i = 0; i < 250; i++) ({ state, damage } = stepWithDamage(f16, state, controls(), damage));
    expect(damage.propeller).toBe(1);
  });

  it('refuses a fan without its stations', () => {
    const broken = (change: (fan: Record<string, unknown>) => void) => { const p = payload(); change(p.prop.fan); return () => validateAircraft(p); };
    expect(broken((fan) => { delete fan.nose; })).toThrow(/fan nose/);
    expect(broken((fan) => { fan.intake = { x: NaN, y: 0, z: 0 }; })).toThrow(/fan intake/);
    expect(broken((fan) => { delete fan.assumption; })).toThrow(/"fan"/);
    const washed = payload();
    washed.slipstream.propwash = { provenance: 'estimated', assumption: 'x', elevatorImmersion: .5, rudderImmersion: .5, aileronImmersion: 0, torquePerNewtonM: 0 };
    expect(() => validateAircraft(washed)).toThrow(/fan.*propwash/);
    expect(weight(f16)).toBeCloseTo(13.24, 1);
  });
});
