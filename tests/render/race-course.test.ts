import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { AIRCRAFT } from '../../src/app/flight';
import { vec3 } from '../../src/core/frames';
import { initialState } from '../../src/core/simulation';
import { airframeDimensions } from '../../src/render/geometry';
import { FieldObstacles } from '../../src/render/obstacles';
import {
  RACE_BANNER_NAME,
  RACE_COURSE_NAME,
  RACE_PYLON_HEIGHT_M,
  RACE_PYLON_LABEL,
  RaceCourseView,
} from '../../src/render/race-course';
import { RACE_NORTH_PYLON_X, RACE_SOUTH_PYLON_X, RACE_START_X } from '../../src/sim/race';

const ranger = airframeDimensions(AIRCRAFT);
const at = (north: number, east: number, height: number) =>
  initialState({ position: vec3(north, east, -height) });

describe('race course view', () => {
  it('shows two tall chequered/red pylons and the start line only during a race', () => {
    const scene = new Scene();
    let invalidations = 0;
    const view = new RaceCourseView(scene, () => { invalidations++; });
    scene.add(view.group);
    expect(view.group.name).toBe(RACE_COURSE_NAME);
    expect(view.group.visible).toBe(false);
    expect(RACE_PYLON_HEIGHT_M).toBeGreaterThanOrEqual(10);
    expect(view.group.getObjectByName(RACE_BANNER_NAME)).toBeTruthy();

    let index = new FieldObstacles(scene);
    const sweep = (north: number, east: number, height: number) =>
      index.hit(at(north, east, height), at(north + 1, east, height), ranger);
    expect(sweep(RACE_NORTH_PYLON_X, 0, 6)).toBeUndefined();
    expect(sweep(RACE_SOUTH_PYLON_X, 0, 6)).toBeUndefined();

    view.show();
    expect(view.group.visible).toBe(true);
    expect(invalidations).toBeGreaterThan(0);
    index = new FieldObstacles(scene);
    expect(sweep(RACE_NORTH_PYLON_X, 0, 6)).toBe(RACE_PYLON_LABEL);
    expect(sweep(RACE_SOUTH_PYLON_X, 0, 6)).toBe(RACE_PYLON_LABEL);
    // The checkered start/finish banner is visual only: it does not break a plane.
    expect(sweep(RACE_START_X, 0, .2)).toBeUndefined();

    const before = invalidations;
    view.hide();
    expect(view.group.visible).toBe(false);
    expect(invalidations).toBeGreaterThan(before);
    index = new FieldObstacles(scene);
    expect(sweep(RACE_NORTH_PYLON_X, 0, 6)).toBeUndefined();
    expect(sweep(RACE_SOUTH_PYLON_X, 0, 6)).toBeUndefined();
  });
});
