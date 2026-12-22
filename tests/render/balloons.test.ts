import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { AIRCRAFT } from '../../src/app/flight';
import { vec3 } from '../../src/core/frames';
import { initialState } from '../../src/core/simulation';
import { BALLOON_BURST_SECONDS, BalloonFieldView } from '../../src/render/balloons';
import { airframeDimensions } from '../../src/render/geometry';
import { FieldObstacles } from '../../src/render/obstacles';
import { BALLOONS } from '../../src/sim/balloons';

const ranger = airframeDimensions(AIRCRAFT);
const at = (north: number, east: number, height: number) =>
  initialState({ position: vec3(north, east, -height) });

describe('balloon field view', () => {
  it('shows one colourful balloon per entry, hides a popped one and runs a short burst', () => {
    const scene = new Scene();
    const view = new BalloonFieldView();
    scene.add(view.group);
    view.show(BALLOONS);
    expect(scene.getObjectByName('balloons')).toBe(view.group);
    expect(view.group.visible).toBe(true);
    const nodes = BALLOONS.map(balloon => view.group.getObjectByName('balloon-' + balloon.id)!);
    expect(nodes.every(node => node !== undefined && node.visible)).toBe(true);

    view.pop(0, 1000);
    expect(nodes[0]!.visible).toBe(false);
    expect(nodes[1]!.visible).toBe(true);
    const burst = view.group.getObjectByName('balloonBurst-0')!;
    expect(burst.visible).toBe(true);

    // The burst expands and fades, then disappears after its short life.
    view.animate(1000 + BALLOON_BURST_SECONDS * 500);
    expect(burst.visible).toBe(true);
    view.animate(1000 + BALLOON_BURST_SECONDS * 1000 + 1);
    expect(burst.visible).toBe(false);

    view.restore([0]);
    expect(nodes[0]!.visible).toBe(false);
    expect(nodes[1]!.visible).toBe(true);
    view.restore([]);
    expect(nodes.every(node => node.visible)).toBe(true);
    expect(burst.visible).toBe(false);
  });

  it('reappears on restart and leaves the scene on close', () => {
    const scene = new Scene();
    const view = new BalloonFieldView();
    scene.add(view.group);
    view.show(BALLOONS);
    view.pop(3, 500);
    view.show(BALLOONS);
    expect(view.group.getObjectByName('balloon-3')!.visible).toBe(true);
    expect(view.group.getObjectByName('balloonBurst-3')!.visible).toBe(false);
    view.hide();
    expect(scene.getObjectByName('balloons')).toBeUndefined();
  });

  it('is not a scenery obstacle: touching a balloon does not register a crash hit', () => {
    const scene = new Scene();
    const view = new BalloonFieldView();
    scene.add(view.group);
    view.show(BALLOONS);
    const index = new FieldObstacles(scene);
    const target = BALLOONS[0]!;
    const hit = index.hit(
      at(target.x - 5, target.east, target.height),
      at(target.x + 5, target.east, target.height),
      ranger,
    );
    expect(hit).toBeUndefined();
  });
});
