export type LookField = 'sex' | 'skin' | 'hair' | 'hairColour' | 'outfit';
export type Look = Record<LookField, number>;
/** Where each choice sits in the number, and how many values it has. */
export const LOOK_FIELDS: Readonly<Record<LookField, { readonly shift: number; readonly bits: number; readonly count: number }>>;
/** Whether a value from outside is a look the editor can make. */
export function isLook(code: unknown): code is number;
/** The number of a look; what is left out is the default. */
export function packLook(look: Partial<Look>): number;
export function unpackLook(code: number): Look;
