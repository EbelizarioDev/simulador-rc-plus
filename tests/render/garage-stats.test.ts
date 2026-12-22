/** The garage's figures: read from the flight model, compared with the standard aircraft. */
import { describe, expect, it } from 'vitest';

import { garageStats, rollRateDegPerSecond } from '../../src/app/garage-stats';
import { maxStaticThrust, stallSpeed, weight } from '../../src/core/aircraft';
import { aerodynamicMoment, NEUTRAL_CONTROLS } from '../../src/core/forces';
import { vec3 } from '../../src/core/frames';
import { trimPoint } from '../../src/core/trim';
import { AIRCRAFT_REGISTRY, PA18_ID, aircraftById, defaultAircraft } from '../../src/data/aircraft/registry';
import { aircraftForConfiguration } from '../../src/data/config';
import { composeAircraft, partOptions } from '../../src/data/config/parts';

const RANGER = defaultAircraft().aircraft;
const es = (value: number, digits: number): string => value.toFixed(digits).replace('.', ',');
const stat = (stats: ReturnType<typeof garageStats>, id: string) => stats.find((item) => item.id === id)!;

describe('garage statistics', () => {
  it('shows the five figures with their units, from the flight model of every aircraft', () => {
    for (const { aircraft } of AIRCRAFT_REGISTRY) {
      const stats = garageStats(aircraft, aircraft);
      expect(stats.map(({ id }) => id)).toEqual(['cruise', 'stall', 'thrust', 'roll', 'weight']);
      expect(stat(stats, 'cruise').value).toBe(`${es(3.6 * trimPoint(aircraft).speedMs, 0)} km/h`);
      expect(stat(stats, 'stall').value).toBe(`${es(3.6 * stallSpeed(aircraft), 0)} km/h`);
      expect(stat(stats, 'thrust').value).toBe(`${es(maxStaticThrust(aircraft) / weight(aircraft), 2)} × peso`);
      expect(stat(stats, 'roll').value).toBe(`${es(rollRateDegPerSecond(aircraft), 0)} °/s`);
      expect(stat(stats, 'weight').value).toBe(`${es(aircraft.mass.allUpMass, 2)} kg`);
    }
  });

  it('takes the roll rate where the aileron and the damping cancel out at cruise', () => {
    for (const { aircraft } of AIRCRAFT_REGISTRY) {
      const rate = rollRateDegPerSecond(aircraft) * Math.PI / 180;
      const moment = aerodynamicMoment(aircraft, vec3(trimPoint(aircraft).speedMs, 0, 0),
        vec3(rate, 0, 0), { ...NEUTRAL_CONTROLS, aileron: 1 });
      expect(rate).toBeGreaterThan(0);
      expect(moment.x).toBeCloseTo(0, 9);
    }
  });

  it('draws bars every aircraft can be compared by: the largest one is full', () => {
    const all = AIRCRAFT_REGISTRY.map(({ aircraft }) => garageStats(aircraft, aircraft));
    for (const id of ['cruise', 'stall', 'thrust', 'roll', 'weight']) {
      const ratios = all.map((stats) => stat(stats, id).ratio);
      expect(Math.min(...ratios)).toBeGreaterThan(0);
      expect(Math.max(...ratios)).toBeLessThanOrEqual(1);
    }
    const heavy = garageStats(aircraftById(PA18_ID).aircraft, aircraftById(PA18_ID).aircraft);
    expect(stat(heavy, 'weight').ratio).toBeGreaterThan(stat(garageStats(RANGER, RANGER), 'weight').ratio);
  });

  it('keeps every part inside the bars, none of them cut short by the scale', () => {
    let fullest = 0;
    for (const { id } of AIRCRAFT_REGISTRY) {
      const options = partOptions(id);
      const plain = garageStats(composeAircraft(id, { power: 'electric' }).aircraft, RANGER);
      for (const power of options.power.options) {
        const stats = garageStats(composeAircraft(id, { power }).aircraft, RANGER);
        fullest = Math.max(fullest, stat(stats, 'weight').ratio);
        if (power === 'nitro') expect(stat(stats, 'weight').ratio, id).toBeGreaterThan(stat(plain, 'weight').ratio);
        if (power === 'nitro') expect(stat(stats, 'cruise').ratio, id).toBeGreaterThan(stat(plain, 'cruise').ratio);
      }
    }
    expect(fullest).toBe(1);
  });

  it('shows a difference only where a part changed the figure', () => {
    expect(garageStats(RANGER, RANGER).every(({ difference }) => difference === undefined)).toBe(true);
    const light = aircraftForConfiguration('balsa-electric-tricycle');
    const balsa = garageStats(light, RANGER);
    const change = Number(light.mass.allUpMass.toFixed(2)) - Number(RANGER.mass.allUpMass.toFixed(2));
    expect(change).toBeLessThan(0);
    expect(stat(balsa, 'weight').value).toBe(`${es(light.mass.allUpMass, 2)} kg`);
    expect(stat(balsa, 'weight').difference).toBe(`−${es(-change, 2)} kg`);
    // Less than one shown unit is no difference: the figure on screen is the same.
    for (const standard of garageStats(RANGER, RANGER)) {
      const shown = stat(balsa, standard.id);
      expect(shown.difference !== undefined, shown.label).toBe(shown.value !== standard.value);
    }
  });
});
