/**
 * The powerplant's own state: what is left in the tank or the battery, whether the
 * engine turns, and what that does to thrust and mass.
 *
 * An airframe without a `powerplant` group has none of this: `runEngine` returns
 * the neutral output and `weighed` the airframe itself, so its flight is the one it
 * always had. A battery is neutral too until its last fifth, bit for bit; then it
 * sags, and once spent it stops the motor like a dry tank.
 *
 * The state is a pure function of the previous state and the controls. It travels
 * inside `FlightState`, so reset, rewind and replay restore it with everything else.
 *
 * Declared limit: the tank empties at a fixed station and the airframe is taken as
 * rebalanced to its published CG, so mass and inertia change but the CG does not
 * drift, and neither does the trim set for the full tank.
 */

import type { Aircraft, PointMass, Sourced } from './aircraft';

export type PowerKind = 'electric' | 'nitro';

/** What the engine sounds like. Data, so two models of one kind can differ. */
export type EngineVoice = 'outrunner' | 'two-stroke' | 'four-stroke' | 'aerobatic' | 'radial' | 'fan';

export const ENGINE_VOICES: readonly EngineVoice[] = [
  'outrunner', 'two-stroke', 'four-stroke', 'aerobatic', 'radial', 'fan',
];

export interface PowerplantParams extends Sourced {
  readonly kind: PowerKind;
  readonly voice: EngineVoice;
  /** Seconds a full tank or charge lasts with the throttle fully open. */
  readonly fullThrottleSeconds: number;
  /** Engine, tank and receiver pack over the electric system they replace, kg. */
  readonly addedDryMassKg: number;
  /** A full tank, kg. Zero on a battery, which weighs the same flat. */
  readonly fuelMassKg: number;
  /** Share of full thrust a closed lever still makes. */
  readonly idleThrustFraction: number;
  /** How many times slower the engine picks up from idle than near full power. */
  readonly idleLagFactor: number;
  /** Share of thrust a battery has lost just before its charge is spent and the motor stops. */
  readonly lateThrustLoss: number;
}

export interface EngineState {
  /** Share of the tank or charge already used, 0..1. */
  readonly used: number;
  /** Stopped by an abrupt opening of the throttle. */
  readonly flooded: boolean;
}

export const FRESH_ENGINE: EngineState = Object.freeze({ used: 0, flooded: false });

/** A battery holds its full thrust up to here. */
export const BATTERY_SAG_FROM = 0.8;
/** Share of the full-throttle fuel flow an idling engine still burns. Provisional. */
export const IDLE_FUEL_FLOW = 0.15;
/** The lever may outrun the engine by this share of full thrust before it floods. Provisional. */
export const FLOOD_GAP = 0.75;
/** The lever counts as at idle below this. */
export const IDLE_LEVER = 0.02;
export const FUEL_LABEL = 'fuel';

function fail(message: string): never {
  throw new Error(`invalid aircraft parameters: ${message}`);
}

/**
 * Read the optional powerplant group and bolt its engine and full tank on: the mass
 * goes to the motor's station and to a tank halfway between it and the CG, and the
 * all-up mass grows by the same amount. An airframe that already carries its tank
 * comes back as it is, so loading a loaded airframe adds nothing.
 */
export function installPowerplant<T extends Omit<Aircraft, 'powerplant'>>(
  aircraft: T,
  raw: unknown,
): T & { readonly powerplant?: PowerplantParams } {
  if (raw === undefined) return aircraft;
  if (raw === null || typeof raw !== 'object') fail('powerplant must be a group');
  const power = raw as PowerplantParams;
  if (!['published', 'derived', 'estimated'].includes(power.provenance)) {
    fail('group "powerplant" has an invalid or missing provenance');
  }
  if (power.provenance === 'estimated' && !power.assumption) {
    fail('group "powerplant" is estimated but states no assumption');
  }
  if (power.kind !== 'electric' && power.kind !== 'nitro') fail('powerplant kind must be "electric" or "nitro"');
  if (!ENGINE_VOICES.includes(power.voice)) fail(`powerplant voice "${String(power.voice)}" is unknown`);
  if (!Number.isFinite(power.fullThrottleSeconds) || power.fullThrottleSeconds <= 0) {
    fail('powerplant fullThrottleSeconds must be positive');
  }
  if (!Number.isFinite(power.addedDryMassKg)) fail('powerplant addedDryMassKg must be a finite number');
  if (!Number.isFinite(power.fuelMassKg) || power.fuelMassKg < 0) fail('powerplant fuelMassKg must be non-negative');
  if (!Number.isFinite(power.idleLagFactor) || power.idleLagFactor < 1) fail('powerplant idleLagFactor must be at least 1');
  for (const key of ['idleThrustFraction', 'lateThrustLoss'] as const) {
    if (!(power[key] >= 0) || !(power[key] < 1)) fail(`powerplant ${key} must be inside 0..1`);
  }

  const { items } = aircraft.pointMasses;
  const added = power.addedDryMassKg + power.fuelMassKg;
  if (added === 0 || items.some((item) => item.label === FUEL_LABEL)) return { ...aircraft, powerplant: power };
  const motor = items.find((item) => item.label === 'motor');
  if (motor === undefined) fail('a powerplant with its own mass needs the "motor" station');
  if (!(motor.mass + power.addedDryMassKg > 0)) fail('powerplant addedDryMassKg leaves the motor without mass');
  const tank: PointMass = {
    label: FUEL_LABEL, mass: power.fuelMassKg, offset: { x: motor.offset.x / 2, y: 0, z: 0 },
  };
  return {
    ...aircraft,
    powerplant: power,
    mass: { ...aircraft.mass, allUpMass: aircraft.mass.allUpMass + added },
    pointMasses: {
      ...aircraft.pointMasses,
      items: [
        ...items.map((item) => item === motor ? { ...item, mass: item.mass + power.addedDryMassKg } : item),
        tank,
      ],
    },
  };
}

/** The airframe with the fuel it has left. Only mass and inertia differ; the trim belongs to the full tank. */
export function weighed(aircraft: Aircraft, engine: EngineState | undefined): Aircraft {
  const burned = (aircraft.powerplant?.fuelMassKg ?? 0) * (engine?.used ?? 0);
  if (!(burned > 0)) return aircraft;
  return {
    ...aircraft,
    mass: { ...aircraft.mass, allUpMass: aircraft.mass.allUpMass - burned },
    pointMasses: {
      ...aircraft.pointMasses,
      items: aircraft.pointMasses.items.map((item) =>
        item.label === FUEL_LABEL ? { ...item, mass: item.mass - burned } : item),
    },
  };
}

export type EngineCondition = 'running' | 'stopped' | 'flooded' | 'empty';

/** Whether the engine makes power now. A dry tank and a spent battery both stop it. */
export function engineCondition(
  aircraft: Aircraft,
  engine: EngineState | undefined,
  ignition = true,
): EngineCondition {
  if (aircraft.powerplant !== undefined && (engine?.used ?? 0) >= 1) return 'empty';
  if (engine?.flooded) return 'flooded';
  return ignition ? 'running' : 'stopped';
}

/** Charge or fuel used per second at a lever position, as a share of the whole. */
export function useRate(power: PowerplantParams, throttle: number): number {
  // A propeller's thrust follows rpm squared and its power rpm cubed.
  const flow = power.kind === 'nitro'
    ? IDLE_FUEL_FLOW + (1 - IDLE_FUEL_FLOW) * throttle
    : throttle * Math.sqrt(throttle);
  return flow / power.fullThrottleSeconds;
}

/** Two switches beside the sticks. Both default to a normal engine that cannot flood. */
export interface EngineSwitches {
  /** False stops the engine: a closed lever on a combustion engine only idles it. */
  readonly ignition?: boolean;
  /** The pilot's option: an abrupt opening from idle may stop a combustion engine. */
  readonly canFlood?: boolean;
  /** One engine of a twin switched off, for practice. A single ignores it. */
  readonly engineOut?: 'left' | 'right';
}

export interface EngineInput {
  /** The lever, already held inside 0..1. */
  readonly throttle: number;
  readonly ignition: boolean;
  readonly canFlood: boolean;
  /** Standing on its wheels, where a flooded engine can be started again. */
  readonly parked: boolean;
  /** Thrust now and at full throttle in this air, newtons. */
  readonly thrust: number;
  readonly fullThrust: number;
}

export interface EngineOutput {
  readonly engine: EngineState | undefined;
  /** Multiplies the commanded thrust. Exactly 1 for a healthy engine. */
  readonly output: number;
  /** Divides the rate the thrust answers at. Exactly 1 except on an engine picking up. */
  readonly lag: number;
}

const NEUTRAL: EngineOutput = Object.freeze({ engine: undefined, output: 1, lag: 1 });

/** One step of the engine. */
export function runEngine(
  aircraft: Aircraft,
  before: EngineState | undefined,
  input: EngineInput,
  dt: number,
): EngineOutput {
  const power = aircraft.powerplant;
  if (power === undefined) return NEUTRAL;
  let { used, flooded } = before ?? FRESH_ENGINE;
  const { throttle, fullThrust } = input;
  const nitro = power.kind === 'nitro';
  const share = fullThrust > 0 ? Math.min(1, input.thrust / fullThrust) : 1;
  if (flooded && input.parked && throttle <= IDLE_LEVER) flooded = false;
  else if (nitro && input.canFlood && input.ignition && used < 1 && throttle - share > FLOOD_GAP) flooded = true;

  const running = input.ignition && !flooded && used < 1;
  if (running) used = Math.min(1, used + useRate(power, throttle) * dt);
  const engine = before !== undefined && used === before.used && flooded === before.flooded
    ? before
    : { used, flooded };
  if (!running) return { engine, output: 0, lag: 1 };
  const lag = throttle > share ? 1 + (power.idleLagFactor - 1) * (1 - share) : 1;
  if (!nitro && used > BATTERY_SAG_FROM) {
    const late = (used - BATTERY_SAG_FROM) / (1 - BATTERY_SAG_FROM);
    return { engine, output: 1 - power.lateThrustLoss * late * late, lag };
  }
  return { engine, output: 1, lag };
}
