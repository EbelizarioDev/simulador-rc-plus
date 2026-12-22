import {
  CatmullRomCurve3, Matrix4, SphereGeometry, TubeGeometry, Vector3,
  type BufferGeometry, type Group, type Mesh, type MeshStandardMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { local, section, skinAt, type PanelStyle } from './cub-wing';
import { fitFlapKit } from './flap-kit';
import { panelPlanformAt, type PanelDimensions } from './geometry';
import { TAIL_OUTLINE, type HullStation, type RangerDrawing } from './ranger-drawings';
import { loft, mount, rod, standard, TAU, turn, type Point } from './model-parts';
import { fitTailWheel } from './tail-wheel';

/** Points of a drawing on the airframe that carries it. */
export interface Placement {
  readonly x: (station: number) => number;
  readonly y: (height: number) => number;
  /** From the airframe back to the drawing: station, height and the metres off the centreline. */
  readonly unplace: (point: Vector3) => void;
}

export function placement(model: AirframeModel, drawing: RangerDrawing): Placement {
  const { metresPerUnit: k, leadingEdge, thrustLine } = drawing;
  const front = model.dimensions.wing.leadingEdgeX;
  return {
    x: (station) => front+(leadingEdge-station)*k,
    y: (height) => (thrustLine-height)*k,
    unplace: (p) => { p.set(leadingEdge+(front-p.x)/k,thrustLine-p.y/k,p.z); },
  };
}

const power = (n: number, exponent: number) => Math.sign(n)*Math.pow(Math.abs(n),exponent);

function body(stations: readonly HullStation[], at: Placement): BufferGeometry {
  return loft(stations.length,56,(i,a) => {
    const [station,crown,keel,half,round,narrow] = stations[i]!;
    const low = at.y(keel), high = at.y(crown);
    const t = (1+power(Math.cos(a),round))/2;
    return [at.x(station),low+t*(high-low),half*power(Math.sin(a),round)*(1-narrow*t*t)];
  });
}

/** A hinged panel turns about its own local z. Lay that axis along a drawn hinge. */
function layHinge(pivot: Group, from: Vector3, to: Vector3): void {
  const along = to.clone().sub(from).normalize();
  if (along.z < 0) along.negate();
  const up = new Vector3().crossVectors(along,new Vector3(1,0,0)).normalize();
  const forward = new Vector3().crossVectors(up,along);
  pivot.position.copy(from);
  pivot.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(forward,up,along));
}

/** Dihedral, and tips that droop: the upper skin curves down to the lower one over the last
 * few centimetres. */
function tips(panel: PanelDimensions, drawing: RangerDrawing) {
  const semi = panel.span/2, start = .935*semi;
  const past = (z: number) => Math.max(0,(z-start)/(semi-start));
  return {
    rise: (z: number) => Math.tan(panel.dihedralRad ?? 0)*z-drawing.wing.droop*past(z)**2,
    swell: (z: number) => 1-.45*past(z)**2.4,
  };
}

/** The wing with its moving panels cut out of it, each on its own line. Adds the flap kit's
 * fittings when the flaps are not the factory's. */
function wing(model: AirframeModel, drawing: RangerDrawing, factoryFlaps: boolean): AirframeModel {
  const { dimensions: d, parts, flaps } = model;
  const panel = d.wing, w = drawing.wing;
  if (!panel.planform) throw new Error('A drawn Ranger needs its wing outline');
  const semi = panel.span/2, outer = d.aileron.outerZ;
  const kit = flaps !== undefined && !factoryFlaps;
  // The kit takes the inboard end of the ailerons' line, up to where the core's ailerons begin.
  const split = flaps ? d.flaps!.outerZ : w.split;
  const inner = kit ? d.aileron.innerZ : flaps ? split : w.aileronInner;
  const root = kit ? d.fuselageWidth/2+.0028 : w.rootZ;
  const shape = tips(panel,drawing);
  const style: PanelStyle = { edge: .0008, half: w.half, camber: w.camber, scallop: false, ...shape };
  const rear = (z: number) => {
    const { leadingX, chord } = panelPlanformAt(panel,z);
    return leadingX-chord;
  };
  const middle = (x: number, z: number) => skinAt(panel,style,x,z).middle;
  const lines = {
    flap: () => d.flaps!.hingeX,
    aileron: (z: number) => rear(z)+w.aileronChord,
  };
  const strip = (s: number, from: number, to: number, pitch = .02) => {
    const steps = Math.max(1,Math.ceil((to-from)/pitch));
    const ribs = Array.from({ length: steps+1 },(_,i) => from+(to-from)*i/steps);
    for (const { u } of panel.planform!) if (u*semi > from+.001 && u*semi < to-.001) ribs.push(u*semi);
    ribs.sort((a,b) => a-b);
    return s < 0 ? ribs.reverse().map((z) => -z) : ribs;
  };
  const centre: PanelDimensions = w.notch ? {
    ...panel, leadingEdgeX: panel.leadingEdgeX-w.notch.front,
    planform: [0,1].map((u) => ({ u, leadingShiftToRootChord: 0,
      chordToRootChord: 1-(w.notch!.front+w.notch!.rear)/panel.rootChord })),
  } : panel;
  const fixed = [section(centre,[-w.rootZ,0,w.rootZ],style)];
  for (const s of [-1,1]) {
    const pair = (mesh: Mesh, from: number, to: number, hinge: (z: number) => number) => {
      fixed.push(section(panel,strip(s,from,to),style,{ hinge, moving: false }));
      const end = (z: number) => new Vector3(hinge(z),middle(hinge(z),z),s*z);
      layHinge(mesh.parent as Group,end(from),end(to));
      local(mesh,section(panel,strip(s,from+.0008,to-.0008),style,{ hinge, moving: true }));
    };
    const plain = (from: number, to: number) => {
      if (to > from+.0005) fixed.push(section(panel,strip(s,from,to),style));
    };
    plain(w.rootZ,flaps ? root : inner);
    if (flaps) {
      pair(s < 0 ? flaps.left : flaps.right,root,split,lines.flap);
      plain(split,inner);
    }
    pair(s < 0 ? parts.aileronLeft : parts.aileronRight,inner,outer,lines.aileron);
    fixed.push(section(panel,strip(s,outer,semi,.006),style));
  }
  parts.wing.geometry = mergeGeometries(fixed);
  for (const [light,s] of [[parts.navLightLeft,-1],[parts.navLightRight,1]] as const) {
    light.position.y = panel.midPlaneY+shape.rise(semi-.004)+.001;
    light.position.z = s*(semi-.001-d.navLights[0]!.radius);
  }
  if (!kit) return model;
  return fitFlapKit(model,root,{
    hinge: (z) => {
      const x = d.flaps!.hingeX, { middle: y, half } = skinAt(panel,style,x,z);
      return { x, y, half: half*.42, ...panelPlanformAt(panel,z) };
    },
    halfAt: (x,z) => skinAt(panel,style,x,z).half,
  });
}

/** Stabiliser and elevator, whose tips carry the balance horns ahead of the hinge. */
function tailplane(model: AirframeModel, drawing: RangerDrawing, at: Placement): PanelDimensions {
  const { parts } = model;
  const t = drawing.tail;
  const panel: PanelDimensions = {
    ...model.dimensions.tailplane, span: t.span, rootChord: t.rootChord, planform: TAIL_OUTLINE,
    leadingEdgeX: at.x(t.leading), midPlaneY: at.y(t.height), dihedralRad: 0,
  };
  const semi = t.span/2, horn = .872*semi, line = at.x(t.hinge);
  const style: PanelStyle = { edge: .0006, half: t.half, camber: 0, scallop: false,
    swell: (z) => 1-.3*Math.max(0,(z/semi-.9)/.1)**2 };
  const inner = TAIL_OUTLINE.map(({ u }) => u*semi).filter((z) => z < horn-.002);
  const tip = TAIL_OUTLINE.map(({ u }) => Math.min(.9995,u)*semi).filter((z) => z > horn+.002);
  const fixed: BufferGeometry[] = [], moving: BufferGeometry[] = [];
  const both = (ribs: number[]) => [...ribs.filter((z) => z > 0).reverse().map((z) => -z),...ribs];
  const step = line+.137*t.rootChord;
  const parted = (ribs: number[], hinge: number) => {
    fixed.push(section(panel,ribs,style,{ hinge, moving: false }));
    moving.push(section(panel,ribs,style,{ hinge, moving: true }));
  };
  parted(both([...inner,horn-.0006]),line);
  const outer = [horn,...tip];
  parted(outer,step);
  parted([...outer].reverse().map((z) => -z),step);
  parts.tailplane.geometry = mergeGeometries(fixed);
  layHinge(parts.elevator.parent as Group,new Vector3(line,panel.midPlaneY,0),new Vector3(line,panel.midPlaneY,1));
  local(parts.elevator,mergeGeometries(moving));
  return panel;
}

/** Swept fin with its long fillet, and the rudder that reaches down to close the stern. */
function fin(model: AirframeModel, drawing: RangerDrawing, at: Placement): void {
  const { parts } = model;
  const levels = drawing.fin, half = drawing.finHalfThickness;
  const pivot = parts.rudder.parent!;
  // The hinge runs from the lowest level to the balance horn.
  const [low,,foot] = levels[0]!;
  const top = levels.reduce((best,level) => level[2] > best[2] ? level : best);
  pivot.position.set(at.x(foot),at.y(low),0);
  pivot.rotation.set(0,0,Math.atan((top[2]-foot)/(low-top[0])));
  pivot.updateMatrix();
  const slab = (moving: boolean) => loft(levels.length,36,(i,a) => {
    const [height,nose,hinge,aft] = levels[i]!;
    const front = moving ? hinge+1.2 : nose, back = moving ? aft : hinge-1.2;
    const f = .5+.5*Math.cos(a);
    const cap = Math.min(1,Math.sqrt((levels.length-1-i)/3+.03));
    // Thickest at the hinge, thin at both outer edges.
    const share = moving ? 1-.74*(1-f)**1.3 : Math.min(1,.42+1.5*(1-f));
    return [at.x(back)+(at.x(front)-at.x(back))*f,at.y(height),power(Math.sin(a),.4)*half*share*cap];
  });
  parts.fin.geometry = slab(false);
  parts.rudder.geometry = mergeGeometries([slab(true),body(drawing.stern,at)])
    .applyMatrix4(pivot.matrix.clone().invert());
  // The lamp sits on the fin's aft corner, where the published length ends.
  const corner = levels.reduce((best,level) => level[3] > best[3] ? level : best);
  parts.navLightTail.position.set(model.dimensions.tailX+model.dimensions.navLights[0]!.radius,at.y(corner[0]),0);
}

function wheelParts(r: number, half: number, holes: number) {
  const tyre = turn([
    [.44,-.62],[.50,-.78],[.60,-.92],[.72,-1],[.84,-.94],[.93,-.74],[.985,-.42],[1,-.12],
    [1,.12],[.985,.42],[.93,.74],[.84,.94],[.72,1],[.60,.92],[.50,.78],[.44,.62],[.44,-.62],
  ],r,half);
  const hub = turn([
    [0,-.80],[.12,-.80],[.15,-.56],[.32,-.50],[.36,-.70],[.41,-.75],[.45,-.6],
    [.45,.6],[.41,.75],[.36,.70],[.32,.50],[.15,.56],[.12,.80],[0,.80],
  ],r,half);
  const dark: BufferGeometry[] = [], cap: BufferGeometry[] = [];
  for (const s of [-1,1]) {
    cap.push(rod([0,0,s*half*.7],[0,0,s*half*1.02],.06*r,.06*r,10));
    for (let i = 0; i < holes; i++) {
      const a = (i+.5)*TAU/holes;
      dark.push(rod([.24*r*Math.cos(a),.24*r*Math.sin(a),s*half*.49],[.24*r*Math.cos(a),.24*r*Math.sin(a),s*half*.545],.036*r,.036*r,8));
    }
  }
  return { tyre, hub, cap: mergeGeometries(cap), dark: dark.length ? mergeGeometries(dark) : undefined };
}

/** Flat metal or white legs from under the cabin, a raked nose leg, the wheels and the wing struts. */
function undercarriage(model: AirframeModel, drawing: RangerDrawing, at: Placement, large: boolean): void {
  const { dimensions: { gear: g, wing: panel }, parts, steer, thirdWheelId } = model;
  const white = standard(0xf3f4f3,.42,.05), alloy = standard(0xb7bdc2,.3,.7), dark = standard(0x23262b,.5,.3);
  const rubber = standard(0x17181a,.92);
  const legs = large ? alloy : white;
  const main = wheelParts(g.wheelRadius,g.wheelWidth/2,large ? 6 : 0);
  const third = wheelParts(g.thirdWheelRadius,g.thirdWheelWidth/2,large ? 6 : 0);
  for (const [wheel,rim,set] of [[model.wheels.mainLeft,model.wheelHubs.mainLeft,main],
    [model.wheels.mainRight,model.wheelHubs.mainRight,main],[model.thirdWheel,model.thirdWheelHub,third]] as const) {
    wheel.geometry = set.tyre;
    wheel.material = rubber;
    rim.geometry = set.hub;
    rim.material = white;
    mount(rim,'axle-cap',set.cap,alloy);
    if (set.dark) mount(rim,'hub-holes',set.dark,dark);
  }

  const k = drawing.metresPerUnit/.000339;
  // The main legs hang from the drawn slot; a tail wheel moves them forward with their wheels.
  const [slot,mount0,hipZ] = drawing.gear.hip;
  const x = g.mainStationX;
  const hipX = thirdWheelId === 'nose' ? at.x(slot) : x-.012*k;
  const hipY = at.y(mount0);
  const mains: BufferGeometry[] = [];
  for (const s of [-1,1]) {
    const inner = s*(g.halfTrack-g.wheelWidth/2-.0035*k);
    const knee: Point = [x,g.axleY+.17*g.wheelRadius,inner];
    const hip: Point = [hipX,hipY+.004,s*hipZ];
    // A flat blade, broad fore and aft, over the bent wire that carries the axle.
    const thin = large ? .0027 : .0019, broad = large ? 3.9 : 2.8;
    const blade = rod([(hip[0]-x)/broad,hip[1],hip[2]],[0,knee[1],knee[2]],thin,thin*.8,20)
      .scale(broad,1,1).translate(x,0,0);
    mains.push(blade,rod(knee,[x,g.axleY,inner],.0013*k),
      rod([x,g.axleY,inner],[x,g.axleY,s*(g.halfTrack+g.wheelWidth*.52)],.0013*k),
      rod([hipX-.002*k,hipY-.0012*k,s*hipZ],[x-.001*k,g.axleY+.17*g.wheelRadius-.0012*k,inner],.0010*k));
  }
  parts.mainGear.geometry = mergeGeometries(mains);
  parts.mainGear.material = legs;

  if (thirdWheelId === 'tail') fitTailWheel(model);
  else noseLeg(legs);

  const struts: BufferGeometry[] = [], feet: BufferGeometry[] = [];
  const { strut } = drawing;
  const tipX = panel.leadingEdgeX-strut.tip[0]*panel.rootChord;
  const under = panel.midPlaneY+Math.tan(panel.dihedralRad ?? 0)*strut.tip[1]-.62*drawing.wing.half;
  for (const s of [-1,1]) {
    const foot: Point = [at.x(strut.foot[0]),at.y(strut.foot[1]),s*strut.foot[2]];
    const tip: Point = [tipX,under-.0008*k,s*strut.tip[1]];
    struts.push(rod(foot,tip,strut.radius,strut.radius,14));
    feet.push(rod([foot[0],foot[1]-.001*k,s*(strut.foot[2]-.004*k)],[foot[0],foot[1]+.001*k,s*(strut.foot[2]+.0022*k)],.0042*k,.0034*k,16),
      rod([tip[0]+.005*k,under+.001*k,tip[2]],[tip[0]-.005*k,under+.001*k,tip[2]],.0026*k,.0026*k,10));
  }
  parts.wingStruts.geometry = mergeGeometries([...struts,...feet]);
  parts.wingStruts.material = standard(large ? 0xc9cccd : 0xe6e6e2,.4,.2);

  function noseLeg(leg: MeshStandardMaterial): void {
    // Everything here belongs to the steering group, whose origin is the wheel's station.
    const { noseTop } = drawing.gear;
    const top: Point = [at.x(noseTop[0])-g.thirdStationX,at.y(noseTop[1])+.004,0];
    const v = g.thirdWheelWidth/2+.0022*k, axle = g.thirdAxleY, r = g.thirdWheelRadius;
    const crown: Point = [top[0]*.32,axle+r*1.16,0];
    const between = (t: number): Point => [top[0]+(crown[0]-top[0])*t,top[1]+(crown[1]-top[1])*t,0];
    const fork = steer.getObjectByName('noseLeg') as Mesh;
    const pieces = [rod(top,between(.55),.0034*k,.0034*k,16),rod(between(.5),crown,.0025*k,.0025*k,14),
      rod([crown[0],crown[1],-v],[crown[0],crown[1],v],.0030*k,.0030*k,12)];
    for (const s of [-1,1]) {
      pieces.push(rod([crown[0],crown[1],s*v],[0,axle,s*v],.0027*k,.0021*k,12),
        rod([0,axle,s*(v-.0008*k)],[0,axle,s*(v+.0016*k)],.0034*k,.0034*k,14));
    }
    fork.geometry = mergeGeometries(pieces);
    fork.material = leg;
    // The scissor link that keeps the wheel from turning on its piston.
    const a = between(.36), b = between(.94), bend: Point = [(a[0]+b[0])/2-.0085*k,(a[1]+b[1])/2,0];
    mount(steer,'torque-link',mergeGeometries([rod(a,bend,.0013*k),rod(bend,b,.0013*k),
      rod([bend[0],bend[1],-.0024*k],[bend[0],bend[1],.0024*k],.0017*k),
      rod([a[0],a[1]-.0012*k,0],[a[0],a[1]+.0012*k,0],.0043*k,.0043*k,16),
      rod([b[0],b[1]-.0012*k,0],[b[0],b[1]+.0012*k,0],.0038*k,.0038*k,16)]),leg);
    if (!large) return;
    const from = between(.42), to = between(.9);
    const coil = Array.from({ length: 81 },(_,i) => new Vector3(
      from[0]+(to[0]-from[0])*i/80+.0070*Math.cos(i*TAU/16),from[1]+(to[1]-from[1])*i/80,.0070*Math.sin(i*TAU/16)));
    mount(steer,'nose-spring',new TubeGeometry(new CatmullRomCurve3(coil),140,.0014,6,false),alloy);
  }
}

/** The lamp in the cowl and, on the larger one, its antenna, exhaust stub, hinges and strobes. */
function fittings(model: AirframeModel, drawing: RangerDrawing, at: Placement, large: boolean): AirframeModel {
  const { group, dimensions: { wing: panel } } = model;
  const k = drawing.metresPerUnit/.000339;
  const lens = standard(0xfff6d8,.2,.1);
  lens.emissive.setHex(0xffe9a8);
  lens.emissiveIntensity = 1.5;
  const [lx,ly] = drawing.lamp;
  const lamp: Point = [at.x(lx),at.y(ly),0];
  const ahead = (d: number, r: number, r1 = r) => rod(lamp,[lamp[0]+d*.86,lamp[1]-d*.5,0],r,r1,24);
  mount(group,'landing-light-bezel',ahead(.0016*k,.0056*k),standard(0x9da2a5,.35,.5));
  mount(group,'landing-light',mergeGeometries([ahead(.0026*k,.0042*k,.0034*k)]),lens).castShadow = false;
  if (!large) {
    model.parts.navLightLeft.visible = model.parts.navLightRight.visible = false;
    return model;
  }

  const plastic = standard(0xe9eaea,.5), dark = standard(0x24272c,.5,.2);
  mount(group,'exhaust-stub',rod([at.x(256),at.y(378),0],[at.x(262),at.y(412),0],.0062,.0060,18),plastic);
  const mast = panel.midPlaneY+.014, foot = panel.leadingEdgeX-.175;
  mount(group,'antenna',mergeGeometries([rod([foot+.012,mast,0],[foot-.004,mast+.010,0],.0052,.0026,14).scale(1,1,.8),
    rod([foot,mast+.004,0],[foot-.034,mast+.082,0],.0017,.0012,8)]),plastic);
  // Servo arms and horns of the four trailing-edge panels.
  const links: BufferGeometry[] = [];
  const floor = (z: number) => panel.midPlaneY+Math.tan(panel.dihedralRad ?? 0)*z-.6*drawing.wing.half;
  for (const s of [-1,1]) for (const z of [.27,.47]) {
    const hinge = panelPlanformAt(panel,z), xh = hinge.leadingX-hinge.chord+.055, y = floor(z)+.004;
    links.push(rod([xh+.062,y,s*z],[xh+.055,y-.018,s*z],.0030,.0022,8),
      rod([xh+.055,y-.017,s*z],[xh+.006,y-.013,s*z],.0010,.0010,6));
  }
  mount(group,'wing-pushrods',mergeGeometries(links),dark);

  const flashes = [-1,1].map((s) => {
    const tip = panelPlanformAt(panel,panel.span/2-.012);
    return new SphereGeometry(.0034,12,8).translate(tip.leadingX-tip.chord*.8,
      panel.midPlaneY+Math.tan(panel.dihedralRad ?? 0)*panel.span/2-drawing.wing.droop*.4,s*(panel.span/2-.012));
  });
  const flash = standard(0xffffff,.3);
  flash.emissive.setHex(0xffffff);
  mount(group,'strobes',mergeGeometries(flashes),flash).castShadow = false;
  return {
    ...model,
    update(state,dt,controls) {
      model.update(state,dt,controls);
      // A double flash every 1.2 s, read from the flight's own clock.
      const phase = state.time % 1.2;
      flash.emissiveIntensity = phase < .05 || (phase > .15 && phase < .2) ? 5 : .15;
    },
  };
}

export interface DrawnRanger {
  readonly model: AirframeModel;
  readonly tail: PanelDimensions;
  readonly at: Placement;
  /** Height of the wing's plane over its root along the span. */
  readonly rise: (absZ: number) => number;
}

/** Replace the rig's meshes with the shapes of one of the manuals. */
export function shapeRanger(model: AirframeModel, drawing: RangerDrawing, large: boolean): DrawnRanger {
  const at = placement(model,drawing);
  model.parts.fuselage.geometry = body(drawing.hull,at);
  const winged = wing(model,drawing,large);
  const tail = tailplane(model,drawing,at);
  fin(model,drawing,at);
  undercarriage(model,drawing,at,large);
  return { model: fittings(winged,drawing,at,large), tail, at, rise: tips(model.dimensions.wing,drawing).rise };
}

/** The shared rotor is built for the 1220. Give it this size's pointed spinner. */
export function fitSpinner(model: AirframeModel, drawing: RangerDrawing): void {
  const { propeller, dimensions: { noseX, propeller: p } } = model;
  const { radius } = drawing.spinner;
  const length = noseX-p.stationX, base = drawing.spinner.length*drawing.metresPerUnit;
  const part = (name: string) => (propeller.getObjectByName(name) as Mesh);
  const rings = [0,.02,.06,.13,.24,.38,.54,.7,.84,.94,1,1];
  part('spinner').geometry = loft(rings.length,40,(i,a) => {
    const t = rings[i]!;
    const r = i === rings.length-1 ? .0002 : radius*Math.min(1,.12*Math.min(1,t/.02)+.88*Math.sin(t*Math.PI/2)**.82);
    return [length-t*base,r*Math.cos(a),r*Math.sin(a)];
  });
  part('backplate').geometry = rod([length-base-.0006,0,0],[length-base+.0012,0,0],radius*.97,radius*.97,40);
  part('spinner-bolts').geometry = mergeGeometries([-1,1].map((s) =>
    rod([length-.62*base,0,s*radius*.78],[length-.62*base,0,s*radius*.84],radius*.09,radius*.09,8)));
}
