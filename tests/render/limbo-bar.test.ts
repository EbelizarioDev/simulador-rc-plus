import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { AIRCRAFT, AppFlight } from '../../src/app/flight';
import { vec3 } from '../../src/core/frames';
import { initialState } from '../../src/core/simulation';
import { airframeDimensions } from '../../src/render/geometry';
import { FieldObstacles } from '../../src/render/obstacles';
import { LIMBO_BAR_LABEL, LimboBar } from '../../src/render/limbo-bar';
import { LIMBO_START_HEIGHT_M } from '../../src/sim/limbo';

const ranger = airframeDimensions(AIRCRAFT);
const at = (north: number, east: number, height: number) =>
  initialState({ position: vec3(north, east, -height) });

describe('limbo bar in the obstacle index', () => {
  it('reports a hit with the limbo label through the bar and none below it, and removes it on close', () => {
    const scene = new Scene();
    let invalidations = 0;
    const bar = new LimboBar(() => { invalidations++; });
    scene.add(bar.group);
    bar.show(LIMBO_START_HEIGHT_M);
    let index = new FieldObstacles(scene);
    const sweep = (height: number, east = 0) =>
      index.hit(at(30, east, height), at(50, east, height), ranger);

    expect(sweep(LIMBO_START_HEIGHT_M)).toBe(LIMBO_BAR_LABEL);
    expect(sweep(2)).toBeUndefined();
    expect(sweep(1, -7)).toBe(LIMBO_BAR_LABEL);

    // Lowering the bar retires the old height from the rebuilt index.
    bar.setHeight(3);
    expect(invalidations).toBeGreaterThan(0);
    index = new FieldObstacles(scene);
    expect(sweep(4)).toBeUndefined();
    expect(sweep(3)).toBe(LIMBO_BAR_LABEL);

    bar.hide();
    index = new FieldObstacles(scene);
    expect(sweep(3)).toBeUndefined();
    expect(sweep(1, -7)).toBeUndefined();
    expect(scene.getObjectByName('limboBar')).toBeUndefined();
    expect(scene.getObjectByName('limboPost')).toBeUndefined();
  });

  it('breaks the aircraft on a bar hit through the existing obstacle path', () => {
    const scene = new Scene();
    const bar = new LimboBar();
    scene.add(bar.group);
    bar.show(LIMBO_START_HEIGHT_M);
    const index = new FieldObstacles(scene);
    const flight = new AppFlight();
    flight.obstacleTest = (before, after) => index.hit(before, after, ranger);
    flight.state = initialState({ position: vec3(37, 0, -6.1), velocity: vec3(16, 0, 0) });
    for (let i = 0; i < 200 && !flight.crashed; i++) flight.stepOnce();
    expect(flight.obstacle).toBe(LIMBO_BAR_LABEL);
    expect(flight.crashed).toBe(true);
    expect(flight.damage.wing).toBeGreaterThanOrEqual(1);
    expect(flight.damage.motorMount).toBeGreaterThanOrEqual(1);
  });
});
