/**
 * The figures the garage compares aircraft by.
 *
 * Every number is read from the flight model of the airframe it describes, so a part
 * that changes how the aircraft flies changes its figures here and nothing is typed
 * by hand. The bars share one scale: the largest value among every airframe the
 * page can fly, with every part it takes, fills its bar.
 */
import { maxStaticThrust, stallSpeed, weight, type Aircraft } from '../core/aircraft';
import { NEUTRAL_CONTROLS, aerodynamicMoment } from '../core/forces';
import { vec3 } from '../core/frames';
import { trimPoint } from '../core/trim';
import { AIRCRAFT_REGISTRY } from '../data/aircraft/registry';
import { composeAircraft, partOptions } from '../data/config/parts';

const STILL = vec3(0, 0, 0);

/** Steady roll with full aileron in cruise: where the damping cancels the aileron. */
export function rollRateDegPerSecond(aircraft: Aircraft): number {
  const velocity = vec3(trimPoint(aircraft).speedMs, 0, 0);
  const aileron = aerodynamicMoment(aircraft, velocity, STILL, { ...NEUTRAL_CONTROLS, aileron: 1 }).x;
  const damping = (rate: number): number => aerodynamicMoment(aircraft, velocity, vec3(rate, 0, 0), NEUTRAL_CONTROLS).x / rate;
  let rate = -aileron / damping(1);
  // An aerobatic wing resists more than in proportion, so its balance is found by repetition.
  if (aircraft.lift.flatPlateNormalCoefficient !== undefined) for (let i = 0; i < 20; i += 1) rate = -aileron / damping(rate);
  return Math.abs(rate) * 180 / Math.PI;
}

interface Figure {
  readonly id: 'cruise' | 'stall' | 'thrust' | 'roll' | 'weight';
  readonly label: string;
  readonly unit: string;
  readonly digits: number;
  of(aircraft: Aircraft): number;
}

const FIGURES: readonly Figure[] = [
  { id: 'cruise', label: 'Crucero', unit: 'km/h', digits: 0, of: (a) => 3.6 * trimPoint(a).speedMs },
  { id: 'stall', label: 'Pérdida', unit: 'km/h', digits: 0, of: (a) => 3.6 * stallSpeed(a) },
  { id: 'thrust', label: 'Empuje', unit: '× peso', digits: 2, of: (a) => maxStaticThrust(a) / weight(a) },
  { id: 'roll', label: 'Alabeo', unit: '°/s', digits: 0, of: rollRateDegPerSecond },
  { id: 'weight', label: 'Peso', unit: 'kg', digits: 2, of: (a) => a.mass.allUpMass },
];

export interface GarageStat {
  readonly id: Figure['id'];
  readonly label: string;
  readonly value: string;
  /** Against the standard aircraft, or absent when the shown figure is the same. */
  readonly difference?: string;
  /** Length of the bar, 0 to 1, on the scale every aircraft shares. */
  readonly ratio: number;
}

/** A number as it is written in Spanish. */
export function decimal(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',');
}

let largest: ReadonlyMap<Figure['id'], number> | undefined;

function scale(): ReadonlyMap<Figure['id'], number> {
  if (largest === undefined) {
    const fleet = AIRCRAFT_REGISTRY.flatMap(({ id }) => {
      const { structure, power, gear, flaps, tanks } = partOptions(id);
      return structure.options.flatMap((s) => power.options.flatMap((p) => gear.options.flatMap((g) =>
        flaps.options.flatMap((f) => tanks.options.map((t) =>
          composeAircraft(id, { structure: s, power: p, gear: g, flaps: f, tanks: t }).aircraft)))));
    });
    largest = new Map(FIGURES.map(({ id, of }) => [id, Math.max(...fleet.map(of))]));
  }
  return largest;
}

/** The five figures of an airframe beside the standard one it is a version of. */
export function garageStats(aircraft: Aircraft, standard: Aircraft): readonly GarageStat[] {
  return FIGURES.map(({ id, label, unit, digits, of }) => {
    const shown = Number(of(aircraft).toFixed(digits));
    const change = shown - Number(of(standard).toFixed(digits));
    const text = decimal(Math.abs(change), digits);
    // A ratio's difference is a plain number; the others keep their unit.
    const step = unit.startsWith('×') ? '' : ` ${unit}`;
    return {
      id,
      label,
      value: `${decimal(shown, digits)} ${unit}`,
      ...(Number(text.replace(',', '.')) === 0 ? {} : { difference: `${change > 0 ? '+' : '−'}${text}${step}` }),
      ratio: Math.min(1, of(aircraft) / scale().get(id)!),
    };
  });
}
