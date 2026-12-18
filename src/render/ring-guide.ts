import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Line, LineDashedMaterial, Mesh,
  MeshBasicMaterial, TorusGeometry, Vector3,
} from 'three';
import { courses, type Circuit } from '../sim/rings';
import type { Vec3 } from '../core/frames';

function ribbon(bright: boolean) {
  const shape = new TorusGeometry(1.018, bright ? .032 : .018, 8, 80);
  const data: number[] = [];
  const uv = shape.getAttribute('uv');
  const color = new Color();
  for (let i = 0; i < uv.count; i++) {
    const u = Math.round(uv.getX(i) * 80) % 10;
    const light = .72 + .28 * Math.sin(uv.getY(i) * Math.PI * 2);
    color.setHex(u === 0 || u === 1 ? 0xffffff : bright ? 0xffae23 : 0x39f1d9).multiplyScalar(light);
    data.push(color.r, color.g, color.b);
  }
  shape.setAttribute('color', new Float32BufferAttribute(data, 3));
  return shape;
}

/** Reuse the active ring, trailing rings and comparison trace on every attempt. */
export class RingGuide {
  readonly group = new Group();
  private readonly current = new Mesh(ribbon(true), new MeshBasicMaterial({
    vertexColors: true, toneMapped: false,
  }));
  private readonly upcoming = new Mesh(ribbon(false), new MeshBasicMaterial({
    vertexColors: true, toneMapped: false, transparent: true, opacity: .77, depthWrite: false,
  }));
  private readonly further = Array.from({ length: 3 }, () => this.upcoming.clone());
  private readonly line = new Line(new BufferGeometry(), new LineDashedMaterial({
    color: 0xe8fbff, toneMapped: false, dashSize: .53, gapSize: .56, transparent: true, opacity: .9,
  }));

  constructor() {
    this.group.name = 'ringGuide';
    this.group.visible = false;
    this.line.visible = false;
    this.current.name = 'targetRing';
    this.group.add(this.current, ...this.further, this.line);
    for (const torus of [this.current, ...this.further]) torus.rotation.y = Math.PI / 2;
  }

  trace(points: readonly Vec3[]): void {
    this.line.geometry.dispose();
    this.line.geometry = new BufferGeometry().setFromPoints(points.map(p => new Vector3(p.x, -p.z, p.y)));
    if (points.length > 1) this.line.computeLineDistances();
    this.line.visible = points.length > 1;
  }

  show(course: Circuit, next: number): void {
    const { rings } = courses[course];
    this.group.visible = next < rings.length;
    if (!this.group.visible) return;
    for (let i = 0; i <= this.further.length; i++) {
      const mesh = i === 0 ? this.current : this.further[i - 1]!;
      const ring = rings[next + i];
      mesh.visible = !!ring;
      if (ring) {
        mesh.position.set(ring.x, ring.height, ring.east);
        mesh.scale.setScalar(ring.radius);
      }
    }
  }

  hide(): void { this.group.visible = false; }
}
