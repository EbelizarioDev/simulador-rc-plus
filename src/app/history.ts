import type { AppFlight } from './flight';
import type { FlightState } from '../core/simulation';
import type { ControlInputs } from '../core/forces';
import type { DamageState } from '../core/damage';

export interface Checkpoint {
  readonly state: FlightState;
  readonly damage: DamageState;
  readonly controls: ControlInputs;
  readonly brakes: number;
  readonly brakesOn: boolean;
  readonly windOn: boolean;
  readonly wingAboveCg: number | undefined;
  readonly heightM: number;
  readonly speedKmh: number;
}

const INTERVAL = 0.1;
const CAPACITY = 301;

/** One free flight only. The integrator replaces state, controls and damage on each
 * step, so retaining references at 10 Hz costs no per-step copy. A rewind forks
 * the recording: old future states must never appear on the new track. */
export class FlightHistory {
  private readonly samples: Checkpoint[] = [];
  private recording: AppFlight['telemetry'] | undefined;

  get track(): readonly Checkpoint[] { return this.samples; }

  observe(flight: AppFlight, brakesOn: boolean): void {
    if (this.recording !== flight.telemetry) {
      this.samples.length = 0;
      this.recording = flight.telemetry;
    }
    const last = this.samples.at(-1);
    if (flight.crashed || (last && flight.state.time - last.state.time < INTERVAL - 1e-8)) return;
    const { state, controls, damage, brakes, windOn } = flight;
    const { altitude, airspeed } = flight.readings();
    this.samples.push({ state, controls, damage, brakes, windOn, brakesOn,
      wingAboveCg: flight.wingAboveCg, heightM: Math.max(0, altitude), speedKmh: airspeed * 3.6 });
    if (this.samples.length > CAPACITY) this.samples.shift();
  }

  available(flight: AppFlight): boolean {
    const first = this.samples[0];
    return this.recording === flight.telemetry && !!first && first.state.time < flight.state.time;
  }

  /** Snap to the first checkpoint inside the five-second window. */
  rewind(flight: AppFlight, selected?: Checkpoint): Checkpoint | undefined {
    if (!this.available(flight)) return;
    const target = flight.state.time - 5;
    const index = selected === undefined
      ? this.samples.findIndex(sample => sample.state.time >= target - 1e-8)
      : this.samples.indexOf(selected);
    const sample = this.samples[index];
    if (!sample || sample.state.time >= flight.state.time) return;
    this.samples.length = index + 1;
    flight.restore(sample);
    this.recording = flight.telemetry;
    return sample;
  }
}
