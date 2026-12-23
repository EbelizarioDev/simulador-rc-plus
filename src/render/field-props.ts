import {
  BoxGeometry, Color, DataTexture, Euler, InstancedMesh, LinearFilter, Matrix4,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3, type Object3D,
} from 'three';
import type { Daylight } from './sky';

interface Shade {
  x: number; z: number; height: number; width: number; depth: number;
}

function softEdge(): DataTexture {
  const size = 64, rgba = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const distance = Math.hypot((i + .5) / size - .5, (j + .5) / size - .5);
      const weight = Math.max(0, Math.min(1, 2.12 - distance * 4.25));
      rgba[(j * size + i) * 4 + 1] = 255 * weight * weight * (3 - 2 * weight);
    }
  }
  const map = new DataTexture(rgba, size, size);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** One instanced draw for the buildings and another for soft ground patches.
 * Static meshes and colours are uploaded once per site. */
export class FieldProps {
  obstacle = 'Edificio';
  private readonly labels: string[] = [];
  private readonly shades: Shade[] = [];
  private readonly boxes: Matrix4[] = [];
  private readonly paints: number[] = [];
  private shadows!: InstancedMesh;

  readonly addShade = (x: number, z: number, width: number, depth: number, height = 0): void => {
    this.shades.push({ x, z, width, depth, height });
  };

  readonly piece = (color: number, x: number, y: number, z: number,
    width: number, height: number, depth: number, rx = 0, ry = 0, rz = 0): void => {
    const rotation = new Quaternion().setFromEuler(new Euler(rx, ry, rz));
    this.boxes.push(new Matrix4().compose(new Vector3(x, y, z), rotation, new Vector3(width, height, depth)));
    this.paints.push(color);
    this.labels.push(this.obstacle);
  };

  build(scene: Object3D, name: string): void {
    const { boxes, paints } = this;
    const furniture = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial({ roughness: .86 }), boxes.length);
    const color = new Color();
    boxes.forEach((matrix, i) => {
      furniture.setMatrixAt(i, matrix);
      furniture.setColorAt(i, color.setHex(paints[i]!));
    });
    furniture.name = name;
    furniture.userData.obstacles = this.labels;
    this.shadows = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({
      color: 0x132029, transparent: true, depthWrite: false, opacity: .46, alphaMap: softEdge(),
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }), this.shades.length);
    this.shadows.name = name + 'Shade';
    scene.add(furniture, this.shadows);
  }

  /** Recalculate the baked-looking ground patches only when the light changes. */
  light(sun: Vector3, daylight: Daylight): void {
    const m = new Matrix4();
    const afternoon = daylight === 'evening';
    for (const [i, { x, z, width, depth, height }] of this.shades.entries()) {
      m.makeScale(width * (afternoon && height ? 1.4 : 1), 1, depth);
      m.setPosition(x - height * sun.x / sun.y, 0, z - height * sun.z / sun.y);
      this.shadows.setMatrixAt(i, m);
    }
    this.shadows.instanceMatrix.needsUpdate = true;
    this.shadows.computeBoundingSphere();
    (this.shadows.material as MeshBasicMaterial).opacity = daylight === 'cloudy' ? .23 : .46;
    // The moon is too faint for them, and the runway lights take their draw.
    this.shadows.visible = daylight !== 'night';
  }
}
