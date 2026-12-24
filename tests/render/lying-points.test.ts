/**
 * The points an aircraft on its back, its side or its nose lies on, against the aircraft as it is drawn (#5).
 *
 * They are read off the drawing. After changing a model, write them again with
 * `LYING_POINTS=write npx vitest run tests/render/lying-points.test.ts`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { lyingPoints } from '../../src/core/gear';
import { AIRCRAFT_REGISTRY } from '../../src/data/aircraft/registry';
import { disposeAirframe } from '../../src/render/airframe';
import { buildFlightModel } from '../../src/render/ranger';
import { along, CAPSIZED_DIRECTIONS, drawnPoints, hullOf, LOSSES, measureLyingPoints, reach } from '../helpers/drawn-hull';

const FILE = new URL('../../src/data/damage/lying.json', import.meta.url);
/** `belly.json` tells the aircraft apart by the start of their names, and so does this. */
const names = { 'FMS PA-18 Super Cub V2': 'pa18-super-cub-v2-1700', 'FMS PA-18 Super Cub': 'pa18-super-cub-1700', 'FMS Ranger V2': 'ranger-v2-1220',
  'FMS Ranger 850': 'ranger-850', 'FMS Ranger 1800': 'ranger-1800', 'Extra 300': 'extra-300-2000', J3: 'j3-1300', 'T-28': 't28-1400',
  'P-51D 1450': 'p51d-1450', 'P-51D 800': 'p51d-800', 'F-16': 'f16-64', 'Twin Otter': 'twin-otter-1800' };

if (process.env.LYING_POINTS === 'write') {
  const stored = JSON.parse(readFileSync(FILE, 'utf8')) as { byName: object };
  stored.byName = Object.fromEntries(Object.entries(names).map(([name, id]) => {
    const { aircraft } = AIRCRAFT_REGISTRY.find((entry) => entry.id === id)!;
    const model = buildFlightModel(aircraft), points = measureLyingPoints(model, aircraft, 0.012);
    disposeAirframe(model);
    return [name, points];
  }));
  const rows = Object.entries(stored).map(([key, value]) => key === 'byName'
    ? `  "byName": {\n${Object.entries(value).map(([name, points]) => `    ${JSON.stringify(name)}: ${JSON.stringify(points)}`).join(',\n')}\n  }`
    : `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  writeFileSync(FILE, `{\n${rows.join(',\n')}\n}\n`);
}

describe('the points an aircraft lies on', () => {
  it.each(AIRCRAFT_REGISTRY.map(({ id, aircraft }) => ({ id, aircraft })))(
    '$id leaves nothing more than 2 cm under the ground past 35 degrees, whole or without a piece',
    async ({ aircraft }) => {
      const model = buildFlightModel(aircraft);
      for (const lost of LOSSES) {
        await new Promise((done) => { setTimeout(done); });
        const hull = hullOf(drawnPoints(model, lost).values());
        const held = lyingPoints(aircraft).filter(({ part }) =>
          !lost.some((gone) => part === gone || part === gone.replace('Wing', 'Tip'))).map(({ offset }) => offset);
        const sunk = Math.max(...CAPSIZED_DIRECTIONS.map((down) => {
          let deepest = -Infinity;
          for (const point of hull) deepest = Math.max(deepest, along(down, point));
          return deepest - reach(held, down);
        }));
        expect(sunk, lost.join() || 'whole').toBeLessThan(0.02);
      }
      disposeAirframe(model);
    }, 60_000);
});
