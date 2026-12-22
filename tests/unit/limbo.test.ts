import { describe, expect, it } from 'vitest';
import { vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';
import {
  LIMBO_FLOOR_HEIGHT_M,
  LIMBO_GATE_X,
  LIMBO_HALF_WIDTH,
  LIMBO_LEVEL_DROP_M,
  LIMBO_START_HEIGHT_M,
  LimboRun,
  beatsLimbo,
  limboBarHeight,
} from '../../src/sim/limbo';

const HALF = .2;
const at = (north: number, east: number, height: number, time = 0): FlightState =>
  initialState({ position: vec3(north, east, -height), time });

describe('limbo constants and bar heights', () => {
  it('pins the gate, the fourteen-metre opening and the descending bar heights', () => {
    expect(LIMBO_GATE_X).toBe(40);
    expect(LIMBO_HALF_WIDTH).toBe(7);
    expect(LIMBO_START_HEIGHT_M).toBe(6);
    expect(LIMBO_LEVEL_DROP_M).toBe(.75);
    expect(LIMBO_FLOOR_HEIGHT_M).toBe(1.5);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(limboBarHeight)).toEqual([6, 5.25, 4.5, 3.75, 3, 2.25, 1.5, 1.5]);
    expect(limboBarHeight(-1)).toBe(6);
  });
});

describe('limbo crossings', () => {
  it('passes below the bar, interpolates at the gate plane, records clearance and lowers the bar', () => {
    const run = new LimboRun(at(30, -2, 5.5, 0), HALF);
    const crossing = run.observe(at(50, 2, 5.5, 2));
    expect(crossing).toMatchObject({
      level: 1, barHeight: 6, passed: true,
    });
    expect(crossing?.east).toBeCloseTo(0, 10);
    expect(crossing?.height).toBeCloseTo(5.5, 10);
    expect(crossing?.highest).toBeCloseTo(5.7, 10);
    expect(crossing?.clearance).toBeCloseTo(.3, 10);
    expect(crossing?.reason).toBeUndefined();
    expect(run.level).toBe(1);
    expect(run.cleared).toBe(1);
    expect(run.barHeight).toBe(5.25);
    expect(run.lastClearance).toBeCloseTo(.3, 10);
    expect(run.done).toBe(false);
  });

  it('calls above-bar and outside-post crossings falls and ends the run without levelling up', () => {
    const high = new LimboRun(at(30, 0, 6, 0), HALF);
    expect(high.observe(at(50, 0, 6, 1))).toMatchObject({ passed: false, reason: 'above' });
    expect(high.done).toBe(true);
    expect(high.cleared).toBe(0);
    expect(high.barHeight).toBe(6);
    expect(high.observe(at(60, 0, 2, 2))).toBeUndefined();

    const wide = new LimboRun(at(30, LIMBO_HALF_WIDTH, 4, 0), HALF);
    expect(wide.observe(at(50, LIMBO_HALF_WIDTH, 4, 1))).toMatchObject({ passed: false, reason: 'outside' });
    expect(wide.done).toBe(true);
    expect(wide.cleared).toBe(0);

    // Touching the bar is not a pass either: the strict underside is required.
    const touching = new LimboRun(at(30, 0, 5.8, 0), HALF);
    expect(touching.observe(at(50, 0, 5.8, 1))).toMatchObject({ passed: false, reason: 'above', clearance: 0 });
  });

  it('ignores southbound crossings and rewinds the current attempt only', () => {
    const run = new LimboRun(at(30, 0, 4, 0), HALF);
    expect(run.observe(at(50, 0, 4, 5))).toMatchObject({ passed: true });
    expect(run.level).toBe(1);
    run.rewind(at(30, 0, 4, 4));
    expect(run.level).toBe(0);
    expect(run.barHeight).toBe(6);
    expect(run.done).toBe(false);
    expect(run.observe(at(50, 0, 4, 6))).toMatchObject({ passed: true, level: 1 });

    const south = new LimboRun(at(50, 0, 4, 0), HALF);
    expect(south.observe(at(30, 0, 4, 1))).toBeUndefined();
    expect(south.level).toBe(0);
    expect(south.done).toBe(false);

    // Repositioning restarts the attempt clock; a rewind in the new attempt keeps the old level.
    const attempt = new LimboRun(at(30, 0, 4, 0), HALF);
    attempt.observe(at(50, 0, 4, 5));
    attempt.reposition(at(30, 0, 5, 0));
    attempt.observe(at(50, 0, 5, 3));
    expect(attempt.level).toBe(2);
    attempt.rewind(at(30, 0, 5, 2));
    expect(attempt.level).toBe(1);
    expect(attempt.barHeight).toBe(5.25);
    expect(attempt.lastClearance).toBeCloseTo(6 - 4.2, 10);
  });

  it('ranks records by levels cleared and breaks ties by the smallest last clearance', () => {
    expect(beatsLimbo({ cleared: 2, lastClearance: .8 }, { cleared: 1, lastClearance: .1 })).toBe(true);
    expect(beatsLimbo({ cleared: 2, lastClearance: .5 }, { cleared: 2, lastClearance: .6 })).toBe(true);
    expect(beatsLimbo({ cleared: 2, lastClearance: .5 }, { cleared: 2, lastClearance: .5 })).toBe(false);
    expect(beatsLimbo({ cleared: 2, lastClearance: .5 }, { cleared: 2, lastClearance: .4 })).toBe(false);
    expect(beatsLimbo({ cleared: 0, lastClearance: undefined }, { cleared: 0, lastClearance: undefined })).toBe(false);
  });
});
