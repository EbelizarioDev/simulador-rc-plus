/**
 * Where the aircraft stands when a flight begins, on each field.
 *
 * Alone, the pilot picks one of the field's points and `R` brings him back to it. In a room
 * he picks a zone and his seat owns one place in it: seats are unique, so two pilots
 * can never be given the same point, whatever order they arrive in.
 */
import type { Field } from '../render/fields';
import { stationSpot } from '../render/stations';

/** Metres north and east of the field's origin; heading in degrees from north. */
export interface StartPoint {
  readonly north: number;
  readonly east: number;
  readonly headingDeg: number;
}
export interface NamedStart extends StartPoint {
  readonly label: string;
  /** The pilot's station it belongs to, counted from 0, if it is beside one. */
  readonly station?: number;
}
export type StartZone = 'runway' | 'stations';

export const ORIGIN: StartPoint = Object.freeze({ north: 0, east: 0, headingDeg: 0 });

// Beside each station's block and rail, nose to the runway, clear of the markers on its edge.
const STATIONS = [-12, -4, 12, 24, 36, 48, 55, 66] as const;
const station = (north: number): StartPoint => ({ north, east: -8.2, headingDeg: 90 });
// In front of the pilot at the stands: far enough for the tail of the largest aircraft, and straight onto the pitch.
const STANDS_EAST = -21.6;
const stands = (index: number): StartPoint => ({ north: stationSpot('guamuchil', index).north, east: STANDS_EAST, headingDeg: 90 });

const AIRFIELD: readonly NamedStart[] = [
  { ...ORIGIN, label: 'Pista · inicio' },
  { north: 60, east: 0, headingDeg: 0, label: 'Pista · mitad' },
  { north: 120, east: 0, headingDeg: 180, label: 'Pista · extremo opuesto' },
  ...STATIONS.slice(0, 5).map((north, i) => ({ ...station(north), label: `Estación ${i + 1}`, station: i })),
];

const PITCH: readonly NamedStart[] = [
  { ...ORIGIN, label: 'Cancha · inicio' },
  { north: 56, east: -4, headingDeg: 180, label: 'Cancha · extremo opuesto' },
  { north: -22, east: -16, headingDeg: 0, label: 'Esquina 1' },
  { north: 58, east: -16, headingDeg: 180, label: 'Esquina 2' },
  { north: -22, east: 30, headingDeg: 0, label: 'Esquina 3' },
  { north: 58, east: 30, headingDeg: 180, label: 'Esquina 4' },
  { north: 18, east: -18, headingDeg: 90, label: 'Banda oeste' },
  { north: 18, east: 32, headingDeg: 270, label: 'Banda este' },
  // Added at the end: the browser remembers a start by its number.
  ...[0, 2, 4, 6].map((index, i) => ({ ...stands(index), label: `Frente a las gradas ${i + 1}`, station: index })),
];
/** Where the aircraft starts while the pilot has not chosen: on the pitch he stands at the stands and taxies out. */
const FIRST: Readonly<Record<Field, number>> = { club: 0, mesa: 0, guamuchil: 8 };

export function startPoints(field: Field): readonly NamedStart[] {
  return field === 'guamuchil' ? PITCH : AIRFIELD;
}

export function zoneNames(field: Field): Record<StartZone, string> {
  return field === 'guamuchil' ? { runway: 'Cancha', stations: 'Gradas' } : { runway: 'Pista', stations: 'Estaciones' };
}

/** The zone a room starts in until the pilot picks the other. */
export const defaultZone = (field: Field): StartZone => field === 'guamuchil' ? 'stations' : 'runway';

/** Four lanes across the strip; the second four start far enough ahead to be overflown. */
const LANES = [-1.6, 1.6, -4.8, 4.8] as const;
const SECOND_ROW_NORTH_M = 75;

/** The place that belongs to a seat, 1 to 8. */
export function seatStart(field: Field, zone: StartZone, seat: number): StartPoint {
  const i = seat - 1;
  if (field === 'guamuchil') {
    return zone === 'runway'
      // The whole pitch is open west of the goals: eight lanes in one row.
      ? { north: 0, east: -3 * i, headingDeg: 0 }
      : stands(i);
  }
  if (zone === 'stations') return station(STATIONS[i]!);
  return { north: i < 4 ? 0 : SECOND_ROW_NORTH_M, east: LANES[i % 4]!, headingDeg: 0 };
}

/** Between the lanes of the race grid, and from one row to the next. */
const GRID_LANE_M = 1.4;
const GRID_ROW_M = 3;

/**
 * A seat's place on the race grid, from the point the grid is centred on. The eight lanes keep the 2 m wing of
 * the largest aircraft on the 12 m strip, clear of lights and cones. Lanes that close would touch wing to wing,
 * so every other one waits a row behind, farther back than that aircraft is long.
 */
export function runwayPosition(seat: number): Place {
  const lane = Math.floor((seat - 1) / 2) + 0.5;
  return { north: seat % 4 >= 2 ? -GRID_ROW_M : 0, east: lane * GRID_LANE_M * (seat % 2 ? 1 : -1) };
}

/** Room for the largest aircraft beside another, however they point: two of them tail to tail need the most. */
export const CLEAR_M = 2.6;
export type Place = { readonly north: number; readonly east: number };

/**
 * The seat's place in the zone it chose, unless somebody is standing on it: then its
 * place in the other zone, which nobody else is ever given either.
 */
export function roomStart(field: Field, zone: StartZone, seat: number, others: readonly Place[]): StartPoint {
  const free = (point: StartPoint) =>
    others.every(({ north, east }) => Math.hypot(north - point.north, east - point.east) >= CLEAR_M);
  const own = seatStart(field, zone, seat);
  if (free(own)) return own;
  const other = seatStart(field, zone === 'runway' ? 'stations' : 'runway', seat);
  return free(other) ? other : [1, 2, 3].map((i) => ({ ...own, north: own.north - i * CLEAR_M })).find(free) ?? own;
}

const KEY = 'simulador-rc-plus:start-v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** The point the pilot picked on each field, remembered by the browser when it can. */
export class StartChoice {
  private readonly picked: Partial<Record<Field, number>> = {};

  private readonly store: Store | undefined;

  // Written out: the fixture tools run this file with its types stripped, which rules out parameter properties.
  constructor(store?: Store) {
    this.store = store;
    try {
      const saved = JSON.parse((store ?? globalThis.localStorage).getItem(KEY) ?? '{}') as Record<string, unknown> | null;
      for (const field of ['club', 'guamuchil', 'mesa'] as const) {
        const index = saved?.[field];
        if (typeof index === 'number' && startPoints(field)[index]) this.picked[field] = index;
      }
    } catch { /* Private browsing or an invalid preference: start where the aircraft always did. */ }
  }

  index(field: Field): number { return this.picked[field] ?? FIRST[field]; }

  pick(field: Field, index: number): void {
    if (!startPoints(field)[index]) return;
    this.picked[field] = index;
    try {
      (this.store ?? globalThis.localStorage).setItem(KEY, JSON.stringify(this.picked));
    } catch { /* The choice still holds while the page is open. */ }
  }

  at(field: Field): NamedStart { return startPoints(field)[this.index(field)]!; }
}
