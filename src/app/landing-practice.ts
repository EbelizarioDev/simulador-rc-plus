import { LandingRun, landingScore, type GateCrossing, type Touchdown } from '../sim/landing-run';
import type { Vec3 } from '../core/frames';
import type { AppFlight } from './flight';
import type { FlightHistory } from './history';
import type { Weather } from './weather';

interface Conditions {
  wind: Weather | undefined;
  groundEffect: boolean;
}

export interface LandingResult {
  readonly contact: Touchdown;
  readonly time: number;
  readonly speedKmh: number;
  readonly bankDeg: number;
  readonly crossings: readonly GateCrossing[];
  readonly score: ReturnType<typeof landingScore>;
  readonly conditions: Conditions;
  readonly path: readonly Vec3[];
}

export interface LandingReport {
  readonly current: LandingResult;
  readonly previous: LandingResult | undefined;
  readonly best: number;
}

function conditions(flight: AppFlight): Conditions {
  return { wind: flight.windOn ? flight.weather : undefined, groundEffect: flight.wingAboveCg !== undefined };
}

/** One short comparison per aircraft configuration, for the lifetime of this page.
 * This is a practice aid only. No lesson attempts or course records are written. */
export class LandingPractice {
  private readonly results = new WeakMap<AppFlight['aircraft'], { last: LandingResult; best: number }>();
  private stream: AppFlight['telemetry'] | undefined;
  run: LandingRun | undefined;
  previous: LandingResult | undefined;
  report: LandingReport | undefined;

  constructor(private flight: AppFlight, private history: FlightHistory) {}

  get active(): boolean { return this.stream === this.flight.telemetry; }

  get reviewable(): boolean {
    const first = this.history.track[0];
    return this.active && !!this.report && !!first && first.state.time <= this.report.current.time &&
      this.flight.state.time - this.report.current.time < 30;
  }

  start(): void {
    this.stream = this.flight.telemetry;
    this.run = new LandingRun(this.flight.state);
    this.report = undefined;
    this.previous = this.results.get(this.flight.aircraft)?.last;
  }

  close(): void {
    this.run = undefined;
    this.report = undefined;
    this.stream = undefined;
    this.previous = undefined;
  }

  /** Called after an intentional restore of this same flight, never on a reset or a model change. */
  rewind(): void {
    if (!this.run) return;
    this.stream = this.flight.telemetry;
    this.run.rewind(this.flight.state);
    if (this.report && !this.run.touchdown) {
      this.previous = this.report.current;
      this.report = undefined;
    }
  }

  /** Returns true at gate crossings and contact so the recording keeps these exact states. */
  observe(): boolean {
    const { flight, run } = this;
    if (!this.active || !run || run.touchdown || flight.crashed) return false;
    const before = run.next;
    const near = flight.state.position.z >= -1;
    const readings = near ? flight.readings() : undefined;
    run.observe(flight.state, !!readings && !readings.airborne);
    if (!run.touchdown || !readings) return run.next !== before;

    const path = this.history.track.map(point => point.state.position);
    path.push(flight.state.position);
    const current: LandingResult = {
      contact: run.touchdown, time: flight.state.time, bankDeg: readings.bank * 180 / Math.PI,
      speedKmh: readings.groundSpeed * 3.6, crossings: run.crossings.slice(),
      score: landingScore(run.touchdown), path, conditions: conditions(flight),
    };
    const best = Math.max(current.score.total, this.results.get(flight.aircraft)?.best ?? 0);
    this.results.set(flight.aircraft, { last: current, best });
    this.report = { current, best, previous: this.previous };
    return true;
  }
}
