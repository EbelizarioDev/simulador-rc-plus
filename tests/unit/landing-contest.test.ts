import { describe, expect, it } from 'vitest';
import {
  CONTEST_ATTEMPTS,
  CONTEST_BOUNCE_HEIGHT_M,
  CONTEST_BOUNCE_PENALTY,
  CONTEST_CLIMB_AWAY_M,
  CONTEST_GO_AROUND_PENALTY,
  CONTEST_GO_AROUND_WINDOW_S,
  CONTEST_MAX_DISTANCE_M,
  CONTEST_STOPPED_SPEED_MS,
  contestDistance,
  contestScore,
  contestTotal,
  rankContest,
  type ContestAttempt,
} from '../../src/sim/landing-contest';

const score = (over: Partial<Parameters<typeof contestScore>[0]> = {}) =>
  contestScore({ outcome: 'touchdown', distance: 0, bounced: false, ...over });
const attempt = (n: number, value: ReturnType<typeof contestScore>): ContestAttempt =>
  ({ attempt: n, ...value });

describe('precision landing contest constants', () => {
  it('pins five attempts and the scoring penalties', () => {
    expect(CONTEST_ATTEMPTS).toBe(5);
    expect(CONTEST_MAX_DISTANCE_M).toBe(20);
    expect(CONTEST_BOUNCE_PENALTY).toBe(25);
    expect(CONTEST_GO_AROUND_PENALTY).toBe(50);
    expect(CONTEST_GO_AROUND_WINDOW_S).toBe(45);
    expect(CONTEST_CLIMB_AWAY_M).toBe(10);
    expect(CONTEST_BOUNCE_HEIGHT_M).toBe(.05);
    expect(CONTEST_STOPPED_SPEED_MS).toBe(1.5);
  });
});

describe('precision landing contest scoring', () => {
  it('scores a touchdown linearly from 100 at the target to 0 at 20 m, rounded', () => {
    expect(score({ distance: 0 }).base).toBe(100);
    expect(score({ distance: 5 }).base).toBe(75);
    expect(score({ distance: 10 }).base).toBe(50);
    expect(score({ distance: 15 }).base).toBe(25);
    expect(score({ distance: 20 }).base).toBe(0);
    expect(score({ distance: 25 }).base).toBe(0);
    expect(score({ distance: 2.5 }).base).toBe(88);
    expect(score({ distance: 0 }).total).toBe(100);
  });

  it('subtracts a fixed 25 point penalty when the wheels bounce after first contact', () => {
    expect(score({ distance: 0, bounced: true })).toMatchObject({
      base: 100, bouncePenalty: 25, total: 75, bounced: true,
    });
    expect(score({ distance: 20, bounced: true }).total).toBe(-25);
  });

  it('scores a go-around as -50, a crash as 0 and an invalidated attempt as 0', () => {
    const goAround = contestScore({ outcome: 'go-around', distance: null, bounced: false });
    expect(goAround).toMatchObject({
      outcome: 'go-around', base: 0, bouncePenalty: 0, goAroundPenalty: 50, total: -50, distance: null,
    });
    expect(contestScore({ outcome: 'crash', distance: null, bounced: false })).toMatchObject({
      outcome: 'crash', base: 0, bouncePenalty: 0, goAroundPenalty: 0, total: 0,
    });
    expect(contestScore({ outcome: 'touchdown', distance: 0, bounced: true, invalid: true })).toMatchObject({
      invalid: true, base: 0, bouncePenalty: 0, goAroundPenalty: 0, total: 0,
    });
  });

  it('measures the distance from the first contact to the target', () => {
    expect(contestDistance({ x: 20, offset: 0 })).toBeCloseTo(0, 12);
    expect(contestDistance({ x: 16, offset: 3 })).toBeCloseTo(5, 12);
  });
});

describe('precision landing contest classification', () => {
  it('ranks by score from highest to lowest and totals the five attempts', () => {
    const attempts = [
      attempt(1, score({ distance: 0 })),            // 100
      attempt(2, score({ distance: 10, bounced: true })), // 25
      attempt(3, contestScore({ outcome: 'go-around', distance: null })),
      attempt(4, contestScore({ outcome: 'crash', distance: null })),
      attempt(5, score({ distance: 5 })),            // 75
    ];
    expect(rankContest(attempts).map(a => a.attempt)).toEqual([1, 5, 2, 4, 3]);
    expect(contestTotal(attempts)).toBe(100 + 25 - 50 + 0 + 75);
  });

  it('ranks invalidated attempts last and tie-breaks equal scores by distance then attempt order', () => {
    const attempts = [
      attempt(1, score({ distance: 10 })), // 50
      attempt(2, score({ distance: 5 })),  // 75
      contestScore({ outcome: 'touchdown', distance: 0, invalid: true }),
      { attempt: 4, ...score({ distance: 10 }) }, // 50, later attempt
      contestScore({ outcome: 'crash', distance: null }),
    ].map((value, index) => ({ attempt: index + 1, ...value } as ContestAttempt));
    expect(rankContest(attempts).map(a => a.attempt)).toEqual([2, 1, 4, 5, 3]);
  });
});
