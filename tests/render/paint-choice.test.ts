/** The colour picker of the Ranger family (S5, S6 of `odd/tasks/selector-y-piezas.md`). */
import { Color, Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import { PaintChoices, factoryColour, nearestPaint, paints, repaint } from '../../src/app/traffic';
import { RANGER_1800_ID, RANGER_850_ID, RANGER_ID, aircraftById, aircraftFamilies } from '../../src/data/aircraft/registry';
import { composeAircraft } from '../../src/data/config/parts';
import { disposeAirframe, type AirframeModel } from '../../src/render/airframe';
import { buildFlightModel } from '../../src/render/ranger';

function dyes(model: AirframeModel): number[][] {
  const found: number[][] = [];
  model.group.traverse((piece) => {
    const paint = piece instanceof Mesh ? piece.material.userData?.rangerPaint : undefined;
    if (paint instanceof Color) found.push(paint.toArray());
  });
  return found;
}

describe('which aircraft take a colour', () => {
  it('is every version of the Ranger, with any parts, and no other', () => {
    for (const family of aircraftFamilies()) {
      for (const { id, aircraft } of family.versions) {
        const model = buildFlightModel(aircraft);
        expect(factoryColour(model) !== undefined, id).toBe(family.id === 'ranger');
        // The picker is shown exactly where it can paint.
        expect(dyes(model).length > 0, id).toBe(family.id === 'ranger');
        disposeAirframe(model);
      }
    }
    const kit = buildFlightModel(composeAircraft(RANGER_ID, { flaps: 'kit', gear: 'conventional' }).aircraft);
    expect(factoryColour(kit)).toMatch(/^#[0-9a-f]{6}$/);
    disposeAirframe(kit);
  });
});

describe('the factory scheme', () => {
  it.each([
    [RANGER_850_ID, '#f5660a'], [RANGER_ID, '#e6181f'], [RANGER_1800_ID, '#4fc422'],
  ] as const)('shows the matching factory swatch for %s', (id, colour) => {
    const model = buildFlightModel(aircraftById(id).aircraft);
    expect(factoryColour(model)).toBe(colour);
    // A room has no factory scheme: it starts from the palette's closest colour.
    expect(paints[nearestPaint(model)]![0]).toBe({ [RANGER_850_ID]: 'Naranja', [RANGER_ID]: 'Rojo', [RANGER_1800_ID]: 'Verde' }[id]);
    disposeAirframe(model);
  });

  it('is left alone until a colour is picked, and comes back exactly', () => {
    const model = buildFlightModel(aircraftById(RANGER_ID).aircraft);
    const factory = dyes(model);
    repaint(model, undefined);
    expect(dyes(model)).toEqual(factory);
    repaint(model, 5);
    repaint(model, 3);
    expect(new Set(dyes(model).map((dye) => new Color(...dye as [number, number, number]).getHexString()))).toEqual(new Set([paints[3][1].slice(1)]));
    repaint(model, undefined);
    expect(dyes(model)).toEqual(factory);
    disposeAirframe(model);
  });

  it('is what a version wears with nothing chosen, and each version keeps its own colour', () => {
    const choices = new PaintChoices();
    const [large, small] = [RANGER_ID, RANGER_850_ID].map((id) => buildFlightModel(aircraftById(id).aircraft));
    expect(choices.of(large!)).toBeUndefined();
    choices.choose(small!, 5);
    expect(choices.of(large!)).toBeUndefined();
    expect(choices.of(small!)).toBe(5);
    choices.choose(small!, undefined);
    expect(choices.of(small!)).toBeUndefined();
    for (const model of [large, small]) disposeAirframe(model!);
  });
});
