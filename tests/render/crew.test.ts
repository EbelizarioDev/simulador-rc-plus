/** The figures: every look, the pilot's own one and the other pilots of a room (S5, S6 of `odd/tasks/orden-23-dic.md`). */
import { Box3, Color, InstancedMesh, Matrix4, Mesh, Scene, Vector3, type Object3D } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { LOOK_FIELDS, packLook, unpackLook, type Look } from '../../multiplayer/looks.mjs';
import { Crew } from '../../src/render/crew';
import { stationSpot } from '../../src/render/stations';
import { RcPilot } from '../../src/render/rc-pilot';
import { eyeHeight, homeSpot } from '../../src/render/pilot-position';

const sun = new Vector3(30, 40, 10), far = new Vector3(100, 2, 100);
const meshes = (root: Object3D) => {
  const found: Mesh[] = [];
  root.traverseVisible((node) => { if (node instanceof Mesh) found.push(node); });
  return found;
};
/** Every colour painted on a figure. */
const paints = (root: Object3D) => {
  const found = new Set<string>(), c = new Color();
  for (const { geometry } of meshes(root)) {
    const colour = geometry.getAttribute('color');
    if (colour?.itemSize === 3) for (let i = 0; i < colour.count; i++) found.add(c.fromBufferAttribute(colour, i).getHexString());
  }
  return found;
};
/** Half the width of a figure between two heights, arms left out by their reach from the trunk's middle. */
const width = (root: Object3D, low: number, high: number, reach = 1) => {
  let most = 0;
  const p = new Vector3();
  root.updateMatrixWorld(true);
  for (const mesh of meshes(root)) {
    const at = mesh.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
      if (p.y >= low && p.y <= high && Math.abs(p.x) < reach) most = Math.max(most, Math.abs(p.x));
    }
  }
  return most;
};
const figure = (look: Partial<Look> = {}) => {
  const pilot = new RcPilot(packLook(look));
  pilot.pose({ north: 0, east: 0 }, new Vector3(0, eyeHeight, 9), sun);
  return pilot.group.children[0]!;
};

describe('a figure', () => {
  it('stands on the ground at the same height with every sex, hair and outfit, holding the transmitter', () => {
    for (let sex = 0; sex < 2; sex++) for (let hair = 0; hair < LOOK_FIELDS.hair.count; hair++) for (let outfit = 0; outfit < LOOK_FIELDS.outfit.count; outfit++) {
      const box = new Box3().setFromObject(figure({ sex, hair, outfit }));
      const name = `${sex} ${hair} ${outfit}`;
      expect(box.min.y, name).toBeCloseTo(0, 2);
      expect(box.max.y, name).toBeGreaterThan(1.74);
      expect(box.max.y, name).toBeLessThan(1.9);
      expect(box.max.z, name).toBeGreaterThan(.45);
    }
  });

  it('shows the skin and the hair chosen, on the head and on bare legs', () => {
    const tones = Array.from({ length: LOOK_FIELDS.skin.count }, (_, skin) => paints(figure({ skin, hair: LOOK_FIELDS.hair.count - 1 })));
    for (const [i, one] of tones.entries()) for (const other of tones.slice(i + 1)) expect([...one]).not.toEqual([...other]);
    const hairs = Array.from({ length: LOOK_FIELDS.hairColour.count }, (_, hairColour) => [...paints(figure({ hairColour, outfit: 1 }))].join());
    expect(new Set(hairs).size).toBe(hairs.length);
    const outfits = Array.from({ length: LOOK_FIELDS.outfit.count }, (_, outfit) => [...paints(figure({ outfit }))].join());
    expect(new Set(outfits).size).toBe(outfits.length);
  });

  it('is narrower in the shoulders and the waist, and not in the hips, when it is a woman', () => {
    for (let outfit = 0; outfit < LOOK_FIELDS.outfit.count; outfit++) {
      const man = figure({ outfit }), woman = figure({ sex: 1, outfit });
      expect(width(woman, 1.33, 1.42)).toBeLessThan(width(man, 1.33, 1.42) - .015);
      expect(width(woman, .9, .96)).toBeGreaterThan(width(man, .9, .96) - .015);
    }
  });

  it('changes clothes in place and frees the old ones', () => {
    const pilot = new RcPilot();
    const old = meshes(pilot.group.children[0]!), freed = vi.fn();
    for (const { geometry } of old) geometry.addEventListener('dispose', freed);
    pilot.wear(0);
    expect(freed).not.toHaveBeenCalled();
    pilot.wear(packLook({ sex: 1, outfit: 4 }));
    expect(freed).toHaveBeenCalledTimes(old.length);
    expect(pilot.group.children[0]!.getObjectByName('rc-thigh')).toBeDefined();
    expect(meshes(pilot.group.children[0]!)).toHaveLength(old.length);
  });
});

describe('the other pilots of a room', () => {
  const crew = () => { const scene = new Scene(); return { scene, crew: new Crew(scene) }; };
  const members = [1, 2, 3, 4, 5, 6, 7].map((seat) => ({ seat, look: packLook({ sex: seat % 2, outfit: seat % 6 }), spot: stationSpot('club', seat - 1) }));
  const eye = new Vector3(0, 50, 0);
  const at = (scene: Scene) => {
    scene.updateMatrixWorld(true);
    return scene.getObjectsByProperty('name', 'crew-pilot').map((pilot) => pilot.getWorldPosition(new Vector3()));
  };

  it('stand on their stations before any aircraft is in the air, with two draws each and one for every shadow', () => {
    const { scene, crew: people } = crew();
    people.gather(members);
    people.on = true;
    people.draw(eye, sun);
    expect(at(scene).map(({ x, y, z }) => [x, y, z])).toEqual(members.map(({ spot }) => [spot.north, 0, spot.east]));
    expect(meshes(scene).length).toBeLessThanOrEqual(2 * members.length + 1);
    for (const mesh of meshes(scene)) expect(mesh.castShadow).toBe(false);
    const shades = scene.getObjectByName('crew-shades') as InstancedMesh, matrix = new Matrix4();
    expect(shades.count).toBe(members.length);
    shades.getMatrixAt(0, matrix);
    expect(new Vector3().setFromMatrixPosition(matrix).distanceTo(at(scene)[0]!)).toBeLessThan(1);
  });

  it('look at their own aircraft and up at it, or over the field without one', () => {
    const { scene, crew: people } = crew();
    people.gather(members.slice(0, 2));
    people.on = true;
    people.watch(1, new Vector3(members[0]!.spot.north + 10, 12, members[0]!.spot.east));
    people.draw(eye, sun);
    const [one, two] = scene.getObjectsByProperty('name', 'crew-pilot') as [Object3D, Object3D];
    const front = (o: Object3D) => new Vector3(0, 0, 1).applyQuaternion(o.quaternion);
    expect(front(one).x).toBeCloseTo(1, 5);
    expect(front(two).z).toBeCloseTo(1, 5);
    const head = (o: Object3D) => new Vector3(0, 0, 1).applyQuaternion(o.getObjectByName('rc-head')!.quaternion).y;
    expect(head(one)).toBeGreaterThan(.3);
    expect(head(two)).toBeLessThan(.1);
    people.watch(1, undefined);
    people.draw(eye, sun);
    expect(front(one).z).toBeCloseTo(1, 5);
  });

  it('leave with the room, change with their look and free what they wore', () => {
    const { scene, crew: people } = crew();
    people.gather(members.slice(0, 3));
    const [one, two] = scene.getObjectsByProperty('name', 'crew-pilot') as Object3D[];
    const freed = vi.fn();
    for (const { geometry } of meshes(two!)) geometry.addEventListener('dispose', freed);
    people.gather([members[0]!, { ...members[1]!, look: 0 }]);
    expect(at(scene)).toHaveLength(2);
    expect(scene.getObjectsByProperty('name', 'crew-pilot')[0]).toBe(one);
    expect(freed).toHaveBeenCalledTimes(2);
    people.on = true;
    people.draw(eye, sun);
    expect(meshes(scene)).toHaveLength(5);
    people.gather([]);
    people.draw(eye, sun);
    expect(at(scene)).toHaveLength(0);
    expect(meshes(scene)).toHaveLength(0);
  });

  it('are hidden while nobody flies, and one of them when the camera stands in his place', () => {
    const { scene, crew: people } = crew();
    people.gather(members);
    people.draw(eye, sun);
    expect(meshes(scene)).toHaveLength(0);
    people.on = true;
    const { north, east } = members[2]!.spot;
    people.draw(new Vector3(north, eyeHeight, east), sun);
    expect(meshes(scene)).toHaveLength(2 * (members.length - 1) + 1);
    expect((scene.getObjectByName('crew-shades') as InstancedMesh).count).toBe(members.length - 1);
  });

  it('do not turn into obstacles, and an unknown look is the default one', () => {
    const { scene, crew: people } = crew();
    people.gather([{ seat: 4, look: -5, spot: homeSpot }]);
    people.on = true;
    people.watch(4, far);
    people.draw(eye, sun);
    expect(paints(scene)).toEqual(paints(figure()));
    expect(unpackLook(0).outfit).toBe(0);
  });
});
