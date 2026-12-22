import { BufferGeometry, Vector3, type Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Aircraft } from '../core/aircraft';
import { buildRig, type AirframeModel } from './airframe';
import { RANGER_1800_PROFILE, type AirframeDimensions } from './geometry';
import { paintRanger } from './ranger-skin';
import { finishCub } from './cub';
import { finishJ3 } from './j3';
import { finishT28 } from './trojan';
import { finishExtra } from './extra';
import { fitFlapKit } from './flap-kit';
import { fitTailWheel } from './tail-wheel';
import { rangerFit, type RangerFit } from './ranger-fit';
import { cutWing, largeFittings } from './ranger-large';
import { loft, mount, rod, rotor, standard, turn, TAU, type Point } from './model-parts';

// Stations inferred from the supplied lateral and three-quarter views. The forebody and
// cabin share one surface so that there is no overlap or light leak at the windshield.
// Each station gives X, half-width, crown, keel, roundness, and taper of the roof.
function hull(d: AirframeDimensions, fit: RangerFit): BufferGeometry {
  const nose = d.propeller.stationX;
  const tail = d.tailX;
  const roof = d.wing.midPlaneY;
  const stations: [number, number, number, number, number, number][] = [
    [nose-.010*fit.length,.0001, .0001,-.0001, 1,0],
    [nose-.011*fit.length,.032, .023,-.024, .97,0],
    [nose-.015*fit.length,.041, .027,-.031, .92,0],
    [nose-.022*fit.length,.048, .030,-.038, .87,0],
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
    [tail+.008*fit.length,.006,.001,-.0148,.94,0],
    [tail,.001,-.013,-.0148,1,0],
  ];
  const power = (n: number, exponent: number) => Math.sign(n) * Math.pow(Math.abs(n),exponent);
  return loft(stations.length,48,(i,a) => {
    const [station, half, crown, keel, round, taper] = stations[i]!;
    // The ends sit on the propeller and the tailpost. Everything between follows the wing.
    const x = i<4 || i>stations.length-3 ? station : fit.long(station);
    const width = half*fit.width, low = keel*fit.height;
    const high = crown===roof ? roof : crown*fit.height;
    const t = (1 + power(Math.cos(a),round)) / 2;
    return [x,low+t*(high-low),width*power(Math.sin(a),round)*(1-taper*t*t)];
  });
}

/** Swept fin with a separate rudder. Preserve the declared vertical area by solving
 * for height after choosing the two chords from the silhouette. */
function dorsal(model: AirframeModel, fit: RangerFit): void {
  const { parts, dimensions: d } = model;
  const k = fit.fin;
  const root = .165*k, tip = .090*k, rake = .43;
  const base = -.004*k;
  const height = 2*d.fin.area/(root+tip);
  const hingeX = d.tailX + rake*height + .056*k;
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
      const corner = v<.94 ? 0 : .009*k*(1-Math.sqrt(Math.max(0,1-((v-.94)/.06)**2)));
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
  parts.navLightTail.position.set(d.tailX+.005*k,base+height-.0035*k,0);
  paintRanger('fin',fit.paint?.fin,parts.fin,parts.rudder);
}

function undercarriage(model: AirframeModel, fit: RangerFit): void {
  const { dimensions: { gear:g }, parts, steer } = model;
  const rubber = standard(0x27282b,.9);
  const enamel = standard(0xfaf8f3,.43,.07);
  const alloy = standard(0x969fa6,.34,.62);
  const graphite = standard(0x3c4148,.47,.36);
  // Tyre, rim and their small parts for one wheel size.
  function wheelSet(r: number, w: number, k: number) {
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
      nuts.push(rod([0,0,s*w*.75],[0,0,s*w*.98],.0036*k,.0035*k,6));
      holes.push(rod([0,0,s*w*.98],[0,0,s*w],.0016*k));
      for(let i=0;i<5;i++){
        const x=.0089*k*Math.cos(i*TAU/5), y=.0089*k*Math.sin(i*TAU/5);
        holes.push(rod([x,y,s*w*.62],[x,y,s*w*.655],.00105*k,.001*k,8));
      }
    }
    return { tyre, hub, bolts: mergeGeometries(nuts), bores: mergeGeometries(holes) };
  }
  const main = wheelSet(g.wheelRadius,g.wheelWidth/2,fit.wheel);
  const nose = g.thirdWheelRadius===g.wheelRadius ? main
    : wheelSet(g.thirdWheelRadius,g.thirdWheelWidth/2,fit.noseWheel);
  for(const [wheel,rim,set] of [[model.wheels.mainLeft,model.wheelHubs.mainLeft,main],
    [model.wheels.mainRight,model.wheelHubs.mainRight,main], [model.thirdWheel,model.thirdWheelHub,nose]] as const) {
    wheel.geometry = set.tyre;
    wheel.material = rubber;
    rim.geometry = set.hub;
    rim.material = enamel;
    mount(rim,'axle-cap',set.bolts,alloy);
    mount(rim,'hub-holes',set.bores,graphite);
  }
  // Leg lengths follow the hull's height, forks the tyre they hold.
  const w = g.wheelWidth/2, v = g.thirdWheelWidth/2;
  const { length: l, height: h, noseWheel: n } = fit;
  const y = g.thirdAxleY;
  if (model.thirdWheelId==='tail') fitTailWheel(model);
  else {
    // All fork pieces belong to the steering pivot. Its bearing and its tyre share an axis.
    const fork = steer.getObjectByName('noseLeg') as Mesh;
    const legs = [rod([-.012*l,-.038*h,0],[-.007*l,y+.032*n,0],.0065*n,.006*n)];
    const hardware = [rod([-.011*l,-.044*h,0],[-.006*l,y+.031*n,0],.0047*n)];
    for(let i=0;i<5;i++) {
      const top = -.049-i*.0024;
      hardware.push(rod([(-.01+i*.00048)*l,top*h,0],[(-.0097+i*.00048)*l,(top-.0013)*h,0],.00695*n));
    }
    for(const s of [-1,1]){
      legs.push(rod([-.007*l,y+.033*n,0],[-.006*l,y+.029*n,s*(v+.002)],.0042*n));
      legs.push(rod([-.006*l,y+.029*n,s*(v+.002)],[0,y,s*(v+.002)],.0039*n,.003*n));
      hardware.push(rod([0,y,s*v],[0,y,s*(v+.006*n)],.0028*n,.0028*n,6));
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
    const leg = rod([x-.002,-.034*h,s*.038*fit.width],[x,axle,near],.0033*l,.0024*l);
    leg.translate(-x,0,0).scale(2.8,1,1).translate(x,0,0);
    mains.push(leg,rod([x,axle,near-s*.002],[x,axle,s*g.halfTrack],.0033*l));
    mains.push(rod([x,-.034*h,s*.032*fit.width],[x,-.043*h,s*.045*fit.width],.008*l,.007*l));
    // One streamlined lift strut per side, anchored inside the skin at both ends.
    const at = (px: number, py: number, pz: number): Point =>
      [fit.long(px),py*h,s*pz*(pz>.1 ? fit.span : fit.width)];
    const foot = at(.056,-.024,.054), tip = at(-.018,.094,.3355);
    struts.push(rod(foot,tip,.0035*l,.0029*l,12),
      rod(at(.06,-.023,.049),at(.054,-.023,.061),.005*l),
      rod(at(-.016,.086,.321),tip,.0046*l));
  }
  parts.mainGear.geometry = mergeGeometries(mains);
  parts.mainGear.material = alloy;
  parts.wingStruts.geometry = mergeGeometries(struts);
  parts.wingStruts.material = standard(0xdedbd4,.41,.36);
}

/** The shared rotor assumes the 1220's spinner. Fit it to another propeller. */
function fitSpinner(model: AirframeModel, fit: RangerFit): void {
  const { propeller, dimensions: { noseX, propeller: p } } = model;
  const part = (name: string) => (propeller.getObjectByName(name) as Mesh).geometry;
  const bore = 1.25;
  part('spinner').scale((noseX-p.stationX)/(2*p.hubLength),bore,bore);
  part('spinner-bolts').scale(fit.prop,fit.prop*bore,fit.prop*bore);
  part('backplate').scale(fit.prop,fit.prop*bore,fit.prop*bore);
}

/** Build on the common flight rig. One photographic finish serves the three Rangers,
 * drawn on the 1220 and fitted to the other two,
 * and tools/fit can still reproduce the original reference model with buildAirframe. */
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
  const fit = rangerFit(d);
  // The largest size leaves the factory with flaps. On any other they are the kit's.
  const large = d.profile === RANGER_1800_PROFILE;
  const kit = !large && model.flaps !== undefined;
  p.fuselage.geometry = hull(d,fit);
  if (large) cutWing(model);
  const moving = kit ? fitFlapKit(model,d.fuselageWidth/2+.004*fit.width) : model;
  paintRanger('body',fit.paint?.body,p.fuselage);
  paintRanger(large ? 'cutWing' : 'wing',fit.paint?.wing,p.wing,p.aileronLeft,p.aileronRight,
    ...(model.flaps ? [model.flaps.left,model.flaps.right] : []));
  paintRanger('tail',fit.paint?.tail,p.tailplane,p.elevator);
  dorsal(model,fit);
  rotor(model);
  if (!fit.drawn) fitSpinner(model,fit);
  undercarriage(model,fit);
  const finished = large ? largeFittings(moving,fit) : moving;
  // Clear the underside of the high wing and stay inside the front glass.
  return { ...finished, cockpitSeat: new Vector3(fit.long(-.012),.076*fit.height,0) };
}
