import {
  BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, Points, PointsMaterial, SphereGeometry, type Object3D,
} from 'three';
import { BALLOON_RADIUS_M, type Balloon } from '../sim/balloons';

/** How long the burst after a pop stays on screen, seconds. */
export const BALLOON_BURST_SECONDS = .4;
/** Length of the visible string under each balloon, metres. */
const BALLOON_STRING_LENGTH_M = .8;
/** The envelope colours alternate across the layout; one material set is reused. */
const PALETTE = [0xe0453a, 0xffb020, 0x35c26a, 0x2f8de0, 0xd94fd0, 0xffd94a];
const BURST_PARTICLES = 8;
const BURST_SIZE = .55;
const BURST_SCALE_FROM = 1.1;
const BURST_SCALE_TO = 3.4;

/** Eight unit directions spread around a sphere, one per burst particle. */
function burstGeometry(): BufferGeometry {
  const positions: number[] = [];
  for (let i = 0; i < BURST_PARTICLES; i++) {
    const t = (i + .5) / BURST_PARTICLES;
    const y = 1 - 2 * t;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const angle = i * 2.399963229728653;
    positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3));
}

interface BalloonNode {
  readonly balloon: Group;
  readonly burst: Points;
  readonly burstMaterial: PointsMaterial;
}

/** The balloons are visual targets only: nothing here enters the obstacle index.
 * Each one disappears on its pop and comes back on a restart or a rewind. */
export class BalloonFieldView {
  readonly group = new Group();
  private readonly nodes: BalloonNode[] = [];
  private readonly envelopeGeometry = new SphereGeometry(BALLOON_RADIUS_M, 12, 8);
  private readonly stringGeometry = new CylinderGeometry(.02, .02, BALLOON_STRING_LENGTH_M, 4);
  private readonly stringMaterial = new MeshStandardMaterial({ color: 0xe8eef2, roughness: .8 });
  private readonly burstPositions = burstGeometry();
  private readonly envelopeMaterials = PALETTE.map(color => new MeshStandardMaterial({
    color, roughness: .45, metalness: 0,
  }));
  private readonly bursts: { node: BalloonNode; started: number }[] = [];
  private parent: Object3D | undefined;

  constructor() {
    this.group.name = 'balloons';
    this.group.visible = false;
  }

  private build(balloons: readonly Balloon[]): void {
    for (const balloon of balloons) {
      const root = new Group();
      root.name = 'balloon-' + balloon.id;
      root.position.set(balloon.x, balloon.height, balloon.east);
      const envelope = new Mesh(this.envelopeGeometry, this.envelopeMaterials[balloon.id % PALETTE.length]);
      envelope.name = 'balloonEnvelope';
      envelope.scale.setScalar(balloon.radius / BALLOON_RADIUS_M);
      const string = new Mesh(this.stringGeometry, this.stringMaterial);
      string.name = 'balloonString';
      string.position.y = -(balloon.radius + BALLOON_STRING_LENGTH_M / 2);
      root.add(envelope, string);
      const color = new Color(PALETTE[balloon.id % PALETTE.length]);
      const burstMaterial = new PointsMaterial({
        color, size: BURST_SIZE, sizeAttenuation: true, transparent: true, depthWrite: false,
      });
      const burst = new Points(this.burstPositions, burstMaterial);
      burst.name = 'balloonBurst-' + balloon.id;
      burst.position.copy(root.position);
      burst.visible = false;
      this.group.add(root, burst);
      this.nodes.push({ balloon: root, burst, burstMaterial });
    }
  }

  /** Show every balloon of the given layout, all intact, and attach to the scene. */
  show(balloons: readonly Balloon[]): void {
    if (this.nodes.length === 0) this.build(balloons);
    if (this.group.parent) this.parent = this.group.parent;
    else if (this.parent) this.parent.add(this.group);
    this.group.visible = true;
    this.restore([]);
  }

  hide(): void {
    this.parent = this.group.parent ?? this.parent;
    this.group.visible = false;
    this.group.removeFromParent();
    this.restore([]);
  }

  /** Hide one balloon, keep its burst running from `now` (host milliseconds). */
  pop(id: number, now: number): void {
    const node = this.nodes[id];
    if (!node) return;
    node.balloon.visible = false;
    node.burstMaterial.opacity = 1;
    node.burst.scale.setScalar(BURST_SCALE_FROM);
    node.burst.visible = true;
    this.bursts.push({ node, started: now });
  }

  /** Restore the balloons from a run's popped ids: popped ones stay hidden. */
  restore(popped: Iterable<number>): void {
    const hidden = new Set(popped);
    for (const [index, node] of this.nodes.entries()) {
      node.balloon.visible = !hidden.has(index);
      node.burst.visible = false;
      node.burstMaterial.opacity = 1;
    }
    this.bursts.length = 0;
  }

  /** Advance the bursts; the field itself steps no clock of its own. */
  animate(now: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i]!;
      const progress = (now - burst.started) / 1000 / BALLOON_BURST_SECONDS;
      if (progress >= 1) {
        burst.node.burst.visible = false;
        this.bursts.splice(i, 1);
        continue;
      }
      const scale = BURST_SCALE_FROM + (BURST_SCALE_TO - BURST_SCALE_FROM) * Math.max(0, progress);
      burst.node.burst.scale.setScalar(scale);
      burst.node.burstMaterial.opacity = 1 - Math.max(0, progress);
    }
  }
}
