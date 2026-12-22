import { Mesh, Vector3, type BufferGeometry, type Group } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mount, rod, standard } from './model-parts';

/** Where one flap's linkage goes: the servo's axis, the hinge's, and the length of both arms. */
export interface FlapLinkage {
  readonly flap: Mesh;
  /** On the hinge line, in airframe axes. */
  readonly hinge: Vector3;
  readonly servo: Vector3;
  readonly arm: number;
  /** Size of the small parts, one on a 1.22 m wing. */
  readonly scale: number;
}

/**
 * The servo arm, the pushrod and the horn of a fitted flap.
 *
 * Arm and horn are equal and turn together, so the rod only travels and never stretches. The horn is
 * part of the flap. Call the returned function after the flap has been set.
 */
export function linkFlap(group: Group, link: FlapLinkage): () => void {
  const { flap, hinge, servo, arm, scale: k } = link;
  const nylon = standard(0x23272d, .55), steel = standard(0xc3c9ce, .35, .6);
  const lever = (): BufferGeometry => mergeGeometries([
    rod([0,0,0],[0,-arm,0],.0021*k,.0013*k,8).scale(1.5,1,.55),
    rod([0,-arm,-.0021*k],[0,-arm,.0021*k],.0013*k,.0013*k,8),
  ]);
  const horn = mount(flap,'flap-horn',lever().translate(0,0,hinge.z-flap.parent!.position.z),nylon);
  horn.castShadow = false;
  const crank = mount(group,'flap-servo-arm',lever(),nylon);
  crank.position.copy(servo);
  const run = hinge.x-servo.x;
  const pushrod = mount(group,'flap-pushrod',mergeGeometries([
    rod([0,0,0],[run,hinge.y-servo.y,0],.00075*k,.00075*k,8),
    // A clevis on each end.
    rod([0,0,0],[run*.12,0,0],.0016*k,.0014*k,8), rod([run,hinge.y-servo.y,0],[run*.88,0,0],.0016*k,.0014*k,8),
  ]),steel);
  return () => {
    const angle = flap.rotation.z;
    crank.rotation.z = angle;
    pushrod.position.set(servo.x+arm*Math.sin(angle), servo.y-arm*Math.cos(angle), servo.z);
  };
}
