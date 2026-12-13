import { BoxGeometry, CatmullRomCurve3, TubeGeometry, Vector3, type BufferGeometry, type Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import type { AirframeDimensions } from './geometry';
import { loft, mount, rod, rotor, standard, turn, TAU, type Point } from './model-parts';
import { paintCub } from './cub-skin';
import { cubLinkage } from './cub-linkage';
import { cubWing } from './cub-wing';

/** Keep the measured PA-18 stations from the project's three-view. Through the
 * greenhouse, lift the crown to the cabin roof and taper the sides into one shell.
 * The spinner is a separate rotating part, with its tip at the declared nose station. */
function fuselage(d: AirframeDimensions): BufferGeometry {
  const c = d.cabin, front = d.propeller.stationX;
  const sections: [number, number, number, number, number, number][] = [
    [front - .011, .001, .001, -.001, 1, 0],
    [front - .0115, .046, .022, -.059, .8, 0],
  ];
  for (const s of d.stations) {
    if (!('topToLength' in s)) continue;
    const x = d.noseX - s.t * d.length;
    let top = s.topToLength * d.length;
    const low = s.bottomToLength * d.length;
    let wide = s.halfWidthToLength * d.length;
    // The three-view includes the small external fitting on the left longeron.
    // Interpolate the skin past it so it doesn't become a bulge on both sides.
    if (x < -.512 && x > -.534) wide = .02835;
    if (x > .095 && x < .177) wide = .061 + .008 * (.177-x)/.082;
    if (x < -.161 && x > -.19) wide = .054 + .014 * (x+.19)/.029;
    let slope = 0;
    if (x <= c.frontX && x >= c.rearX) {
      slope = Math.min(1, (c.frontX - x) / c.frontRun, (x - c.rearX) / c.rearRun);
      const foot = x > c.roofFrontX ? c.deckFrontY : c.deckRearY;
      top = foot + slope * (c.roofY - foot);
    }
    const round = x > c.frontX ? .78 : x < c.rearX ? .64 : .41;
    sections.push([Math.min(x, front - .015), wide, top, low, round, .18 * slope]);
  }
  // Close the thin back face under the fin instead of leaving a hole at the tailpost.
  sections.push([d.tailX, .0001, .041, .040, 1, 0]);
  const power = (n: number, p: number) => Math.sign(n) * Math.pow(Math.abs(n),p);
  return loft(sections.length, 48, (i, a) => {
    const [x, width, high, low, round, taper] = sections[i]!;
    const t = (.5 + .5 * power(Math.cos(a),round));
    return [x, low + (high - low) * t, width * power(Math.sin(a),round) * (1 - taper * t ** 4)];
  });
}

/** Balloon tyres and recessed pressed-metal hubs turn on the existing wheel pivots. */
function wheels(model: AirframeModel): void {
  const g = model.dimensions.gear;
  const r = g.wheelRadius, w = g.wheelWidth / 2;
  const rubber = standard(0x25262a, .93);
  rubber.customProgramCacheKey = () => 'cub-balloon';
  rubber.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 tyre;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n tyre = position;');
    shader.fragmentShader = 'varying vec3 tyre;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `
        float r = length(tyre.xy);
        float w = max(.00011,fwidth(r));
        float ring = min(abs(r-.040),abs(r-.0505));
        float seam = 1.-smoothstep(.00025,.00035+w,ring);
        float tread = sin(64.*atan(tyre.x,tyre.y)+190.*abs(tyre.z));
        diffuseColor.rgb *= 1.+.5*seam+.094*tread*smoothstep(.07,.078,r)*(1.-smoothstep(.001,.005,w));
      `);
  };
  const steel = standard(0xacb1b3, .35, .65);
  const graphite = standard(0x32373d, .45, .44);
  const tyre = turn([
    [.35,-.87],[.413,-.926],[.439,-.927],[.447,-.943],[.47,-.948],[.51,-.935],
    [.60,-.98],[.74,-1],[.85,-.926],[.924,-.77],[.977,-.53],[.99,-.35],
    [.982,-.32],[.993,-.29],[1,0],[.993,.29],[.982,.32],[.99,.35],
    [.977,.53],[.924,.77],[.85,.926],[.74,1],[.60,.98],[.51,.935],[.47,.948],
    [.447,.943],[.439,.927],[.413,.926],[.35,.87],[.35,-.87],
  ], r, w);
  const hub = turn([
    [0,-1],[.077,-.998],[.1,-.93],[.13,-.87],[.29,-.75],[.34,-.91],[.366,-.96],
    [.391,-.95],[.39,.95],[.366,.96],[.34,.91],[.29,.75],[.13,.87],[.1,.93],
    [.077,.998],[0,1],
  ], r, w);
  const bolts: BufferGeometry[] = [], recesses: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    bolts.push(rod([0,0,side*w],[0,0,side*(w+.004)],.0048,.0046,6));
    recesses.push(rod([0,0,side*(w+.004)],[0,0,side*(w+.005)],.0027,.0027,8));
    for (let j = 0; j < 6; j++) {
      const x = .016 * Math.cos(TAU * j / 6), y = .016 * Math.sin(TAU * j / 6);
      recesses.push(rod([x,y,side*.028],[x,y,side*.0306],.0039,.0038,12));
      bolts.push(rod([x,y,side*.0306],[x,y,side*.0319],.0024,.0024,6));
    }
  }
  const boltsGeometry = mergeGeometries(bolts), holes = mergeGeometries(recesses);
  for (const id of ['mainLeft', 'mainRight'] as const) {
    const wheel = model.wheels[id], rim = model.wheelHubs[id];
    wheel.geometry = tyre;
    wheel.material = rubber;
    rim.geometry = hub;
    rim.material = steel;
    mount(rim, 'axle-inserts', holes, graphite);
    mount(rim, 'wheel-nuts', boltsGeometry, steel);
  }
  // The tail fork belongs to the steering pivot. Its axle doesn't move with the springs.
  const leg = model.steer.getObjectByName('tailLeg') as Mesh;
  const fork = [rod([.034,.015,0],[.013,-.01,0],.0048,.0042)];
  for (const s of [-1,1]) {
    fork.push(rod([.013,-.01,0],[.01,-.016,s*.012],.0036),
      rod([.01,-.016,s*.012],[0,g.thirdAxleY,s*.012],.0031),
      rod([0,g.thirdAxleY,s*.009],[0,g.thirdAxleY,s*.015],.0027,.0027,6));
  }
  leg.geometry = mergeGeometries(fork);
  leg.material = graphite;
  model.thirdWheel.material = rubber;
  model.thirdWheelHub.material = steel;
}

/** A continuous spring and two retaining collars on the actual strut axis. */
function shock(start: Vector3, end: Vector3, dark: BufferGeometry[], steel: BufferGeometry[]): void {
  const axis = end.clone().sub(start).normalize();
  const u = new Vector3(1,0,0).cross(axis).normalize();
  const v = axis.clone().cross(u);
  const points: Vector3[] = [];
  const along = (t: number) => new Vector3().lerpVectors(start,end,t);
  for (let j = 0; j <= 96; j++) {
    const angle = j*TAU/8;
    points.push(along(.236+.41*j/96)
      .addScaledVector(u,.0049*Math.cos(angle)).addScaledVector(v,.0049*Math.sin(angle)));
  }
  dark.push(new TubeGeometry(new CatmullRomCurve3(points), 96,.00105,5,false));
  steel.push(rod(start.toArray(),end.toArray(),.0026),
    rod(along(.19).toArray(),along(.236).toArray(),.0065),
    rod(along(.646).toArray(),along(.689).toArray(),.0065));
}

/** Braced gear, wing struts and stabilizer wires. These describe the visible
 * assembly. All three contact points and the hinge axes belong to the core. */
function structure(model: AirframeModel): void {
  const { dimensions: d, parts } = model;
  const g = d.gear;
  const black = standard(0x242930, .53, .19);
  const mill = standard(0xadb4b8, .38, .58);
  const bars: BufferGeometry[] = [], hardware: BufferGeometry[] = [], struts: BufferGeometry[] = [];
  for (const s of [-1,1]) {
    const axle: Point = [g.mainStationX, g.axleY, s*(g.halfTrack - g.wheelWidth * .55)];
    bars.push(rod([.115,-.068,s*.049], axle,.006,.0044), rod([-.045,-.069,s*.054],axle,.0055,.004));
    hardware.push(rod(axle,[g.mainStationX,g.axleY,s*g.halfTrack],.006),
      rod([.092,-.069,s*.055],[.13,-.068,s*.055],.006,.006,8));
    const springA = new Vector3(.082,-.098,s*.016), springB = new Vector3(...axle);
    shock(springA,springB,bars,hardware);
    bars.push(rod([.106,-.071,s*.046],[.082,-.098,s*.016],.0035));
    const tipY = d.wing.midPlaneY - .001;
    for (const [foot, tip] of [[.021,.041],[-.026,-.061]] as const) {
      const end: Point = [tip,tipY,s*.517];
      const lower: Point = [foot,-.054,s*.063];
      const mid = new Vector3(...lower).lerp(new Vector3(...end),.5);
      struts.push(rod(lower,end,.0047,.0039),rod(mid.toArray(),[tip,tipY,mid.z],.0021));
      hardware.push(rod([tip-.012,tipY-.006,s*.517],[tip+.012,tipY-.006,s*.517],.005),
        rod([foot,-.054,s*.054],[foot,-.054,s*.073],.006),
        rod([mid.x,mid.y,mid.z-.006],[mid.x,mid.y,mid.z+.006],.0052));
    }
    struts.push(rod([-.0435,.040,s*.29],[.031,.040,s*.29],.002));
    // Cabin step, flush latch and hinged door hardware.
    bars.push(rod([-.074,-.062,s*.052],[-.073,-.083,s*.090],.002),
      rod([-.128,-.057,s*.052],[-.13,-.083,s*.090],.002),
      new BoxGeometry(.068,.004,.013).translate(-.101,-.083,s*.089));
    hardware.push(rod([-.031,.026,s*.067],[-.031,.026,s*.074],.0028),
      rod([-.031,.026,s*.073],[-.012,.026,s*.073],.002),
      new BoxGeometry(.017,.009,.013).translate(-.682,.127,s*.003));
    // Two short horizontal baffles behind the spinner on each intake.
    for (const y of [-.013,-.005]) {
      hardware.push(rod([.2857,y,s*.027],[.2851,y,s*.049],.0008,.0008,6));
    }
    for (const x of [-.143,-.034,.036]) {
      const top = x < -.1 ? .140 : .151;
      hardware.push(rod([x,top-.004,s*.063],[x,top+.001,s*.063],.0029,.0029,8));
    }
    // Tension wires meet the fixed part of the horizontal stabilizer, ahead of the hinge.
    for (const x of [-.621,-.673]) {
      hardware.push(rod([-.682,.127,0],[x,.005,s*.163],.0008,.0008,6),
        rod([-.666,-.012,0],[x,-.005,s*.163],.00066,.00066,6));
    }
    // Exhaust pipes and wing landing light surrounds.
    bars.push(rod([.195,-.055,s*.032],[.174,-.091,s*.043],.0068,.0061),
      rod([.073,d.wing.midPlaneY,s*.59],[.083,d.wing.midPlaneY,s*.59],.0066));
    const lens = standard(0xfff9dd,.24,.12);
    lens.emissive.setHex(0xfff5c5);
    lens.emissiveIntensity = 1.8;
    mount(model.group,'landing-light',rod([.083,d.wing.midPlaneY,s*.59],[.084,d.wing.midPlaneY,s*.59],.0053),lens);
  }
  bars.push(rod([.082,-.098,-.023],[.082,-.098,.023],.0058));
  parts.mainGear.geometry = mergeGeometries(bars);
  parts.mainGear.material = black;
  parts.wingStruts.geometry = mergeGeometries(struts);
  parts.wingStruts.material = black;
  parts.externalHardware.geometry = mergeGeometries(hardware);
  parts.externalHardware.material = mill;
}

export function finishCub(model: AirframeModel): AirframeModel {
  const { parts, dimensions, flaps } = model;
  for (const part of [parts.cabin, parts.canopy, parts.canopyFrame, parts.fuselageStripe,
    parts.panelLines, parts.wingTipCheckers]) part.visible = false;
  parts.fuselage.geometry = fuselage(dimensions);
  cubWing(model);
  // At 846 mm from the centreline the rounded tip has already swept back.
  // Keep the nominal span while seating the lenses on the tip chord.
  const tipX = dimensions.wing.leadingEdgeX - dimensions.wing.rootChord / 2;
  parts.navLightLeft.position.x = parts.navLightRight.position.x = tipX;
  const classic = { value: false };
  paintCub(classic,'body', parts.fuselage);
  paintCub(classic,'wing', parts.wing, parts.aileronLeft, parts.aileronRight,
    ...(flaps ? [flaps.left, flaps.right] : []));
  paintCub(classic,'tail', parts.fin, parts.rudder, parts.tailplane, parts.elevator);
  rotor(model);
  wheels(model);
  structure(model);
  const followHinges = cubLinkage(model);
  return {
    ...model, cockpitSeat: new Vector3(.008,.104,0),
    setClassicPaint(enabled) { classic.value = enabled; },
    update(state, dt, controls) {
      model.update(state,dt,controls);
      followHinges();
    },
  };
}
