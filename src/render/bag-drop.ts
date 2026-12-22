import {
  BoxGeometry, BufferGeometry, CircleGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Points, PointsMaterial, RingGeometry, type Object3D,
} from 'three';
import { BAG_RINGS, BAG_TARGET, type BagLanding } from '../sim/bag-drop';

/** How long the dust puff after a landing stays on screen, seconds. */
export const BAG_DUST_SECONDS = .6;

/** Metres the diana floats above the ground plane to avoid z-fighting. */
const DIANA_HEIGHT_M = .03;
/** Metres the landing marker floats above the diana. */
const MARKER_HEIGHT_M = .035;
const MARKER_RADIUS = .3;
const DUST_PARTICLES = 8;
const DUST_SIZE = .55;
const DUST_SCALE_FROM = .6;
const DUST_SCALE_TO = 2.4;

/** Ring colours by scoring radius: 10 m white, 5 m blue, 2 m gold. */
const RING_COLOURS: Readonly<Record<number, number>> = { 2: 0xffce59, 5: 0x3f8ec9, 10: 0xf1f4f5 };
const RING_WIDTH: Readonly<Record<number, number>> = { 2: .28, 5: .34, 10: .4 };

/** Marker colours by points: gold, mint, white, grey. */
function markerColour(points: number): number {
  if (points >= 100) return 0xffce59;
  if (points >= 50) return 0x63ffdc;
  if (points >= 20) return 0xf1f4f5;
  return 0x8a959c;
}

/** Eight unit directions spread around a sphere, one per dust particle. */
function dustGeometry(): BufferGeometry {
  const positions: number[] = [];
  for (let i = 0; i < DUST_PARTICLES; i++) {
    const t = (i + .5) / DUST_PARTICLES;
    const y = Math.abs(1 - 2 * t);
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const angle = i * 2.399963229728653;
    positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3));
}

interface DustPuff {
  readonly puff: Points;
  readonly material: PointsMaterial;
  readonly started: number;
}

/** The diana, the falling bag and the landing markers are visual only: nothing
 * here enters the obstacle index. Markers clear on restart and close. */
export class BagDropView {
  readonly group = new Group();
  private readonly markers = new Group();
  private readonly bag: Mesh;
  private readonly markerGeometry = new CircleGeometry(MARKER_RADIUS, 16);
  private readonly markerMaterials = new Map<number, MeshBasicMaterial>();
  private readonly dustPositions = dustGeometry();
  private readonly puffs: DustPuff[] = [];
  private parent: Object3D | undefined;

  constructor() {
    this.group.name = 'bagDrop';
    this.group.visible = false;
    this.markers.name = 'bagMarkers';
    this.group.add(this.buildDiana(), this.markers);

    this.bag = new Mesh(new BoxGeometry(.22, .3, .22),
      new MeshStandardMaterial({ color: 0xb98a4a, roughness: .85 }));
    this.bag.name = 'bagFalling';
    this.bag.visible = false;
    this.group.add(this.bag);
  }

  private buildDiana(): Group {
    const diana = new Group();
    diana.name = 'bagDiana';
    diana.position.set(BAG_TARGET.x, DIANA_HEIGHT_M, BAG_TARGET.east);
    for (const { radius } of BAG_RINGS) {
      const width = RING_WIDTH[radius] ?? .3;
      const ring = new Mesh(
        new RingGeometry(radius - width, radius, 64),
        new MeshBasicMaterial({
          color: RING_COLOURS[radius] ?? 0xf1f4f5, side: DoubleSide, toneMapped: false,
        }),
      );
      ring.name = 'bagRing-' + radius;
      ring.rotation.x = -Math.PI / 2;
      diana.add(ring);
    }
    const centre = new Mesh(
      new CircleGeometry(.35, 24),
      new MeshBasicMaterial({ color: 0xffce59, side: DoubleSide, toneMapped: false }),
    );
    centre.name = 'bagCentre';
    centre.rotation.x = -Math.PI / 2;
    diana.add(centre);
    return diana;
  }

  /** Show the diana and attach to the scene, clearing any previous markers. */
  show(): void {
    if (this.group.parent) this.parent = this.group.parent;
    else if (this.parent) this.parent.add(this.group);
    this.group.visible = true;
    this.restore([]);
    this.fall(undefined);
  }

  hide(): void {
    this.parent = this.group.parent ?? this.parent;
    this.group.visible = false;
    this.group.removeFromParent();
    this.restore([]);
    this.fall(undefined);
  }

  /** Place the falling bag from its NED position, or hide it with `undefined`. */
  fall(position: { readonly x: number; readonly y: number; readonly z: number } | undefined): void {
    if (!position) {
      this.bag.visible = false;
      return;
    }
    // Three.js here: x north, y up, z east.
    this.bag.position.set(position.x, -position.z, position.y);
    this.bag.visible = true;
  }

  /** Add the marker and dust puff of a landing; `now` is the host's milliseconds. */
  land(landing: BagLanding, now: number): void {
    this.addMarker(landing, now);
  }

  /** Replace every marker with a run's landings, puffs silent. */
  restore(landings: readonly BagLanding[]): void {
    this.markers.clear();
    this.puffs.length = 0;
    for (const landing of landings) this.addMarker(landing);
  }

  /** Advance the dust puffs; the markers themselves step no clock of their own. */
  animate(now: number): void {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const entry = this.puffs[i]!;
      const progress = (now - entry.started) / 1000 / BAG_DUST_SECONDS;
      if (progress >= 1) {
        entry.puff.visible = false;
        this.puffs.splice(i, 1);
        continue;
      }
      const scale = DUST_SCALE_FROM + (DUST_SCALE_TO - DUST_SCALE_FROM) * Math.max(0, progress);
      entry.puff.scale.setScalar(scale);
      entry.material.opacity = 1 - Math.max(0, progress);
    }
  }

  private addMarker(landing: BagLanding, now?: number): void {
    let material = this.markerMaterials.get(landing.points);
    if (!material) {
      material = new MeshBasicMaterial({
        color: markerColour(landing.points), side: DoubleSide, toneMapped: false,
      });
      this.markerMaterials.set(landing.points, material);
    }
    const marker = new Mesh(this.markerGeometry, material);
    marker.name = 'bagMarker-' + landing.id;
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(landing.position.x, MARKER_HEIGHT_M, landing.position.y);

    const dustMaterial = new PointsMaterial({
      color: 0xd9c9a8, size: DUST_SIZE, sizeAttenuation: true, transparent: true, depthWrite: false,
      opacity: 0,
    });
    const puff = new Points(this.dustPositions, dustMaterial);
    puff.name = 'bagDust-' + landing.id;
    puff.position.set(landing.position.x, .12, landing.position.y);
    puff.visible = false;
    this.markers.add(marker, puff);
    if (now === undefined) return;
    puff.visible = true;
    puff.scale.setScalar(DUST_SCALE_FROM);
    dustMaterial.opacity = 1;
    this.puffs.push({ puff, material: dustMaterial, started: now });
  }
}
