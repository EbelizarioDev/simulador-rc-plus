import { Box3, Group, InstancedMesh, Matrix4, Mesh, Quaternion, Vector3, type Scene } from 'three';
import type { LostPart } from '../core/damage';
import type { FlightState } from '../core/simulation';
import type { AirframeModel } from './airframe';
import { isOff } from './detach';
import { nedToThree } from './frame';

const UP = new Vector3(0,1,0);

/** One rigid piece in free fall about its own centre, onto the field's plane. */
class Falling {
  stopped = false;
  private touched = false;
  /** How fast it is toppling onto its side, rad/s, and the thin way through it, until that points up. */
  private topple = 2;
  private thin: Vector3 | undefined;
  private readonly contact = new Vector3();
  private readonly arm = new Vector3();
  private readonly before = new Quaternion();
  private readonly turn = new Quaternion();

  /** A half-extent bounces on its box. A list of points rests on them and lies down flat. */
  constructor(readonly pivot: Group, private speed: Vector3, private spin: Vector3,
    private shape: Vector3 | Float32Array) {
    if (shape instanceof Vector3) return;
    const { x, y, z } = new Box3().setFromArray(shape).getSize(new Vector3());
    this.thin = x < y && x < z ? new Vector3(1,0,0) : y < z ? UP : new Vector3(0,0,1);
  }

  /** Height of the centre when the piece touches the ground, and the middle of what touches it. */
  private floor(): number {
    const { pivot, shape } = this;
    pivot.updateMatrix();
    const m = pivot.matrix.elements;
    if (shape instanceof Vector3) return Math.abs(m[1]!)*shape.x+Math.abs(m[5]!)*shape.y+Math.abs(m[9]!)*shape.z;
    const height = (i: number) => m[1]!*shape[i]!+m[5]!*shape[i+1]!+m[9]!*shape[i+2]!;
    let low = Infinity, n = 0;
    for (let i = 0; i < shape.length; i += 3) low = Math.min(low,height(i));
    this.contact.setScalar(0);
    for (let i = 0; i < shape.length; i += 3) {
      if (height(i) > low+.002) continue;
      this.contact.add(this.arm.fromArray(shape,i));
      n++;
    }
    this.contact.divideScalar(n).applyQuaternion(pivot.quaternion);
    return -low;
  }

  /** Fall flat, then tip over whatever it still stands on while that lowers it. */
  private settle(dt: number): void {
    const { pivot } = this;
    if (this.thin) {
      const up = this.arm.copy(this.thin).applyQuaternion(pivot.quaternion);
      if (up.y < 0) up.negate();
      const tilt = Math.acos(Math.min(1,up.y)), step = this.topple*dt;
      this.topple = Math.min(6,this.topple*(1+3*dt));
      if (step >= tilt) { this.thin = undefined; this.topple = 1; }
      if (tilt > 1e-6) pivot.quaternion.premultiply(this.turn.setFromAxisAngle(up.cross(UP).normalize(),Math.min(step,tilt)));
      return;
    }
    const high = this.floor();
    this.arm.copy(this.contact).cross(UP);
    if (this.arm.lengthSq() < 1e-10) { this.topple = 0; return; }
    this.before.copy(pivot.quaternion);
    pivot.quaternion.premultiply(this.turn.setFromAxisAngle(this.arm.normalize(),this.topple*dt));
    if (this.floor() < high) this.topple = Math.min(5,this.topple*(1+2*dt));
    else {
      pivot.quaternion.copy(this.before);
      this.topple *= .6;
    }
  }

  step(dt: number): void {
    if (this.stopped || dt <= 0) return;
    const { pivot, speed, spin } = this, flat = !(this.shape instanceof Vector3);
    speed.y -= dt*9.81;
    speed.multiplyScalar(Math.exp(-.36*dt));
    pivot.position.addScaledVector(speed,dt);
    if (flat && this.touched) this.settle(dt);
    else pivot.rotateX(spin.x*dt).rotateY(spin.y*dt).rotateZ(spin.z*dt);
    const floor = this.floor();
    if (pivot.position.y <= floor && speed.y < 0) {
      this.touched = true;
      pivot.position.y = floor;
      speed.multiplyScalar(.54);
      speed.y *= -.48;
      spin.multiplyScalar(.48);
      this.stopped = speed.lengthSq() < .09 && (!flat || (!this.thin && this.topple < .02));
    }
  }
}

/** A mesh of the aircraft on its own, with the faces that close its cuts. */
function copyOf(part: Mesh): Mesh {
  const mesh = new Mesh(part.geometry,part.material);
  mesh.castShadow = mesh.receiveShadow = true;
  for (const face of part.children) {
    if (face instanceof Mesh && face.name === 'cut-face') mesh.add(face.clone());
  }
  return mesh;
}

/** Freeze the assembled pose before separating the meshes. The intact model still owns
 * the geometry and paint, so restarting only needs to remove this group. */
export class Breakup {
  readonly root = new Group();
  readonly center = new Vector3();
  private pieces: Falling[] = [];
  private elapsed = 0;

  constructor(scene: Scene, model: AirframeModel, velocity: Vector3, seed: number) {
    const group = model.group;
    group.updateMatrixWorld(true);
    this.center.copy(group.position);
    let n = seed * 31;
    const noise = () => Math.sin(++n * 13.77);
    group.traverseVisible(part => {
      if (!(part instanceof Mesh) || part.name === 'cut-face') return;
      const mesh = copyOf(part);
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
      this.pieces.push(new Falling(pivot,speed,new Vector3(noise(),noise(),noise()).multiplyScalar(9),extent));
    });
    scene.add(this.root);
  }

  step(dt: number): void {
    this.elapsed += dt;
    for (const piece of this.pieces) piece.step(dt);
    if (!this.pieces.length) return;
    this.center.setScalar(0);
    for (const piece of this.pieces) this.center.add(piece.pivot.position);
    this.center.divideScalar(this.pieces.length);
  }

  get moving(): boolean { return this.elapsed < 12 && this.pieces.some(p => !p.stopped); }
  dispose(): void { this.root.removeFromParent(); }
}

/** A frame of the flight itself, of the same instant from elsewhere, or of a recording. */
export type DebrisView = 'live' | 'still' | 'recorded';
/** A longer step than this between two frames is a jump, not a flight. Simulated seconds. */
const JUMP_SECONDS = 1;

/**
 * The pieces the flight has shed. They fall from where they were, lie where they stop and stay until
 * the aircraft has them again. Nothing here reaches the physics. The model keeps the geometry and the
 * paint, so a new model needs a `clear` first.
 */
export class Debris {
  readonly root = new Group();
  private readonly fallen: { part: LostPart; piece: Falling }[] = [];
  private last: { time: number; lost: readonly LostPart[] } | undefined;

  constructor(scene: Scene) {
    this.root.name = 'debris';
    scene.add(this.root);
  }

  get moving(): boolean { return this.fallen.some(({ piece }) => !piece.stopped); }

  /** Follow one drawn frame. Call it once the model has that frame's pose and damage. */
  draw(model: AirframeModel, state: FlightState, lost: readonly LostPart[] = [], dt: number, view: DebrisView): void {
    // A recording shows the aircraft of each instant. What fell later has no place in it.
    this.root.visible = view !== 'recorded';
    if (view === 'recorded') return;
    for (let i = this.fallen.length-1; i >= 0; i--) {
      if (!isOff(lost,this.fallen[i]!.part)) this.drop(i);
    }
    const { last } = this;
    if (view === 'live' && last && lost !== last.lost && state.time > last.time && state.time-last.time < JUMP_SECONDS) {
      for (const { part, body } of model.pieces.fragments(last.lost,lost)) this.release(model.group,state,part,body);
    }
    this.last = { time: state.time, lost };
    for (const { piece } of this.fallen) piece.step(dt);
  }

  clear(): void {
    while (this.fallen.length) this.drop(this.fallen.length-1);
    this.last = undefined;
  }

  /** Take everything out of the scene for good. */
  dispose(): void {
    this.clear();
    this.root.removeFromParent();
  }

  private drop(i: number): void {
    const { pivot } = this.fallen.splice(i,1)[0]!.piece;
    pivot.removeFromParent();
    pivot.traverse((part) => { if (part instanceof InstancedMesh) part.dispose(); });
  }

  private release(group: Group, state: FlightState, part: LostPart, body: Group): void {
    const points: number[] = [], point = new Vector3();
    for (const mesh of body.children) {
      if (!(mesh instanceof Mesh)) continue;
      mesh.updateMatrix();
      const p = mesh.geometry.getAttribute('position'), place = new Matrix4();
      for (let one = 0; one < (mesh instanceof InstancedMesh ? mesh.count : 1); one++) {
        if (mesh instanceof InstancedMesh) mesh.getMatrixAt(one,place);
        else place.copy(mesh.matrix);
        for (let i = 0; i < p.count; i++) points.push(...point.fromBufferAttribute(p,i).applyMatrix4(place).toArray());
      }
    }
    const shape = new Float32Array(points), box = new Box3().setFromArray(shape), centre = box.getCenter(new Vector3());
    for (let i = 0; i < shape.length; i++) shape[i]! -= centre.getComponent(i%3);
    for (const mesh of body.children) mesh.position.sub(centre);
    body.position.copy(centre).applyQuaternion(group.quaternion).add(group.position);
    body.quaternion.copy(group.quaternion);
    this.root.add(body);
    // It keeps the motion it had on the aircraft and picks up a little of its own.
    const { x, y, z } = state.rates;
    const spin = new Vector3(x,-z,y);
    const speed = nedToThree(state.velocity).add(spin.clone().cross(centre).applyQuaternion(group.quaternion));
    const noise = (n: number) => Math.sin((state.position.y*10+part.length*3+n)*13.77);
    spin.add(new Vector3(Math.sign(centre.z)*1.2+noise(1),noise(2)*1.5,noise(3)*1.5));
    this.fallen.push({ part, piece: new Falling(body,speed,spin,shape) });
  }
}
