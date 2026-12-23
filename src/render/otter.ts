import {
  BufferGeometry, CatmullRomCurve3, Group, Matrix4, SphereGeometry, TubeGeometry, Vector3, type Mesh, type MeshStandardMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LostPart } from '../core/damage';
import type { AirframeModel, LiveryChoice } from './airframe';
import { controlLinkage } from './cub-linkage';
import { local, section, skinAt, type PanelStyle } from './cub-wing';
import { isOff } from './detach';
import type { PanelDimensions } from './geometry';
import { loft, mount, rod, rotor, standard, TAU, turn, type Point } from './model-parts';
import {
  along, atH, atS, BEAM, CROWN, FIN_FRONT, FIN_REAR, FIN_TOP, HINGE, KEEL, NACELLE, PARTS, rudderHinge, SCREEN,
} from './otter-shape';
import { paintOtter, type PaintChoice } from './otter-skin';

const LIVERIES: readonly LiveryChoice[] = [
  { name: 'Rojo y blanco', swatch: ['#d3271c','#f4f3f2'], cowl: 0xc8261b },
  { name: 'Azul del Caribe', swatch: ['#1b2566','#f2b21c'], cowl: 0x1b2566 },
];

const WINGS = ['leftWing','rightWing'] as const satisfies readonly LostPart[];
const mm = (s: number, h: number, w: number): Point => [atS(s),atH(h),w/1000];
const plain = (geometry: BufferGeometry) => { geometry.deleteAttribute('uv'); return geometry; };
const join = (parts: BufferGeometry[]) => mergeGeometries(parts.map(plain))!;
const mirrored = (from: number, to: number, count: number, s: number) => {
  const all = Array.from({ length: count },(_,i) => s*(from+(to-from)*i/(count-1))/1000);
  return s < 0 ? all.reverse() : all;
};
/** Points of a rounded shape: 2 is an ellipse, more fills the corners. */
const squircle = (angle: number, power: number) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [Math.sign(c)*Math.abs(c)**(2/power),Math.sign(s)*Math.abs(s)**(2/power)] as const;
};

/** The foam body in one piece: pointed nose, a screen that wraps round to the doors, flat flanks and a straight tail cone. */
function body(): BufferGeometry {
  const stations = [0,.4,1.5,3,6,10,16,24,36,52,70,88,105,122,134,141,145,148,153,159,165,170,174,178,183,188,193,199,206,216,232,255,290,330,380,430,480,505,
    530,553,587,623,658,693,729,764,800,835,880,925];
  const last = stations.length;
  return loft(last+1,72,(i,a) => {
    if (i === last) return mm(934,43,0);
    const s = stations[i]!, half = along(BEAM,s), low = along(KEEL,s), nose = Math.min(1,s/150), tail = Math.max(0,Math.min(1,(s-560)/300));
    const turned = Math.PI/2-a, up = Math.sin(turned) >= 0;
    const power = up ? 2.15+2.6*nose-1.2*tail : 2.15+.55*nose-.1*tail;
    const [out,rise] = squircle(turned,power);
    // The widest level climbs from the nose tip to the sill of the windows.
    const wide = along([[0,-1],[70,6],[180,22],[560,24],[925,42]],s);
    const swept = s > 120 && s < 230 ? 6.2e-3*(half*out)**2 : 0;
    const top = up ? along(CROWN,s-swept) : low;
    const h = wide+(up ? top-wide : wide-low)*rise;
    // The stern is cut along the rudder's raked hinge.
    return mm(s+(rudderHinge(h)-924)*Math.max(0,(s-850)/75),h,half*out);
  });
}

const WING_STYLE: PanelStyle = { edge: .0007, half: .0166, camber: .0062, scallop: false, rise: (z) => .0436*z };
const TAIL_STYLE: PanelStyle = { edge: .0008, half: .0088, camber: 0, scallop: false };

/** A hinged panel turns about its own local z. Lay that axis along a measured hinge. */
function layHinge(pivot: Group, from: Vector3, to: Vector3): void {
  const line = to.clone().sub(from).normalize();
  if (line.z < 0) line.negate();
  const up = new Vector3().crossVectors(line,new Vector3(1,0,0)).normalize();
  pivot.position.copy(from);
  pivot.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(up,line),up,line));
}

/** The straight wing, with its flaps and ailerons cut out along the whole trailing edge. */
function wing(model: AirframeModel): void {
  const { parts, flaps, dimensions: { wing: panel } } = model, hinge = atS(HINGE.wing), root = PARTS.root;
  const fixed = [section(panel,[-root/1000,0,root/1000],WING_STYLE)];
  for (const s of [-1,1]) {
    const pair = (mesh: Mesh, from: number, to: number) => {
      fixed.push(section(panel,mirrored(from,to,2,s),WING_STYLE,{ hinge, moving: false }));
      const end = (z: number) => new Vector3(hinge,skinAt(panel,WING_STYLE,hinge,z/1000).middle,s*z/1000);
      layHinge(mesh.parent as Group,end(from),end(to));
      local(mesh,section(panel,mirrored(from+.5,to-.5,2,s),WING_STYLE,{ hinge, moving: true }));
    };
    pair(s < 0 ? flaps!.left : flaps!.right,root,PARTS.split);
    pair(s < 0 ? parts.aileronLeft : parts.aileronRight,PARTS.split,PARTS.aileronEnd);
    const tip = [693,697,700,703.5,707.5,710,712,714,716,718,719.8,721.5,723,724.2,724.9].map((z) => s*z/1000);
    fixed.push(section(panel,s < 0 ? tip.reverse() : tip,WING_STYLE));
  }
  parts.wing.geometry = mergeGeometries(fixed);
}

/** A straight stabiliser across the fin, whose elevator runs forward at the tips as a balance, and its four finlets. */
function stabiliser(model: AirframeModel, finlets: MeshStandardMaterial): void {
  const { parts, dimensions: { tailplane: panel } } = model, hinge = atS(HINGE.tail), horn = atS(HINGE.horn), { horn: z1, elevator: z0 } = PARTS;
  const tips = [z1,240,247,251.7,253.4,255,257,257.8,258,258.8], fixed = [section(panel,[-z1/1000,0,z1/1000],TAIL_STYLE,{ hinge, moving: false })];
  const moving = [plain(rod(mm(HINGE.tail+2,101,-z0-2),mm(HINGE.tail+2,101,z0+2),.0016,.0016,8))];
  for (const s of [-1,1]) {
    const ends = tips.map((z) => s*z/1000);
    if (s < 0) ends.reverse();
    fixed.push(section(panel,ends,TAIL_STYLE,{ hinge: horn, moving: false }));
    moving.push(section(panel,mirrored(z0,z1-.4,2,s),TAIL_STYLE,{ hinge, moving: true }),section(panel,ends,TAIL_STYLE,{ hinge: horn, moving: true }));
  }
  parts.tailplane.geometry = mergeGeometries(fixed);
  const y = panel.midPlaneY;
  layHinge(parts.elevator.parent as Group,new Vector3(hinge,y,0),new Vector3(hinge,y,1));
  local(parts.elevator,mergeGeometries(moving));
  // Straight uprights above and below, raked aft, on the fixed half.
  const lines = [[-34,12,.6],[-33,12,1.5],[0,0,1.8],[33,12,1.5],[34,12,.6]] as const;
  const upright = (s: number) => loft(lines.length+2,20,(i,a) => {
    const [rise,rake,half] = lines[Math.min(lines.length-1,Math.max(0,i-1))]!, shut = i === 0 || i > lines.length ? 0 : 1;
    const t = .5-.5*Math.cos(a);
    return mm(886+rake+t*46,101+rise,s*182+Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.5*half*shut);
  });
  mount(model.group,'finlets',join([upright(-1),upright(1)]),finlets);
}

/** A tall swept fin whose rudder reaches the keel on a raked hinge. */
function finAndRudder(model: AirframeModel): void {
  const { parts } = model;
  const thick = (h: number) => 7.2-3*Math.max(0,h-60)/219;
  const levels = [60,66,72,76,81,86,92,100,107,130,160,200,240,268,274,277.5,FIN_TOP];
  const blade = (hs: readonly number[], front: (h: number) => number, rear: (h: number) => number, moving: boolean) => loft(hs.length+2,28,(i,a) => {
    const h = hs[Math.min(hs.length-1,Math.max(0,i-1))]!, t = .5-.5*Math.cos(a), from = front(h), to = rear(h);
    const crown = i === 0 || i > hs.length ? 0 : h > 272 ? Math.sqrt(Math.max(.05,(FIN_TOP+.5-h)/7.5)) : 1;
    // Round in front and blunt at the hinge; the rudder thins to its edge.
    const shape = moving ? 1-.86*t : Math.min(1,Math.sqrt(t*(to-from)/26));
    const cap = moving ? 1 : t > .999 ? 0 : 1;
    return mm(from+(to-from)*t,h,Math.sign(Math.sin(a))*(Math.abs(Math.sin(a)) > .01 ? cap : 0)*thick(h)*shape*crown);
  });
  parts.fin.geometry = blade(levels,(h) => along(FIN_FRONT,h),(h) => rudderHinge(h)-.7,false);
  const pivot = parts.rudder.parent as Group;
  pivot.position.set(...mm(rudderHinge(140),140,0));
  pivot.quaternion.setFromAxisAngle(new Vector3(0,0,1),Math.atan(.328));
  // Its foot rises to the trailing edge along the line of the keel.
  const foot = (h: number) => h < 31 ? along([[14.5,930],[31,1002]],h) : along(FIN_REAR,h);
  local(parts.rudder,blade([14.5,18,23,28,31,50,...levels.slice(2)],(h) => rudderHinge(h)+.7,foot,true));
  parts.navLightTail.position.set(...mm(961,FIN_TOP+12,0));
}

const { out: OUT, axis: AXIS } = NACELLE;
/** One nacelle: a round neck behind the spinner that deepens to the chin intake and fairs into the wing on both sides of its spar. */
function nacelle(side: number): BufferGeometry {
  const stations = [248,249.5,252,254,257,262,268,276,290,310,328,345,362,380,400,415,424,431];
  return loft(stations.length+2,44,(i,a) => {
    if (i === 0) return mm(248.2,AXIS,side*OUT);
    if (i > stations.length) return mm(431.5,80,side*OUT);
    const s = stations[i-1]!, top = along(NACELLE.top,s), low = along(NACELLE.low,s), half = along(NACELLE.half,s), neck = Math.max(0,1-(s-248)/20);
    const [w,y] = squircle(Math.PI/2-a,2.9-.8*neck), mid = (top+low)/2;
    return mm(s,mid+(top-low)/2*y,side*OUT+half*w);
  });
}

/** Spinner, blades and their stripes. The right side is the left one's mirror image, and turns the other way. */
function propellers(model: AirframeModel): Group {
  const { propeller, dimensions: { propeller: { radius } } } = model, part = (name: string) => propeller.getObjectByName(name) as Mesh;
  const rings = [0,.01,.04,.1,.2,.34,.5,.68,.86,1,1], tip = .0212, base = -.0095;
  part('spinner').geometry = loft(rings.length,36,(i,a) => {
    const t = rings[i]!, r = i === rings.length-1 ? .0002 : .0140*(1-(1-t)**1.7)**.62;
    return [tip+(base-tip)*t,r*Math.cos(a),r*Math.sin(a)];
  });
  (part('spinner').material as MeshStandardMaterial).color.setHex(0xc9cedb);
  part('backplate').geometry = rod([base-.0002,0,0],[base-.0014,0,0],.0137,.0137,32);
  part('spinner-bolts').geometry = rod([tip-.002,0,0],[tip+.0006,0,0],.0021,.0018,10);
  const blades = part('propellerBlades').material as MeshStandardMaterial;
  blades.color.setHex(0xffffff);
  blades.roughness = .5;
  blades.customProgramCacheKey = () => 'twin-otter-blades';
  blades.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying float reach;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>\n reach = length(position.yz)/${radius.toFixed(5)};`);
    shader.fragmentShader = 'varying float reach;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      float cut = max(fwidth(reach)*.6,.0005), ink = 0.;
      ink = max(ink,smoothstep(-cut,cut,.052-abs(reach-.212)));
      ink = max(ink,smoothstep(-cut,cut,.052-abs(reach-.410)));
      ink = max(ink,smoothstep(-cut,cut,.056-abs(reach-.622)));
      ink = max(ink,smoothstep(-cut,cut,.052-abs(reach-.838)));
      diffuseColor.rgb = mix(vec3(.84,.85,.87),vec3(.012,.013,.016),ink);`);
  };
  // At rest one blade hangs down.
  part('propellerBlades').geometry.rotateX(Math.PI);
  const right = propeller.clone();
  right.name = 'rightPropeller';
  for (const child of right.children as Mesh[]) {
    child.geometry = child.geometry.clone().scale(1,1,-1);
    const { index } = child.geometry;
    if (!index) continue;
    for (let i = 0; i < index.count; i += 3) { const a = index.getX(i); index.setX(i,index.getX(i+1)); index.setX(i+1,a); }
  }
  return right;
}

/** A flattened tube with its broad side along the airflow, through measured sections. */
function faired(rows: readonly (readonly [at: Point, chord: number, thick: number])[]): BufferGeometry {
  return loft(rows.length+2,20,(i,a) => {
    const k = Math.min(rows.length-1,Math.max(0,i-1)), [at,chord,thick] = rows[k]!, shut = i === 0 || i > rows.length ? .001 : 1;
    const from = new Vector3(...rows[Math.max(0,k-1)]![0]), to = new Vector3(...rows[Math.min(rows.length-1,k+1)]![0]);
    const axis = to.sub(from).normalize(), fore = new Vector3(1,0,0).addScaledVector(axis,-axis.x).normalize(), over = axis.cross(fore);
    return new Vector3(...at).addScaledVector(fore,Math.cos(a)*chord/2000*shut).addScaledVector(over,Math.sin(a)*thick/2000*shut).toArray() as Point;
  });
}
const wire = (points: readonly Point[], radius: number, steps = 24) =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))),steps,radius,6,false);

function wheels(model: AirframeModel): void {
  const { gear: g } = model.dimensions, rubber = standard(0x1f2023,.85), alloy = standard(0xc3c7cf,.45,.2), steel = standard(0xa9adb2,.35,.6);
  const tyre = (r: number, half: number) => turn([[.44,-.62],[.52,-.86],[.66,-1],[.82,-.93],[.93,-.70],[.985,-.36],[.985,-.30],[1,-.24],[1,.24],[.985,.30],[.985,.36],
    [.93,.70],[.82,.93],[.66,1],[.52,.86],[.44,.62],[.44,-.62]],r,half);
  const hub = (r: number, half: number) => rod([0,0,-half*.66],[0,0,half*.66],.45*r,.45*r,28);
  const half = g.wheelWidth/2, thin = g.thirdWheelWidth/2;
  const main = tyre(g.wheelRadius,half), disc = hub(g.wheelRadius,half);
  for (const [id,s] of [['mainLeft',-1],['mainRight',1]] as const) {
    model.wheels[id].geometry = main;
    model.wheels[id].material = rubber;
    model.wheelHubs[id].geometry = disc;
    model.wheelHubs[id].material = alloy;
    mount(model.wheelHubs[id],'axle-nut',join([rod([0,0,s*half*.5],[0,0,s*half*1.06],.0032,.0028,10),rod([0,0,-s*half*.5],[0,0,-s*half*1.2],.0036,.0036,10)]),steel);
  }
  model.thirdWheel.geometry = tyre(g.thirdWheelRadius,thin);
  model.thirdWheel.material = rubber;
  model.thirdWheelHub.geometry = hub(g.thirdWheelRadius,thin);
  model.thirdWheelHub.material = alloy;
  // One bent wire with a coil in it, beside the wheel.
  const y = g.thirdAxleY, z = -thin-.0035, coil = y+.047, turns = Array.from({ length: 17 },(_,i): Point =>
    [-.0055-.0052*Math.cos(i*TAU/8+Math.PI),coil+.0052*Math.sin(i*TAU/8+Math.PI),-.001-.0002*i]);
  const leg = model.steer.getObjectByName('noseLeg') as Mesh;
  leg.geometry = join([rod([0,atH(-26),0],[0,coil,0],.0014,.0014,8),wire(turns,.0013,48),
    wire([[0,coil,-.004],[-.001,coil-.012,-.004],[-.001,y+.024,z],[0,y+.010,z],[0,y,z]],.0014,28),rod([0,y,z-.001],[0,y,thin+.002],.0016,.0016,8)]);
  leg.material = steel;
}

/** Gear stubs, struts, wing fences, aerials, wipers and the lamps. */
function fittings(model: AirframeModel): void {
  const { parts, group, dimensions: { gear: g, wing: panel } } = model;
  const white = standard(0xeeeceb,.5,.03), pale = standard(0xc3c9d6,.42,.05), black = standard(0x15171a,.5), steel = standard(0x9ba0a6,.35,.6);
  const legs: BufferGeometry[] = [], struts: BufferGeometry[] = [], greys: BufferGeometry[] = [], darks: BufferGeometry[] = [];
  const slate = standard(0x4d5768,.5,.1);
  const axle = 1000*atS(0)-1000*g.mainStationX, drop = 1000*g.axleY-1000*atH(0), track = 1000*g.halfTrack;
  const skin = (s: number, z: number, over: boolean) => { const { middle, half } = skinAt(panel,WING_STYLE,atS(s),z/1000); return (middle+(over ? half : -half)-atH(0))*1000; };
  for (const s of [-1,1]) {
    legs.push(faired([[mm(434,-19,s*34),126,30],[mm(434,-27,s*47),114,26],[mm(432,-33,s*57),82,21],[mm(429,-39,s*66),50,17],[mm(427,-46,s*77),33,13],[mm(425,-57,s*90),24,11],
      [mm(axle,-68,s*102),16,9],[mm(axle,drop+4,s*(track-16)),12,8]]),
    rod(mm(axle,drop,s*(track-19)),mm(axle,drop,s*(track+9)),.0026,.0026,10));
    struts.push(faired([[mm(408,-14,s*54),16,6],[mm(410,28,s*113),16,6],[mm(411,70,s*172),16,6]]),
      faired([[mm(408,-23,s*51),34,8],[mm(408,-14,s*57),30,9],[mm(408,-7,s*61),20,8]]));
    // The fence wraps round the leading edge and runs back over the wing to the hinge.
    const upper = [462,440,410,380,355,340,332].map((x): [number, number] => [x,skin(x,498,true)+2.6*Math.min(1,(466-x)/40)]);
    const lower = [330,336,350,368].map((x): [number, number] => [x,skin(x,498,false)-3.4*Math.min(1,(371-x)/14)]);
    const strip = [...upper,[324.6,skin(329,498,true)+.5] as [number, number],[322.6,(skin(329,498,true)+skin(329,498,false))/2] as [number, number],...lower];
    greys.push(faired(strip.map(([x,h]) => [mm(x,h,s*498),4,4])));
    const path = new CatmullRomCurve3(strip.map(([x,h]) => new Vector3(...mm(x,h,s*498))));
    greys.push(new TubeGeometry(path,40,.0026,8,false));
    const pod = (long: number, tall: number, wide: number, at: number, out: number) =>
      plain(new SphereGeometry(1,20,12).scale(long/1000,tall/1000,wide/1000).rotateZ(.06).translate(...mm(at,82,s*OUT+out)));
    for (const [name,material,shapes] of [['exhausts',slate,[-1,1].map((o) => pod(15.5,7.6,8.6,283,o*21.5))],
      ['exhaustMouths',black,[-1,1].map((o) => pod(10.5,4.9,3.4,281.5,o*28.6))]] as const) {
      mount(group,name,mergeGeometries(shapes),material).userData.goesWith = [WINGS[s < 0 ? 0 : 1]];
    }
    darks.push(rod(mm(147,61.5,s*15),mm(163,75,s*6),.0010,.0008,6),rod(mm(155,68.5,s*9.5),mm(170,80.5,s*3),.0013,.0010,6));
  }
  // Two aerials over the cabin, one behind it and the one under the tail.
  const blade = (at: number, h: number, tall: number) => faired([[mm(at-7,h-3,0),13,3.2],[mm(at+1,h+.55*tall,0),12,2.6],[mm(at+7,h+tall,0),10.5,1.3]]);
  greys.push(blade(235,91,22),blade(483,89,21),blade(652,82,20));
  parts.mainGear.geometry = join(legs);
  parts.mainGear.material = white;
  parts.wingStruts.geometry = join(struts);
  parts.wingStruts.material = pale;
  mount(group,'fences',join(greys),pale);
  mount(group,'keelAerial',join([faired([[mm(636,-22,0),13,3.2],[mm(652,-47,0),11,1.5]]),wire([mm(897,9,0),mm(906,4,0),mm(922,-6,0),mm(934,-7,0),mm(940,-5,0)],.0013),
    wire([mm(993,247,-3),mm(990,247,-20),mm(977,247,-25),mm(966,247,-16),mm(962,247,-4)],.0011),wire([mm(993,247,3),mm(990,247,20),mm(977,247,25),mm(966,247,16),mm(962,247,4)],.0011)]),pale);
  mount(group,'wipers',join(darks),black);
  mount(group,'finBeacon',join([faired([[mm(956,FIN_TOP-4,0),30,6.5],[mm(955,FIN_TOP+2,0),17,5.5],[mm(958,FIN_TOP+9,0),9,4],[mm(960,FIN_TOP+13,0),4,2.5]])]),steel);

  const lens = standard(0xfff9dd,.24,.12);
  lens.emissive.setHex(0xfff5c5);
  lens.emissiveIntensity = 1.4;
  for (const s of [-1,1]) {
    const y = skin(332,242,true)/2+skin(332,242,false)/2;
    mount(group,'landing-light',plain(new SphereGeometry(1,18,12).scale(.0046,.0044,.0066).translate(...mm(331.5,y,s*242))),lens);
    const { middle } = skinAt(panel,WING_STYLE,atS(371),.7244);
    (s < 0 ? parts.navLightLeft : parts.navLightRight).position.set(atS(371),middle,s*.7252);
  }
}

/** The kit's Twin Otter, drawn from its own silhouette and photographs: src/render/otter-shape.ts has the measures. */
export function finishOtter(model: AirframeModel): AirframeModel {
  const { group, parts: p, propeller, surfaces, flaps, dimensions: d } = model;
  if (!d.engines || !flaps) throw new Error('The Twin Otter needs its two engines and its flaps');
  for (const mesh of [p.cabin,p.canopy,p.canopyFrame,p.panelLines,p.fuselageStripe,p.externalHardware,p.wingTipCheckers]) mesh.visible = false;
  p.fuselage.geometry = body();
  wing(model);
  const finlets = standard(0xc5251a,.5);
  stabiliser(model,finlets);
  finAndRudder(model);
  const choice: PaintChoice = { value: 0 };
  paintOtter(d,choice,'body',p.fuselage);
  paintOtter(d,choice,'wing',p.wing,p.aileronLeft,p.aileronRight,flaps.left,flaps.right);
  paintOtter(d,choice,'tail',p.tailplane,p.elevator);
  paintOtter(d,choice,'fin',p.fin,p.rudder);
  const pods = [-1,1].map((s) => mount(group,'nacelle',nacelle(s),standard(0xffffff,.5)));
  paintOtter(d,choice,'nacelle',...pods);
  rotor(model);
  wheels(model);
  fittings(model);

  const right = propellers(model), disc = p.propellerDisc.clone();
  group.add(right,disc);
  const assemblies = [propeller,right], discs = [p.propellerDisc,disc];
  d.engines.forEach(({ y, z },i) => { for (const part of [assemblies[i]!,discs[i]!]) part.position.set(d.propeller.stationX,y,z); });
  d.engines.forEach(({ part },i) => { assemblies[i]!.userData.goesWith = [part,WINGS[i]!]; discs[i]!.userData.goesWith = [part,WINGS[i]!]; });
  // Each engine's blades fade by themselves: one can stop while the other pulls.
  const still = (propeller.getObjectByName('propellerBlades') as Mesh).material as MeshStandardMaterial;
  const blades = right.getObjectByName('propellerBlades') as Mesh, live = still.clone();
  live.onBeforeCompile = still.onBeforeCompile;
  live.customProgramCacheKey = still.customProgramCacheKey;
  blades.material = live;
  const veil = (p.propellerDisc.material as MeshStandardMaterial).clone();
  veil.onBeforeCompile = (p.propellerDisc.material as MeshStandardMaterial).onBeforeCompile;
  disc.material = veil;

  const run = (surface: Mesh, z: number, s: number, taken: readonly LostPart[]) => {
    const under = (at: number) => { const { middle, half } = skinAt(d.wing,WING_STYLE,atS(at),z/1000); return middle-half; };
    return { surface, anchor: [atS(HINGE.wing),under(HINGE.wing),s*z/1000] as Point, servo: [atS(411),under(411),s*z/1000] as Point, arm: [0,-.013,0] as Point, taken };
  };
  const followHinges = controlLinkage(model,[
    run(surfaces.aileronLeft,464,-1,['leftTip','leftWing']), run(surfaces.aileronRight,464,1,['rightTip','rightWing']),
    run(flaps.left,209,-1,['leftWing']), run(flaps.right,209,1,['rightWing']),
    { surface: surfaces.elevator, anchor: [atS(HINGE.tail),atH(100),.022], servo: [atS(880),atH(100),.013], arm: [0,-.015,0], taken: ['rightStabilizer'] },
    { surface: surfaces.rudder, anchor: [atS(rudderHinge(86)),atH(86),0], servo: [atS(880),atH(86),-.006], arm: [0,0,-.014], taken: [] },
  ]);
  return { ...model, liveries: LIVERIES, cockpitSeat: new Vector3(atS(218),atH(66),0),
    livery: () => LIVERIES[choice.value]!,
    setLivery(index) {
      choice.value = LIVERIES[index] ? index : 0;
      finlets.color.setHex(choice.value ? 0xeeeceb : 0xc5251a);
      (p.mainGear.material as MeshStandardMaterial).color.setHex(choice.value ? 0x1b2566 : 0xeeeceb);
    },
    setDamage(damage) {
      model.setDamage(damage);
      const lost = damage?.lost ?? [];
      d.engines!.forEach(({ part },i) => {
        assemblies[i]!.visible = discs[i]!.visible = !isOff(lost,part) && !lost.includes(WINGS[i]!);
      });
      followHinges();
    },
    update(state,dt,controls) {
      const share = state.leftShare ?? .5, turning = [share > .01,share < .99], before = propeller.rotation.x;
      // The rig works out one propeller at the lever. A stopped side keeps its angle and shows its blades.
      const shown = propeller.visible;
      propeller.visible = true;
      model.update(state,dt,controls);
      propeller.visible = shown;
      const turned = propeller.rotation.x-before, first = p.propellerDisc.material as MeshStandardMaterial;
      if (turning[1]) right.rotation.x -= turned;
      live.opacity = turning[1] ? still.opacity : 1;
      live.visible = turning[1] ? still.visible : true;
      veil.visible = turning[1]! && first.visible;
      veil.opacity = first.opacity;
      if (!turning[0]) {
        propeller.rotation.x = before;
        still.opacity = 1;
        still.visible = true;
        first.visible = false;
      }
      followHinges();
    },
  };
}
