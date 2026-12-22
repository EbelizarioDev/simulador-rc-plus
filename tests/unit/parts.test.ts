/** Parts as pieces that go on any airframe that takes them (S7, S10 of `odd/tasks/selector-y-piezas.md`). */
import { describe, expect, it } from 'vitest';

import { flapDeflectionRad, hasFlaps, maxStaticThrust } from '../../src/core/aircraft';
import { restingPitchRad } from '../../src/core/ground';
import { AIRCRAFT_REGISTRY, RANGER_1800_ID, RANGER_850_ID, RANGER_ID, aircraftById, aircraftPayload } from '../../src/data/aircraft/registry';
import { CONFIGURATIONS, aircraftForConfiguration } from '../../src/data/config';
import { composeAircraft, composedEntryOf, factoryParts, partOptions } from '../../src/data/config/parts';
import { configurationEntryOf } from '../../src/app/configuration';

const rangers = [RANGER_850_ID, RANGER_ID, RANGER_1800_ID];

describe('which parts an airframe takes', () => {
  it('offers the tail wheel and balsa on the three Rangers, and the flap kit where there are no flaps', () => {
    for (const id of rangers) {
      const { gear, structure, flaps } = partOptions(id);
      expect(gear).toEqual({ options: ['tricycle', 'conventional'], factory: 'tricycle', configurable: true });
      expect(structure).toEqual({ options: ['foam', 'balsa'], factory: 'foam', configurable: true });
      expect(flaps).toEqual(id === RANGER_1800_ID
        ? { options: ['factory'], factory: 'factory', configurable: false }
        : { options: ['none', 'kit'], factory: 'none', configurable: true });
    }
  });

  it('describes every other airframe as it left the factory, with no choice but the engine', () => {
    for (const { id, aircraft } of AIRCRAFT_REGISTRY.filter((entry) => !rangers.includes(entry.id))) {
      const options = partOptions(id);
      for (const part of ['structure', 'gear', 'flaps'] as const) expect(options[part].configurable, id).toBe(false);
      expect(options.flaps.factory).toBe(hasFlaps(aircraft) ? 'factory' : 'none');
      expect(options.gear.factory).toBe(aircraft.gear.layout === 'taildragger' ? 'conventional' : 'tricycle');
      expect(composeAircraft(id).aircraft).toBe(aircraft);
    }
  });

  it('refuses what an airframe does not take, naming what it does', () => {
    expect(() => composeAircraft(RANGER_1800_ID, { flaps: 'kit' })).toThrow(
      'invalid aircraft parts: "ranger-1800" does not take flaps "kit"; it takes factory');
    expect(() => composeAircraft('pa18-super-cub-1700', { structure: 'balsa' })).toThrow(
      'invalid aircraft parts: "pa18-super-cub-1700" does not take structure "balsa"; it takes foam');
    expect(() => composeAircraft('nada')).toThrow('unknown aircraft id "nada"');
  });
});

describe('composing an aircraft', () => {
  it('hands back the registry airframe for the factory parts and the same object for the same choice', () => {
    for (const id of rangers) {
      expect(composeAircraft(id, factoryParts(id)).aircraft).toBe(aircraftById(id).aircraft);
      expect(composeAircraft(id).id).toBe(id);
      expect(composeAircraft(id, { gear: 'conventional' })).toBe(composeAircraft(id, { gear: 'conventional' }));
    }
  });

  it('is the generated configuration for the eight the 1220 already had', () => {
    for (const configuration of CONFIGURATIONS.slice(1)) {
      const entry = composeAircraft(RANGER_ID, configuration.selection);
      expect(entry.aircraft).toBe(aircraftForConfiguration(configuration));
      expect(entry.configuration).toBe(configuration);
      expect(configurationEntryOf(entry.aircraft)?.configuration).toBe(configuration);
    }
  });

  it.each(rangers)('swaps the gear of %s and leaves the rest alone', (id) => {
    const stock = aircraftById(id).aircraft;
    const { aircraft } = composeAircraft(id, { gear: 'conventional' });
    expect(aircraft.gear.layout).toBe('taildragger');
    expect(aircraft.gear.mainWheelArmAheadOfCg).toBeGreaterThan(0);
    expect((aircraft.gear as unknown as Record<string, unknown>).noseGearBox).toBeUndefined();
    const nose = restingPitchRad(aircraft) * 180 / Math.PI;
    expect(nose).toBeGreaterThan(6);
    expect(nose).toBeLessThan(11);
    for (const group of ['geometry', 'mass', 'pointMasses', 'lift', 'drag', 'control', 'thrust'] as const) {
      expect(aircraft[group]).toEqual(stock[group]);
    }
    expect(aircraft.gear.assumption).toContain('provisional');
  });

  it.each([RANGER_850_ID, RANGER_ID])('adds the flaps and their weight to %s, on the same motor', (id) => {
    const stock = aircraftById(id).aircraft;
    const { aircraft, configuration } = composeAircraft(id, { flaps: 'kit' });
    expect(hasFlaps(stock)).toBe(false);
    expect(hasFlaps(aircraft)).toBe(true);
    const added = aircraft.mass.allUpMass - stock.mass.allUpMass;
    expect(added / stock.mass.allUpMass).toBeGreaterThan(0.01);
    expect(added / stock.mass.allUpMass).toBeLessThan(0.04);
    expect(maxStaticThrust(aircraft)).toBeCloseTo(maxStaticThrust(stock), 12);
    expect(flapDeflectionRad(aircraft, 1)).toBeGreaterThan(0.55);
    // It ends before the aileron begins.
    expect(aircraft.control.flaps!.spanwiseFraction).toBeLessThan(1 - aircraft.derivatives.aileronSpanFraction);
    expect(configuration.id).toBe(`${id}:foam-electric-tricycle-kit`);
    // Servos do not get lighter with the airframe.
    const balsa = composeAircraft(id, { flaps: 'kit', structure: 'balsa' }).aircraft;
    const plain = composeAircraft(id, { structure: 'balsa' }).aircraft;
    expect(balsa.mass.allUpMass - plain.mass.allUpMass).toBeCloseTo(added, 12);
  });

  it('never writes on the file it starts from', () => {
    const before = JSON.stringify(rangers.map(aircraftPayload));
    for (const id of rangers) for (const structure of ['foam', 'balsa'] as const) {
      for (const gear of ['tricycle', 'conventional'] as const) for (const flaps of partOptions(id).flaps.options) {
        composeAircraft(id, { structure, gear, flaps });
      }
    }
    expect(JSON.stringify(rangers.map(aircraftPayload))).toBe(before);
  });

  it('is recognised on screen, with its own tolerance, and a stock 850 is still nobody’s configuration', () => {
    const entry = composeAircraft(RANGER_850_ID, { structure: 'balsa' });
    expect(composedEntryOf(entry.aircraft)).toBe(entry);
    expect(configurationEntryOf(entry.aircraft)).toMatchObject({ baseId: RANGER_850_ID, damageThresholdProxy: 0.55 });
    expect(configurationEntryOf(aircraftById(RANGER_850_ID).aircraft)).toBeUndefined();
  });
});

describe('engines on any airframe', () => {
  it.each(['ranger-v2-1220', 'ranger-1800'])('gives %s the same nitro pull whatever it is made of', (id) => {
    const pull = (parts: Parameters<typeof composeAircraft>[1]) =>
      maxStaticThrust(composeAircraft(id, { power: 'nitro', ...parts }).aircraft);
    const stock = pull({});
    for (const gear of partOptions(id).gear.options) {
      for (const structure of partOptions(id).structure.options) {
        for (const flaps of partOptions(id).flaps.options) expect(pull({ gear, structure, flaps })).toBeCloseTo(stock, 9);
      }
    }
  });

  it('offers each airframe its own engines, the factory one first', () => {
    const engines = (id: string) => partOptions(id).power.options;
    expect(engines('pa18-super-cub-1700')).toEqual(['electric', 'nitro']);
    expect(engines('j3-1300')).toEqual(['electric', 'nitro']);
    expect(engines('extra-300-2000')).toEqual(['nitro', 'electric']);
    expect(engines('ranger-850')).toEqual(['electric']);
    expect(engines('t28-1400')).toEqual(['electric']);
  });
});
