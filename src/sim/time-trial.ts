import type { RingPass } from './rings';

/** Seconds added to the elapsed time for each ring crossed outside the opening. */
export const MISS_PENALTY_S = 3;

export interface TrialResult {
  readonly elapsed: number;
  readonly splits: readonly number[];
  readonly misses: number;
  readonly penalty: number;
  readonly total: number;
}

/** Times a run from its own start: the last pass closes the clock and each missed
 * ring adds the fixed penalty, so precision beats raw speed. */
export function trialResult(passes: readonly RingPass[], startTime: number): TrialResult {
  if (passes.length === 0) return { elapsed: 0, splits: [], misses: 0, penalty: 0, total: 0 };
  const elapsed = passes[passes.length - 1]!.time - startTime;
  const splits = passes.map((pass, index) =>
    pass.time - (index === 0 ? startTime : passes[index - 1]!.time));
  const misses = passes.filter(pass => pass.points === 0).length;
  const penalty = misses * MISS_PENALTY_S;
  return { elapsed, splits, misses, penalty, total: elapsed + penalty };
}

/** Lower total wins, counted from each run's own start. */
export function beatsTrial(
  passes: readonly RingPass[],
  startTime: number,
  previousPasses: readonly RingPass[],
  previousStart: number,
): boolean {
  return trialResult(passes, startTime).total < trialResult(previousPasses, previousStart).total;
}

/** The 3-2-1-¡Ya! countdown labels before the flight is handed back. */
export function countdownLabel(remainingMs: number): string | undefined {
  if (remainingMs > 3000) return undefined;
  if (remainingMs > 2000) return '3';
  if (remainingMs > 1000) return '2';
  if (remainingMs > 0) return '1';
  if (remainingMs > -1000) return '¡Ya!';
  return undefined;
}
