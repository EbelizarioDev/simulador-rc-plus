import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { noiseTile } from './noise';

/** A fictional high-desert basin. The distant folds face inward and each isolated
 * formation has a closed top, fluted sides and its own eroded apron. */
export function mesas(): BufferGeometry {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const field = noiseTile(75413);
  const color = new Color();
  const vertex = (x: number, y: number, z: number, tint: number, light: number) => {
    positions.push(x, y, z);
    color.setHex(tint).multiplyScalar(light);
    colors.push(color.r, color.g, color.b);
  };
  const link = (base: number, width: number, n: number, outward: boolean) => {
    for (let i = 0; i < n; i++) {
      for (let j = 1; j < width; j++) {
        const a = base + i * width + j - 1, b = base + (i + 1) % n * width + j - 1;
        if (outward) indices.push(a, b + 1, b, a, a + 1, b + 1);
        else indices.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
  };

  for (const distant of [true, false]) {
    const start = positions.length / 3;
    const n = 342, layers = distant ? 4 : 5;
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n;
      const x = Math.cos(a), z = Math.sin(a);
      const noise = (f: number, bias: number) => field(f * x + bias, f * z + (distant ? 9 : 62));
      const spread = noise(3.4, 1);
      const size = .11 + .47 * spread + .3 * noise(6.2, 8) + .14 * noise(20, 21) + .06 * noise(86, 12);
      const radius = (distant ? 680 : 467) + 52 * (noise(4, 59) - .5);
      for (let j = 0; j < layers; j++) {
        const t = j / (layers - 1);
        const r = radius - (1 - t) * (108 + 48 * noise(8, 44 + j));
        const height = (distant ? 177 : 68) * size * t * (.68 + .32 * t + .24 * noise(16, j));
        const tint = distant ? 0x655578 : j < 2 ? 0x896043 : 0xa56142;
        vertex(60 + r * x, height - .22, r * z, tint, .67 + .5 * noise(22, j + 56));
      }
    }
    link(start, layers, n, false);
  }

  // The shallow sloping debris field stops at the foot of the vertical bands.
  const rows = [
    [0, 1, 0xae764a], [.16, .7, 0x965136], [.31, .55, 0xa64b29],
    [.36, .50, 0x652d1e], [.45, .47, 0xd27640], [.51, .4, 0x983724],
    [.83, .36, 0x994326], [.91, .37, 0xc47047], [.96, .35, 0x783e2b], [1, .30, 0xbb7047],
  ] as const;
  const landmarks = [
    [372, -135, 102, 151, 69], [337, -74, 38, 36, 73], [379, 89, 74, 81, 52],
    [362, 142, 63, 106, 70], [100, 303, 117, 103, 80], [-89, 217, 53, 49, 48],
    [-269, 96, 94, 129, 70], [-190, -139, 81, 68, 81], [-152, -173, 48, 41, 66],
    [79, -286, 170, 95, 63], [224, -183, 58, 60, 39],
  ] as const;
  for (const [k, [cx, cz, rx, rz, height]] of landmarks.entries()) {
    const start = positions.length / 3;
    const n = rx < 50 ? 32 : 59;
    const top = positions.length / 3 + n * rows.length;
    for (let i = 0; i < n; i++) {
      const angle = 2 * Math.PI * i / n;
      const x = Math.cos(angle), z = Math.sin(angle);
      const noise = (f: number, bias: number) => field(f * x + cx + bias, f * z + cz);
      const ledge = Math.floor(3 * noise(2.2, 31)) * .5;
      const flute = (noise(3.1, 0) - .5) * .53 + (noise(15, 31) - .5) * .31;
      const shape = (1 + flute) / (Math.abs(x) ** 4 + Math.abs(z) ** 4) ** .25;
      const cap = 1 + .065 * (noise(2.4, 19) - .5) + .052 * (noise(12, 23) - .5);
      const tint = .66 + .26 * noise(11, 44) + .17 * noise(3, 30) + .25 * flute;
      for (const [t, radius, paint] of rows) {
        const plateau = [.33, -.07, .18, -.06, .26][k % 5]!;
        const r = (radius + plateau * Math.min(1, t * 2.4)) * (shape + .105 * (noise(7, t * 20) - .5));
        const erosion = .10 * Math.sin(angle * 3 + k) + .19 * ledge + .14 * (noise(5, 18) - .5);
        const relative = t * cap - erosion * t * (1 - t * .71) + .048 * (noise(4, t * 16) - .5);
        const y = height * relative - (t === 0 ? 3 : 0);
        vertex(cx + rx * r * x, y, cz + rz * r * z, paint, tint);
      }
      const a = start + (i + 1) * rows.length - 1;
      const b = start + ((i + 1) % n + 1) * rows.length - 1;
      indices.push(a, top, b);
    }
    vertex(cx, height, cz, 0x8e694c, 1);
    link(start, rows.length, n, true);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
