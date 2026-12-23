import {
  Color, CylinderGeometry, DynamicDrawUsage, InstancedMesh, Matrix4,
  Quaternion, Vector3, type Mesh,
} from 'three';
import type { LostPart } from '../core/damage';
import type { AirframeModel } from './airframe';
import { standard, type Point } from './model-parts';
import { cubBays } from './cub-wing';

const gray = 0x5d666c, nylon = 0x272d34, steel = 0xc3c9ce;
const segments = 9;

/** One control run: the hinge it turns, its horn's and its servo's roots, the arm both share, and what takes it away. */
export interface ControlRun {
  readonly surface: Mesh;
  readonly anchor: Point;
  readonly servo: Point;
  readonly arm: Point;
  readonly taken: readonly LostPart[];
}

/** A parallelogram per channel. The two equal arms turn with the hinge, so the
 * pushrod translates without stretching. Everything lives in body coordinates,
 * including the angled rudder post. One instanced draw for all the assemblies. */
export function controlLinkage(model: AirframeModel, runs: readonly ControlRun[]): () => void {
  const bars = new InstancedMesh(
    new CylinderGeometry(.001,.001,.1,8), standard(0xffffff,.44,.28), segments*runs.length,
  );
  bars.name = 'cub-control-linkages';
  bars.castShadow = bars.receiveShadow = true;
  bars.instanceMatrix.setUsage(DynamicDrawUsage);
  model.group.add(bars);

  const up = new Vector3(0,1,0);
  const centre = new Vector3(), size = new Vector3(), direction = new Vector3();
  const rotation = new Quaternion(), matrix = new Matrix4(), color = new Color();
  const updates: (() => boolean)[] = [];
  // The pieces each bar comes off with, read by `detach.ts`, which answers in `gone`.
  const takenBy: (readonly LostPart[])[] = bars.userData.takenBy = [];
  let count = 0;
  for (const { surface, anchor, servo, arm, taken } of runs) {
    const start = count;
    let seen: unknown;
    for (let i = 0; i < segments; i++) takenBy.push(taken);
    count += segments;
    const base = new Vector3(...anchor);
    const fixed = new Vector3(...servo);
    const lever = new Vector3(...arm);
    const chord = new Vector3(-.016,0,0);
    const pin = new Vector3(), crank = new Vector3(), foot = new Vector3();
    const pivot = surface.parent!;
    const last = new Quaternion(0,0,0,0);
    const delta = new Quaternion(), inverse = pivot.quaternion.clone().invert();

    function segment(slot: number, a: Vector3, b: Vector3, radius: number, tint: number, lo=0, hi=1) {
      direction.subVectors(b,a);
      const length = direction.length();
      rotation.setFromUnitVectors(up,direction.normalize());
      centre.lerpVectors(a,b,(lo+hi)*.5);
      size.set(radius*1000, (hi-lo)*length*10, radius*1000);
      if ((bars.userData.gone as boolean[] | undefined)?.[start+slot]) size.setScalar(0);
      bars.setMatrixAt(start+slot, matrix.compose(centre,rotation,size));
      bars.setColorAt(start+slot, color.setHex(tint));
    }
    updates.push(() => {
      if (last.equals(surface.quaternion) && seen === bars.userData.gone) return false;
      seen = bars.userData.gone;
      last.copy(surface.quaternion);
      delta.copy(pivot.quaternion).multiply(last).multiply(inverse);
      pin.copy(lever).applyQuaternion(delta);
      crank.copy(pin).add(fixed);
      pin.add(base);
      foot.copy(chord).applyQuaternion(delta).add(base);
      segment(0,base,pin,.0019,nylon);
      segment(1,foot,pin,.0018,nylon);
      segment(2,base,foot,.0036,gray);
      segment(3,fixed,crank,.0022,nylon);
      segment(4,pin,crank,.00095,steel);
      segment(5,pin,crank,.0022,gray,.025,.162);
      segment(6,pin,crank,.0022,gray,.838,.975);
      segment(7,base,pin,.0032,steel,.896,1.08);
      segment(8,fixed,crank,.0032,steel,.895,1.08);
      return true;
    });
  }

  const sync = () => {
    let moved = false;
    for (const update of updates) moved = update() || moved;
    if (moved) bars.instanceMatrix.needsUpdate = true;
  };
  sync();
  bars.computeBoundingSphere();
  bars.boundingSphere!.radius += .05;
  return sync;
}

/** The six runs of the first Super Cub. */
export function cubLinkage(model: AirframeModel): () => void {
  const flap = model.flaps!;
  const runs: ControlRun[] = [];
  const run = (surface: Mesh, anchor: Point, servo: Point, arm: Point, taken: readonly LostPart[]) =>
    runs.push({ surface, anchor, servo, arm, taken });
  const y = model.dimensions.wing.midPlaneY;
  for (const s of [-1,1]) {
    const aileron = s === -1 ? model.surfaces.aileronLeft : model.surfaces.aileronRight;
    const flapMesh = s === -1 ? flap.left : flap.right;
    for (const [part,z] of [[aileron,cubBays.aileronServo],[flapMesh,cubBays.flapServo]] as const) {
      run(part,[part.parent!.position.x,y,s*z],[-.018,y-.005,s*z],[0,-.022,0],part === aileron
        ? s < 0 ? ['leftTip','leftWing'] : ['rightTip','rightWing'] : [s < 0 ? 'leftWing' : 'rightWing']);
    }
  }
  run(model.surfaces.elevator,[-.69162,0,.052],[-.586,-.008,.018],[0,-.021,0],['rightStabilizer']);
  run(model.surfaces.rudder,[-.687,.103,0],[-.562,.052,-.024],[0,0,-.022],[]);
  return controlLinkage(model,runs);
}
