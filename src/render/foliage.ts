import {
  BufferGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute,
  LinearFilter, LinearMipmapLinearFilter, MeshBasicMaterial,
} from 'three';
import { catchBeams } from './lamps';
import { variation } from './noise';

const size = 256;
let leafPixels: Uint8Array<ArrayBuffer> | undefined;

/**
 * Paint the density and self-shadow of a whole crown once. Groups of leaves are lit
 * more strongly at the top and outside of each branch. Instancing supplies the tint.
 */
function crownMap(): Uint8Array<ArrayBuffer> {
  const random = variation(78273);
  const bytes = new Uint8Array(size * size * 4);
  for (let i = 0; i < bytes.length; i += 4) {
    bytes[i] = 126; bytes[i + 1] = 128; bytes[i + 2] = 114;
  }
  for (let b = 0; b < 52; b++) {
    const angle = 2 * Math.PI * random();
    const distance = Math.sqrt(random());
    const cx = .5 + .34 * distance * Math.cos(angle);
    const cy = .5 + .33 * distance * Math.sin(angle);
    const volume = .55 + random() * .45;
    for (let branch = 0; branch < 17; branch++) {
      const x = cx + .17 * volume * (random() - .5);
      const y = cy + .17 * volume * (random() - .5);
      const radius = volume * (.047 + random() * .066);
      const tint = .55 + .35 * random();
      const min = (n: number) => Math.max(0, Math.floor((n - radius) * size));
      const max = (n: number) => Math.min(size - 1, Math.ceil((n + radius) * size));
      const lastX = max(x), lastY = max(y);
      for (let row = min(y); row <= lastY; row++) {
        for (let col = min(x); col <= lastX; col++) {
          const u = (col / size - x) / radius, v = (row / size - y) / radius;
          if (u * u + v * v * 1.15 > .42 + random() * .66) continue;
          const i = (row * size + col) * 4;
          const shade = tint * (.48 + y) * (.54 + random() * .58 + .33 * v + .12 * u);
          bytes[i] = Math.min(255, 245 * shade);
          bytes[i + 1] = Math.min(255, 228 * shade);
          bytes[i + 2] = Math.min(255, 198 * shade + 24);
          bytes[i + 3] = 255;
        }
      }
    }
  }
  return bytes;
}

export function leaves(): MeshBasicMaterial {
  leafPixels ??= crownMap();
  const map = new DataTexture(leafPixels, size, size);
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  const material = new MeshBasicMaterial({
    color: new Color(1.1, 1.1, 1.1), map, side: DoubleSide,
    alphaTest: .49, toneMapped: false,
  });
  catchBeams(material, .1);
  return material;
}

/** Three intersecting layers and a cap make a crown readable even in a vertical dive. */
export function crown(): BufferGeometry {
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 3;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const lean = Math.sin(i * 2.7) * .12;
    for (const v of [-1, 1]) {
      for (const u of [-1, 1]) {
        if (i === 3) positions.push(u * .76, v * .2 + .16, v * .76);
        else positions.push(u * dx - v * lean * dz, v * (1.28 - i * .122), u * dz + v * lean * dx);
        uv.push((u + 1) / 2, (v + 1) / 2);
      }
    }
    const f = i * 4;
    indices.push(f, f + 1, f + 2, f + 1, f + 3, f + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return geometry;
}
