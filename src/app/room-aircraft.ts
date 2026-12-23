/** What a room shares about each pilot's aircraft: which one it is, and the pieces it has lost. */
import { LOST_PARTS } from '../../multiplayer/collisions.mjs';
import { gearAt } from '../core/gear';
import type { AirframeModel } from '../render/airframe';
import type { LostPart } from '../core/damage';
import { AIRCRAFT_REGISTRY, defaultAircraft, withoutSize, type AircraftEntry } from '../data/aircraft/registry';

/** The aircraft a pilot flies. One this page does not know, from a newer server, is drawn as the first. */
export function roomAircraft(id: string | undefined): AircraftEntry {
  return AIRCRAFT_REGISTRY.find((entry) => entry.id === id) ?? defaultAircraft();
}

/** The model without its size, which every label writes in its own way. */
export const modelName = ({ label }: AircraftEntry): string => withoutSize(label);
export const spanMm = ({ aircraft }: AircraftEntry): number => Math.round(1000 * aircraft.geometry.wingspan);

/** Short enough for a list of pilots, and different for every version. A model sold in one size goes without it. */
export const aircraftName = (entry: AircraftEntry): string =>
  modelName(entry) === entry.label ? entry.label : `${modelName(entry)} ${spanMm(entry)}`;

/** The pieces lost as one small number, a bit each in the server's order. */
export function lostMask(lost: readonly LostPart[] = []): number {
  return lost.reduce((mask, part) => mask | 1 << LOST_PARTS.indexOf(part), 0);
}

export function lostParts(mask = 0): readonly LostPart[] {
  return LOST_PARTS.filter((_, i) => mask & 1 << i);
}

/** What a pose carries after its first 13 numbers, only for an aircraft that has either. */
export interface Fittings { readonly gear: number; readonly livery: number }

/** The two numbers to add to a pose: where the legs are and which decoration is worn. */
export function fittings(model: Pick<AirframeModel, 'liveries' | 'setGear'>, state: { readonly gear?: number }, livery: number): readonly number[] {
  return model.liveries === undefined && model.setGear === undefined ? [] : [gearAt(state), livery];
}

/** Read them back. A pose without them has its wheels down and the factory's paint. */
export function fittingsOf(pose: readonly number[]): Fittings {
  return { gear: pose[13] ?? 1, livery: pose[14] ?? 0 };
}
