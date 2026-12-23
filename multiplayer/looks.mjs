// How a pilot looks, as one whole number shared by the page and the server. Each choice has its own bits:
//   bit 0      sex           0 man, 1 woman
//   bits 1-3   skin tone
//   bits 4-7   hair style
//   bits 8-10  hair colour
//   bits 11-14 outfit
// Zero is the figure the simulator always drew. A new value goes at the end of its list, so that a look
// already stored keeps its meaning; a new choice takes the bits above these.
export const LOOK_FIELDS = Object.freeze({
  sex: { shift: 0, bits: 1, count: 2 },
  skin: { shift: 1, bits: 3, count: 6 },
  hair: { shift: 4, bits: 4, count: 7 },
  hairColour: { shift: 8, bits: 3, count: 6 },
  outfit: { shift: 11, bits: 4, count: 6 },
});
const LOOK_ENTRIES = Object.entries(LOOK_FIELDS);
const LOOK_END = 1 << 15;

export const unpackLook = code => Object.fromEntries(
  LOOK_ENTRIES.map(([field, { shift, bits }]) => [field, code >> shift & (1 << bits) - 1]));
export const packLook = look => LOOK_ENTRIES.reduce((code, [field, { shift }]) => code | (look[field] ?? 0) << shift, 0);
export const isLook = code => Number.isInteger(code) && code >= 0 && code < LOOK_END
  && LOOK_ENTRIES.every(([field, { count }]) => unpackLook(code)[field] < count);
