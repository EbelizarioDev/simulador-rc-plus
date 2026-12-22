import {
  CatmullRomCurve3, SphereGeometry, TubeGeometry, Vector3, type BufferGeometry, type Mesh,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { local, section } from './cub-wing';
import { panelPlanformAt } from './geometry';
import type { RangerFit } from './ranger-fit';
import { mount, rod, standard, TAU, type Point } from './model-parts';

/** Where the flaps start: just outside the cabin's walls. */
const FLAP_ROOT_M = .084;

/** The 1800's wing: straight to the flap break, tapered outboard, with both
 * moving panels cut out of it and hinged on their own lines. */
export function cutWing(model: AirframeModel): void {
  const { dimensions: { wing, aileron, flaps: flapSize }, parts, flaps } = model;
  if (!flaps || !flapSize || !wing.planform) throw new Error('The large Ranger needs flaps and a drawn planform');
  const style = { edge: .0008, half: .0166, camber: .003, scallop: false };
  const split = flapSize.outerZ, outer = aileron.outerZ;
  const rear = (z: number) => {
    const { leadingX, chord } = panelPlanformAt(wing, z);
    return leadingX - chord;
  };
  // The aileron's hinge runs parallel to the swept trailing edge.
  const hinges = {
    flap: () => flapSize.hingeX,
    aileron: (z: number) => rear(z) + aileron.chord,
  };
  const sweep = Math.atan2(hinges.aileron(outer) - hinges.aileron(split), outer - split);
  const fixed = [section(wing, [-FLAP_ROOT_M,0,FLAP_ROOT_M], style)];
  for (const s of [-1,1]) {
    const strip = (from: number, to: number) => {
      const steps = Math.ceil((to-from)/.018);
      const ribs = Array.from({ length: steps+1 }, (_,i) => s*(from+(to-from)*i/steps));
      return s < 0 ? ribs.reverse() : ribs;
    };
    const pair = (mesh: Mesh, from: number, to: number, hinge: (z: number) => number) => {
      fixed.push(section(wing, strip(from,to), style, { hinge, moving: false }));
      local(mesh, section(wing, strip(from+.0008,to-.0008), style, { hinge, moving: true }));
    };
    pair(s < 0 ? flaps.left : flaps.right, FLAP_ROOT_M, split, hinges.flap);
    const mesh = s < 0 ? parts.aileronLeft : parts.aileronRight;
    const pivot = mesh.parent!;
    pivot.position.set(hinges.aileron(split), wing.midPlaneY, s*split);
    pivot.rotation.set(0, s*sweep, 0);
    pair(mesh, split, outer, hinges.aileron);
    const tip = wing.planform.map(({ u }) => u*wing.span/2).filter((z) => z >= outer-1e-9).map((z) => s*z);
    fixed.push(section(wing, s < 0 ? tip.reverse() : tip, style));
  }
  parts.wing.geometry = mergeGeometries(fixed);
}

/** Sprung nose leg when there is one, solid metal mains and lights. */
export function largeFittings(model: AirframeModel, fit: RangerFit): AirframeModel {
  const { group, steer, parts, dimensions: { gear: g, wing } } = model;
  const metal = standard(0xb4bbc0,.3,.72), dark = standard(0x2b2e34,.5,.3);
  if (model.thirdWheelId === 'nose') {
    const top = -.050*fit.height, bottom = g.thirdAxleY+g.thirdWheelRadius+.011;
    const coil = Array.from({ length: 97 }, (_,i) => new Vector3(
      -.013+.0105*Math.cos(i*TAU/16), top+(bottom-top)*i/96, .0105*Math.sin(i*TAU/16)));
    mount(steer,'nose-spring',new TubeGeometry(new CatmullRomCurve3(coil),144,.0018,6,false),metal);
    // Two links behind the leg keep the wheel from turning on its piston.
    const knee: Point = [-.037,(top+bottom)/2,0];
    mount(steer,'torque-link',mergeGeometries([rod([-.016,top-.004,0],knee,.0032),
      rod(knee,[-.016,bottom,0],.0032), rod([-.037,knee[1],-.005],[-.037,knee[1],.005],.0036)]),dark);
  }

  const legs: BufferGeometry[] = [];
  const x = g.mainStationX;
  for (const s of [-1,1]) {
    const hip: Point = [x+.004,-.044*fit.height,s*.040*fit.width];
    const inner = s*(g.halfTrack-g.wheelWidth/2-.007);
    const blade = rod(hip,[x,g.axleY+.006,inner],.0062,.0046,20);
    legs.push(blade.translate(-x,0,0).scale(2.5,1,1).translate(x,0,0),
      rod([x,g.axleY+.012,inner],[x,g.axleY-.007,inner],.0085,.0085,20),
      rod([x,g.axleY,inner],[x,g.axleY,s*(g.halfTrack+g.wheelWidth*.43)],.0044),
      // Wire brace from the rear mount to the axle.
      rod([x-.040,-.044*fit.height,s*.034*fit.width],[x-.005,g.axleY+.005,inner],.0025),
      rod([x-.046,-.0455*fit.height,s*.036*fit.width],[x+.018,-.0455*fit.height,s*.036*fit.width],.006));
  }
  parts.mainGear.geometry = mergeGeometries(legs);
  parts.mainGear.material = metal;

  const lens = standard(0xfff9dd,.24,.12);
  lens.emissive.setHex(0xfff5c5);
  lens.emissiveIntensity = 1.6;
  const lamps: BufferGeometry[] = [], flashes: BufferGeometry[] = [];
  const front = wing.leadingEdgeX;
  for (const s of [-1,1]) {
    const z = s*.36*wing.span/2;
    // Flat oval lenses that follow the leading edge.
    lamps.push(rod([front-.014,0,0],[front-.0003,0,0],.0062,.0052,24).scale(1,.62,2.4)
      .translate(0,wing.midPlaneY,z));
    const tip = panelPlanformAt(wing,wing.span/2-.006);
    flashes.push(new SphereGeometry(.0034,12,8)
      .translate(tip.leadingX-tip.chord*.72,wing.midPlaneY+.003,s*(wing.span/2-.005)));
  }
  mount(group,'landing-light',mergeGeometries(lamps),lens);
  const flash = standard(0xffffff,.3);
  flash.emissive.setHex(0xffffff);
  mount(group,'strobes',mergeGeometries(flashes),flash).castShadow = false;
  return {
    ...model,
    update(state, dt, controls) {
      model.update(state,dt,controls);
      // A double flash every 1.2 s, read from the flight's own clock.
      const phase = state.time % 1.2;
      flash.emissiveIntensity = phase < .05 || (phase > .15 && phase < .2) ? 5 : .15;
    },
  };
}
