import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { noiseTile } from './noise';

/** Three ridges at different distances. Each slope is a strip of irregular terraces,
 * shaded by the scene lights and by the atmospheric perspective of the field. */
export function hills(centre: number, near: number, far: number, elevation: number): BufferGeometry {
  const n = 448;
  const positions: number[] = [], colors: number[] = [], triangles: number[] = [];
  const noise = noiseTile(8316);
  const valley = new Color(), high = new Color();
  const color = new Color();
  for (let range = 0; range < 3; range++) {
    valley.setHex([0x506549, 0x344842, 0x343a49][range]!);
    high.setHex([0x657347, 0x52615a, 0x747577][range]!);
    const offset = positions.length / 3;
    for (let i = 0; i < n; i++) {
      const angle = i * 2 * Math.PI / n;
      const x = Math.cos(angle), z = Math.sin(angle);
      const sample = (scale: number, shift: number) =>
        noise(x * scale + 17 * range + shift, z * scale + 9 * range);
      const relief = .22 + .32 * sample(2, 12) + .32 * sample(6, 5)
        + .25 * sample(16, 32) + .14 * sample(37, 0) + .07 * sample(75, 15);
      const peak = elevation * [.34, .79, 1.34][range]! * relief;
      const radius = near + (far - near) * range / 2 - 40 * sample(5, 15);
      for (let j = 0; j <= 4; j++) {
        const t = j / 4;
        const r = radius - (1 - t) * (107 + range * 15 + 28 * sample(9, j));
        const height = peak * t * (1 + .35 * (1 - t) * (sample(19, j) - .5));
        positions.push(centre + r * x, height, r * z);
        color.copy(valley).lerp(high, t).multiplyScalar(.7 + .48 * sample(28, 16 + j));
        colors.push(color.r, color.g, color.b);
        if (j < 4) {
          const a = offset + i * 5 + j, b = offset + ((i + 1) % n) * 5 + j;
          triangles.push(a, b, b + 1, a, b + 1, a + 1);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}
