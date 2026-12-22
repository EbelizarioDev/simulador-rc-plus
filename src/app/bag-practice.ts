import type { FlightState } from '../core/simulation';
import { BagRun, beatsBag, type BagResult } from '../sim/bag-drop';
import type { AppFlight } from './flight';
import type { FlightHistory } from './history';
import { ringStart } from './ring-practice';

/** Reuse the cruise-style practice start before the field, heading north. */
export const bagStart = (cub: boolean) => ringStart(cub);

/** The key that releases a bag. `B` (brakes) and `G` (wind) were already taken,
 * so `N` is the free key: unbound in `input.ts`, the keyboard handler and the
 * key tables. It only acts while the bag mission is live. */
export const BAG_KEY = 'KeyN';

/** Session bag-drop practice: five bags, the record is the highest total. One
 * record per aircraft configuration. */
export class BagPractice {
  private readonly records = new WeakMap<AppFlight['aircraft'], BagResult>();
  private recording: AppFlight['telemetry'] | undefined;
  private wind: AppFlight['weather'] | undefined;
  private effect: number | undefined;
  private completed = false;
  run: BagRun | undefined;
  previous: BagResult | undefined;
  improved = false;
  assisted = false;

  constructor(private flight: AppFlight, _history?: FlightHistory) {}

  get active(): boolean { return this.recording === this.flight.telemetry; }
  get best(): BagResult | undefined { return this.records.get(this.flight.aircraft); }
  get last(): BagResult | undefined { return this.run?.result(); }

  start(): void {
    const { flight } = this;
    this.run = new BagRun(flight.state.time);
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

  /** Rewinding keeps the flight but invalidates the record, like ring practice. */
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

  /** Drop a bag from the current aircraft state. Returns false when the mission
   * is not live or the drop is ignored, so the key does nothing outside it. */
  release(): boolean {
    const { flight, run } = this;
    if (!run || !this.active || flight.crashed) return false;
    return run.release(flight.state);
  }

  /** Called after each physics step. Returns true when a bag landed. */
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
    const landing = run.observe(flight.state);
    if (!landing) return false;
    if (run.done) this.finish();
    return true;
  }

  private finish(): void {
    const { flight, run, previous } = this;
    if (!run || this.completed) return;
    this.completed = true;
    if (this.assisted) return;
    const result = run.result();
    if (result.score === 0) return;
    if (!previous || beatsBag(result, previous)) {
      this.records.set(flight.aircraft, result);
      this.improved = true;
    }
  }
}
