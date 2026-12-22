import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { AIRCRAFT } from '../../src/app/flight';
import { vec3 } from '../../src/core/frames';
import { initialState } from '../../src/core/simulation';
import { BAG_DUST_SECONDS, BagDropView } from '../../src/render/bag-drop';
import { airframeDimensions } from '../../src/render/geometry';
import { FieldObstacles } from '../../src/render/obstacles';
import { BAG_TARGET, type BagLanding } from '../../src/sim/bag-drop';

const ranger = airframeDimensions(AIRCRAFT);
const at = (north: number, east: number, height: number) =>
  initialState({ position: vec3(north, east, -height) });

const landingAt = (id: number, north: number, east: number): BagLanding => ({
  id, releasedAt: 1, landedAt: 2,
  origin: vec3(north, east, -20), velocity: vec3(0, 0, 0),
  position: vec3(north, east, 0),
  distance: Math.hypot(north - BAG_TARGET.x, east - BAG_TARGET.east),
  points: 100,
});

describe('saquito bag view', () => {
  it('shows the flat diana on the grass with one ring per scoring distance', () => {
    const scene = new Scene();
    const view = new BagDropView();
    scene.add(view.group);
    view.show();
    expect(scene.getObjectByName('bagDrop')).toBe(view.group);
    expect(view.group.visible).toBe(true);
    const diana = view.group.getObjectByName('bagDiana')!;
    expect(diana.position.x).toBe(BAG_TARGET.x);
    expect(diana.position.z).toBe(BAG_TARGET.east);
    // Slightly above the ground so it does not z-fight, but still flat on it.
    expect(diana.position.y).toBeGreaterThan(0);
    expect(diana.position.y).toBeLessThan(.1);
    for (const radius of [2, 5, 10]) {
      const ring = diana.getObjectByName('bagRing-' + radius)!;
      expect(ring).toBeDefined();
      expect(ring.rotation.x).toBeCloseTo(-Math.PI / 2, 6);
    }
  });

  it('places the falling bag from the NED position and hides it when there is none', () => {
    const scene = new Scene();
    const view = new BagDropView();
    scene.add(view.group);
    view.show();
    const bag = view.group.getObjectByName('bagFalling')!;
    expect(bag.visible).toBe(false);
    view.fall({ x: 30, y: 24, z: -18 });
    expect(bag.visible).toBe(true);
    // Three.js: x north, y up, z east.
    expect(bag.position.x).toBe(30);
    expect(bag.position.y).toBe(18);
    expect(bag.position.z).toBe(24);
    view.fall(undefined);
    expect(bag.visible).toBe(false);
  });

  it('marks each landing with a dust puff, keeps the marker and clears it on restart or close', () => {
    const scene = new Scene();
    const view = new BagDropView();
    scene.add(view.group);
    view.show();
    const landing = landingAt(1, BAG_TARGET.x + 3, BAG_TARGET.east - 4);
    view.land(landing, 1000);
    const marker = view.group.getObjectByName('bagMarker-1')!;
    const dust = view.group.getObjectByName('bagDust-1')!;
    expect(marker.visible).toBe(true);
    expect(marker.position.x).toBe(landing.position.x);
    expect(marker.position.z).toBe(landing.position.y);
    expect(dust.visible).toBe(true);

    view.animate(1000 + BAG_DUST_SECONDS * 500);
    expect(dust.visible).toBe(true);
    view.animate(1000 + BAG_DUST_SECONDS * 1000 + 1);
    expect(dust.visible).toBe(false);
    expect(marker.visible).toBe(true);

    // Restoring a run's landings rebuilds the markers without reviving the puffs.
    view.restore([landing, landingAt(2, BAG_TARGET.x - 2, BAG_TARGET.east + 1)]);
    expect(view.group.getObjectByName('bagMarker-1')!.visible).toBe(true);
    expect(view.group.getObjectByName('bagMarker-2')!.visible).toBe(true);
    expect(view.group.getObjectByName('bagDust-2')!.visible).toBe(false);

    // Restart clears the markers; closing leaves the scene and clears them too.
    view.show();
    expect(view.group.getObjectByName('bagMarker-1')).toBeUndefined();
    view.land(landing, 2000);
    view.hide();
    expect(scene.getObjectByName('bagDrop')).toBeUndefined();
    expect(view.group.getObjectByName('bagMarker-1')).toBeUndefined();
  });

  it('is not a scenery obstacle: the diana and the bag never register a crash hit', () => {
    const scene = new Scene();
    const view = new BagDropView();
    scene.add(view.group);
    view.show();
    view.fall({ x: BAG_TARGET.x, y: BAG_TARGET.east, z: -1 });
    const index = new FieldObstacles(scene);
    const hit = index.hit(
      at(BAG_TARGET.x - 5, BAG_TARGET.east, 2),
      at(BAG_TARGET.x + 5, BAG_TARGET.east, 2),
      ranger,
    );
    expect(hit).toBeUndefined();
  });
});
