import { Group, InstancedMesh, Mesh, Object3D, type MeshStandardMaterial, type Scene, type Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STATIONS } from './stations';
import type { Spot } from './pilot-position';
import { NECK, figure } from './rc-figure';
import { clothing, contactDisc, gaze, layShade } from './rc-pilot';

/** Another pilot of the room: his seat, how he looks and where he stands. */
export interface CrewMember { readonly seat: number; readonly look: number; readonly spot: Spot }

/** Closer than this, the camera is where he stands: the pilot who moved there with K sees from inside him. */
const TOO_CLOSE_M = .9;

/** Two draws: the body, standing still, and the head. */
class Mate {
  readonly root = new Group();
  readonly face: Mesh;
  target: Vector3 | undefined;

  constructor(readonly look: number, public spot: Spot, material: MeshStandardMaterial) {
    const { trunk, head, legs } = figure(look);
    const parts = [trunk,...legs.flatMap(({ upper, lower }) => [upper,lower])].map(part => part.merge());
    const body = new Mesh(mergeGeometries(parts),material);
    for (const part of parts) part.dispose();
    body.name = 'crew-body';
    this.face = new Mesh(head.merge().translate(-NECK[0],-NECK[1],-NECK[2]),material);
    this.face.name = 'rc-head';
    this.face.position.set(...NECK);
    this.root.name = 'crew-pilot';
    this.root.add(body,this.face);
  }

  pose(): void {
    const { spot, target } = this;
    this.root.position.set(spot.north,0,spot.east);
    const { yaw, lift } = target ? gaze(spot,target) : { yaw:0, lift:0 };
    this.root.rotation.y = yaw;
    this.face.rotation.x = lift;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse(part => { if (part instanceof Mesh) part.geometry.dispose(); });
  }
}

/**
 * The other pilots of a room, each at his station whether or not his aircraft is out. They cast no
 * real shadow, share one material and one draw for the shade at their feet, and nothing runs into them.
 */
export class Crew {
  /** Whether the pilot of this page is out on the field to see them. */
  on = false;
  private readonly root = new Group();
  private readonly mates = new Map<number, Mate>();
  private readonly material = clothing();
  private readonly shades: InstancedMesh;
  private readonly shade = new Object3D();

  constructor(scene: Scene) {
    const { geometry, material } = contactDisc();
    this.shades = new InstancedMesh(geometry,material,STATIONS);
    this.shades.name = 'crew-shades';
    this.shades.frustumCulled = false;
    this.root.name = 'crew';
    this.root.visible = false;
    this.root.add(this.shades);
    scene.add(this.root);
  }

  /** The pilots there are now: who left goes, and who came back with another look is dressed again. */
  gather(members: readonly CrewMember[]): void {
    for (const [seat, mate] of this.mates) {
      const member = members.find(other => other.seat === seat);
      if (member?.look === mate.look) continue;
      mate.dispose();
      this.mates.delete(seat);
    }
    for (const { seat, look, spot } of members) {
      let mate = this.mates.get(seat);
      if (!mate) {
        mate = new Mate(look,spot,this.material);
        this.mates.set(seat,mate);
        this.root.add(mate.root);
      }
      mate.spot = spot;
      mate.pose();
    }
  }

  /** What a pilot looks at: his aircraft, or nothing yet. */
  watch(seat: number, target: Vector3 | undefined): void {
    const mate = this.mates.get(seat);
    if (mate) mate.target = target;
  }

  draw(eye: Vector3, sun: Vector3): void {
    this.root.visible = this.on && this.mates.size > 0;
    if (!this.root.visible) return;
    let n = 0;
    for (const mate of this.mates.values()) {
      const { north, east } = mate.spot;
      mate.root.visible = eye.y > 2.8 || Math.hypot(eye.x-north,eye.z-east) > TOO_CLOSE_M;
      if (!mate.root.visible) continue;
      mate.pose();
      layShade(this.shade,sun);
      this.shade.position.x += north;
      this.shade.position.z += east;
      this.shade.updateMatrix();
      this.shades.setMatrixAt(n++,this.shade.matrix);
    }
    this.shades.count = n;
    this.shades.instanceMatrix.needsUpdate = true;
  }
}
