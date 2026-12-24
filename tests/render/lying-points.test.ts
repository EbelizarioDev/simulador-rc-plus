/**
 * The points an aircraft lies on when its wheels do not hold it, against the aircraft as it is drawn (#5).
 *
 * They are read off the drawing. After changing a model, write again the ones that no longer fit with
 * `LYING_POINTS=write npx vitest run tests/render/lying-points.test.ts`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { lyingPoints } from '../../src/core/gear';
import { AIRCRAFT_REGISTRY } from '../../src/data/aircraft/registry';
import { disposeAirframe } from '../../src/render/airframe';
import { buildFlightModel } from '../../src/render/ranger';
import { deepest, measureLyingPoints } from '../helpers/drawn-hull';

const FILE = new URL('../../src/data/damage/lying.json', import.meta.url);
/** What the file is written to, and a little rounding. */
const TOLERANCE = 0.012;

function write(name: string, points: object): void {
  const stored = JSON.parse(readFileSync(FILE, 'utf8')) as { byName: Record<string, object> };
  // `belly.json` tells the aircraft apart by the start of their names, and so does this.
  stored.byName[Object.keys(stored.byName).find((start) => name.startsWith(start)) ?? name] = points;
  const rows = Object.entries(stored).map(([key, value]) => key === 'byName'
    ? `  "byName": {\n${Object.entries(value).map(([start, own]) => `    ${JSON.stringify(start)}: ${JSON.stringify(own)}`).join(',\n')}\n  }`
    : `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  writeFileSync(FILE, `{\n${rows.join(',\n')}\n}\n`);
}

describe('the points an aircraft lies on', () => {
  it.each(AIRCRAFT_REGISTRY.map(({ id, aircraft }) => ({ id, aircraft })))(
    '$id leaves nothing more than 2 cm under the ground past 35 degrees, whole or without a piece',
    async ({ aircraft }) => {
      const model = buildFlightModel(aircraft), { sunk, lost } = await deepest(model, lyingPoints(aircraft));
      if (process.env.LYING_POINTS === 'write' && sunk > TOLERANCE + 0.002) write(aircraft.name, measureLyingPoints(model, aircraft, TOLERANCE));
      disposeAirframe(model);
      expect(sunk, lost.join() || 'whole').toBeLessThan(0.02);
    }, 60_000);
});
