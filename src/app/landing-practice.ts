import { LandingRun, landingScore, type GateCrossing, type Touchdown } from '../sim/landing-run';
import {
  CONTEST_ATTEMPTS, CONTEST_BOUNCE_HEIGHT_M, CONTEST_CLIMB_AWAY_M,
  CONTEST_GO_AROUND_WINDOW_S, CONTEST_STOPPED_SPEED_MS,
  contestDistance, contestScore, contestTotal, type ContestAttempt, type ContestOutcome,
} from '../sim/landing-contest';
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


interface FrozenConditions {
  readonly profile: Weather;
  readonly windOn: boolean;
  readonly groundEffect: number | undefined;
}

interface ActiveAttempt {
  readonly attempt: number;
  readonly startedAt: number;
  readonly startHeight: number;
  invalid: boolean;
  bounced: boolean;
}

/** Five precision landing attempts from the same guided final with frozen conditions.
 * Session-only: the best total of each aircraft configuration lasts for the lifetime of this page. */
export class LandingContestPractice {
  private frozen: FrozenConditions | undefined;
  private recording: AppFlight['telemetry'] | undefined;
  private resolved: ContestAttempt[] = [];
  private activeAttempt: ActiveAttempt | undefined;
  private completedTotal: number | undefined;
  private readonly bests = new WeakMap<AppFlight['aircraft'], number>();
  run: LandingRun | undefined;
  last: ContestAttempt | undefined;
  assisted = false;

  constructor(private flight: AppFlight) {}

  /** Open a new contest from the current weather and the already placed first attempt. */
  begin(): void {
    this.frozen = {
      profile: this.flight.weather,
      windOn: this.flight.windOn,
      groundEffect: this.flight.wingAboveCg,
    };
    this.resolved = [];
    this.completedTotal = undefined;
    this.last = undefined;
    this.assisted = false;
    this.beginAttempt();
  }

  /** Apply the conditions frozen when the contest opened, before placing an attempt. */
  applyConditions(): void {
    const frozen = this.frozen;
    if (!frozen) return;
    this.flight.setWeather(frozen.profile);
    this.flight.setWind(frozen.windOn);
    this.flight.wingAboveCg = frozen.groundEffect;
  }

  /** Begin the next attempt from the flight's current placed state. */
  beginAttempt(): void {
    if (!this.frozen) return;
    const attempt = this.resolved.length + 1;
    this.recording = this.flight.telemetry;
    this.run = new LandingRun(this.flight.state);
    this.activeAttempt = {
      attempt,
      startedAt: this.flight.state.time,
      startHeight: -this.flight.state.position.z,
      invalid: false,
      bounced: false,
    };
    this.assisted = false;
  }

  get open(): boolean { return this.frozen !== undefined; }

  get active(): boolean {
    return this.frozen !== undefined && this.recording === this.flight.telemetry;
  }

  get attempts(): readonly ContestAttempt[] { return this.resolved; }

  get attempt(): number { return this.activeAttempt?.attempt ?? this.last?.attempt ?? 0; }

  get completed(): boolean { return this.resolved.length >= CONTEST_ATTEMPTS; }

  get total(): number | undefined {
    return this.completed ? this.completedTotal ?? contestTotal(this.resolved) : undefined;
  }

  get best(): number | undefined { return this.bests.get(this.flight.aircraft); }

  get bounced(): boolean { return this.activeAttempt?.bounced ?? false; }

  close(): void {
    this.frozen = undefined;
    this.recording = undefined;
    this.resolved = [];
    this.activeAttempt = undefined;
    this.completedTotal = undefined;
    this.run = undefined;
    this.last = undefined;
    this.assisted = false;
  }

  /** Rewinding keeps the flight but invalidates the current attempt, as ring practice marks assisted. */
  rewind(): void {
    if (!this.activeAttempt) return;
    this.recording = this.flight.telemetry;
    this.activeAttempt.invalid = true;
    this.assisted = true;
    this.run?.rewind(this.flight.state);
  }

  /** Called after each physics step. Returns true when the history should retain this state. */
  observe(): boolean {
    const current = this.activeAttempt;
    if (!this.active || !current || !this.run) return false;
    const { flight, run } = this;
    if (flight.crashed) {
      this.resolve('crash');
      return true;
    }
    const frozen = this.frozen!;
    if (flight.weather !== frozen.profile || flight.windOn !== frozen.windOn
      || flight.wingAboveCg !== frozen.groundEffect) {
      current.invalid = true;
      this.assisted = true;
    }
    const state = flight.state;
    const near = state.position.z >= -1 || !!run.touchdown;
    const readings = near ? flight.readings() : undefined;
    const beforeNext = run.next;
    const beforeTouch = !!run.touchdown;
    run.observe(state, !!readings && !readings.airborne);
    const touched = !beforeTouch && !!run.touchdown;
    const height = -state.position.z;
    const elapsed = state.time - current.startedAt;
    if (run.touchdown) {
      if (readings && readings.altitude > CONTEST_BOUNCE_HEIGHT_M) current.bounced = true;
      if (readings && !readings.airborne && readings.groundSpeed <= CONTEST_STOPPED_SPEED_MS) {
        this.resolve('touchdown');
        return true;
      }
      if (elapsed > CONTEST_GO_AROUND_WINDOW_S) {
        this.resolve('touchdown');
        return true;
      }
    } else if (height > current.startHeight + CONTEST_CLIMB_AWAY_M
      || elapsed > CONTEST_GO_AROUND_WINDOW_S) {
      this.resolve('go-around');
      return true;
    }
    return touched || run.next !== beforeNext;
  }

  private resolve(outcome: ContestOutcome): void {
    const current = this.activeAttempt!;
    const contact = this.run?.touchdown;
    const distance = contact ? contestDistance(contact) : null;
    const entry: ContestAttempt = {
      attempt: current.attempt,
      ...contestScore({ outcome, distance, bounced: current.bounced, invalid: current.invalid }),
    };
    this.resolved.push(entry);
    this.last = entry;
    this.activeAttempt = undefined;
    this.run = undefined;
    if (this.completed) {
      this.completedTotal = contestTotal(this.resolved);
      this.bests.set(this.flight.aircraft, Math.max(this.completedTotal, this.best ?? 0));
    }
  }
}
