import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat } from 'three';

/**
 * The Mustang's lettering and small artwork, as distances.
 *
 * Every mark is a stroke: a segment with a weight. The sheet holds, for each of its four inks, how far each
 * point of the fuselage's side is from the edge of the nearest one, so the shader cuts a clean edge at any
 * zoom and draws an outline by moving the threshold. No font and no image travels with the page.
 *
 * Coordinates are the drawing's metres: x forward from the CG, y up. The upper half of the sheet is the
 * right side of the aircraft and the lower half the left one, whose text runs the other way.
 */
export const SHEET = { x0: -.83, width: 1.13, y0: -.13, height: .36 } as const;
/** Distance that fills half the range of a texel's value, metres. */
export const SPREAD = .0045;
const COLUMNS = 1536, ROWS = 490;

type Pair = readonly [number, number];
export type Ink = 0 | 1 | 2 | 3;
export type Face = 'block' | 'slab' | 'script';
interface Stroke { readonly a: Pair; readonly b: Pair; readonly half: number; readonly ink: Ink;
  /** How far a square stroke runs past each end, to meet the next one in a corner. Absent: a round one. */
  readonly over?: Pair;
}

const C = .15;
const O: Pair[] = [[.6, C], [.6, 1 - C], [.6 - C, 1], [C, 1], [0, 1 - C], [0, C], [C, 0], [.6 - C, 0], [.6, C]];
/** Capitals and figures of straight strokes, one unit tall. */
const BLOCK: Readonly<Record<string, readonly (readonly Pair[])[]>> = {
  A: [[[0, 0], [.24, 1], [.36, 1], [.6, 0]], [[.09, .32], [.51, .32]]],
  B: [[[0, 0], [0, 1], [.45, 1], [.58, .87], [.58, .65], [.46, .53], [0, .53]], [[.46, .53], [.6, .40], [.6, .13], [.46, 0], [0, 0]]],
  C: [[[.6, .74], [.6, 1 - C], [.6 - C, 1], [C, 1], [0, 1 - C], [0, C], [C, 0], [.6 - C, 0], [.6, C], [.6, .26]]],
  D: [[[0, 0], [0, 1], [.42, 1], [.6, .8], [.6, .2], [.42, 0], [0, 0]]],
  E: [[[.52, 1], [0, 1], [0, 0], [.52, 0]], [[0, .52], [.42, .52]]],
  H: [[[0, 0], [0, 1]], [[.6, 0], [.6, 1]], [[0, .5], [.6, .5]]],
  I: [[[0, 0], [0, 1]]],
  J: [[[.5, 1], [.5, C], [.5 - C, 0], [C, 0], [0, C], [0, .26]]],
  L: [[[0, 1], [0, 0], [.5, 0]]],
  M: [[[0, 0], [0, 1], [.36, .42], [.72, 1], [.72, 0]]],
  N: [[[0, 0], [0, 1], [.58, 0], [.58, 1]]],
  O: [O], '0': [O],
  P: [[[0, 0], [0, 1], [.46, 1], [.6, .86], [.6, .60], [.46, .47], [0, .47]]],
  R: [[[0, 0], [0, 1], [.46, 1], [.6, .86], [.6, .62], [.46, .50], [0, .50]], [[.32, .50], [.6, 0]]],
  S: [[[.6, .76], [.6, 1 - C], [.6 - C, 1], [C, 1], [0, 1 - C], [0, .66], [.14, .54], [.46, .46], [.6, .34], [.6, C], [.6 - C, 0], [C, 0], [0, C], [0, .24]]],
  T: [[[0, 1], [.6, 1]], [[.3, 1], [.3, 0]]],
  U: [[[0, 1], [0, C], [C, 0], [.6 - C, 0], [.6, C], [.6, 1]]],
  W: [[[0, 1], [.18, 0], [.40, .78], [.62, 0], [.80, 1]]],
  X: [[[0, 0], [.6, 1]], [[0, 1], [.6, 0]]],
  Z: [[[0, 1], [.6, 1], [0, 0], [.6, 0]]],
  '1': [[[0, .80], [.20, 1], [.20, 0]]],
  '2': [[[0, .78], [0, 1 - C], [C, 1], [.6 - C, 1], [.6, 1 - C], [.6, .62], [0, .10], [0, 0], [.6, 0]]],
  '3': [[[0, .84], [C, 1], [.6 - C, 1], [.6, 1 - C], [.6, .66], [.46, .53], [.22, .53]], [[.46, .53], [.6, .40], [.6, C], [.6 - C, 0], [C, 0], [0, .16]]],
  '4': [[[.44, 0], [.44, 1], [0, .30], [.62, .30]]],
  '5': [[[.56, 1], [.04, 1], [.02, .55], [.44, .60], [.6, .46], [.6, C], [.6 - C, 0], [C, 0], [0, C]]],
  '6': [[[.58, .86], [.6 - C, 1], [C, 1], [0, 1 - C], [0, C], [C, 0], [.6 - C, 0], [.6, C], [.6, .42], [.46, .56], [.14, .56], [0, .42]]],
  '7': [[[0, 1], [.6, 1], [.20, 0]]],
  '8': [[[.14, .53], [0, .66], [0, 1 - C], [C, 1], [.6 - C, 1], [.6, 1 - C], [.6, .66], [.46, .53], [.14, .53], [0, .40], [0, C], [C, 0], [.6 - C, 0], [.6, C], [.6, .40], [.46, .53]]],
};
/** Running hand: points a pen goes through, x-height .45. */
const SCRIPT: Readonly<Record<string, readonly (readonly Pair[])[]>> = {
  B: [[[.24, .96], [.16, .5], [.09, .0]], [[.02, .78], [.18, 1], [.46, 1.03], [.60, .84], [.46, .60], [.26, .54], [.52, .50], [.64, .26], [.46, .0], [.16, -.03], [.0, .10]]],
  D: [[[.24, .96], [.14, .45], [.06, .03], [.18, .04], [.42, .0], [.68, .28], [.70, .68], [.50, .98], [.16, 1.02], [-.02, .84]]],
  K: [[[.22, 1], [.13, .5], [.04, .0]], [[.66, 1], [.42, .70], [.16, .50], [.36, .40], [.50, .08], [.70, .06]]],
  a: [[[.33, .40], [.18, .46], [.04, .28], [.06, .06], [.20, .03], [.32, .22], [.35, .44], [.33, .10], [.44, .08]]],
  b: [[[0, .10], [.14, .60], [.16, .95], [.07, .90], [.06, .30], [.11, .03], [.27, .06], [.32, .30], [.22, .42], [.36, .40]]],
  e: [[[0, .12], [.20, .22], [.28, .36], [.16, .46], [.05, .30], [.07, .08], [.20, .01], [.36, .12]]],
  f: [[[0, .12], [.20, .66], [.21, .96], [.11, .94], [.08, .40], [.04, -.26], [.14, -.28], [.13, .06], [.28, .12]]],
  g: [[[.30, .40], [.16, .46], [.03, .28], [.08, .06], [.22, .10], [.33, .44], [.28, -.10], [.15, -.33], [.02, -.22], [.20, -.02], [.42, .12]]],
  i: [[[0, .12], [.10, .45], [.08, .08], [.16, .02], [.27, .12]], [[.13, .63], [.135, .64]]],
  l: [[[0, .12], [.16, .60], [.18, .96], [.09, .93], [.06, .30], [.11, .03], [.25, .12]]],
  m: [[[0, .12], [.07, .45], [.05, .01]], [[.05, .20], [.17, .45], [.23, .36], [.20, .01]], [[.20, .20], [.33, .45], [.39, .36], [.37, .08], [.48, .10]]],
  o: [[[.20, .46], [.05, .30], [.08, .05], [.25, .03], [.33, .25], [.20, .46], [.30, .38], [.42, .40]]],
  r: [[[0, .12], [.06, .47], [.12, .38], [.23, .42], [.19, .10], [.31, .10]]],
  t: [[[0, .12], [.13, .50], [.15, .86]], [[.14, .60], [.08, .12], [.16, .02], [.29, .12]], [[.01, .60], [.27, .64]]],
  u: [[[0, .28], [.06, .45], [.04, .12], [.14, .02], [.28, .20], [.31, .45], [.29, .10], [.40, .10]]],
  y: [[[0, .28], [.06, .45], [.06, .16], [.16, .08], [.28, .24], [.31, .45], [.26, -.10], [.14, -.33], [.02, -.20], [.20, -.02], [.42, .12]]],
};

/** A smooth pen line through points. */
function pen(points: readonly Pair[]): Pair[] {
  const out: Pair[] = [], n = points.length, at = (i: number) => points[Math.min(n - 1, Math.max(0, i))]!;
  for (let i = 0; i + 1 < n; i++) for (let s = 0; s < 5; s++) {
    const t = s / 5, [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1].map((j) => .5 * (2 * a[j]! + (b[j]! - p[j]!) * t + (2 * p[j]! - 5 * a[j]! + 4 * b[j]! - q[j]!) * t * t + (3 * a[j]! - p[j]! - 3 * b[j]! + q[j]!) * t ** 3)) as unknown as Pair);
  }
  return [...out, at(n - 1)];
}

export interface Lettering {
  readonly face?: Face;
  readonly ink?: Ink;
  /** Stroke width over the height. */
  readonly weight?: number;
  /** Letter width over the drawn one. */
  readonly wide?: number;
  readonly slant?: number;
  /** Climb of the line, metres of height for each of length. */
  readonly climb?: number;
  /** Letters after the first of each word at this share of the height. */
  readonly smallCaps?: number;
}

/** One side of the aircraft to letter. */
export class Side {
  readonly strokes: Stroke[] = [];
  /** `reads` is the way the text runs along x: back from the nose on the left side. */
  constructor(private readonly reads: 1 | -1) {}

  mark(a: Pair, b: Pair, half: number, ink: Ink = 0, square: boolean | Pair = false): void {
    this.strokes.push({ a, b, half, ink, ...(square ? { over: square === true ? [half, half] : square } : {}) });
  }

  /** Centre a line of text on a point. */
  write(text: string, x: number, y: number, height: number, style: Lettering = {}): void {
    const { face = 'block', ink = 0, weight = .16, wide = 1, slant = 0, climb = 0, smallCaps = 1 } = style;
    const glyphs = face === 'script' ? SCRIPT : BLOCK, gap = face === 'script' ? 0 : .20 + weight;
    const lines: { points: readonly Pair[]; scale: number }[] = [];
    let pen0 = 0, start = true;
    for (const letter of text) {
      if (letter === ' ') { pen0 += face === 'script' ? .22 : .42; start = true; continue; }
      const glyph = glyphs[letter];
      if (glyph === undefined) throw new Error(`No glyph for "${letter}"`);
      const scale = start ? 1 : smallCaps;
      start = false;
      let right = 0;
      for (const raw of glyph) {
        const points = (face === 'script' ? pen(raw) : raw).map(([u, v]): Pair => [pen0 + u * wide * scale, v * scale]);
        for (const [u] of points) right = Math.max(right, u);
        lines.push({ points, scale });
        // A slab ends its uprights in a short bar.
        if (face === 'slab') for (const [p, q] of [[points[0]!, points[1]!], [points.at(-1)!, points.at(-2)!]] as const) {
          if (Math.abs(p[0] - q[0]) < .35 * Math.abs(p[1] - q[1]) && (p[1] < .01 || p[1] > .99 * scale)) {
            lines.push({ points: [[p[0] - weight * .85, p[1]], [p[0] + weight * .85, p[1]]], scale: scale * .62 });
          }
        }
      }
      pen0 = right + gap;
    }
    const width = pen0 - gap;
    const place = ([u, v]: Pair): Pair => {
      const along = (u - width / 2 + slant * v) * height;
      return [x + this.reads * along, y + (v - .5) * height + climb * along];
    };
    for (const { points, scale } of lines) {
      const r = weight * height * Math.min(1, scale * 1.1) / 2, n = points.length;
      const closed = n > 3 && points[0]![0] === points[n - 1]![0] && points[0]![1] === points[n - 1]![1];
      // Two strokes that turn by an angle meet in a clean corner when each runs on by the tangent of its half.
      const miter = (i: number): number => {
        const before = closed && i === 0 ? points[n - 2] : points[i - 1], after = closed && i === n - 1 ? points[1] : points[i + 1], at = points[i]!;
        if (!before || !after) return r;
        const turn = Math.atan2(at[1] - before[1], at[0] - before[0]) - Math.atan2(after[1] - at[1], after[0] - at[0]);
        return r * Math.min(1, Math.abs(Math.tan(turn / 2)));
      };
      for (let i = 1; i < n; i++) this.mark(place(points[i - 1]!), place(points[i]!), r, ink, face === 'script' ? false : [miter(i - 1), miter(i)]);
    }
  }
}

/** Paint a decoration's two sides into one sheet. */
export function letteringSheet(name: string, draw: (side: Side) => void): DataTexture {
  const texels = new Uint8Array(COLUMNS * ROWS * 2 * 4);
  const dx = SHEET.width / COLUMNS, dy = SHEET.height / ROWS;
  for (const [half, reads] of [[0, -1], [1, 1]] as const) {
    const side = new Side(reads);
    draw(side);
    for (const { a, b, half: r, ink, over } of side.strokes) {
      const far = r + SPREAD, ex = b[0] - a[0], ey = b[1] - a[1], length = Math.hypot(ex, ey) || 1e-9, ux = ex / length, uy = ey / length;
      const c0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - far * 1.42 - SHEET.x0) / dx)), c1 = Math.min(COLUMNS - 1, Math.ceil((Math.max(a[0], b[0]) + far * 1.42 - SHEET.x0) / dx));
      const r0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - far * 1.42 - SHEET.y0) / dy)), r1 = Math.min(ROWS - 1, Math.ceil((Math.max(a[1], b[1]) + far * 1.42 - SHEET.y0) / dy));
      for (let row = r0; row <= r1; row++) for (let column = c0; column <= c1; column++) {
        const px = SHEET.x0 + (column + .5) * dx - a[0], py = SHEET.y0 + (row + .5) * dy - a[1];
        const along = px * ux + py * uy, across = Math.abs(px * uy - py * ux);
        let inside: number;
        if (over) {
          const past = Math.max(-over[0] - along, along - length - over[1]), off = across - r;
          inside = -(Math.hypot(Math.max(past, 0), Math.max(off, 0)) + Math.min(0, Math.max(past, off)));
        } else inside = r - Math.hypot(along - Math.min(length, Math.max(0, along)), across);
        const value = Math.max(0, Math.min(255, Math.round(127.5 + 127.5 * inside / SPREAD)));
        const at = ((half * ROWS + row) * COLUMNS + column) * 4 + ink;
        if (value > texels[at]!) texels[at] = value;
      }
    }
  }
  const sheet = new DataTexture(texels, COLUMNS, ROWS * 2, RGBAFormat);
  sheet.name = 'Mustang · ' + name;
  sheet.colorSpace = NoColorSpace;
  sheet.magFilter = LinearFilter;
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 4;
  sheet.needsUpdate = true;
  return sheet;
}
