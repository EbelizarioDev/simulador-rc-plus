import {
  BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, LatheGeometry,
  Mesh, MeshStandardMaterial, Quaternion, Vector2, Vector3, type Group, type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Aircraft } from '../core/aircraft';
import { buildAirframe, type AirframeModel } from './airframe';
import type { AirframeDimensions, PropellerDimensions } from './geometry';
import { paintRanger } from './ranger-skin';

type Point = [number, number, number];
const TAU = 2 * Math.PI;

/** Loft a closed section through a series of stations. The first axis follows the
 * stations and the second wraps round the section without duplicating its seam. */
function loft(count: number, sides: number, sample: (i: number, angle: number) => Point): BufferGeometry {
  const vertices = new Float32Array(count * sides * 3);
  const faces: number[] = [];
  for (let row = 0; row < count; row++) {
    for (let j = 0; j < sides; j++) {
      const a = row * sides + j;
      vertices.set(sample(row, TAU * j / sides), a * 3);
      if (row === 0) continue;
      const b = row * sides + (j + 1) % sides;
      faces.push(a-sides, a, b, b, b-sides, a-sides);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(vertices,3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function standard(color: number, roughness: number, metalness = 0): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness });
}

function mount(parent: Group | Mesh, name: string, geometry: BufferGeometry, material: Material): Mesh {
  const part = new Mesh(geometry,material);
  part.name = name;
  part.castShadow = part.receiveShadow = true;
  parent.add(part);
  return part;
}

// Stations inferred from the supplied lateral and three-quarter views. The forebody and
// cabin share one surface so that there is no overlap or light leak at the windshield.
// Each station gives X, half-width, crown, keel, roundness, and taper of the roof.
function hull(d: AirframeDimensions): BufferGeometry {
  const nose = d.propeller.stationX;
  const tail = d.tailX;
  const roof = d.wing.midPlaneY;
  const stations: [number, number, number, number, number, number][] = [
    [nose-.010,.0001, .0001,-.0001, 1,0],
    [nose-.011,.032, .023,-.024, .97,0],
    [nose-.015,.041, .027,-.031, .92,0],
    [nose-.022,.048, .030,-.038, .87,0],
    [.238,.053,.032,-.043, .84,0],
    [.214,.058,.035,-.049, .81,0],
    [.166,.062,.037,-.055, .75,0],
    [.119,.064,.038,-.059, .69,0],
    [.110,.064,.039,-.059, .65,.005],
    [.102,.064,.045,-.060, .58,.017],
    [.087,.064,.062,-.061, .48,.05],
    [.063,.064,.086,-.061, .41,.095],
    [.053,.064,.094,-.061, .40,.105],
    [.041,.064,roof,-.061, .40,.11],
    [-.035,.064,roof,-.060, .40,.11],
    [-.056,.063,.094,-.059, .42,.10],
    [-.073,.062,.086,-.058, .47,.085],
    [-.101,.060,.068,-.057, .51,.065],
    [-.141,.057,.043,-.054, .62,.025],
    [-.154,.056,.038,-.053, .65,0],
    [-.180,.054,.037,-.051, .69,0],
    [-.240,.049,.037,-.046, .74,0],
    [-.315,.042,.038,-.040, .76,0],
    [-.400,.032,.040,-.033, .79,0],
    [-.444,.027,.038,-.029, .82,0],
    [-.494,.022,.028,-.025, .86,0],
    [-.527,.017,.018,-.021, .88,0],
    [-.571,.011,.006,-.017, .92,0],
    [tail+.008,.006,.001,-.0148,.94,0],
    [tail,.001,-.013,-.0148,1,0],
  ];
  const power = (n: number, exponent: number) => Math.sign(n) * Math.pow(Math.abs(n),exponent);
  return loft(stations.length,48,(i,a) => {
    const [x, width, high, low, round, taper] = stations[i]!;
    const t = (1 + power(Math.cos(a),round)) / 2;
    return [x,low+t*(high-low),width*power(Math.sin(a),round)*(1-taper*t*t)];
  });
}

/** Swept fin with a separate rudder. Preserve the declared vertical area by solving
 * for height after choosing the two chords from the silhouette. */
function dorsal(model: AirframeModel): void {
  const { parts, dimensions: d } = model;
  const root = .165, tip = .090, rake = .43;
  const base = -.004;
  const height = 2*d.fin.area/(root+tip);
  const hingeX = d.tailX + rake*height + .056;
  const pivot = parts.rudder.parent!;
  pivot.position.set(hingeX,base,0);
  pivot.rotation.set(0,0,Math.atan(rake));
  pivot.updateMatrix();
  const inverse = pivot.matrix.clone().invert();
  function section(moving: boolean): BufferGeometry {
    const levels = [0,.004,.012,.08,.18,.55,.88,.942,.968,.983,.992,.997,1];
    return loft(levels.length,32,(i,a) => {
      const v = levels[i]!;
      const y = base+v*height;
      const aft = d.tailX+(1-v)*height*rake;
      const hinge = hingeX-v*rake*height;
      const corner = v<.94 ? 0 : .009*(1-Math.sqrt(Math.max(0,1-((v-.94)/.06)**2)));
      const nose = aft+root+(tip-root)*v-corner;
      const x1 = moving ? aft+corner*.2 : hinge+.00034;
      const x2 = moving ? hinge-.00034 : nose;
      const width = .5*d.fin.thickness*(1-.22*v)*(1-.96*(v**145));
      return [x1+(x2-x1)*(.5+.5*Math.cos(a)), y,
        Math.sign(Math.sin(a))*Math.pow(Math.abs(Math.sin(a)),.48)*width];
    });
  }
  parts.fin.geometry = section(false);
  parts.rudder.geometry = section(true).applyMatrix4(inverse);
  parts.navLightTail.position.set(d.tailX+.005,base+height-.0035,0);
  paintRanger('fin',parts.fin,parts.rudder);
}

function spinner(p: PropellerDimensions): BufferGeometry {
  const length = p.hubLength * 2;
  const radius = p.hubRadius * 1.53;
  const rings = [0,.003,.014,.036,.08,.14,.23,.35,.49,.64,.79,.9,.97,.99,1,1.052,1.06,1.061];
  return loft(rings.length,48,(i,a) => {
    const t = rings[i]!;
    const r = radius*(t>1.06 ? .01 : t>=1 ? .995 : Math.sqrt(1-(1-t)**1.5));
    return [(1-t)*length,r*Math.cos(a),r*Math.sin(a)];
  });
}

function blades(p: PropellerDimensions): BufferGeometry {
  // Fraction of radius, local chord and aft sweep. Pitch imposes a continuously
  // varying blade angle. The roots terminate inside the spinner.
  const sections = [
    [.12,.50,0], [.2,.68,0], [.32,.95,.01], [.44,1,.02], [.56,1,.04],
    [.68,.94,.055], [.80,.81,.085], [.90,.65,.12], [.95,.54,.15],
    [.975,.46,.18], [.99,.34,.2], [.998,.18,.216], [1,.008,.23],
  ] as const;
  const result: BufferGeometry[] = [];
  for (let k=0;k<p.blades;k++) {
    const blade=loft(sections.length,16,(i,theta) => {
      const [f,w,sweep] = sections[i]!;
      const radius = f*p.radius;
      const angle = Math.atan2(p.pitch,TAU*radius);
      const chord = p.bladeChord*w*.5*Math.sin(theta);
      const thickness = p.bladeThickness*.53*Math.cos(theta)*(1-.6*f)*(1-.32*Math.sin(theta))*Math.sqrt(w);
      return [thickness*Math.cos(angle)+chord*Math.sin(angle),radius,
        chord*Math.cos(angle)-thickness*Math.sin(angle)+sweep*p.bladeChord];
    });
    result.push(blade.rotateX(TAU*k/p.blades));
  }
  return mergeGeometries(result);
}

function rod(start: Point, end: Point, radius: number, top = radius, facets = 12): BufferGeometry {
  const a = new Vector3(...start), b = new Vector3(...end);
  const tube = new CylinderGeometry(top,radius,a.distanceTo(b),facets);
  const direction = new Vector3().subVectors(b,a).normalize();
  const up = new Vector3(0,1,0);
  tube.applyQuaternion(new Quaternion().setFromUnitVectors(up,direction));
  return tube.translate(...a.lerp(b,.5).toArray());
}

function rotor(model: AirframeModel): void {
  const { propeller, parts, dimensions: { propeller: p } } = model;
  const rotor = propeller.getObjectByName('propellerBlades') as Mesh;
  rotor.geometry = blades(p);
  // The black moulded blades in the reference end without coloured tip caps.
  parts.propellerTips.visible = false;
  const black = rotor.material as MeshStandardMaterial;
  black.color.setHex(0x24252a);
  black.roughness = .44;
  black.side = DoubleSide;
  black.forceSinglePass = true;
  mount(propeller,'spinner',spinner(p),standard(0xf4f5f7,.32,.07));
  mount(propeller,'backplate',rod([-.013,0,0],[-.003,0,0],.023,.022,40),standard(0x2e3034,.39,.35));
  const screws: BufferGeometry[]=[];
  for(const s of [-1,1]){
    screws.push(rod([.032,0,s*.015],[.032,0,s*.0191],.0019,.0019,8));
  }
  mount(propeller,'spinner-bolts',mergeGeometries(screws),standard(0x343b40,.45,.4));
  const disc = parts.propellerDisc.material as MeshStandardMaterial;
  disc.color.setHex(0x33363c);
  disc.forceSinglePass = true;
  disc.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 vRotor;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vRotor=2.*uv-1.;');
    shader.fragmentShader = 'varying vec2 vRotor;\n'+shader.fragmentShader
      .replace('#include <color_fragment>', `
        float radial=length(vRotor);
        diffuseColor.a *= (1.-smoothstep(.84,1.,radial))*clamp(.52/max(.2,radial),.3,1.6);
      `);
  };
}

// Revolve a tyre or hub section about the actual axle. Small changes of radius
// model the tyre shoulder, tread channels, the rim flange and the recessed hub.
function turn(profile: [number,number][], r: number, halfWidth: number): BufferGeometry {
  return new LatheGeometry(profile.map(([x,y]) => new Vector2(r*x,halfWidth*y)),40)
    .rotateX(Math.PI/2);
}

function undercarriage(model: AirframeModel): void {
  const { dimensions: { gear:g }, parts, steer } = model;
  const r = g.wheelRadius, w = g.wheelWidth/2;
  const rubber = standard(0x27282b,.9);
  const enamel = standard(0xfaf8f3,.43,.07);
  const alloy = standard(0x969fa6,.34,.62);
  const graphite = standard(0x3c4148,.47,.36);
  const tyre = turn([
    [.54,-.76],[.59,-.82],[.65,-.86],[.72,-.9],[.83,-.89],[.9,-.81],
    [.96,-.63],[.99,-.39],[1,-.30],[.982,-.25],[1,-.19],[1,.19],
    [.982,.25],[1,.3],[.99,.39],[.96,.63],[.9,.81],[.83,.89],[.72,.9],
    [.65,.86],[.59,.82],[.54,.76],[.54,-.76],
  ],r,w);
  const hub = turn([
    [0,-.85],[.15,-.85],[.2,-.64],[.41,-.62],[.46,-.83],[.52,-.88],
    [.56,-.79],[.56,.79],[.52,.88],[.46,.83],[.41,.62],[.2,.64],[.15,.85],[0,.85],
  ],r,w);
  const nuts: BufferGeometry[]=[];
  const holes: BufferGeometry[]=[];
  for(const s of [-1,1]){
    nuts.push(rod([0,0,s*w*.75],[0,0,s*w*.98],.0036,.0035,6));
    holes.push(rod([0,0,s*w*.98],[0,0,s*w],.0016));
    for(let i=0;i<5;i++){
      const x=.0089*Math.cos(i*TAU/5), y=.0089*Math.sin(i*TAU/5);
      holes.push(rod([x,y,s*w*.62],[x,y,s*w*.655],.00105,.001,8));
    }
  }
  const bolts = mergeGeometries(nuts), bores = mergeGeometries(holes);
  for(const [wheel,rim] of [[model.wheels.mainLeft,model.wheelHubs.mainLeft],
    [model.wheels.mainRight,model.wheelHubs.mainRight], [model.thirdWheel,model.thirdWheelHub]] as const) {
    wheel.geometry = tyre;
    wheel.material = rubber;
    rim.geometry = hub;
    rim.material = enamel;
    mount(rim,'axle-cap',bolts,alloy);
    mount(rim,'hub-holes',bores,graphite);
  }
  const y = g.thirdAxleY;
  // All fork pieces belong to the steering pivot. Its bearing and its tyre share an axis.
  const fork = steer.getObjectByName('noseLeg') as Mesh;
  const legs = [rod([-.012,-.046,0],[-.007,y+.032,0],.0065,.006)];
  const hardware = [rod([-.011,-.052,0],[-.006,y+.031,0],.0047)];
  for(let i=0;i<5;i++) {
    const top = -.058-i*.0024;
    hardware.push(rod([-.01+i*.00048,top,0],[-.0097+i*.00048,top-.0013,0],.00695));
  }
  const mains: BufferGeometry[]=[];
  const struts: BufferGeometry[]=[];
  for(const s of [-1,1]){
    legs.push(rod([-.007,y+.033,0],[-.006,y+.029,s*(w+.002)],.0042));
    legs.push(rod([-.006,y+.029,s*(w+.002)],[0,y,s*(w+.002)],.0039,.003));
    hardware.push(rod([0,y,s*w],[0,y,s*(w+.006)],.0028,.0028,6));
    const near = s*(g.halfTrack-w-.003);
    const x = g.mainStationX, axle = g.axleY;
    const leg = rod([x-.002,-.044,s*.038],[x,axle,near],.0033,.0024);
    leg.translate(-x,0,0).scale(2.8,1,1).translate(x,0,0);
    mains.push(leg,rod([x,axle,near-s*.002],[x,axle,s*g.halfTrack],.0033));
    mains.push(rod([x,-.044,s*.032],[x,-.049,s*.045],.008,.007));
    // One streamlined lift strut per side, anchored inside the skin at both ends.
    const foot: Point = [.056,-.031,s*.057];
    const tip: Point = [-.018,.094,s*.3355];
    struts.push(rod(foot,tip,.0035,.0029,12),
      rod([.06,-.033,s*.052],[.054,-.028,s*.064],.005),
      rod([-.016,.086,s*.321],tip,.0046));
  }
  fork.geometry = mergeGeometries(legs);
  fork.material = enamel;
  mount(steer,'fork-hardware',mergeGeometries(hardware),alloy);
  parts.mainGear.geometry = mergeGeometries(mains);
  parts.mainGear.material = alloy;
  parts.wingStruts.geometry = mergeGeometries(struts);
  parts.wingStruts.material = standard(0xdedbd4,.41,.36);
}

/** Build on the common flight rig. The photographic finish belongs only to the 1220,
 * and tools/fit can still reproduce the original reference model with buildAirframe. */
export function buildFlightModel(aircraft: Aircraft): AirframeModel {
  const model = buildAirframe(aircraft);
  const { parts:p, dimensions:d } = model;
  if (d.profile.textureStem !== 'ranger') return model;
  // These details are now integrated in the shell and its paint.
  for (const piece of [p.cabin,p.canopy,p.canopyFrame,p.wingTipCheckers,p.panelLines,p.fuselageStripe,p.externalHardware]) {
    piece.visible = false;
  }
  p.fuselage.geometry = hull(d);
  paintRanger('body',p.fuselage);
  paintRanger('wing',p.wing,p.aileronLeft,p.aileronRight);
  paintRanger('tail',p.tailplane,p.elevator);
  dorsal(model);
  rotor(model);
  undercarriage(model);
  // Clear the underside of the high wing and stay inside the front glass.
  return { ...model, cockpitSeat: new Vector3(-.012,.076,0) };
}
