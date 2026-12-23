/** What a room shares about each pilot's aircraft (S2, S3 of `odd/tasks/orden-23-dic.md`). */
import { Vector3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';

import { AIRCRAFT_SHAPES, LOST_PARTS, spheresOf } from '../../multiplayer/collisions.mjs';
import { aircraftName, lostMask, lostParts, roomAircraft } from '../../src/app/room-aircraft';
import { TIP_BREAK_FRACTION, type LostPart } from '../../src/core/damage';
import { AIRCRAFT_REGISTRY, RANGER_ID, defaultAircraft } from '../../src/data/aircraft/registry';
import { disposeAirframe } from '../../src/render/airframe';
import { buildFlightModel } from '../../src/render/ranger';

/** The mask with these pieces gone. */
const without = (...lost: LostPart[]) => lostMask(lost);

describe('the server’s table of aircraft', () => {
  it('lists the registry, with the same spans', () => {
    expect(Object.keys(AIRCRAFT_SHAPES).sort()).toEqual(AIRCRAFT_REGISTRY.map(({ id }) => id).sort());
    for (const { id, aircraft } of AIRCRAFT_REGISTRY) expect(AIRCRAFT_SHAPES[id]!.span, id).toBe(aircraft.geometry.wingspan);
  });

  it('keeps the Ranger 1220 exactly as it was', () => {
    expect(spheresOf(RANGER_ID).map(({ at, radius }) => [...at, radius])).toEqual([
      ...Array.from({ length: 11 }, (_, i) => [-.02, (i - 5) * .109, -.096, .073]),
      ...Array.from({ length: 8 }, (_, i) => [.27 - i * .11, 0, 0, .076]),
      [-.5, .12, 0, .075], [-.5, -.12, 0, .075], [-.5, 0, -.09, .068],
    ]);
  });

  it.each(AIRCRAFT_REGISTRY)('covers the drawn $id and little else', ({ id, aircraft }) => {
    const model = buildFlightModel(aircraft), spheres = spheresOf(id);
    model.group.updateMatrixWorld(true);
    const { parts: p, dimensions: d } = model;
    const points = (mesh: Mesh) => {
      const position = mesh.geometry.getAttribute('position');
      return Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
    };
    // The Ranger 1220's spheres never followed its fin, and they stay as they were.
    const drawn = [p.wing, p.aileronLeft, p.aileronRight, p.fuselage, p.tailplane, p.elevator,
      ...id === RANGER_ID ? [] : [p.fin, p.rudder]].flatMap(points);
    // As close as the Ranger's own spheres have always followed it.
    const slack = .07 * d.wing.span;
    // Body axes are forward, right and down; the model's are forward, up and right.
    const beyond = Math.max(...drawn.map((point) => Math.min(...spheres.map(({ at: [x, y, z], radius }) =>
      point.distanceTo(new Vector3(x, -z, y)) - radius))));
    expect(beyond).toBeLessThan(slack);
    const reach = (k: 0 | 1 | 2, sign: 1 | -1) => Math.max(...spheres.map(({ at, radius }) => sign * at[k] + radius));
    for (const sign of [1, -1] as const) {
      expect(Math.abs(reach(1, sign) - d.wing.span / 2)).toBeLessThan(.02 * d.wing.span);
    }
    expect(reach(0, 1) - d.noseX).toBeLessThan(slack);
    expect(reach(0, -1) + d.tailX).toBeLessThan(slack);
    disposeAirframe(model);
  });

  it.each(AIRCRAFT_REGISTRY)('drops the pieces $id has lost, a wing with its tip', ({ id, aircraft }) => {
    const all = spheresOf(id), cut = TIP_BREAK_FRACTION * aircraft.geometry.wingspan / 2;
    const gone = (...lost: LostPart[]) => { const left = spheresOf(id, without(...lost)); return all.filter((one) => !left.includes(one)); };
    expect(spheresOf(id, 0)).toEqual(all);
    for (const [side, tip, wing, half] of [[-1, 'leftTip', 'leftWing', 'leftStabilizer'], [1, 'rightTip', 'rightWing', 'rightStabilizer']] as const) {
      expect(gone(tip).length).toBeGreaterThan(0);
      expect(gone(tip)).toEqual(all.filter(({ at }) => at[1] * side > cut));
      expect(gone(wing).length).toBeGreaterThan(gone(tip).length);
      expect(gone(wing)).toEqual(expect.arrayContaining(gone(tip)));
      expect(gone(half).length).toBeGreaterThan(0);
      for (const { at } of [...gone(wing), ...gone(half)]) expect(at[1] * side).toBeGreaterThan(0);
      expect(gone(half).some((one) => gone(wing).includes(one))).toBe(false);
    }
    expect(gone('mainLeft', 'mainRight', 'nose', 'tail')).toEqual([]);
  });
});

describe('the lost pieces of a pilot', () => {
  it('are one bit each, in the server’s order, and come back the same', () => {
    expect(new Set(LOST_PARTS).size).toBe(12);
    LOST_PARTS.forEach((part, i) => expect(lostMask([part])).toBe(2 ** i));
    expect(lostMask(undefined)).toBe(0);
    for (let mask = 0; mask < 2 ** LOST_PARTS.length; mask++) expect(lostMask(lostParts(mask))).toBe(mask);
    // An older server says nothing.
    expect(lostParts(undefined)).toEqual([]);
  });
});

describe('the aircraft of a pilot', () => {
  it('is the registry’s, and the first one when the page does not know it', () => {
    for (const entry of AIRCRAFT_REGISTRY) expect(roomAircraft(entry.id)).toBe(entry);
    expect(roomAircraft(undefined)).toBe(defaultAircraft());
    expect(roomAircraft('from-a-newer-server')).toBe(defaultAircraft());
  });

  it('is named shortly, with its size, and never twice the same', () => {
    expect(AIRCRAFT_REGISTRY.map(aircraftName)).toEqual(['Ranger V2 1220', 'PA-18 Super Cub 1700', 'Super Cub V2', 'Extra 300',
      'Cub clásico 1300', 'Warbird T-28 1400', 'F-16', 'Ranger 850', 'Ranger 1800', 'Mustang P-51D 1450', 'Mustang P-51D 800', 'Twin Otter']);
  });
});
