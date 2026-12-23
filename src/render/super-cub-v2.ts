import {
  BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Matrix4, TubeGeometry, Vector3, type Group, type Mesh,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { controlLinkage } from './cub-linkage';
import { local, section, skinAt, type PanelStyle } from './cub-wing';
import { panelPlanformAt, type PanelDimensions } from './geometry';
import { loft, mount, rod, rotor, standard, TAU, turn, type Point } from './model-parts';
import {
  along, atU, atV, CROWN, FIN_FRONT, FIN_REAR, FIN_SPLIT, GLASS_FOOT, KEEL, KIT, SHOULDER, SIDE,
} from './super-cub-v2-shape';
import { paintCubV2 } from './super-cub-v2-skin';

/** A corner of half a cross-section: metres out, a drawing height, and the radius that rounds it. */
type Corner = readonly [z: number, v: number, radius: number];
const ARC = 6;
/** Points round a whole section of three corners, from the top centre by the right side and back. */
const SIDES = 2*(3*(ARC+1)+1);

/** Straight runs between small round corners: the flat-sided box a photograph shows, not an oval. */
function boxSection(top: number, corners: readonly [Corner, Corner, Corner], low: number): (angle: number) => readonly [number, number] {
  const line: (readonly [number, number])[] = [[0,top],...corners.map(([z,v]) => [z,v] as const),[0,low]];
  const half: [number, number][] = [[0,atV(top)]];
  corners.forEach(([z,v,radius],i) => {
    const toward = ([z1,v1]: readonly [number, number]) => {
      const dz = z1-z, dy = atV(v1)-atV(v), l = Math.hypot(dz,dy) || 1, t = Math.min(radius,.48*l);
      return [z+dz/l*t,atV(v)+dy/l*t] as const;
    };
    const [az,ay] = toward(line[i]!), [bz,by] = toward(line[i+2]!);
    for (let k = 0; k <= ARC; k++) {
      const t = k/ARC, p = (1-t)**2, q = 2*t*(1-t), r = t*t;
      half.push([p*az+q*z+r*bz,p*ay+q*atV(v)+r*by]);
    }
  });
  half.push([0,atV(low)]);
  const ring = [...half,...half.slice(1,-1).reverse().map(([z,y]) => [-z,y] as const)];
  return (angle) => ring[Math.round(angle/TAU*SIDES)%SIDES]!;
}

/** The round opening behind the spinner and the two intakes beside it: metres off the axis, half sizes. */
const MOUTH = .0262;
const INTAKE = { z: .0425, y: .003, wide: .0102, high: .0118 } as const;
const RECESS = .019;
/** Positive outside both openings of the cowl's face, metres. */
function solid(y: number, z: number): number {
  const p = Math.abs((Math.abs(z)-INTAKE.z)/INTAKE.wide), q = Math.abs((y-INTAKE.y)/INTAKE.high);
  return ((p**3.4+q**3.4)**(1/3.4)-1)*INTAKE.wide;
}

/** The cowl's outline from the side and from above: `[u, v]` for the hood and the chin, `[u, z]` for the half width. */
const HOOD = [[168,292],[171,284],[174.5,279.5],[182.6,273],[194,269.3],[208,267.2],[300,264],[409,258.5]] as const;
const CHIN = [[168,344],[171,357],[174.5,368],[182.6,388],[194,402.5],[208,411],[218,414.5],[240,419],[302,434],[352,448],[409,456]] as const;
const TUB = [[168,.030],[171,.0354],[174.5,.0496],[182.6,.0600],[194,.0657],[208.6,.0685],[409,.0685]] as const;

/** The cowl: a smooth tub with rounded shoulders, wider than the body behind it. */
function cowl(): BufferGeometry {
  const ringAt = (u: number, inset = 0) => {
    const wide = along(TUB,u)-inset, top = along(HOOD,u)+inset*KIT.scale, low = along(CHIN,u)-inset*KIT.scale, size = wide/.0685;
    return boxSection(top,[[wide*.84,top+1,.040*size],[wide*1.045,top+.4*(low-top),.016*size],[wide*(.62-.08*(1-size)),low-1,.046*size]],low);
  };
  const face = ringAt(171);
  const rows: { u: number; ring: (a: number) => readonly [number, number] }[] = [
    { u: 212, ring: () => [0,0] }, { u: 212, ring: (a) => circle(face(a)) }, { u: 172, ring: (a) => circle(face(a)) },
    { u: 167.4, ring: (a) => circle(face(a)) },
  ];
  function circle([z,y]: readonly [number, number]): readonly [number, number] {
    const l = Math.hypot(z,y);
    return [z/l*MOUTH,y/l*MOUTH];
  }
  const between = 16;
  for (let k = 1; k < between; k++) {
    const t = k/between;
    rows.push({ u: 167.4+3.6*t*t, ring: (a) => { const [z,y] = face(a), [cz,cy] = circle([z,y]); return [cz+(z-cz)*t,cy+(y-cy)*t]; } });
  }
  for (const u of [171,172,173.2,174.5,176.5,179,182.6,186,190,194,198,203,208,214,222,240,270,302,335,370,409]) rows.push({ u, ring: ringAt(u) });
  // The rolled edge over the body.
  rows.push({ u: 410.5, ring: ringAt(409,.0012) }, { u: 409, ring: ringAt(409,.004) }, { u: 400, ring: ringAt(409,.03) });
  return loft(rows.length,SIDES,(i,a) => { const { u, ring } = rows[i]!, [z,y] = ring(a); return [atU(u),y,z]; });
}

/** Cut the intakes out of the cowl's face and give them walls: real holes, not paint. */
function pierce(source: BufferGeometry): { skin: BufferGeometry; walls: BufferGeometry } {
  const flat = source.toNonIndexed(), p = flat.getAttribute('position'), n = flat.getAttribute('normal');
  const front = atU(KIT.face+36), spots: number[] = [], normals: number[] = [], walls: number[] = [];
  const corner = (i: number) => [p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i)];
  const add = (c: readonly number[]) => { spots.push(c[0]!,c[1]!,c[2]!); normals.push(c[3]!,c[4]!,c[5]!); };
  for (let i = 0; i < p.count; i += 3) {
    const c = [corner(i),corner(i+1),corner(i+2)], d = c.map((k) => k[0]! < front ? 1 : solid(k[1]!,k[2]!));
    const out = [0,1,2].filter((k) => d[k]! >= 0);
    if (out.length === 3) { c.forEach(add); continue; }
    if (!out.length) continue;
    const lone = out.length === 1 ? out[0]! : [0,1,2].find((k) => d[k]! < 0)!, next = (lone+1)%3, last = (lone+2)%3;
    const cross = (a: number, b: number) => { const t = d[a]!/(d[a]!-d[b]!); return c[a]!.map((v,k) => v+(c[b]![k]!-v)*t); };
    const a = cross(lone,next), b = cross(lone,last);
    if (out.length === 1) [c[lone]!,a,b].forEach(add);
    else [a,c[next]!,c[last]!,a,c[last]!,b].forEach(add);
    // The wall runs straight back from the edge, seen from inside the hole.
    const [s,e] = out.length === 1 ? [b,a] : [a,b];
    const back = (k: readonly number[]) => [k[0]!-RECESS,k[1]!,k[2]!];
    walls.push(...s!.slice(0,3),...e!.slice(0,3),...back(e!),...s!.slice(0,3),...back(e!),...back(s!));
  }
  const skin = new BufferGeometry();
  skin.setAttribute('position',new Float32BufferAttribute(spots,3));
  skin.setAttribute('normal',new Float32BufferAttribute(normals,3));
  const inside = new BufferGeometry();
  inside.setAttribute('position',new Float32BufferAttribute(walls,3));
  inside.computeVertexNormals();
  return { skin, walls: inside };
}

/** The slender box behind the cowl: raked windscreen, flat sides, and the spine's low crown. */
function body(): BufferGeometry {
  const at = (u: number) => {
    const w = along(SIDE,u), top = along(CROWN,u), low = along(KEEL,u);
    // The belly's corners sharpen from the round cowl to the gear mount, and stay sharp to the stern.
    const soft = Math.max(0,(564-u)/160), keel: Corner = [w-.015*soft,low,Math.min(.007,.3*w)+.026*soft];
    if (u < 640) {
      // The glass leans in from the sides to a flat front 66 mm wide, as in the plan view.
      const lean = Math.min(1,Math.max(0,(u-600)/40));
      const foot = u < 520 ? Math.max(285,along(GLASS_FOOT,u)) : along(GLASS_FOOT,u);
      const hood = Math.max(0,Math.min(1,(434-u)/30));
      return boxSection(top,[[.034+.002*hood+(w-.040)*lean,top+3,.012+.010*hood],[w,foot,.006+.008*hood],keel],low);
    }
    if (u < 907) return boxSection(top,[[w-.002,top+7,.004],[w,along([[640,176],[907,176]],u),.002],keel],low);
    // The spine comes out of the wing as a widening ridge, then keeps the body's width.
    const open = Math.min(1,(u-904)/138), shoulder = along(SHOULDER,u);
    const under = u < 1042 ? 176-(176-shoulder-8)*Math.max(0,(u-1010)/32) : shoulder+.2*(low-shoulder);
    return boxSection(top,[[w*(.02+.93*open),shoulder,.0055],[w,under,.004],keel],low);
  };
  const stations = [396,412,425,433.4,434.6,445,458,472,487,503,519,521,540,560,580,600,602,614,626,640,670,720,756,790,840,890,
    906.5,907.5,920,935,950,968,985,1010,1026,1040,1043,1065,1090,1120,1150,1200,1250,1300,1340,1410,1482,1560,1641,1720,1800,1875,1920,1949];
  const rings = stations.map(at);
  const last = stations.length+1;
  return loft(last+1,SIDES,(i,a) => {
    const k = Math.min(stations.length-1,Math.max(0,i-1)), [z,y] = rings[k]!(a);
    if (i === 0) return [atU(396),.01,0];
    return i === last ? [atU(1950),atV(260),0] : [atU(stations[k]!),y,z];
  });
}

/** The exhaust duct under the chin. */
function scoop(): BufferGeometry {
  const at = (u: number, low: number, half: number) => boxSection(405,[[half,406,.001],[half,low-9,.004],[half*.8,low,.008]],low);
  const rings = [at(240,455,.0105),at(242,457,.0112),at(300,455,.0112),at(362,452,.0095)], us = [240,242,300,362];
  return loft(6,SIDES,(i,a) => {
    if (i === 0) return [atU(240),atV(438),0];
    if (i === 5) return [atU(366),atV(440),0];
    const [z,y] = rings[i-1]!(a);
    return [atU(us[i-1]!),y,z];
  });
}

const RIB = { root: .0585, pitch: .0682 } as const;
const WING_STYLE: PanelStyle = { edge: .0008, half: .0235, camber: .0084, scallop: true, bays: RIB };
const TAIL_STYLE: PanelStyle = { edge: .0012, half: .0088, camber: 0, scallop: false };
/** Where the panels start and where flap and aileron part, metres from the centreline. */
const PANELS = { root: .0585, split: .323, aileronEnd: .74 } as const;

/** A hinged panel turns about its own local z. Lay that axis along a drawn hinge. */
function layHinge(pivot: Group, from: Vector3, to: Vector3): void {
  const line = to.clone().sub(from).normalize();
  if (line.z < 0) line.negate();
  const up = new Vector3().crossVectors(line,new Vector3(1,0,0)).normalize();
  pivot.position.copy(from);
  pivot.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(up,line),up,line));
}

/** The wing of the plan view, with its panels cut out of it. Returns the style its fittings sit on. */
function wing(model: AirframeModel): PanelStyle {
  const { parts, dimensions: { wing: panel, aileron, flaps: flap }, flaps } = model;
  const slope = Math.tan(panel.dihedralRad ?? 0), semi = panel.span/2;
  // The foam thins out over the last hand's breadth of each tip.
  const style: PanelStyle = { ...WING_STYLE, rise: (z) => slope*z, swell: (z) => 1-.42*Math.min(1,Math.max(0,(z-.7)/.15))**1.4 };
  const strip = (s: number, from: number, to: number, pitch: number) => {
    const steps = Math.max(1,Math.ceil((to-from)/pitch));
    const ribs = Array.from({ length: steps+1 },(_,i) => s*(from+(to-from)*i/steps));
    return s < 0 ? ribs.reverse() : ribs;
  };
  const fixed = [section(panel,[-.0575,0,.0575],{ ...style, scallop: false })];
  for (const s of [-1,1]) {
    const pair = (mesh: Mesh, from: number, to: number, hinge: number) => {
      fixed.push(section(panel,strip(s,from,to,.0114),style,{ hinge, moving: false }));
      const end = (z: number) => new Vector3(hinge,skinAt(panel,style,hinge,z).middle,s*z);
      layHinge(mesh.parent as Group,end(from),end(to));
      local(mesh,section(panel,strip(s,from+.0005,to-.0005,.05),style,{ hinge, moving: true }));
    };
    pair(s < 0 ? flaps!.left : flaps!.right,PANELS.root,PANELS.split,flap!.hingeX);
    pair(s < 0 ? parts.aileronLeft : parts.aileronRight,PANELS.split,PANELS.aileronEnd,aileron.hingeX);
    const tip = Array.from({ length: 19 },(_,i) => s*(PANELS.aileronEnd+(.9999*semi-PANELS.aileronEnd)*Math.sin(i*Math.PI/36)));
    fixed.push(section(panel,s < 0 ? tip.reverse() : tip,style));
  }
  parts.wing.geometry = mergeGeometries(fixed);
  return style;
}

/** One stabiliser across the stern, and two elevator halves on a joiner that clears the rudder. */
function stabiliser(model: AirframeModel): void {
  const { parts, dimensions: { tailplane: panel, elevator: { hingeX: hinge } } } = model, semi = panel.span/2;
  const spots = panel.planform!.map(({ u }) => Math.min(.9996,u)*semi);
  const both = (ribs: readonly number[]) => [...ribs.filter((z) => z > 0).reverse().map((z) => -z),...ribs];
  parts.tailplane.geometry = section(panel,both(spots),TAIL_STYLE,{ hinge, moving: false });
  const half = spots.filter((z) => z > .017);
  layHinge(parts.elevator.parent as Group,new Vector3(hinge,panel.midPlaneY,0),new Vector3(hinge,panel.midPlaneY,1));
  const joiner = rod([hinge-.004,panel.midPlaneY,-.026],[hinge-.004,panel.midPlaneY,.026],.0032,.0032,10);
  joiner.deleteAttribute('uv');
  local(parts.elevator,mergeGeometries([
    section(panel,half,TAIL_STYLE,{ hinge, moving: true }),
    section(panel,[...half].reverse().map((z) => -z),TAIL_STYLE,{ hinge, moving: true }), joiner,
  ]));
}

/** The tall rounded fin. The rudder carries the whole cap, forward of its own hinge, as the kit's does. */
function finAndRudder(model: AirframeModel): void {
  const { parts } = model, HALF = .0052, POST = KIT.post, gap = 1.1;
  const slab = (levels: readonly (readonly [v: number, front: number, rear: number])[], capped: boolean) =>
    loft(levels.length+2,40,(i,a) => {
      const [v,front,rear] = levels[Math.min(levels.length-1,Math.max(0,i-1))]!;
      const f = .5-.5*Math.cos(a), chord = (rear-front)/KIT.scale;
      // Round over every free edge, and close the first and last level.
      const crown = capped ? Math.min(1,Math.sqrt(Math.max(.02,(v+129)/16))) : 1;
      const thick = i === 0 || i > levels.length ? 0 : HALF*crown*Math.min(1,chord/.018);
      return [atU(front+(rear-front)*f),atV(v),Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.34*thick];
    });
  const spaced = (from: number, to: number, count: number) => Array.from({ length: count },(_,i) => from+(to-from)*i/(count-1));
  const front = (v: number) => along(FIN_FRONT,v), rear = (v: number) => along(FIN_REAR,v);
  parts.fin.geometry = slab([...spaced(222,150,12),...spaced(140,FIN_SPLIT+gap,7)].map((v) => [v,front(Math.min(192,v)),POST-gap]),false);
  const cap = [FIN_SPLIT-gap,-20,-45,-65,-82,-95,-105,-113,-119,-123,-126,-127.6,-128.4].map((v) => [v,front(v),rear(v)] as const);
  const blade = [311,303,296,...spaced(289,FIN_SPLIT-gap,19)].map((v) => [v,POST+gap,rear(v)] as const);
  const pivot = parts.rudder.parent as Group;
  pivot.position.set(atU(POST),atV(300),0);
  pivot.quaternion.identity();
  local(parts.rudder,mergeGeometries([slab(cap,true),slab(blade,false)]));
  const lens = model.dimensions.navLights[0]!.radius;
  parts.navLightTail.position.set(atU(rear(-60))+lens*.6,atV(-60),0);
}

/** Tundra tyres: round shoulders, a moulded groove on each, a white cap outside and the bare plate inside. */
function wheels(model: AirframeModel): void {
  const { gear: g } = model.dimensions, r = g.wheelRadius, half = g.wheelWidth/2;
  const rubber = standard(0x29292c,.78), white = standard(0xf5f5f1,.4,.05), alloy = standard(0xb4b8ba,.4,.5);
  const tyre = turn([
    [.2,-.62],[.3,-.68],[.42,-.79],[.56,-.93],[.68,-1],[.77,-.98],[.85,-.89],[.915,-.73],[.955,-.56],[.962,-.55],[.982,-.36],[.997,-.14],[1,0],
    [.997,.14],[.982,.36],[.962,.55],[.955,.56],[.915,.73],[.85,.89],[.77,.98],[.68,1],[.56,.93],[.42,.79],[.3,.68],[.2,.62],[.2,-.62],
  ],r,half);
  for (const [id,s] of [['mainLeft',-1],['mainRight',1]] as const) {
    const wheel = model.wheels[id], hub = model.wheelHubs[id];
    wheel.geometry = tyre;
    wheel.material = rubber;
    hub.geometry = rod([0,0,-half*.55],[0,0,half*.55],.21*r,.21*r,28);
    hub.material = rubber;
    mount(hub,'outer-cap',rod([0,0,s*half*.5],[0,0,s*half*.66],.0128,.0118,32),white);
    mount(hub,'brake-plate',mergeGeometries([rod([0,0,-s*half*.5],[0,0,-s*half*.7],.0175,.0165,32),
      rod([0,0,-s*half*.6],[0,0,-s*half*1.12],.0052,.0048,10)]),alloy);
  }
  const small = g.thirdWheelRadius, thin = g.thirdWheelWidth/2;
  model.thirdWheel.geometry = turn([[.42,-.6],[.6,-.9],[.8,-1],[.95,-.7],[1,-.2],[1,.2],[.95,.7],[.8,1],[.6,.9],[.42,.6],[.42,-.6]],small,thin);
  model.thirdWheel.material = rubber;
  model.thirdWheelHub.geometry = rod([0,0,-thin*.62],[0,0,thin*.62],.44*small,.44*small,20);
  model.thirdWheelHub.material = white;
  // One bent wire from the stern to the axle, which turns with the rudder.
  const leg = model.steer.getObjectByName('tailLeg') as Mesh, top: Point = [atU(1956)-g.thirdStationX,atV(311),0], side = thin+.003;
  leg.geometry = mergeGeometries([rod(top,[.004,g.thirdAxleY+.006,side],.0013,.0013,8),
    rod([.004,g.thirdAxleY+.006,side],[0,g.thirdAxleY,side],.0013,.0013,8),rod([0,g.thirdAxleY,side],[0,g.thirdAxleY,-thin*.7],.0013,.0013,8)]);
  leg.material = standard(0x8d9294,.35,.65);
}

/** A flattened tube with its broad side along the airflow. */
function streamlined(from: Point, to: Point, chord: number, thick: number): BufferGeometry {
  const a = new Vector3(...from), b = new Vector3(...to), axis = b.clone().sub(a).normalize();
  const fore = new Vector3(1,0,0).addScaledVector(axis,-axis.x).normalize(), over = axis.clone().cross(fore);
  return loft(4,14,(i,angle) => {
    const t = i < 2 ? 0 : 1, k = i === 0 || i === 3 ? .001 : 1;
    return a.clone().lerp(b,t).addScaledVector(fore,Math.cos(angle)*chord/2*k).addScaledVector(over,Math.sin(angle)*thick/2*k).toArray() as Point;
  });
}
const plain = (geometry: BufferGeometry) => { geometry.deleteAttribute('uv'); return geometry; };

/** Bent spring wires, the sprung cross links under the belly, and the V struts with their jury bracing. */
function structure(model: AirframeModel, style: PanelStyle): void {
  const { parts, group, dimensions: { gear: g, wing: panel } } = model;
  const steel = standard(0xaeb3b5,.3,.75), coil = standard(0x8b9092,.35,.7), white = standard(0xf4f3f1,.45,.05);
  const legs: BufferGeometry[] = [], springs: BufferGeometry[] = [], struts: BufferGeometry[] = [];
  const belly = atV(482), loop: Point = [atU(590),belly-.024,0];
  for (const s of [-1,1]) {
    const axle: Point = [g.mainStationX,g.axleY,s*(g.halfTrack-g.wheelWidth*.62)];
    // 3 mm wire: down from the front bar, back up to the rear one, which leaves the belly with a short crank.
    const crank: Point = [atU(748),belly-.013,s*.053];
    legs.push(rod([atU(586),belly+.004,s*.040],axle,.0016,.0016,8),rod([atU(740),belly+.003,s*.046],crank,.0016,.0016,8),
      rod(crank,axle,.0016,.0016,8),rod(axle,[g.mainStationX,g.axleY,s*g.halfTrack],.0024,.0024,10),
      rod([atU(583),belly+.004,s*.026],loop,.0014,.0014,8));
    const from = new Vector3(...loop), to = new Vector3(...axle), reach = (t: number) => from.clone().lerp(to,t);
    const across = to.clone().sub(from).normalize(), u = new Vector3(1,0,0).cross(across).normalize(), v = across.clone().cross(u);
    legs.push(rod(loop,reach(.1).toArray(),.0008,.0008,6),rod(reach(.5).toArray(),axle,.0012,.0012,8));
    const turns = 13;
    springs.push(new TubeGeometry(new CatmullRomCurve3(Array.from({ length: turns*8+1 },(_,i) => {
      const angle = i*TAU/8;
      return reach(.1+.4*i/(turns*8)).addScaledVector(u,.0052*Math.cos(angle)).addScaledVector(v,.0052*Math.sin(angle));
    })),turns*9,.00085,5,false));

    const under = (x: number, z: number) => { const { middle, half } = skinAt(panel,style,x,z); return middle-half; };
    const ends: Vector3[] = [];
    for (const [foot,tipX] of [[699,.052],[709,-.062]] as const) {
      const root: Point = [atU(foot),atV(468),s*.0505], z = .512, tip: Point = [tipX,under(tipX,z)-.004,s*z];
      struts.push(streamlined(root,tip,.0118,.0062),plain(rod([tipX+.008,tip[1],s*z],[tipX-.008,tip[1],s*z],.0042,.0042,10)));
      const mid = new Vector3(...root).lerp(new Vector3(...tip),.52);
      ends.push(mid);
      struts.push(plain(rod([mid.x,mid.y,mid.z],[tipX,under(tipX,Math.abs(mid.z))+.002,mid.z],.0022,.0022,8)),
        plain(rod([mid.x-.007,mid.y,mid.z],[mid.x+.007,mid.y,mid.z],.0050,.0050,10)));
    }
    struts.push(plain(rod(ends[0]!.toArray(),ends[1]!.toArray(),.0020,.0020,8)));
  }
  parts.mainGear.geometry = mergeGeometries(legs);
  parts.mainGear.material = steel;
  parts.externalHardware.geometry = mergeGeometries(springs);
  parts.externalHardware.material = coil;
  parts.wingStruts.geometry = mergeGeometries(struts);
  parts.wingStruts.material = white;

  // The twin lamp in the left leading edge, and the coloured ones where the tips start to curve.
  const lampZ = -.579, x = panel.leadingEdgeX, y = skinAt(panel,style,x-.004,-lampZ).middle;
  const lens = standard(0xfff9dd,.24,.12);
  lens.emissive.setHex(0xfff5c5);
  lens.emissiveIntensity = 1.8;
  mount(group,'landing-light-bezel',rod([x-.012,y,lampZ-.019],[x-.012,y,lampZ+.019],.0125,.0125,20),standard(0x2a2c30,.35,.3));
  mount(group,'landing-light',mergeGeometries([-.0085,.0085].map((off) => rod([x-.004,y,lampZ+off],[x+.0014,y,lampZ+off],.0048,.0042,18))),lens);
  for (const [lamp,s] of [[parts.navLightLeft,-1],[parts.navLightRight,1]] as const) {
    const { leadingX } = panelPlanformAt(panel,.822);
    lamp.position.set(leadingX,skinAt(panel,style,leadingX-.003,.822).middle,s*.822);
  }
}

/** Dark things in the cowl: the intakes' walls and floors, the cooling pegs and the duct's mouth. */
function engineBay(model: AirframeModel, walls: BufferGeometry): void {
  const dark = standard(0x1b1d20,.8), floors: BufferGeometry[] = [walls];
  for (const s of [-1,1]) {
    floors.push(plain(rod([atU(KIT.face)-.0185,INTAKE.y,s*INTAKE.z],[atU(KIT.face)-.0175,INTAKE.y,s*INTAKE.z],.0152,.0152,28)).toNonIndexed(),
      plain(rod([atU(388),atV(446),s*.0135],[atU(388),atV(463),s*.0135],.0058,.0055,16)).toNonIndexed());
  }
  floors.push(plain(rod([atU(239.6),atV(434),0],[atU(239),atV(434),0],.0082,.0082,20)).toNonIndexed());
  mount(model.group,'cowl-ducts',mergeGeometries(floors),dark);
}

/** The kit's own blunt spinner, turning just ahead of the cowl. */
function spinner(model: AirframeModel): void {
  const { propeller, dimensions: { propeller: { stationX } } } = model, part = (name: string) => propeller.getObjectByName(name) as Mesh;
  const tip = atU(92)-stationX, base = -.0065, rings = [0,.004,.018,.045,.09,.16,.26,.39,.54,.7,.85,.96,1,1];
  part('spinner').geometry = loft(rings.length,40,(i,a) => {
    const t = rings[i]!, r = i === rings.length-1 ? .0002 : .0238*Math.sqrt(1-(1-t)**1.75);
    return [tip+(base-tip)*t,r*Math.cos(a),r*Math.sin(a)];
  });
  part('backplate').geometry = rod([base-.0002,0,0],[base-.0022,0,0],.0238,.0236,40);
  part('spinner-bolts').geometry = mergeGeometries([-1,1].map((s) => rod([.012,0,s*.018],[.012,0,s*.0198],.0018,.0018,8)));
}

/** The Super Cub drawn again from the kit's own measures: src/render/super-cub-v2-shape.ts has them all. */
export function finishCubV2(model: AirframeModel): AirframeModel {
  const { parts, surfaces, flaps, dimensions: d } = model;
  if (!flaps || !d.flaps) throw new Error('The Super Cub V2 needs its flaps');
  for (const piece of [parts.cabin,parts.canopy,parts.canopyFrame,parts.fuselageStripe,parts.panelLines,parts.wingTipCheckers]) piece.visible = false;
  const { skin, walls } = pierce(cowl());
  parts.fuselage.geometry = mergeGeometries([skin,body().toNonIndexed(),scoop().toNonIndexed()]);
  const style = wing(model);
  stabiliser(model);
  finAndRudder(model);
  const classic = { value: false };
  paintCubV2(classic,'body',parts.fuselage);
  paintCubV2(classic,'wing',parts.wing,parts.aileronLeft,parts.aileronRight,flaps.left,flaps.right);
  paintCubV2(classic,'fin',parts.fin,parts.rudder);
  paintCubV2(classic,'stabiliser',parts.tailplane,parts.elevator);
  rotor(model);
  spinner(model);
  wheels(model);
  structure(model,style);
  engineBay(model,walls);

  const under = (x: number, z: number) => skinAt(d.wing,style,x,z).middle-.004;
  const run = (surface: Mesh, z: number, s: number, hinge: number, taken: 'Wing' | 'Tip') => ({
    surface, anchor: [hinge,under(hinge,z)+.004,s*z] as Point, servo: [-.030,under(-.030,z),s*z] as Point, arm: [0,-.019,0] as Point,
    taken: taken === 'Tip' ? s < 0 ? ['leftTip','leftWing'] as const : ['rightTip','rightWing'] as const
      : s < 0 ? ['leftWing'] as const : ['rightWing'] as const,
  });
  const followHinges = controlLinkage(model,[
    run(surfaces.aileronLeft,.462,-1,d.aileron.hingeX,'Tip'), run(surfaces.aileronRight,.462,1,d.aileron.hingeX,'Tip'),
    run(flaps.left,.178,-1,d.flaps.hingeX,'Wing'), run(flaps.right,.178,1,d.flaps.hingeX,'Wing'),
    { surface: surfaces.elevator, anchor: [d.elevator.hingeX,d.tailplane.midPlaneY,.036], servo: [atU(1838),d.tailplane.midPlaneY,.022],
      arm: [0,-.024,0], taken: ['rightStabilizer'] },
    { surface: surfaces.rudder, anchor: [atU(KIT.post),atV(283),0], servo: [atU(1838),atV(283),-.012], arm: [0,0,-.022], taken: [] },
  ]);
  return {
    ...model, cockpitSeat: new Vector3(.004,.071,0),
    setClassicPaint(enabled) { classic.value = enabled; },
    setDamage(damage) {
      model.setDamage(damage);
      followHinges();
    },
    update(state, dt, controls) {
      model.update(state,dt,controls);
      followHinges();
    },
  };
}
