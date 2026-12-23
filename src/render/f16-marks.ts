import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';

/** Lines of block capitals on one sheet: where each starts, in rows of it, and how many letters wide it is. */
export const LETTERING = [
  { text: 'UNITED STATES AIR FORCE', row: 0 }, { text: 'USAF', row: 1 }, { text: 'AF 16 064', row: 2 },
] as const;
/** A letter's box over its height, and the sheet in letter heights. */
export const PITCH = .74;
export const SHEET = { wide: 18, tall: 4.2, row: 1.4, margin: .2 } as const;
const PIXELS = 56;

/** Strokes of each letter in a box .54 wide and 1 tall, down from its top. */
const GLYPHS: Readonly<Record<string, readonly (readonly number[])[]>> = {
  A: [[0, 1, .27, 0, .54, 1], [.1, .66, .44, .66]], C: [[.54, .2, .42, 0, .12, 0, 0, .16, 0, .84, .12, 1, .42, 1, .54, .8]],
  D: [[0, 0, .36, 0, .54, .2, .54, .8, .36, 1, 0, 1, 0, 0]], E: [[.54, 0, 0, 0, 0, 1, .54, 1], [0, .5, .42, .5]],
  F: [[.54, 0, 0, 0, 0, 1], [0, .5, .42, .5]], I: [[.27, 0, .27, 1]], N: [[0, 1, 0, 0, .54, 1, .54, 0]],
  O: [[.12, 0, .42, 0, .54, .16, .54, .84, .42, 1, .12, 1, 0, .84, 0, .16, .12, 0]],
  R: [[0, 1, 0, 0, .4, 0, .54, .13, .54, .4, .4, .53, 0, .53], [.3, .53, .54, 1]],
  S: [[.54, .18, .42, 0, .12, 0, 0, .14, 0, .36, .12, .48, .42, .52, .54, .64, .54, .86, .42, 1, .12, 1, 0, .82]],
  T: [[0, 0, .54, 0], [.27, 0, .27, 1]], U: [[0, 0, 0, .84, .12, 1, .42, 1, .54, .84, .54, 0]],
  0: [[.12, 0, .42, 0, .54, .16, .54, .84, .42, 1, .12, 1, 0, .84, 0, .16, .12, 0]], 1: [[.12, .16, .3, 0, .3, 1]],
  4: [[.42, 1, .42, 0, 0, .7, .54, .7]], 6: [[.5, .12, .42, 0, .12, 0, 0, .16, 0, .84, .12, 1, .42, 1, .54, .84, .54, .6, .42, .46, 0, .5]],
};
const HALF_STROKE = .085;

let sheet: DataTexture | undefined;
/** The lettering as coverage, built once. Mipmaps filter it at flight distance. */
export function f16Lettering(): DataTexture {
  if (sheet) return sheet;
  const w = 1024, h = 256, data = new Uint8Array(w * h * 4).fill(255), sx = w / SHEET.wide, sy = h / SHEET.tall;
  for (let i = 3; i < data.length; i += 4) data[i] = 0;
  for (const { text, row } of LETTERING) for (const [n, letter] of [...text].entries()) {
    const strokes = GLYPHS[letter], ox = SHEET.margin + n * PITCH, oy = SHEET.margin + row * SHEET.row;
    if (!strokes) continue;
    for (let py = Math.floor((oy - .15) * sy); py < (oy + 1.15) * sy; py++) for (let px = Math.floor((ox - .15) * sx); px < (ox + .7) * sx; px++) {
      const x = (px + .5) / sx - ox, y = (py + .5) / sy - oy;
      let away = Infinity;
      for (const path of strokes) for (let i = 0; i + 3 < path.length; i += 2) {
        const [ax, ay, bx, by] = [path[i]!, path[i + 1]!, path[i + 2]!, path[i + 3]!], dx = bx - ax, dy = by - ay;
        const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
        away = Math.min(away, Math.hypot(x - ax - dx * t, y - ay - dy * t));
      }
      const ink = Math.min(1, Math.max(0, (HALF_STROKE - away) * PIXELS + .5)), at = 4 * (py * w + px) + 3;
      data[at] = Math.max(data[at]!, 255 * ink);
    }
  }
  sheet = new DataTexture(data, w, h);
  sheet.name = 'F-16 · lettering';
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.magFilter = LinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 8;
  sheet.needsUpdate = true;
  return sheet;
}
