import type { AirframeDimensions } from '../render/geometry';
import { beatsLimbo, LimboRun, type LimboRecord } from '../sim/limbo';
import type { AppFlight } from './flight';
import type { FlightHistory } from './history';
import { ringStart } from './ring-practice';

/** Reuse the cruise-style practice start before the gate, heading north. */
export const limboStart = (cub: boolean) => ringStart(cub);

/** Highest point of the airframe above the CG, read from its dimensions. */
export function limboAirframeHalfHeight(dimensions: AirframeDimensions): number {
  return Math.max(
    dimensions.fuselageHeight / 2,
    dimensions.cabin.roofY,
    dimensions.wing.midPlaneY + dimensions.wing.thickness / 2,
    dimensions.tailplane.midPlaneY + dimensions.tailplane.thickness / 2,
    dimensions.fin.baseY + dimensions.fin.height,
    dimensions.propeller.radius,
  );
}

/** Session limbo practice: score is levels cleared; ties go to the smallest
 * clearance on the last cleared level. One record per aircraft configuration. */
export class LimboPractice {
  private readonly records = new WeakMap<AppFlight['aircraft'], LimboRecord>();
  private recording: AppFlight['telemetry'] | undefined;
  private wind: AppFlight['weather'] | undefined;
  private effect: number | undefined;
  private completed = false;
  private awaiting = false;
  run: LimboRun | undefined;
  previous: LimboRecord | undefined;
  improved = false;
  assisted = false;

  constructor(private flight: AppFlight, _history?: FlightHistory) {}

  get active(): boolean { return this.recording === this.flight.telemetry; }
  get awaitingNext(): boolean { return this.awaiting; }
  get best(): LimboRecord | undefined { return this.records.get(this.flight.aircraft); }

  start(halfHeight = 0): void {
    const { flight } = this;
    this.run = new LimboRun(flight.state, halfHeight);
    this.assisted = false;
    this.improved = false;
    this.completed = false;
    this.awaiting = false;
    this.recording = flight.telemetry;
    this.previous = this.best;
    this.wind = flight.windOn ? flight.weather : undefined;
    this.effect = flight.wingAboveCg;
  }

  close(): void {
    this.run = undefined;
    this.recording = undefined;
    this.previous = undefined;
    this.improved = false;
    this.assisted = false;
    this.completed = false;
    this.awaiting = false;
  }

  /** Called after the aircraft is placed at the start for the next level. */
  reposition(): void {
    if (!this.run) return;
    this.recording = this.flight.telemetry;
    this.run.reposition(this.flight.state);
    this.awaiting = false;
  }

  /** Rewinding keeps the flight but invalidates the record, as ring practice marks assisted. */
  rewind(): void {
    const { flight, run } = this;
    if (!run) return;
    this.recording = flight.telemetry;
    run.rewind(flight.state);
    this.awaiting = false;
    this.completed = false;
    this.improved = false;
    this.assisted = true;
    this.previous = this.best;
  }

  /** Called after each physics step. Returns true at gate crossings for history. */
  observe(): boolean {
    const { flight, run } = this;
    if (!run || !this.active) return false;
    if (flight.crashed) {
      if (!this.completed) this.finish();
      return false;
    }
    if (run.done) {
      if (!this.completed) this.finish();
      return false;
    }
    if ((flight.windOn ? flight.weather : undefined) !== this.wind || this.effect !== flight.wingAboveCg) {
      this.assisted = true;
    }
    const event = run.observe(flight.state);
    if (!event) return false;
    if (event.passed) this.awaiting = true;
    else this.finish();
    return true;
  }

  private finish(): void {
    const { flight, run, previous } = this;
    if (!run || this.completed) return;
    this.completed = true;
    this.awaiting = false;
    if (this.assisted || run.cleared === 0) return;
    const score: LimboRecord = { cleared: run.cleared, lastClearance: run.lastClearance };
    if (!previous || beatsLimbo(score, previous)) {
      this.records.set(flight.aircraft, score);
      this.improved = true;
    }
  }
}
