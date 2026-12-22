import { BufferGeometry, Vector3, type Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Aircraft } from '../core/aircraft';
import { buildRig, type AirframeModel } from './airframe';
import { RANGER_850_PROFILE, RANGER_1800_PROFILE, type AirframeDimensions } from './geometry';
import { paintRanger } from './ranger-skin';
import { finishCub } from './cub';
import { finishJ3 } from './j3';
import { finishT28 } from './trojan';
import { finishExtra } from './extra';
import { fitFlapKit } from './flap-kit';
import { fitTailWheel } from './tail-wheel';
import { RANGER_850_DRAWING, RANGER_1800_DRAWING } from './ranger-drawings';
import { paintDrawnRanger } from './ranger-livery';
import { fitSpinner, shapeRanger } from './ranger-shapes';
import { loft, mount, rod, rotor, standard, turn, TAU, type Point } from './model-parts';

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
    // Move the windshield foot 14 mm forward and lift the belly at the
    // undercarriage. Keep the spinner, wing, CG and all axle stations fixed.
    [.238,.053,.032,-.040, .84,0],
    [.214,.058,.035,-.043, .81,0],
    [.166,.062,.037,-.045, .75,0],
    [.133,.064,.038,-.046, .69,0],
    [.124,.064,.039,-.046, .65,.005],
    [.116,.064,.045,-.046, .58,.017],
    [.099,.064,.062,-.047, .48,.05],
    [.071,.064,.086,-.047, .41,.095],
    [.057,.064,.094,-.047, .40,.105],
    [.041,.064,roof,-.047, .40,.11],
    [-.035,.064,roof,-.047, .40,.11],
    [-.056,.063,.094,-.047, .42,.10],
    [-.073,.062,.086,-.047, .47,.085],
    [-.101,.060,.068,-.047, .51,.065],
    [-.141,.057,.043,-.046, .62,.025],
    [-.154,.056,.038,-.046, .65,0],
    [-.180,.054,.037,-.045, .69,0],
    [-.240,.049,.037,-.043, .74,0],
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

function undercarriage(model: AirframeModel): void {
  const { dimensions: { gear:g }, parts, steer } = model;
  const w = g.wheelWidth/2;
  const rubber = standard(0x27282b,.9);
  const enamel = standard(0xfaf8f3,.43,.07);
  const alloy = standard(0x969fa6,.34,.62);
  const graphite = standard(0x3c4148,.47,.36);
  // Tyre, rim and their small parts for one wheel size.
  function wheelSet(r: number, w: number) {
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
    return { tyre, hub, bolts: mergeGeometries(nuts), bores: mergeGeometries(holes) };
  }
  const main = wheelSet(g.wheelRadius,g.wheelWidth/2);
  const nose = g.thirdWheelRadius===g.wheelRadius ? main
    : wheelSet(g.thirdWheelRadius,g.thirdWheelWidth/2);
  for(const [wheel,rim,set] of [[model.wheels.mainLeft,model.wheelHubs.mainLeft,main],
    [model.wheels.mainRight,model.wheelHubs.mainRight,main], [model.thirdWheel,model.thirdWheelHub,nose]] as const) {
    wheel.geometry = set.tyre;
    wheel.material = rubber;
    rim.geometry = set.hub;
    rim.material = enamel;
    mount(rim,'axle-cap',set.bolts,alloy);
    mount(rim,'hub-holes',set.bores,graphite);
  }
  const y = g.thirdAxleY;
  if (model.thirdWheelId==='tail') fitTailWheel(model);
  else {
    // All fork pieces belong to the steering pivot. Its bearing and its tyre share an axis.
    const fork = steer.getObjectByName('noseLeg') as Mesh;
    const legs = [rod([-.012,-.038,0],[-.007,y+.032,0],.0065,.006)];
    const hardware = [rod([-.011,-.044,0],[-.006,y+.031,0],.0047)];
    for(let i=0;i<5;i++) {
      const top = -.049-i*.0024;
      hardware.push(rod([-.01+i*.00048,top,0],[-.0097+i*.00048,top-.0013,0],.00695));
    }
    for(const s of [-1,1]){
      legs.push(rod([-.007,y+.033,0],[-.006,y+.029,s*(w+.002)],.0042));
      legs.push(rod([-.006,y+.029,s*(w+.002)],[0,y,s*(w+.002)],.0039,.003));
      hardware.push(rod([0,y,s*w],[0,y,s*(w+.006)],.0028,.0028,6));
    }
    fork.geometry = mergeGeometries(legs);
    fork.material = enamel;
    mount(steer,'fork-hardware',mergeGeometries(hardware),alloy);
  }
  const mains: BufferGeometry[]=[];
  const struts: BufferGeometry[]=[];
  for(const s of [-1,1]){
    const near = s*(g.halfTrack-w-.003);
    const x = g.mainStationX, axle = g.axleY;
    const leg = rod([x-.002,-.034,s*.038],[x,axle,near],.0033,.0024);
    leg.translate(-x,0,0).scale(2.8,1,1).translate(x,0,0);
    mains.push(leg,rod([x,axle,near-s*.002],[x,axle,s*g.halfTrack],.0033));
    mains.push(rod([x,-.034,s*.032],[x,-.043,s*.045],.008,.007));
    // One streamlined lift strut per side, anchored inside the skin at both ends.
    const foot: Point = [.056,-.024,s*.054];
    const tip: Point = [-.018,.094,s*.3355];
    struts.push(rod(foot,tip,.0035,.0029,12),
      rod([.06,-.023,s*.049],[.054,-.023,s*.061],.005),
      rod([-.016,.086,s*.321],tip,.0046));
  }
  parts.mainGear.geometry = mergeGeometries(mains);
  parts.mainGear.material = alloy;
  parts.wingStruts.geometry = mergeGeometries(struts);
  parts.wingStruts.material = standard(0xdedbd4,.41,.36);
}

/** Build on the common flight rig. The 1220 keeps its photographic finish, the other two sizes are
 * drawn from their own manuals, and tools/fit can still reproduce the original reference model with
 * buildAirframe. */
export function buildFlightModel(aircraft: Aircraft): AirframeModel {
  const model = buildRig(aircraft);
  const { parts:p, dimensions:d } = model;
  if (d.profile.textureStem === 'cub') return finishCub(model);
  if (d.profile.textureStem === 'j3') return finishJ3(model);
  if (d.profile.textureStem === 'trojan') return finishT28(model);
  if (d.profile.textureStem === 'extra') return finishExtra(model);
  // These details are now integrated in the shell and its paint.
  for (const piece of [p.cabin,p.canopy,p.canopyFrame,p.wingTipCheckers,p.panelLines,p.fuselageStripe,p.externalHardware]) {
    piece.visible = false;
  }
  if (d.profile === RANGER_850_PROFILE || d.profile === RANGER_1800_PROFILE) return drawn(model);
  p.fuselage.geometry = hull(d);
  // Flaps on this size are always the kit's.
  const moving = model.flaps ? fitFlapKit(model,d.fuselageWidth/2+.004) : model;
  paintRanger('body',p.fuselage);
  paintRanger('wing',p.wing,p.aileronLeft,p.aileronRight,...(model.flaps ? [model.flaps.left,model.flaps.right] : []));
  paintRanger('tail',p.tailplane,p.elevator);
  dorsal(model);
  rotor(model);
  undercarriage(model);
  // Clear the underside of the high wing and stay inside the front glass.
  return { ...moving, cockpitSeat: new Vector3(-.012,.076,0) };
}

function drawn(model: AirframeModel): AirframeModel {
  const large = model.dimensions.profile === RANGER_1800_PROFILE;
  const drawing = large ? RANGER_1800_DRAWING : RANGER_850_DRAWING;
  const shape = shapeRanger(model,drawing,large);
  rotor(model);
  fitSpinner(model,drawing);
  paintDrawnRanger(model,shape,large ? 'ranger1800' : 'ranger850');
  // Behind the front pillar, with the eye level with the side windows.
  const { wing } = model.dimensions;
  return { ...shape.model, cockpitSeat: new Vector3(wing.leadingEdgeX-.3*wing.rootChord,.62*wing.midPlaneY,0) };
}
