import { describe, expect, it } from 'vitest';
import { courses, type RingPass } from '../../src/sim/rings';
import { MISS_PENALTY_S, beatsTrial, countdownLabel, trialResult } from '../../src/sim/time-trial';

const pass = (index: number, time: number, points: number): RingPass =>
  ({ index, time, points, eastError: 0, heightError: 0, distance: points ? 0 : 9 });

describe('time trial course', () => {
  it('adds a ten-ring Contrarreloj course flown north along the runway', () => {
    const { name, rings } = courses.sprint;
    expect(name).toBe('Contrarreloj');
    expect(rings).toHaveLength(10);
    for (let i = 1; i < rings.length; i++) expect(rings[i]!.x).toBeGreaterThan(rings[i - 1]!.x);
    for (const ring of rings) expect(ring.height).toBeGreaterThan(ring.radius + 5);
  });
});

describe('time trial scoring', () => {
  it('times from the start, splits each ring and adds a penalty per missed ring', () => {
    const result = trialResult([pass(0, 12, 80), pass(1, 14.5, 0), pass(2, 16, 90)], 10);
    expect(result.elapsed).toBeCloseTo(6, 10);
    expect(result.splits.map(s => +s.toFixed(3))).toEqual([2, 2.5, 1.5]);
    expect(result.misses).toBe(1);
    expect(result.penalty).toBe(MISS_PENALTY_S);
    expect(MISS_PENALTY_S).toBe(3);
    expect(result.total).toBeCloseTo(9, 10);
  });

  it('scores nothing before the first ring', () => {
    expect(trialResult([], 4)).toEqual({ elapsed: 0, splits: [], misses: 0, penalty: 0, total: 0 });
  });

  it('ranks the lower total, so a clean slower run beats a faster one with misses', () => {
    const clean = [pass(0, 3, 50), pass(1, 7, 50)];
    const sloppy = [pass(0, 2, 0), pass(1, 5, 50)];
    expect(beatsTrial(clean, 0, sloppy, 0)).toBe(true);
    expect(beatsTrial(sloppy, 0, clean, 0)).toBe(false);
    // Each run is timed from its own start.
    expect(beatsTrial([pass(0, 105, 50), pass(1, 106, 50)], 100, clean, 0)).toBe(true);
  });
});

describe('countdown', () => {
  it('reads 3, 2, 1 and ¡Ya! before handing the flight back', () => {
    expect(countdownLabel(3000)).toBe('3');
    expect(countdownLabel(2001)).toBe('3');
    expect(countdownLabel(2000)).toBe('2');
    expect(countdownLabel(1000)).toBe('1');
    expect(countdownLabel(1)).toBe('1');
    expect(countdownLabel(0)).toBe('¡Ya!');
    expect(countdownLabel(-700)).toBe('¡Ya!');
    expect(countdownLabel(-1000)).toBeUndefined();
  });
});
