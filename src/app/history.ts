import type { Fault } from './emergencies';
import type { Weather } from './weather';
import type { Readings } from './readings';
import type { AppFlight } from './flight';
import type { FlightState } from '../core/simulation';
import type { ControlInputs } from '../core/forces';
import type { DamageState } from '../core/damage';

export interface Checkpoint {
  readonly state: FlightState;
  readonly damage: DamageState;
  readonly controls: ControlInputs;
  readonly commanded: ControlInputs;
  readonly emergency: Fault;
  readonly brakes: number;
  readonly brakesOn: boolean;
  readonly windOn: boolean;
  readonly weather: Weather;
  readonly instruments: Pick<Readings, 'wind' | 'bank' | 'pitch' | 'heading' | 'airborne' | 'angleOfAttack' | 'stalled'>;
  readonly wingAboveCg: number | undefined;
  readonly heightM: number;
  readonly speedKmh: number;
}

export function snapshot(flight: AppFlight, brakesOn: boolean): Checkpoint {
  const { state, controls, damage, brakes, windOn, wingAboveCg, weather } = flight;
  const { altitude, airspeed, wind, bank, pitch, heading, airborne, angleOfAttack, stalled } = flight.readings();
  return { state, controls, damage, brakes, windOn, wingAboveCg, weather, brakesOn,
    commanded: flight.commanded, emergency: flight.emergency,
    heightM: Math.max(0, altitude), speedKmh: airspeed * 3.6,
    instruments: { wind, bank, pitch, heading, airborne, angleOfAttack, stalled } };
}

const INTERVAL = 0.1;
const WINDOW_SECONDS = 30;
// Even pathological bouncing cannot grow the buffer beyond one minute of 10 Hz samples.
const CAPACITY = 601;

/** One free flight only. The integrator replaces state, controls and damage on each
 * step, so retaining references at 10 Hz costs no per-step copy. A rewind forks
 * the recording: old future states must never appear on the new track. */
export class FlightHistory {
  private readonly samples: Checkpoint[] = [];
  private recording: AppFlight['telemetry'] | undefined;

  get track(): readonly Checkpoint[] { return this.samples; }

  observe(flight: AppFlight, brakesOn: boolean, event = false): void {
    if (this.recording !== flight.telemetry) {
      this.samples.length = 0;
      this.recording = flight.telemetry;
    }
    const last = this.samples.at(-1);
    if (flight.crashed) return;
    // A button may change the active fault during a pause. Replace the
    // current sample instead of inserting a duplicate timestamp.
    if (last?.state === flight.state) {
      if (last.emergency !== flight.emergency) this.samples[this.samples.length-1] = snapshot(flight,brakesOn);
      return;
    }
    const time = flight.state.time;
    if (last && time <= last.state.time) return;
    if (!event && last && last.emergency === flight.emergency && time - last.state.time < INTERVAL - 1e-8) {
      // No wheel of either airframe reaches a metre below its CG. Near the
      // surface retain the exact transition, even on a short bounce between samples.
      if (last.instruments.airborne && flight.state.position.z < -1) return;
      if (last.instruments.airborne === flight.readings().airborne) return;
    }
    this.samples.push(snapshot(flight, brakesOn));
    while (this.samples.length > CAPACITY || time - this.samples[0]!.state.time > WINDOW_SECONDS + 1e-8) {
      this.samples.shift();
    }
  }

  /** Include the exact pause or impact for viewing only. Never restore an interpolated state. */
  replay(flight: AppFlight, brakesOn: boolean): readonly Checkpoint[] {
    if (!this.available(flight)) return [];
    const frames = this.samples.filter(point => flight.state.time - point.state.time <= WINDOW_SECONDS + 1e-8);
    if (!frames.length) return [];
    if (frames.at(-1)!.state.time < flight.state.time) frames.push(snapshot(flight, brakesOn));
    return frames;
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
