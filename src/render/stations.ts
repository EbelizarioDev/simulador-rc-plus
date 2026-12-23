import type { Field } from './fields';

/** Eight places for eight pilots, numbered from 0 as a room's seats are from 1. */
export const STATIONS = 8;
/** The blocks along the west edge of both airfields: their middle, metres north. Each pilot stands behind his. */
export const BLOCK_NORTHS = [-14, -2, 10, 22, 34, 46, 53, 64] as const;
export const BLOCK_EAST = -10;
const BEHIND_BLOCK_EAST = -11;
/** On the ground in front of the stands of Guamúchil, out from under their roof, which ends at east -24.79. */
const STANDS = { first: 32, step: 3, east: -24.2 } as const;

export function stationSpot(field: Field, index: number): { readonly north: number; readonly east: number } {
  return field === 'guamuchil'
    ? { north: STANDS.first + STANDS.step * index, east: STANDS.east }
    : { north: BLOCK_NORTHS[index]!, east: BEHIND_BLOCK_EAST };
}
