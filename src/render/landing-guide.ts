import { Line, LineDashedMaterial, BufferGeometry, Vector3, BoxGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry, DoubleSide } from 'three';
import { gates, halfHeight, halfWidth, targetX } from '../sim/landing-run';

/** Reused for all attempts. Guides are visual only and never enter the contact solver. */
export class LandingGuide {
  readonly group = new Group();
  private readonly trace = new Line(new BufferGeometry(), new LineDashedMaterial({
    color: 0xffffff, dashSize: .65, gapSize: .45, transparent: true, opacity: .8, toneMapped: false,
  }));
  private readonly current = new MeshBasicMaterial({ color: 0xffce59, toneMapped: false });
  private readonly future = new MeshBasicMaterial({ color: 0x63ffdc, transparent: true,
    opacity: .65, depthWrite: false, toneMapped: false });
  private readonly frames: Mesh[][];

  constructor() {
    this.group.visible = false;
    this.trace.visible = false;
    this.group.add(this.trace);
    const unit = new BoxGeometry();
    this.frames = gates.map(({ x, height }) => {
      const bars: Mesh[] = [];
      for (const side of [-1, 1]) {
        const vertical = new Mesh(unit, this.future);
        vertical.scale.set(.09, 2 * halfHeight, .09);
        vertical.position.set(x, height, side * halfWidth);
        const crossbar = new Mesh(unit, this.future);
        crossbar.scale.set(.09, .09, 2 * halfWidth + .09);
        crossbar.position.set(x, height + side * halfHeight, 0);
        bars.push(vertical, crossbar);
      }
      this.group.add(...bars);
      return bars;
    });
    const paint = new MeshBasicMaterial({ color: 0xffce59, side: DoubleSide, toneMapped: false });
    for (const radius of [1, 3, 5]) {
      const ring = new Mesh(new RingGeometry(radius - .22, radius, 64), paint);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(targetX, .025, 0);
      this.group.add(ring);
    }
  }

  previous(points: readonly { x: number; y: number; z: number }[]): void {
    this.trace.visible = points.length > 1;
    this.trace.geometry.dispose();
    this.trace.geometry = new BufferGeometry().setFromPoints(points.map(p => new Vector3(p.x, -p.z, p.y)));
    if (this.trace.visible) this.trace.computeLineDistances();
  }

  show(next: number | undefined): void {
    this.group.visible = next !== undefined;
    if (next === undefined) return;
    this.frames.forEach((bars, i) => {
      for (const bar of bars) {
        bar.visible = i >= next;
        bar.material = i === next ? this.current : this.future;
      }
    });
  }
}
