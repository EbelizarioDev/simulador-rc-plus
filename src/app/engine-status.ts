/**
 * What the interface shows and sounds about the engine, read from the flight.
 * Nothing here changes it: the tank, the battery and the flooding live in the core.
 */

import { maxStaticThrust, thrustAvailableNewtons, type Aircraft } from '../core/aircraft';
import type { ControlInputs } from '../core/forces';
import {
  BATTERY_SAG_FROM,
  engineCondition,
  useRate,
  type EngineCondition,
  type EngineSwitches,
  type PowerKind,
} from '../core/powerplant';
import type { FlightState } from '../core/simulation';

/** The part of a flight these readings need. `AppFlight` is one. */
export interface EngineView {
  readonly aircraft: Aircraft;
  readonly state: FlightState;
  readonly controls: ControlInputs & EngineSwitches;
}

export interface EngineStatus {
  readonly kind: PowerKind;
  readonly state: EngineCondition;
  /** Fuel or charge left, 0..1. */
  readonly fraction: number;
  /** Minutes left at the aircraft's cruise lever: steadier than following the pilot's hand. */
  readonly minutes: number;
  readonly text: string;
  /** What the pilot can do about it, when there is something to do. */
  readonly help?: string;
  readonly warning: boolean;
}

/** The option S12 leaves to Ajustes. Hand its value to `AppFlight.setFlooding`. */
export const FLOODING_SETTING = {
  id: 'nitro-ahogo',
  label: 'El nitro se puede ahogar',
  help: 'Si abres el gas de golpe desde ralentí, el motor se apaga. Vuelve a arrancar en el suelo, parado y con el gas cerrado.',
  initial: false,
} as const;

/** Undefined for an airframe with no tank or battery. */
export function engineStatus({ aircraft, state, controls }: EngineView): EngineStatus | undefined {
  const power = aircraft.powerplant;
  if (power === undefined) return undefined;
  const condition = engineCondition(aircraft, state.engine, controls.ignition ?? true);
  const fraction = 1 - (state.engine?.used ?? 0);
  const minutes = fraction / useRate(power, aircraft.thrust.cruiseThrottleFraction) / 60;
  // Rounded up, so that 0 % is only ever an empty one.
  const percent = Math.ceil(fraction * 100 - 1e-9);
  const low = fraction <= 1 - BATTERY_SAG_FROM;
  const status = { kind: power.kind, state: condition, fraction, minutes };
  if (condition === 'empty') {
    return { ...status, text: power.kind === 'nitro' ? 'Sin combustible: planea' : 'Batería agotada: planea', warning: true };
  }
  if (condition === 'flooded') {
    return { ...status, text: 'Motor ahogado', help: 'Planea y aterriza. Parado y con el gas cerrado, arranca otra vez.', warning: true };
  }
  if (condition === 'stopped') return { ...status, text: 'Motor apagado', warning: true };
  if (power.kind === 'nitro') return { ...status, text: `Combustible ${percent} %`, warning: low };
  return { ...status, text: low ? `Batería baja: ${percent} %` : `Batería ${percent} %`, warning: low };
}

/** Share of the full-throttle rpm a combustion engine idles at. */
const IDLE_RPM = 0.22;

function isRunning({ aircraft, state, controls }: EngineView): boolean {
  return engineCondition(aircraft, state.engine, controls.ignition ?? true) === 'running';
}

/** The motor reading: the lever, or nothing from an engine that has stopped. */
export function motorReading(view: EngineView, lever: number): number {
  return isRunning(view) ? lever : 0;
}

/** Thrust now over the thrust of a wide open throttle in the same air. */
function thrustShare({ aircraft, state, controls }: EngineView, airspeedMs: number): number {
  const full = thrustAvailableNewtons(aircraft, 1, airspeedMs);
  if (full > 0.05 * maxStaticThrust(aircraft)) return Math.min(1, state.thrust / full);
  // Near the propeller's pitch speed there is no thrust to compare: the lever says it, unless the engine has stopped.
  return isRunning({ aircraft, state, controls }) ? controls.throttle : state.thrust / maxStaticThrust(aircraft);
}

/**
 * The lever that turns the propeller and the sound: the pilot's own on an electric
 * motor, the engine's real speed on a combustion one, with its idle and its stop.
 */
export function engineLever(view: EngineView, airspeedMs: number): number {
  const { aircraft, controls } = view;
  const power = aircraft.powerplant;
  if (power === undefined) return controls.throttle;
  const running = isRunning(view);
  if (power.voice === 'fan') return Math.sqrt(thrustShare(view, airspeedMs));
  if (running && power.voice === 'outrunner') return controls.throttle;
  if (running && power.kind === 'electric') return IDLE_RPM + (1 - IDLE_RPM) * controls.throttle;
  // Thrust follows rpm squared.
  const turning = Math.sqrt(thrustShare(view, airspeedMs));
  return running ? Math.max(IDLE_RPM, turning) : turning;
}

/** The same lever for a propeller that may have broken off, which neither turns nor sounds. */
export function propellerLever(view: EngineView, airspeedMs: number, lost: boolean): number {
  return lost ? 0 : engineLever(view, airspeedMs);
}

/** How thick the exhaust trail is, 0..1. Zero on an electric motor and on a stopped engine. */
export function exhaustDensity(view: EngineView, airspeedMs: number): number {
  if (view.aircraft.powerplant?.kind !== 'nitro') return 0;
  if (!isRunning(view)) return 0;
  return 0.2 + 0.8 * thrustShare(view, airspeedMs);
}

/** What the instruments show of the tank or the battery. */
export interface EngineGauge {
  readonly label: 'Combustible' | 'Batería';
  readonly percent: string;
  readonly low: boolean;
  /** Whether it takes a place in the strip: a tank always, a battery once it is low. */
  readonly strip: boolean;
  /** The whole reading, for the «Más» panel. */
  readonly detail: string;
}

export function engineGauge(status: EngineStatus | undefined): EngineGauge | undefined {
  if (status === undefined) return undefined;
  const { kind, fraction, minutes, state } = status;
  const label = kind === 'nitro' ? 'Combustible' : 'Batería';
  const percent = String(Math.ceil(fraction * 100 - 1e-9));
  const low = fraction <= 1 - BATTERY_SAG_FROM;
  return {
    label, percent, low, strip: kind === 'nitro' || low,
    detail: state === 'empty' ? (kind === 'nitro' ? 'Sin combustible' : 'Batería agotada') : `${label} ${percent} % · ${minutes < 1 ? '< 1' : Math.round(minutes)} min`,
  };
}

/** How long a warning stays over the flight, simulated seconds. The strip keeps the reading. */
const ALERT_SECONDS = 8;

/**
 * The engine's line for the flight's banner. A warning is said once when it begins, so it
 * does not cover the aircraft on a phone for the rest of the flight, and again on the
 * ground when there is something to do about it there.
 */
export class EngineAlert {
  private kind = '';
  private since = 0;

  text(status: EngineStatus | undefined, time: number, airborne: boolean): string {
    const kind = status === undefined ? ''
      : status.state === 'empty' || status.state === 'flooded' ? status.state
      : status.state === 'running' && status.warning ? 'low' : '';
    if (kind !== this.kind || time < this.since) {
      this.kind = kind;
      this.since = time;
    }
    const fresh = time - this.since < ALERT_SECONDS;
    if (kind === 'empty') {
      const [what, refill] = status!.kind === 'nitro' ? ['Sin combustible', 'llenar el tanque'] : ['Batería agotada', 'cargarla'];
      return !airborne ? `${what} · Pulsa R para ${refill}` : fresh ? `${what} · Planea y aterriza` : '';
    }
    if (kind === 'flooded') {
      return !airborne ? 'Motor ahogado · Párate y cierra el gas para arrancar'
        : fresh ? 'Motor ahogado · Planea y aterriza para arrancarlo' : '';
    }
    if (kind === 'low' && fresh) return `${engineGauge(status)!.label} ${status!.kind === 'nitro' ? 'bajo' : 'baja'} · Vuelve a la pista`;
    return '';
  }
}
