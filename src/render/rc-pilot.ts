import {
  BufferGeometry, CircleGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3, type Object3D,
} from 'three';
import type { Point } from './model-parts';
import { eyeHeight, type Spot } from './pilot-position';
import { NECK, figure, type Segment } from './rc-figure';

/** Coordinates in metres, facing local +Z. All parts of a rigid segment
 * share one material and one draw call, including the transmitter. */
function join(name: string, segment: Segment, material: MeshStandardMaterial, pivot: Point): Mesh {
  const mesh = new Mesh(segment.merge().translate(-pivot[0],-pivot[1],-pivot[2]),material);
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.set(...pivot);
  return mesh;
}

export const clothing = () => new MeshStandardMaterial({ vertexColors:true, roughness:.89 });

/** A soft disc on the ground, dark in the middle. */
export function contactDisc(): { geometry: BufferGeometry; material: MeshBasicMaterial } {
  const geometry = new CircleGeometry(1,20).rotateX(-Math.PI/2);
  const colors = new Float32Array(geometry.getAttribute('position').count*4);
  colors[3] = .69;
  geometry.setAttribute('color',new Float32BufferAttribute(colors,4));
  return { geometry, material:new MeshBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2 }) };
}

/** Lay a disc under a figure standing at the origin of its parent, drawn out away from the sun. */
export function layShade(shade: Object3D, sun: Vector3, close=false): void {
  const x = -sun.x/sun.y, z = -sun.z/sun.y;
  shade.position.set(close ? 0 : .64*x,.011,close ? 0 : .64*z);
  shade.scale.set(.5,1,close ? .38 : .6+Math.hypot(x,z));
  shade.rotation.y = Math.atan2(x,z);
}

/** Where a figure turns to follow a point: about its feet, and how far the head goes up. */
export function gaze(spot: Spot, target: Vector3): { yaw: number; lift: number } {
  const dx = target.x-spot.north, dz = target.z-spot.east;
  return { yaw:Math.atan2(dx,dz), lift:-Math.min(.95,Math.atan2(target.y-eyeHeight,Math.hypot(dx,dz))) * .72 };
}

export class RcPilot {
  readonly group = new Group();
  private readonly material = clothing();
  private readonly body = new Group();
  private face!: Mesh;
  private legs: { thigh: Mesh; calf: Mesh; s: number }[] = [];
  private readonly shadow: Mesh;
  private look: number | undefined;

  constructor(look = 0) {
    this.group.name = 'rc-pilot';
    const { geometry, material } = contactDisc();
    this.shadow = new Mesh(geometry,material);
    this.shadow.name = 'rc-contact';
    this.group.add(this.body,this.shadow);
    this.wear(look);
  }

  /** Dress the figure in a look of `looks.mjs`. The clothes it takes off are freed. */
  wear(look: number): void {
    if (look === this.look) return;
    this.look = look;
    this.body.traverse(part => { if (part instanceof Mesh) part.geometry.dispose(); });
    this.body.clear();
    const { trunk, head, legs } = figure(look);
    this.face = join('rc-head',head,this.material,NECK);
    this.legs = legs.map(({ upper, lower, hip, knee, side }) => {
      const thigh = join('rc-thigh',upper,this.material,hip);
      const calf = join('rc-calf',lower,this.material,knee);
      calf.position.sub(thigh.position);
      thigh.add(calf);
      return { thigh, calf, s:side };
    });
    this.body.add(join('rc-torso',trunk,this.material,[0,0,0]),this.face,...this.legs.map(l => l.thigh));
  }

  pose(spot: Spot, aircraft: Vector3, sun: Vector3, walk?: { heading: number; phase: number }, close=false): void {
    const { yaw, lift } = gaze(spot,aircraft);
    this.group.position.set(spot.north,0,spot.east);
    this.body.rotation.y = walk ? Math.PI/2-walk.heading : yaw;
    this.face.rotation.x = lift;
    this.face.rotation.y = walk ? Math.max(-.57,Math.min(.57,Math.sin(yaw-this.body.rotation.y))) : 0;
    const phase = walk?.phase ?? 0;
    this.body.position.y = walk ? -.022+.018*Math.cos(2*phase) : 0;
    for(const {thigh,calf,s} of this.legs) {
      const step = s*Math.sin(phase);
      const knee = walk ? Math.max(0,s*Math.cos(phase))*.65 : 0;
      thigh.rotation.x = -.38*step - .42*knee;
      calf.rotation.x = knee;
    }
    layShade(this.shadow,sun,close);
  }
}
