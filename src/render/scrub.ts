import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, IcosahedronGeometry,
  InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, type Group,
} from 'three';
import type { FieldProps } from './field-props';
import { variation } from './noise';

/** Thickets and loose rocks outside the infield. The smaller, pointed rosettes
 * are placed close enough to see from the edge of the strip. */
export function addScrub(group: Group, props: FieldProps): void {
  const next = variation(63);
  const unit = new IcosahedronGeometry(1);
  const shape = unit.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < shape.count; i++) {
    const level = .62 + .42 * shape.getY(i);
    colors.push(level, level, level * .94);
  }
  unit.setAttribute('color', new Float32BufferAttribute(colors, 3));
  // Every instance sits at .27 of its own height. Omit the two triangular
  // faces which stay wholly underground, even for the smallest shrubs.
  const exposed: number[] = [];
  for (let i = 0; i < shape.count; i += 3) {
    if (Math.max(shape.getY(i), shape.getY(i + 1), shape.getY(i + 2)) >= -.27) {
      exposed.push(i, i + 1, i + 2);
    }
  }
  unit.setIndex(exposed);
  const clusters = 131, perCluster = 4;
  const sage = new InstancedMesh(unit, new MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 1,
  }), clusters * perCluster);
  const color = new Color(), matrix = new Matrix4();
  let count = 0;
  for (let i = 0; i < clusters; i++) {
    const x = next() * 560 - 220;
    const side = next() < .5 ? 1 : -1;
    const z = side * ((x < -75 || x > 186 ? 9 : side === 1 ? 37 : 84) + 180 * next() ** 1.3);
    const stone = next() < .22;
    const radius = .68 + next() ** 1.8 * (stone ? 5.4 : 2.75);
    props.addShade(x, z, radius * 4.7, radius * 3.8, radius * .55);
    for (let j = 0; j < perCluster; j++) {
      const r = radius * (j === 0 ? 1 : .32 + .43 * next());
      const h = (.55 + .68 * next()) * r;
      const dx = j ? radius * (next() - .5) * 2.7 : 0;
      const dz = j ? radius * (next() - .5) * 2.3 : 0;
      matrix.makeScale(r * (1 + next() * .61), h, r);
      matrix.setPosition(x + dx, h * .27, z + dz);
      sage.setMatrixAt(count, matrix);
      color.setHex(stone ? 0x986648 : next() < .54 ? 0x687134 : 0x878249);
      sage.setColorAt(count++, color.multiplyScalar(.8 + next() * .6));
    }
  }
  sage.name = 'scrub';
  group.add(sage);

  const points: number[] = [], paints: number[] = [];
  for (let i = 0; i < 92; i++) {
    const x = next() * 242 - 61;
    const z = (next() < .65 ? 1 : -1) * (13.2 + 40 * next());
    if (z < 0 && z > -62 && x > -26 && x < 75) continue;
    const scale = .42 + next() * 1.03;
    props.addShade(x, z, 2.6 * scale, 2.4 * scale, .23 * scale);
    for (let j = 0; j < 17; j++) {
      const a = j * 2.4 + i;
      const c = Math.cos(a), s = Math.sin(a), w = scale * .128;
      const width = scale * (1 - .044 * j), height = scale * (.27 + .039 * j + .27 * next());
      const base = [x, .015, z];
      const right = [x + .4 * width * c + s * w, height * .47, z + .4 * width * s - c * w];
      const left = [x + .4 * width * c - s * w, height * .47, z + .4 * width * s + c * w];
      points.push(...base, ...right, ...left, ...left, ...right, x + width * c, height, z + width * s);
      color.setHex(i % 5 ? 0x647547 : 0x9c8139).multiplyScalar(.67 + .44 * next());
      for (const t of [.28, .83, 1, 1, .83, 1.54]) paints.push(color.r * t, color.g * t, color.b * t);
    }
  }
  const rosettes = new BufferGeometry();
  rosettes.setAttribute('position', new Float32BufferAttribute(points, 3));
  rosettes.setAttribute('color', new Float32BufferAttribute(paints, 3));
  rosettes.computeVertexNormals();
  const plants = new Mesh(rosettes, new MeshStandardMaterial({ side: DoubleSide, vertexColors: true }));
  plants.name = 'yucca';
  group.add(plants);
}
