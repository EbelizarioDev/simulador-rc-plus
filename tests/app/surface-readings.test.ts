import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { brakeReading, flapReading } from '../../src/app/surface-readings';
import { EXTRA_ID, PA18_ID, T28_ID, aircraftById } from '../../src/data/aircraft/registry';

const INDEX = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

describe('the flap and brake readings', () => {
  it('names the flaps up, moving and down, in degrees of the surface itself', () => {
    for (const id of [PA18_ID, T28_ID]) {
      const { aircraft } = aircraftById(id);
      expect(flapReading(aircraft, 0, 0)).toBe('Flaps arriba');
      expect(flapReading(aircraft, 0.5, 1)).toMatch(/^Flaps bajando · \d+°$/);
      expect(flapReading(aircraft, 0.5, 0)).toMatch(/^Flaps subiendo · \d+°$/);
      expect(flapReading(aircraft, 1, 1)).toMatch(/^Flaps abajo · [1-9]\d*°$/);
    }
  });

  it('says so on an aircraft without them', () => {
    expect(flapReading(aircraftById(EXTRA_ID).aircraft, 0, 0)).toBe('Sin flaps');
  });

  it('tells whether the brakes are on', () => {
    expect(brakeReading(0)).toBe('Frenos sueltos');
    expect(brakeReading(1)).toBe('Frenos puestos');
    expect(brakeReading(0.4)).toBe('Frenos puestos · 40 %');
  });

  it('has a box for each in the flight drawer, unchecked and hidden to begin with', () => {
    for (const id of ['reading-flaps', 'reading-brakes']) {
      expect(INDEX).toMatch(new RegExp(`<input type="checkbox" data-reading="${id}">`));
      expect(INDEX).toMatch(new RegExp(`<div id="${id}" hidden></div>`));
    }
  });
});
