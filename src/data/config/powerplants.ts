/**
 * The engines each airframe can be flown with, applied to its data file before the
 * core loads it. Data and arithmetic only: no interface, no registry.
 *
 * Every aircraft file describes the electric version, battery included. The nitro
 * version is a set of replaced parameters, all provisional and nothing measured.
 * The Ranger 1220's live in `power.json`, because the generated configurations read
 * them there too; the other airframes' are the table below. The engine and the tank
 * are added to the mass by the core's loader (`installPowerplant`).
 */

import powerAxis from './power.json' with { type: 'json' };

export type Powerplant = 'electric' | 'nitro';

interface NitroSet {
  readonly values: Readonly<Record<string, number | string>>;
  readonly note: string;
}

const rangerNitro = powerAxis.items.find((item) => item.id === 'nitro')!;
const RANGER_NITRO: NitroSet = {
  values: Object.fromEntries(rangerNitro.deltas.map(({ path, value }) => [path, value])),
  note: rangerNitro.assumption!,
};

const BASIS =
  'Provisional, nothing here is measured: the tank is what a glow engine of the class burns in eight minutes at full ' +
  'throttle, designRpm is the electric figure times the square root of the static thrust gained on the same propeller, and ' +
  'idleThrustFraction is held under the wheels\' rolling resistance with the tank empty. Settled by a scale, a tachometer, ' +
  'a pull test and a timed tank.';

function nitro(
  engine: string,
  thrustToWeightRatio: number,
  designRpm: number,
  responseTimeConstantSeconds: number,
  addedDryMassKg: number,
  fuelMassKg: number,
  idleThrustFraction: number,
  voice: string,
): NitroSet {
  return {
    note: `NITRO: ${engine} ${BASIS}`,
    values: {
      'thrust.thrustToWeightRatio': thrustToWeightRatio,
      'thrust.designRpm': designRpm,
      'thrust.responseTimeConstantSeconds': responseTimeConstantSeconds,
      'powerplant.kind': 'nitro',
      'powerplant.voice': voice,
      'powerplant.fullThrottleSeconds': 480,
      'powerplant.addedDryMassKg': addedDryMassKg,
      'powerplant.fuelMassKg': fuelMassKg,
      'powerplant.idleThrustFraction': idleThrustFraction,
      'powerplant.idleLagFactor': 3,
      'powerplant.lateThrustLoss': 0,
    },
  };
}

interface Engines {
  readonly factory: Powerplant;
  readonly nitro?: NitroSet;
}

const SUPER_CUB: Engines = {
  factory: 'electric',
  nitro: nitro('a .52 class four-stroke; the Ranger 1220\'s gain, 1.15 over 0.93, on this file\'s own ratio.',
    1.11, 10020, 0.3, 0.18, 0.2, 0.03, 'four-stroke'),
};

const ENGINES: Readonly<Record<string, Engines>> = {
  'ranger-v2-1220': { factory: 'electric', nitro: RANGER_NITRO },
  'ranger-1800': {
    factory: 'electric',
    nitro: nitro('a .46 class two-stroke; the 1220\'s gain, 1.15 over 0.93, on this file\'s own ratio.',
      1.07, 10040, 0.25, 0.12, 0.28, 0.024, 'two-stroke'),
  },
  'pa18-super-cub-1700': SUPER_CUB,
  'pa18-super-cub-v2-1700': SUPER_CUB,
  'j3-1300': {
    factory: 'electric',
    nitro: nitro('a .20 class four-stroke; the Ranger 1220\'s gain, 1.15 over 0.93, on this file\'s own ratio.',
      0.74, 10340, 0.3, 0.06, 0.12, 0.038, 'four-stroke'),
  },
  // More weight at the same thrust-to-weight ratio: today's class, not a stronger aircraft.
  'extra-300-2000': {
    factory: 'nitro',
    nitro: nitro('a 1.6 class two-stroke. The thrust-to-weight ratio stays the electric version\'s 1.8 with a full tank.',
      1.8, 7906, 0.25, 0.1, 0.5, 0.014, 'aerobatic'),
  },
  'ranger-850': { factory: 'electric' },
  't28-1400': { factory: 'electric' },
  'f16-64': { factory: 'electric' },
  'p51d-1450': { factory: 'electric' },
  'p51d-800': { factory: 'electric' },
  'twin-otter-1450': { factory: 'electric' },
};

function enginesOf(aircraftId: string): Engines {
  const engines = Object.hasOwn(ENGINES, aircraftId) ? ENGINES[aircraftId] : undefined;
  if (engines === undefined) {
    throw new Error(`no powerplants for aircraft id "${aircraftId}"; the ids are ${Object.keys(ENGINES).join(', ')}`);
  }
  return engines;
}

/** What the garage can offer on this airframe, electric first. */
export function availablePowerplants(aircraftId: string): readonly Powerplant[] {
  return enginesOf(aircraftId).nitro === undefined ? ['electric'] : ['electric', 'nitro'];
}

/** The engine this airframe comes with. */
export function factoryPowerplant(aircraftId: string): Powerplant {
  return enginesOf(aircraftId).factory;
}

/**
 * The payload with that engine, as a copy ready for `validateAircraft`.
 *
 * `payload` is the aircraft's own file, with or without other parts already applied
 * to it, but never one that already carries a nitro engine.
 */
export function applyPowerplant(
  aircraftId: string,
  payload: unknown,
  power: Powerplant,
): Record<string, unknown> {
  const set = enginesOf(aircraftId).nitro;
  const copy = JSON.parse(JSON.stringify(payload)) as Record<string, Record<string, unknown>>;
  if (copy.powerplant?.kind !== 'electric') {
    throw new Error(`applyPowerplant needs the factory electric payload of "${aircraftId}"`);
  }
  if (power === 'electric') return copy;
  if (set === undefined) throw new Error(`"${aircraftId}" has no nitro powerplant`);
  const touched = new Set<string>();
  for (const [path, value] of Object.entries(set.values)) {
    const [group, key] = path.split('.') as [string, string];
    copy[group]![key] = value;
    touched.add(group);
  }
  for (const group of touched) copy[group]!.assumption = `${String(copy[group]!.assumption)}\n\n${set.note}`;
  return copy;
}
