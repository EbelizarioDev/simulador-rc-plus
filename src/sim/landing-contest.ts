import { targetX, type Touchdown } from './landing-run';

/** Precision landing contest: five attempts from the same guided final. */
export const CONTEST_ATTEMPTS = 5;
/** Base score falls linearly from 100 at the target to 0 at this distance. */
export const CONTEST_MAX_DISTANCE_M = 20;
/** Points deducted when the wheels leave the ground again after first contact. */
export const CONTEST_BOUNCE_PENALTY = 25;
/** Points deducted for a go-around (returned as a -50 total). */
export const CONTEST_GO_AROUND_PENALTY = 50;
/** No touchdown within this simulated window is a go-around. */
export const CONTEST_GO_AROUND_WINDOW_S = 45;
/** Climbing this far above the start height without touching down is a go-around. */
export const CONTEST_CLIMB_AWAY_M = 10;
/** Lowest-wheel height above the strip that counts as a bounce after first contact. */
export const CONTEST_BOUNCE_HEIGHT_M = .05;
/** On the wheels at or below this ground speed ends a landed attempt. */
export const CONTEST_STOPPED_SPEED_MS = 1.5;

export type ContestOutcome = 'touchdown' | 'go-around' | 'crash';

export interface ContestScoreInput {
  readonly outcome: ContestOutcome;
  /** First-contact distance to the target, or null without a touchdown. */
  readonly distance: number | null;
  readonly bounced?: boolean;
  readonly invalid?: boolean;
}

export interface ContestScore {
  readonly outcome: ContestOutcome;
  readonly distance: number | null;
  readonly bounced: boolean;
  readonly invalid: boolean;
  readonly base: number;
  readonly bouncePenalty: number;
  readonly goAroundPenalty: number;
  readonly total: number;
}

export interface ContestAttempt extends ContestScore {
  /** 1-based attempt number within the contest. */
  readonly attempt: number;
}

/** Distance from the first touchdown to the target centre on the strip. */
export function contestDistance(contact: Pick<Touchdown, 'x' | 'offset'>): number {
  return Math.hypot(contact.x - targetX, contact.offset);
}

/** Score one attempt: linear precision base, minus bounce or go-around penalties. */
export function contestScore(input: ContestScoreInput): ContestScore {
  const bounced = input.bounced ?? false;
  const invalid = input.invalid ?? false;
  const base = input.outcome === 'touchdown' && input.distance !== null
    ? Math.max(0, Math.min(100, Math.round(100 - 100 * input.distance / CONTEST_MAX_DISTANCE_M)))
    : 0;
  if (invalid) {
    return {
      outcome: input.outcome, distance: input.distance, bounced, invalid: true,
      base: 0, bouncePenalty: 0, goAroundPenalty: 0, total: 0,
    };
  }
  if (input.outcome === 'go-around') {
    return {
      outcome: 'go-around', distance: input.distance, bounced: false, invalid: false,
      base: 0, bouncePenalty: 0, goAroundPenalty: CONTEST_GO_AROUND_PENALTY,
      total: -CONTEST_GO_AROUND_PENALTY,
    };
  }
  if (input.outcome === 'crash') {
    return {
      outcome: 'crash', distance: input.distance, bounced: false, invalid: false,
      base: 0, bouncePenalty: 0, goAroundPenalty: 0, total: 0,
    };
  }
  const bouncePenalty = bounced ? CONTEST_BOUNCE_PENALTY : 0;
  return {
    outcome: 'touchdown', distance: input.distance, bounced, invalid: false,
    base, bouncePenalty, goAroundPenalty: 0, total: base - bouncePenalty,
  };
}

/** Rank attempts highest score first; invalid attempts last, ties by distance then attempt. */
export function rankContest(attempts: readonly ContestAttempt[]): ContestAttempt[] {
  return [...attempts].sort((a, b) => {
    if (a.invalid !== b.invalid) return a.invalid ? 1 : -1;
    if (a.total !== b.total) return b.total - a.total;
    if (a.distance !== b.distance) {
      if (a.distance === null) return 1;
      if (b.distance === null) return -1;
      return a.distance - b.distance;
    }
    return a.attempt - b.attempt;
  });
}

/** Contest total: invalid attempts carry no score and add nothing. */
export function contestTotal(attempts: readonly ContestAttempt[]): number {
  return attempts.reduce((sum, attempt) => sum + (attempt.invalid ? 0 : attempt.total), 0);
}
