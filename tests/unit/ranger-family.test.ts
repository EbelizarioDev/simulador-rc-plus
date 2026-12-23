/** The 850 and 1800 mm versions of the Ranger (S6 of `odd/tasks/selector-y-piezas.md`). */
import { describe, expect, it } from 'vitest';

import {
  hasFlaps, maxStaticThrust, meanChord, stallSpeed, weight, wingLoading, type Aircraft,
} from '../../src/core/aircraft';
import { flapDragIncrement, flapLiftIncrement } from '../../src/core/aero';
import { createDamageState, stepWithDamage } from '../../src/core/damage';
import { vec3 } from '../../src/core/frames';
import { restHeight, staticWheelLoads } from '../../src/core/ground';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { initialState } from '../../src/core/simulation';
import { trimPoint } from '../../src/core/trim';
import {
  AIRCRAFT_REGISTRY, PA18_ID, RANGER_1800_ID, RANGER_850_ID, RANGER_ID, T28_ID,
  aircraftById, aircraftFamilies, defaultAircraft, familyVersions, loadRegistry,
} from '../../src/data/aircraft/registry';
import largeFile from '../../src/data/aircraft/ranger-1800.json' with { type: 'json' };
import smallFile from '../../src/data/aircraft/ranger-850.json' with { type: 'json' };

const small = aircraftById(RANGER_850_ID).aircraft;
const middle = aircraftById(RANGER_ID).aircraft;
const large = aircraftById(RANGER_1800_ID).aircraft;
const all = [small, middle, large];
const INCH = 0.0254;

const ascending = (values: number[]): void => {
  expect([...values].sort((a, b) => a - b)).toEqual(values);
  expect(new Set(values).size).toBe(values.length);
};

describe('published figures', () => {
  it('850 mm: span, length, area, loading, weight, CG and propeller', () => {
    expect(small.geometry.wingspan).toBe(0.85);
    expect(small.geometry.overallLength).toBe(0.657);
    expect(small.mass.allUpMass).toBeGreaterThanOrEqual(0.29);
    expect(small.mass.allUpMass).toBeLessThanOrEqual(0.305);
    // 12.3 dm² and 23.6 g/dm², on the box and in the manual.
    expect(small.geometry.wingArea).toBe(0.123);
    expect(wingLoading(small) * 10).toBeCloseTo(23.6, 1);
    expect(small.mass.cgFromLeadingEdge).toEqual({ min: 0.04, max: 0.05, nominal: 0.045 });
    expect(small.prop).toMatchObject({ provenance: 'published', blades: 2 });
    expect(small.prop.diameter).toBeCloseTo(6 * INCH, 6);
    expect(small.prop.pitch).toBeCloseTo(5 * INCH, 6);
    expect(small.gear.layout).toBe('tricycle');
  });

  it('1800 mm: span, length, weight, area, loading and propeller', () => {
    expect(large.geometry.wingspan).toBe(1.8);
    expect(large.geometry.overallLength).toBe(1.335);
    expect(large.mass.allUpMass).toBe(2.18);
    expect(large.geometry.wingArea).toBe(0.456);
    // Published 47.8 g/dm², the same quotient to three figures.
    expect(wingLoading(large) * 10).toBeCloseTo(47.8, 1);
    expect(large.mass.cgFromLeadingEdge).toEqual({ min: 0.075, max: 0.085, nominal: 0.08 });
    expect(large.prop.diameter).toBeCloseTo(12 * INCH, 6);
    expect(large.prop.pitch).toBeCloseTo(7.5 * INCH, 6);
    expect(large.control.maxDeflectionMm).toEqual({
      aileron: { low: 16, high: 20 }, elevator: { low: 10, high: 16 }, rudder: { low: 12, high: 16 },
    });
    expect(large.gear.layout).toBe('tricycle');
  });

  it('labels every group that holds an unpublished number as estimated, with its basis', () => {
    for (const aircraft of [small, large]) {
      for (const group of ['geometry', 'tailGeometry', 'pointMasses', 'lift', 'drag', 'lateral',
        'control', 'thrust', 'gear', 'derivatives'] as const) {
        expect(aircraft[group].provenance, group).toBe('estimated');
        expect(aircraft[group].assumption, group).toMatch(/provisional/i);
      }
    }
  });
});

describe('the three sizes in order', () => {
  it('stalls and cruises faster as it grows', () => {
    ascending(all.map(stallSpeed));
    ascending(all.map((aircraft) => trimPoint(aircraft).speedMs));
    ascending(all.map(wingLoading));
  });

  it('keeps every version below a hover, on the Super Cub power system for the largest', () => {
    for (const aircraft of all) {
      const ratio = maxStaticThrust(aircraft) / weight(aircraft);
      expect(ratio).toBeGreaterThan(0.8);
      expect(ratio).toBeLessThan(1);
    }
    // Same motor, cells and propeller, so the same static pull.
    expect(maxStaticThrust(large)).toBeCloseTo(maxStaticThrust(aircraftById(PA18_ID).aircraft), 1);
  });

  it('carries its CG ahead of the mains and inside the wing', () => {
    for (const aircraft of [small, large]) {
      const { nominal } = aircraft.mass.cgFromLeadingEdge;
      expect(nominal / meanChord(aircraft)).toBeGreaterThan(0.24);
      expect(nominal / meanChord(aircraft)).toBeLessThan(0.36);
      const { nose, mainLeft, mainRight } = staticWheelLoads(aircraft);
      const share = nose / (nose + mainLeft + mainRight);
      expect(share).toBeGreaterThan(0.1);
      expect(share).toBeLessThan(0.25);
      // The propeller clears the strip at rest.
      expect(restHeight(aircraft)).toBeGreaterThan(aircraft.prop.diameter / 2 + 0.01);
    }
  });
});

describe('flaps', () => {
  it('belong to the 1800 only, and add lift and drag gradually', () => {
    expect(all.map(hasFlaps)).toEqual([false, false, true]);
    for (const increment of [flapLiftIncrement, flapDragIncrement]) {
      ascending([0, 0.25, 0.5, 0.75, 1].map((lever) => increment(large, lever)));
    }
    expect(() => flapLiftIncrement(small, 1)).toThrow(/declares no flaps/);
  });
});

describe('damage limits', () => {
  function arrive(aircraft: Aircraft, sink: number) {
    let state = initialState({
      position: vec3(0, 0, -restHeight(aircraft) - 0.02),
      velocity: vec3(1.1 * stallSpeed(aircraft), 0, sink),
    });
    let damage = createDamageState();
    for (let i = 0; i < 100; i += 1) {
      ({ state, damage } = stepWithDamage(aircraft, state, NEUTRAL_CONTROLS, damage));
    }
    return damage;
  }

  it('survives a normal arrival and bends the gear in a hard one', () => {
    for (const aircraft of [small, large]) {
      expect(arrive(aircraft, 0.5)).toEqual(createDamageState());
      // The 850's published 290 g carry it just past 4 m/s.
      expect(arrive(aircraft, 4.5).gear).toBeGreaterThan(0);
    }
  });
});

describe('registry families', () => {
  it('groups the three Rangers by size and leaves every other airframe on its own', () => {
    expect(familyVersions(RANGER_ID).map((entry) => entry.id))
      .toEqual([RANGER_850_ID, RANGER_ID, RANGER_1800_ID]);
    expect(familyVersions(RANGER_1800_ID)).toEqual(familyVersions(RANGER_850_ID));
    expect(familyVersions(T28_ID)).toEqual([aircraftById(T28_ID)]);
    const families = aircraftFamilies();
    expect(families.map(({ id, label }) => [id, label])[0]).toEqual(['ranger', 'Ranger']);
    expect(families[0]!.versions.map((entry) => entry.version)).toEqual(['850 mm', '1220 mm', '1800 mm']);
    expect(families).toHaveLength(AIRCRAFT_REGISTRY.length - 3);
    // The Mustang is the other model with sizes of its own.
    expect(families.find(f => f.id === 'p51d')!.versions.map((entry) => entry.version)).toEqual(['800 mm', '1450 mm']);
    // Every airframe appears exactly once, whatever the grouping.
    expect(families.flatMap((family) => family.versions.map((entry) => entry.id)).sort())
      .toEqual(AIRCRAFT_REGISTRY.map((entry) => entry.id).sort());
  });

  it('is generic, keeps the default airframe and does not touch ungrouped entries', () => {
    expect(defaultAircraft().id).toBe(RANGER_ID);
    expect(Object.keys(aircraftById(T28_ID))).toEqual(['id', 'label', 'aircraft']);
    const family = { id: 'pair', label: 'Pareja' };
    const list = loadRegistry([
      { id: 'b', label: 'B', payload: largeFile, family, version: 'grande' },
      { id: 'a', label: 'A', payload: smallFile, family, version: 'chico' },
    ]);
    expect(aircraftFamilies(list)).toEqual([{ id: 'pair', label: 'Pareja', versions: [list[1], list[0]] }]);
  });
});
