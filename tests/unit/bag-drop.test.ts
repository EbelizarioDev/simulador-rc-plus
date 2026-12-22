import { describe, expect, it } from 'vitest';
import { vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';
import {
  BAG_COUNT, BAG_DRAG_COEFFICIENT, BAG_GRAVITY_MS2, BAG_RINGS, BAG_SUBSTEP_SECONDS,
  BAG_TARGET, BAG_TERMINAL_SPEED_MS, bagScore, BagRun, beatsBag,
  type BagLanding,
} from '../../src/sim/bag-drop';

const STEP = 1 / 250;
const at = (north: number, east: number, z: number, time: number,
  velocity = vec3(0, 0, 0)): FlightState =>
  initialState({ position: vec3(north, east, z), velocity, time });

/** Observe the run at every physics step until the bag lands. */
function fall(run: BagRun, from: number, limit = 20): { landing: BagLanding; time: number } {
  for (let i = 1; i * STEP <= limit; i++) {
    const time = from + i * STEP;
    const landing = run.observe(at(0, 0, 0, time));
    if (landing) return { landing, time };
  }
  throw new Error('the bag did not land');
}

describe('saquito target and rings', () => {
  it('places the diana on the grass clear of the 12 m strip and pins the scoring rings', () => {
    expect(BAG_TARGET).toEqual({ x: 60, east: 25 });
    expect(Math.abs(BAG_TARGET.east)).toBeGreaterThan(6);
    expect(BAG_COUNT).toBe(5);
    expect(BAG_RINGS).toEqual([
      { radius: 2, points: 100 },
      { radius: 5, points: 50 },
      { radius: 10, points: 20 },
    ]);
  });

  it('scores at the ring boundaries and nothing beyond 10 m', () => {
    expect(bagScore(0)).toBe(100);
    expect(bagScore(1.999)).toBe(100);
    expect(bagScore(2)).toBe(100);
    expect(bagScore(2.001)).toBe(50);
    expect(bagScore(4.999)).toBe(50);
    expect(bagScore(5)).toBe(50);
    expect(bagScore(5.001)).toBe(20);
    expect(bagScore(9.999)).toBe(20);
    expect(bagScore(10)).toBe(20);
    expect(bagScore(10.001)).toBe(0);
    expect(bagScore(250)).toBe(0);
  });
});

describe('saquito free fall', () => {
  it('uses gravity 9.81 and quadratic drag toward a 15 m/s terminal speed', () => {
    expect(BAG_GRAVITY_MS2).toBe(9.81);
    expect(BAG_TERMINAL_SPEED_MS).toBe(15);
    expect(BAG_DRAG_COEFFICIENT).toBeCloseTo(BAG_GRAVITY_MS2 / BAG_TERMINAL_SPEED_MS ** 2, 12);
    expect(BAG_SUBSTEP_SECONDS).toBe(STEP);
    const run = new BagRun(0);
    expect(run.release(at(0, BAG_TARGET.east, -400, 0))).toBe(true);
    let speed = 0;
    for (let i = 1; i <= 250 * 8; i++) {
      run.observe(at(0, 0, 0, i * STEP));
      const bag = run.falling;
      if (!bag) break;
      speed = bag.velocity.z;
    }
    // After eight seconds it is at, and never past, the 15 m/s terminal speed.
    expect(speed).toBeGreaterThan(14.5);
    expect(speed).toBeLessThanOrEqual(BAG_TERMINAL_SPEED_MS);
  });

  it('drops a bag released at rest above the diana onto its centre for 100 points', () => {
    const run = new BagRun(0);
    expect(run.remaining).toBe(5);
    expect(run.release(at(BAG_TARGET.x, BAG_TARGET.east, -20, 0))).toBe(true);
    expect(run.remaining).toBe(4);
    expect(run.falling).toBeDefined();
    expect(run.falling?.position.x).toBe(BAG_TARGET.x);
    expect(run.falling?.position.y).toBe(BAG_TARGET.east);
    expect(run.falling?.position.z).toBe(-20);

    const { landing, time } = fall(run, 0);
    expect(landing.position.x).toBeCloseTo(BAG_TARGET.x, 9);
    expect(landing.position.y).toBeCloseTo(BAG_TARGET.east, 9);
    expect(landing.position.z).toBe(0);
    expect(landing.distance).toBeCloseTo(0, 9);
    expect(landing.points).toBe(100);
    expect(landing.releasedAt).toBe(0);
    expect(landing.landedAt).toBeGreaterThan(2);
    expect(landing.landedAt).toBeLessThan(3.2);
    expect(landing.landedAt).toBeLessThanOrEqual(time);
    expect(run.score).toBe(100);
    expect(run.last).toBe(landing);
    expect(run.falling).toBeUndefined();
  });

  it('inherits the aircraft velocity north but drags the bag short of the vacuum range', () => {
    const run = new BagRun(0);
    expect(run.release(at(0, BAG_TARGET.east, -20, 0, vec3(40, 0, 0)))).toBe(true);
    const { landing } = fall(run, 0);
    const north = landing.position.x;
    const fallSeconds = landing.landedAt - landing.releasedAt;
    // North of the release point, with no sideways drift.
    expect(north).toBeGreaterThan(0);
    expect(landing.position.y).toBeCloseTo(BAG_TARGET.east, 9);
    // Shorter than the vacuum range at the same true fall time, and shorter still
    // than the vacuum fall from 20 m (which takes less time than the dragged fall).
    expect(north).toBeLessThan(40 * fallSeconds);
    expect(north).toBeLessThan(40 * Math.sqrt(2 * 20 / BAG_GRAVITY_MS2));
    // Some of the release speed survives: it is not dropped straight down.
    expect(north).toBeGreaterThan(10);
    expect(landing.distance).toBeCloseTo(Math.hypot(north - BAG_TARGET.x, 0), 9);
    expect(landing.points).toBe(bagScore(landing.distance));
  });

  it('ignores a release while a bag is still falling and once the five bags are gone', () => {
    const run = new BagRun(0);
    expect(run.release(at(BAG_TARGET.x, BAG_TARGET.east, -20, 0))).toBe(true);
    expect(run.release(at(BAG_TARGET.x, BAG_TARGET.east, -20, 0))).toBe(false);
    expect(run.remaining).toBe(4);
    let time = fall(run, 0).time;
    for (let i = 0; i < BAG_COUNT - 1; i++) {
      expect(run.release(at(BAG_TARGET.x, BAG_TARGET.east, -20, time))).toBe(true);
      time = fall(run, time).time;
    }
    expect(run.released).toBe(5);
    expect(run.remaining).toBe(0);
    expect(run.done).toBe(true);
    expect(run.score).toBe(500);
    expect(run.release(at(BAG_TARGET.x, BAG_TARGET.east, -20, time))).toBe(false);
    expect(run.released).toBe(5);
  });
});

describe('saquito rewind', () => {
  it('restores releases after the rewound time and hands an unlanded bag back to the air', () => {
    const run = new BagRun(0);
    const firstRelease = 10;
    expect(run.release(at(BAG_TARGET.x, BAG_TARGET.east, -20, firstRelease))).toBe(true);
    const first = fall(run, firstRelease).landing;
    const secondRelease = first.landedAt + STEP;
    expect(run.release(at(0, BAG_TARGET.east, -20, secondRelease, vec3(40, 0, 0)))).toBe(true);
    const second = fall(run, secondRelease).landing;
    expect(run.released).toBe(2);
    expect(run.remaining).toBe(3);
    expect(run.score).toBe(first.points + second.points);

    // Rewind to while the second bag was in the air: the first stays landed and
    // the second falls again from its release point and lands in the same place.
    const mid = secondRelease + 50 * STEP;
    run.rewind(at(0, 0, 0, mid));
    expect(run.drops).toHaveLength(1);
    expect(run.drops[0]).toEqual(first);
    expect(run.falling?.id).toBe(second.id);
    expect(run.falling?.releasedAt).toBe(secondRelease);
    expect(run.released).toBe(2);
    expect(run.remaining).toBe(3);
    expect(run.score).toBe(first.points);
    const again = fall(run, mid).landing;
    expect(again.id).toBe(second.id);
    expect(again.position.x).toBeCloseTo(second.position.x, 6);
    expect(again.position.y).toBeCloseTo(second.position.y, 6);
    expect(again.landedAt).toBeCloseTo(second.landedAt, 6);
    expect(run.score).toBe(first.points + second.points);

    // Rewind to before either release: every bag is back on the rack.
    run.rewind(at(0, 0, 0, firstRelease - 1));
    expect(run.drops).toHaveLength(0);
    expect(run.falling).toBeUndefined();
    expect(run.released).toBe(0);
    expect(run.remaining).toBe(5);
    expect(run.score).toBe(0);
    // And a fresh release starts the numbering again.
    expect(run.release(at(BAG_TARGET.x, BAG_TARGET.east, -20, firstRelease))).toBe(true);
    expect(run.falling?.id).toBe(1);

    // Rewind past an in-flight release drops the bag back to the rack.
    run.rewind(at(0, 0, 0, firstRelease - 1));
    expect(run.falling).toBeUndefined();
    expect(run.remaining).toBe(5);
  });

  it('ranks records by the highest total and keeps the earlier one on a tie', () => {
    expect(beatsBag({ score: 150, dropped: 5, done: true }, { score: 100, dropped: 5, done: true }))
      .toBe(true);
    expect(beatsBag({ score: 100, dropped: 5, done: true }, { score: 100, dropped: 5, done: true }))
      .toBe(false);
    expect(beatsBag({ score: 0, dropped: 2, done: false }, { score: 100, dropped: 5, done: true }))
      .toBe(false);
  });
});
