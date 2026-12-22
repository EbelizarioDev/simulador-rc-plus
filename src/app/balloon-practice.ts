import type { FlightState } from '../core/simulation';
import type { AirframeDimensions } from '../render/geometry';
import { BalloonField, beatsBalloons, type BalloonResult } from '../sim/balloons';
import type { AppFlight } from './flight';
import type { FlightHistory } from './history';
import { ringStart } from './ring-practice';

/** Reuse the cruise-style practice start before the field, heading north. */
export const balloonStart = (cub: boolean) => ringStart(cub);

/** Half the active airframe's wingspan: the reach added to a balloon's radius. */
export function balloonReach(dimensions: AirframeDimensions): number {
  return dimensions.wing.span / 2;
}

/** Session balloon practice: the record is the most balloons popped, and among
 * full sets the least time. One record per aircraft configuration. */
export class BalloonPractice {
  private readonly records = new WeakMap<AppFlight['aircraft'], BalloonResult>();
  private recording: AppFlight['telemetry'] | undefined;
  private wind: AppFlight['weather'] | undefined;
  private effect: number | undefined;
  private completed = false;
  run: BalloonField | undefined;
  previous: BalloonResult | undefined;
  improved = false;
  assisted = false;

  constructor(private flight: AppFlight, _history?: FlightHistory) {}

  get active(): boolean { return this.recording === this.flight.telemetry; }
  get best(): BalloonResult | undefined { return this.records.get(this.flight.aircraft); }

  start(reach = 0): void {
    const { flight } = this;
    this.run = new BalloonField(flight.state, reach);
    this.assisted = false;
    this.improved = false;
    this.completed = false;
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
  }

  /** Rewinding keeps the flight but invalidates the record, as the other missions do. */
  rewind(state?: FlightState): void {
    const { flight, run } = this;
    if (!run) return;
    this.recording = flight.telemetry;
    run.rewind(state ?? flight.state);
    this.completed = false;
    this.improved = false;
    this.assisted = true;
    this.previous = this.best;
  }

  /** Called after each physics step. Returns true when a balloon popped. */
  observe(): boolean {
    const { flight, run } = this;
    if (!run || !this.active) return false;
    if (flight.crashed || run.done) {
      if (!this.completed) this.finish();
      return false;
    }
    if ((flight.windOn ? flight.weather : undefined) !== this.wind || this.effect !== flight.wingAboveCg) {
      this.assisted = true;
    }
    const popped = run.observe(flight.state);
    if (popped.length === 0) return false;
    if (run.done) this.finish();
    return true;
  }

  private finish(): void {
    const { flight, run, previous } = this;
    if (!run || this.completed) return;
    this.completed = true;
    if (this.assisted) return;
    const result = run.result(flight.state.time);
    if (result.popped === 0) return;
    if (!previous || beatsBalloons(result, previous)) {
      this.records.set(flight.aircraft, result);
      this.improved = true;
    }
  }
}
