import { describe, expect, it } from 'vitest';
import { vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';
import {
  BALLOON_COUNT, BALLOON_EAST_RANGE, BALLOON_MAX_HEIGHT_M, BALLOON_MIN_HEIGHT_M,
  BALLOON_NORTH_RANGE, BALLOON_RADIUS_M, BALLOON_REACH_M, BALLOONS,
  BalloonField, beatsBalloons,
} from '../../src/sim/balloons';

const REACH = .6;
const at = (north: number, east: number, height: number, time = 0): FlightState =>
  initialState({ position: vec3(north, east, -height), time });

describe('balloon layout', () => {
  it('spreads twelve deterministic balloons around the field, clear of the strip and above six metres', () => {
    expect(BALLOON_COUNT).toBe(12);
    expect(BALLOONS).toHaveLength(12);
    expect(BALLOONS.map(balloon => balloon.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(BALLOON_RADIUS_M).toBe(1);
    expect(BALLOON_REACH_M).toBe(.6);
    expect(BALLOON_MIN_HEIGHT_M).toBe(8);
    expect(BALLOON_MAX_HEIGHT_M).toBe(30);
    expect(BALLOON_NORTH_RANGE).toEqual({ min: -80, max: 160 });
    expect(BALLOON_EAST_RANGE).toEqual({ min: -90, max: 90 });
    const seen = new Set<string>();
    for (const balloon of BALLOONS) {
      expect(balloon.radius).toBe(BALLOON_RADIUS_M);
      expect(balloon.x).toBeGreaterThanOrEqual(-80);
      expect(balloon.x).toBeLessThanOrEqual(160);
      expect(balloon.east).toBeGreaterThanOrEqual(-90);
      expect(balloon.east).toBeLessThanOrEqual(90);
      expect(balloon.height).toBeGreaterThan(6);
      expect(balloon.height).toBeGreaterThanOrEqual(BALLOON_MIN_HEIGHT_M);
      expect(balloon.height).toBeLessThanOrEqual(BALLOON_MAX_HEIGHT_M);
      // Clear of the 12 m strip: the balloon sphere plus the airframe reach never reaches it.
      expect(Math.abs(balloon.east)).toBeGreaterThan(6 + balloon.radius + BALLOON_REACH_M);
      const key = `${balloon.x},${balloon.east},${balloon.height}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
    // Two flies in the same place would be one balloon too many.
    for (const a of BALLOONS) for (const b of BALLOONS) {
      if (a.id >= b.id) continue;
      expect(Math.hypot(a.x - b.x, a.east - b.east, a.height - b.height)).toBeGreaterThan(10);
    }
  });

  it('keeps every balloon away from the mission start point', () => {
    const start = at(-92, 0, 18);
    for (const balloon of BALLOONS) {
      const distance = Math.hypot(balloon.x + 92, balloon.east, balloon.height - 18);
      expect(distance).toBeGreaterThan(balloon.radius + BALLOON_REACH_M + 10);
    }
    expect(new BalloonField(start, REACH).observe(start)).toEqual([]);
  });
});

describe('balloon contact', () => {
  it('pops a balloon whose swept segment passes through it even when neither sample is inside', () => {
    const target = BALLOONS[0]!;
    const run = new BalloonField(at(target.x - 8, target.east, target.height, 0), REACH);
    const before = at(target.x - 8, target.east, target.height, 1);
    const after = at(target.x + 8, target.east, target.height, 2);
    // Neither endpoint is within balloon radius + reach of the centre.
    expect(Math.hypot(8, 0, 0)).toBeGreaterThan(target.radius + REACH);
    expect(run.observe(before)).toEqual([]);
    expect(run.observe(after)).toEqual([target.id]);
    expect(run.popped).toBe(1);
    expect(run.pops).toEqual([{ id: target.id, time: 2 }]);
    expect(run.done).toBe(false);
  });

  it('uses the balloon radius plus the airframe reach and ignores a segment that misses', () => {
    const target = BALLOONS[0]!;
    const sweep = (offset: number, reach: number) => {
      const run = new BalloonField(at(target.x - 10, target.east + offset, target.height, 0), reach);
      return run.observe(at(target.x + 10, target.east + offset, target.height, 1));
    };
    expect(sweep(0, 0)).toEqual([target.id]);
    expect(sweep(target.radius + .5, 0)).toEqual([]);
    expect(sweep(target.radius + .5, REACH)).toEqual([target.id]);
    expect(sweep(target.radius + REACH + .1, REACH)).toEqual([]);
    // A stationary sample inside the sphere pops it; one above its height does not.
    const inside = new BalloonField(at(target.x, target.east, target.height, 0), REACH);
    expect(inside.observe(at(target.x, target.east, target.height, 1))).toEqual([target.id]);
    const above = new BalloonField(at(target.x, target.east, target.height + 5, 0), REACH);
    expect(above.observe(at(target.x + 1, target.east, target.height + 5, 1))).toEqual([]);
  });

  it('pops each balloon at most once, however many times the path crosses it again', () => {
    const target = BALLOONS[1]!;
    const run = new BalloonField(at(target.x - 8, target.east, target.height, 0), REACH);
    expect(run.observe(at(target.x + 8, target.east, target.height, 1))).toEqual([target.id]);
    expect(run.observe(at(target.x - 8, target.east, target.height, 2))).toEqual([]);
    expect(run.observe(at(target.x + 8, target.east, target.height, 3))).toEqual([]);
    expect(run.popped).toBe(1);
    expect(run.pops).toEqual([{ id: target.id, time: 1 }]);
  });

  it('rewinds only the balloons popped after the restored time and lets them be popped again', () => {
    const [first, second, third] = BALLOONS as unknown as [typeof BALLOONS[number], typeof BALLOONS[number], typeof BALLOONS[number]];
    const run = new BalloonField(at(first.x - 8, first.east, first.height, 0), REACH);
    const cross = (balloon: typeof first, time: number) => {
      run.rewind(at(balloon.x - 8, balloon.east, balloon.height, time - .5));
      return run.observe(at(balloon.x + 8, balloon.east, balloon.height, time));
    };
    expect(cross(first, 2)).toEqual([first.id]);
    expect(cross(second, 5)).toEqual([second.id]);
    expect(cross(third, 8)).toEqual([third.id]);
    expect(run.pops.map(pop => pop.id)).toEqual([first.id, second.id, third.id]);

    run.rewind(at(second.x - 8, second.east, second.height, 3));
    expect(run.pops.map(pop => pop.id)).toEqual([first.id]);
    expect(run.popped).toBe(1);

    // The restored balloon pops again and takes the new sample's time.
    run.rewind(at(second.x - 8, second.east, second.height, 9));
    expect(run.observe(at(second.x + 8, second.east, second.height, 10))).toEqual([second.id]);
    expect(run.pops).toEqual([{ id: first.id, time: 2 }, { id: second.id, time: 10 }]);

    run.rewind(at(first.x - 8, first.east, first.height, 0));
    expect(run.popped).toBe(0);
    expect(run.pops).toEqual([]);
  });
});

describe('balloon result and scoring', () => {
  function popAll(step: number, startTime = 0): BalloonField {
    const run = new BalloonField(at(BALLOONS[0]!.x, BALLOONS[0]!.east, BALLOONS[0]!.height, startTime), REACH);
    BALLOONS.forEach((balloon, index) => {
      const time = startTime + (index + 1) * step;
      run.rewind(at(balloon.x - 8, balloon.east, balloon.height, time - .5));
      run.observe(at(balloon.x + 8, balloon.east, balloon.height, time));
    });
    return run;
  }

  it('reports popped count, time from the start to the last pop or now, and done with all twelve', () => {
    const start = at(-92, 0, 18, 4);
    const run = new BalloonField(start, REACH);
    expect(run.result(9)).toEqual({ popped: 0, elapsed: 5, done: false });
    const target = BALLOONS[0]!;
    run.rewind(at(target.x - 8, target.east, target.height, 9));
    expect(run.observe(at(target.x + 8, target.east, target.height, 10))).toEqual([target.id]);
    expect(run.result(20)).toEqual({ popped: 1, elapsed: 20 - 4, done: false });

    const full = popAll(2);
    expect(full.done).toBe(true);
    expect(full.result(999)).toEqual({ popped: 12, elapsed: 24, done: true });
    const offset = popAll(2, 10);
    expect(offset.result(999)).toEqual({ popped: 12, elapsed: 24, done: true });
  });

  it('ranks the session best by most popped, then by least time for a full set', () => {
    const partial = { popped: 6, elapsed: 12, done: false };
    const full = { popped: 12, elapsed: 40, done: true };
    const faster = { popped: 12, elapsed: 30, done: true };
    const slower = { popped: 12, elapsed: 50, done: true };
    expect(beatsBalloons(partial, { popped: 5, elapsed: 5, done: false })).toBe(true);
    expect(beatsBalloons(partial, { popped: 6, elapsed: 5, done: false })).toBe(false);
    expect(beatsBalloons({ popped: 0, elapsed: 0, done: false }, { popped: 0, elapsed: 5, done: false })).toBe(false);
    expect(beatsBalloons(full, partial)).toBe(true);
    expect(beatsBalloons(partial, full)).toBe(false);
    expect(beatsBalloons(faster, full)).toBe(true);
    expect(beatsBalloons(slower, full)).toBe(false);
    expect(beatsBalloons(full, full)).toBe(false);
  });

  it('points to the nearest remaining balloon and gives no hint once all are popped', () => {
    const start = at(-92, 0, 18, 0);
    const run = new BalloonField(start, REACH);
    const nearest = run.nearest(start)!;
    const closest = BALLOONS.reduce((best, balloon) =>
      Math.hypot(balloon.x + 92, balloon.east, balloon.height - 18)
        < Math.hypot(best.x + 92, best.east, best.height - 18) ? balloon : best);
    expect(nearest.balloon.id).toBe(closest.id);
    expect(nearest.north).toBe(closest.x + 92);
    expect(nearest.east).toBe(closest.east);
    expect(nearest.height).toBe(closest.height - 18);
    expect(nearest.distance).toBeCloseTo(Math.hypot(closest.x + 92, closest.east, closest.height - 18), 10);

    let time = 0;
    const pop = (balloon: typeof closest) => {
      time += 1;
      run.rewind(at(balloon.x - 8, balloon.east, balloon.height, time - .5));
      run.observe(at(balloon.x + 8, balloon.east, balloon.height, time));
    };
    pop(closest);
    expect(run.nearest(start)!.balloon.id).not.toBe(closest.id);
    for (const balloon of BALLOONS) if (balloon.id !== closest.id) pop(balloon);
    expect(run.done).toBe(true);
    expect(run.nearest(start)).toBeUndefined();
  });
});
