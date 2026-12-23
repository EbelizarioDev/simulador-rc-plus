import type { LostPart } from '../src/core/damage';

/** The pieces an aircraft can lose, in the order of their bits. */
export const LOST_PARTS: readonly LostPart[];
/** The size of each aircraft of the registry, by its id. */
export const AIRCRAFT_SHAPES: Readonly<Record<string, { readonly span: number }>>;
/** A sphere of an aircraft: its centre forward, right and down from the centre of gravity, metres. */
export interface ContactSphere {
  readonly at: readonly [number, number, number];
  readonly radius: number;
  /** The bits of the losses that take it away. */
  readonly taken: number;
}
export function spheresOf(aircraft: string, lost?: number): readonly ContactSphere[];
/** What the collision reads of a stored pilot. */
export interface ContactRow {
  readonly pose: readonly number[] | null;
  readonly previous?: readonly number[] | null;
  readonly before: number | null;
  readonly seen: number;
  readonly hit?: readonly number[] | null;
  readonly aircraft?: string;
  readonly lost?: number;
}
export function collision(a: ContactRow, b: ContactRow): readonly [number[], number[]] | undefined;
