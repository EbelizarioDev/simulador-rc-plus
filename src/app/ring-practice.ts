import type { FlightState } from '../core/simulation';
import type { Vec3 } from '../core/frames';
import { beats, RingRun, type Circuit, type RingReview } from '../sim/rings';
import { beatsTrial } from '../sim/time-trial';
import type { AppFlight } from './flight';
import type { FlightHistory } from './history';
import cruise from '../lessons/definitions/straight-and-level.json' with { type: 'json' };

export const ringStart = (cub: boolean) => ({
  ...cruise.start, northM: -92, heightM: 18, airspeedMs: cub ? 16.1 : 13.5,
});

export interface BestPass extends RingReview {
  readonly trace: readonly Vec3[];
  readonly start: number;
}

/** Session records belong to one configuration and course. A rewind or a handover
 * from the instructor keeps the practice alive but cannot set a fresh record. */
export class RingPractice {
  private readonly best = new WeakMap<AppFlight['aircraft'], Partial<Record<Circuit, BestPass>>>();
  private recording: AppFlight['telemetry'] | undefined;
  private wind: AppFlight['weather'] | undefined;
  private effect: number | undefined;
  run: RingRun | undefined;
  startTime = 0;
  previous: BestPass | undefined;
  improved = false;
  assisted = false;

  constructor(private flight: AppFlight, private history: FlightHistory) {}

  get active(): boolean { return this.recording === this.flight.telemetry; }

  start(course: Circuit, instructor?: RingReview): void {
    const { flight } = this;
    this.startTime = flight.state.time;
    this.run = new RingRun(course, flight.state);
    if (instructor) this.run.passes.push(...instructor.passes.filter(p => p.time <= flight.state.time));
    this.assisted = !!instructor;
    this.improved = false;
    this.recording = flight.telemetry;
    this.previous = this.best.get(flight.aircraft)?.[course];
    this.wind = flight.windOn ? flight.weather : undefined;
    this.effect = flight.wingAboveCg;
  }

  close(): void {
    this.recording = undefined;
    this.previous = undefined;
    this.run = undefined;
  }

  rewind(state: FlightState): void {
    if (!this.run) return;
    this.recording = this.flight.telemetry;
    this.run.rewind(state);
    if (!this.run.done) {
      this.improved = false;
      this.assisted = true;
      this.previous = this.best.get(this.flight.aircraft)?.[this.run.course];
    }
  }

  observe(): boolean {
    const { flight, run } = this;
    if (!run || run.done || !this.active || flight.crashed) return false;
    if ((flight.windOn ? flight.weather : undefined) !== this.wind || this.effect !== flight.wingAboveCg) {
      this.assisted = true;
    }
    if (!run.observe(flight.state)) return false;
    if (run.done && !this.assisted && run.passes.some(p => p.points > 0)
      && (!this.previous || (run.course === 'sprint'
        ? beatsTrial(run.passes, this.startTime, this.previous.passes, this.previous.start)
        : beats(run.passes, this.previous.passes)))) {
      const trace = this.history.track.map(frame => frame.state.position);
      trace.push(flight.state.position);
      this.improved = true;
      const records = this.best.get(flight.aircraft) ?? {};
      records[run.course] = {
        course: run.course, passes: run.passes.slice(), trace, start: this.startTime,
      };
      this.best.set(flight.aircraft, records);
    }
    return true;
  }
}
