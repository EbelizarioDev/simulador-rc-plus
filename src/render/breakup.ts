import { Group, Mesh, Vector3, type Scene } from 'three';
import type { AirframeModel } from './airframe';

interface Piece {
  pivot: Group;
  speed: Vector3;
  spin: Vector3;
  extent: Vector3;
  stopped: boolean;
}

/** Freeze the assembled pose before separating the meshes. The intact model still owns
 * the geometry and paint, so restarting only needs to remove this group. */
export class Breakup {
  readonly root = new Group();
  readonly center = new Vector3();
  private pieces: Piece[] = [];
  private elapsed = 0;

  constructor(scene: Scene, model: AirframeModel, velocity: Vector3, seed: number) {
    const group = model.group;
    group.updateMatrixWorld(true);
    this.center.copy(group.position);
    let n = seed * 31;
    const noise = () => Math.sin(++n * 13.77);
    group.traverseVisible(part => {
      if (!(part instanceof Mesh)) return;
      const mesh = new Mesh(part.geometry,part.material);
      mesh.castShadow = mesh.receiveShadow = true;
      const pivot = new Group();
      part.geometry.computeBoundingBox();
      const bounds = part.geometry.boundingBox!;
      const extent = bounds.getSize(new Vector3()).multiplyScalar(.5);
      bounds.getCenter(mesh.position);
      pivot.position.copy(mesh.position).applyMatrix4(part.matrixWorld);
      mesh.position.negate();
      part.matrixWorld.decompose(new Vector3(),pivot.quaternion,pivot.scale);
      pivot.add(mesh);
      this.root.add(pivot);
      const speed = velocity.clone().multiplyScalar(.48 + .08*noise());
      speed.addScaledVector(pivot.position.clone().sub(group.position),3);
      speed.add(new Vector3(noise()*1.6,1.8+noise(),noise()*1.6));
      this.pieces.push({pivot,extent,speed,spin:new Vector3(noise(),noise(),noise()).multiplyScalar(9),stopped:false});
    });
    scene.add(this.root);
  }

  step(dt: number): void {
    this.elapsed += dt;
    for (const piece of this.pieces) {
      if (piece.stopped) continue;
      const {pivot,speed,spin,extent} = piece;
      speed.y -= dt*9.81;
      speed.multiplyScalar(Math.exp(-.36*dt));
      pivot.position.addScaledVector(speed,dt);
      pivot.rotateX(spin.x*dt).rotateY(spin.y*dt).rotateZ(spin.z*dt);
      pivot.updateMatrix();
      const m = pivot.matrix.elements;
      const floor = Math.abs(m[1]!)*extent.x+Math.abs(m[5]!)*extent.y+Math.abs(m[9]!)*extent.z;
      if (pivot.position.y <= floor && speed.y < 0) {
        pivot.position.y = floor;
        speed.multiplyScalar(.54);
        speed.y *= -.48;
        spin.multiplyScalar(.48);
        piece.stopped = speed.lengthSq() < .09;
      }
    }
    if (!this.pieces.length) return;
    this.center.setScalar(0);
    for (const piece of this.pieces) this.center.add(piece.pivot.position);
    this.center.divideScalar(this.pieces.length);
  }

  get moving(): boolean { return this.elapsed < 12 && this.pieces.some(p => !p.stopped); }
  dispose(): void { this.root.removeFromParent(); }
}
