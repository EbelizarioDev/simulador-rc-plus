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
  const c = d.cabin, front = d.propeller.stationX, hood = .052;
  const sections: [number, number, number, number, number, number][] = [
    [front - .011, .001, .001, -.001, 1, 0],
  ];
  // One smooth cowl. The flat face with the intakes rolls into the sides over 22 mm, and
  // from there the hood climbs steadily to the foot of the windscreen.
  const face = front - .0112, length = face - c.frontX;
  for (const depth of [0,.0004,.0014,.003,.0052,.008,.0114,.0152,.019,.022,.034,.048,.064,.08,.096,length-.0006]) {
    const t = depth/length;
    const roll = depth < .022 ? 1-Math.sqrt(1-(1-depth/.022)**2) : 0;
    sections.push([face-depth, .0565+.0055*t-.0135*roll, .0345+(hood-.0345)*t**.85-.0095*roll,
      -.0585-.0145*t+.0105*roll, .62-.20*t, 0]);
  }
  // The drawing has few stations where the roof comes down to the spine. Fill those in.
  const stations: { x: number; top: number; low: number; wide: number }[] = [];
  for (const s of d.stations) {
    if (!('topToLength' in s)) continue;
    const next = { x: d.noseX - s.t * d.length, top: s.topToLength * d.length,
      low: s.bottomToLength * d.length, wide: s.halfWidthToLength * d.length };
    const last = stations.at(-1);
    const extra = last && last.x < c.roofFrontX && next.x > c.rearX - .001 ? Math.floor((last.x-next.x)/.011) : 0;
    for (let i = 1; i <= extra; i++) {
      const t = i/(extra+1), mix = (a: number, b: number) => a+(b-a)*t;
      stations.push({ x: mix(last!.x,next.x), top: mix(last!.top,next.top),
        low: mix(last!.low,next.low), wide: mix(last!.wide,next.wide) });
    }
    stations.push(next);
  }
  for (const station of stations) {
    const { x } = station;
    let { top, low, wide } = station;
    if (x > c.frontX + .0001) continue;
    // The three-view includes the small external fitting on the left longeron.
    // Interpolate the skin past it so it doesn't become a bulge on both sides.
    if (x < -.512 && x > -.534) wide = .02835;
    // Ease the belly into the gear mount. The stations originally included the
    // depth of the external struts.
    if (x > c.frontX - .0001) {
      low = -.073;
      wide = .062;
    } else if (x > -.072) {
      const t = Math.min(1,(c.frontX-x)/.09);
      wide = .062 + .0072 * t*(2-t);
      low = -.074 - .003*Math.sin((c.frontX-x)*13);
    }
    if (x <= -.072 && x > -.16) low = -.074 + .003*(-.072-x)/.088;
    // One fair taper from the cabin to the tail, past the measured strut fittings.
    if (x < -.1 && x > c.rearX - .001) {
      const t = (-.1-x)/(-.1-c.rearX);
      wide = .069 - .018*t*t*(3-2*t)*.6 - .018*t*.4;
    }
    let slope = 0;
    if (x <= c.frontX && x >= c.rearX) {
      slope = Math.min(1, (c.frontX - x) / c.frontRun, (x - c.rearX) / c.rearRun);
      const foot = x > c.roofFrontX ? hood : c.deckRearY;
      // The roof rolls over into the spine instead of breaking at a corner.
      const rise = x < c.roofRearX ? slope*slope*(3-2*slope)*.55 + slope*.45 : slope;
      top = foot + rise * (c.roofY - foot);
    }
    // Square in the cabin, softening gradually behind it.
    const round = x > c.frontX - .0001 ? .42
      : .38 + .26*Math.min(1,Math.max(0,(c.roofRearX-x)/.15));
    sections.push([x, wide, top, low, round, .12 * slope]);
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

/** Tundra tyres with dished sides, a white outer cap and a bare inboard axle. */
function wheels(model: AirframeModel): void {
  const g = model.dimensions.gear;
  const r = g.wheelRadius, w = g.wheelWidth / 2;
  const rubber = standard(0x202026, .63);
  rubber.customProgramCacheKey = () => 'cub-balloon';
  rubber.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 tyre;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n tyre = position;');
    shader.fragmentShader = 'varying vec3 tyre;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `
        float r = length(tyre.xy);
        float w = max(.00011,fwidth(r));
        float seam = 1.-smoothstep(.00015,.00035+w,abs(r-.067));
        float parting = 1.-smoothstep(.00028,.0006+fwidth(tyre.z),abs(tyre.z));
        float grain = sin(1600.*tyre.x)*sin(1190.*tyre.y);
        diffuseColor.rgb *= 1.+.34*seam+.19*parting+.08*grain*(1.-smoothstep(.001,.003,w));
      `);
  };
  const steel = standard(0xacb1b3, .35, .65);
  const white = standard(0xf5f5f1,.4,.05);
  const tyre = turn([
    [.196,-.748],[.216,-.76],[.222,-.79],[.31,-.847],[.51,-.956],[.65,-.998],
    [.76,-.989],[.838,-.94],[.86,-.90],[.93,-.757],[.977,-.53],[.993,-.29],
    [1,-.03],[.994,0],[1,.03],[.993,.29],[.977,.53],[.93,.757],[.86,.90],
    [.838,.94],[.76,.989],[.65,.998],[.51,.956],[.31,.847],[.222,.79],
    [.216,.76],[.196,.748],[.196,-.748],
  ], r, w);
  const hub = turn([[0,-.75],[.101,-.75],[.169,-.73],[.207,-.77],[.207,.77],
    [.169,.73],[.101,.75],[0,.75]],r,w);
  for (const id of ['mainLeft', 'mainRight'] as const) {
    const wheel = model.wheels[id], rim = model.wheelHubs[id];
    const s = id === 'mainLeft' ? -1 : 1;
    wheel.geometry = tyre;
    wheel.material = rubber;
    rim.geometry = hub;
    rim.material = steel;
    mount(rim,'outer-cap',rod([0,0,s*w*.74],[0,0,s*w*.82],.0161,.0151,36),white);
    mount(rim,'axle-nut',rod([0,0,-s*w*.74],[0,0,-s*w],.006,.0057,6),steel);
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
  leg.material = steel;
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
    struts.push(rod([.115,-.068,s*.049], axle,.005,.0044), rod([-.045,-.069,s*.054],axle,.0045,.004));
    hardware.push(rod(axle,[g.mainStationX,g.axleY,s*g.halfTrack],.006),
      rod([.092,-.069,s*.055],[.13,-.068,s*.055],.006,.006,8));
    const springA = new Vector3(.082,-.098,s*.016), springB = new Vector3(...axle);
    shock(springA,springB,bars,hardware);
    bars.push(rod([.106,-.071,s*.046],[.082,-.098,s*.016],.0035));
    const tipY = d.wing.midPlaneY - .001;
    for (const [foot, tip] of [[.018,.041],[-.015,-.067]] as const) {
      const end: Point = [tip,tipY,s*.517];
      const lower: Point = [foot,-.054,s*.063];
      const mid = new Vector3(...lower).lerp(new Vector3(...end),.5);
      struts.push(rod(lower,end,.0044,.0038),rod(mid.toArray(),[tip,tipY,mid.z],.0021));
      // The clamps are moulded in the same white nylon as the struts.
      struts.push(rod([tip-.012,tipY-.006,s*.517],[tip+.012,tipY-.006,s*.517],.005),
        rod([foot,-.054,s*.054],[foot,-.054,s*.073],.006),
        rod([mid.x,mid.y,mid.z-.006],[mid.x,mid.y,mid.z+.006],.0052));
    }
    struts.push(rod([-.041,.040,s*.29],[.0295,.040,s*.29],.002));
    hardware.push(new BoxGeometry(.012,.006,.009).translate(-.669,.093,s*.003));
    // Tension wires meet the fixed part of the horizontal stabilizer, ahead of the hinge.
    hardware.push(rod([-.668,.093,0],[-.649,.005,s*.163],.0007,.0007,6),
      rod([-.658,-.006,0],[-.649,-.005,s*.163],.00065,.00065,6));
    // Recessed lamps in the black leading edge.
    bars.push(rod([.073,d.wing.midPlaneY,s*.59],[.083,d.wing.midPlaneY,s*.59],.0066));
    const lens = standard(0xfff9dd,.24,.12);
    lens.emissive.setHex(0xfff5c5);
    lens.emissiveIntensity = 1.8;
    mount(model.group,'landing-light',rod([.083,d.wing.midPlaneY,s*.59],[.084,d.wing.midPlaneY,s*.59],.0053),lens);
  }
  bars.push(rod([.082,-.098,-.023],[.082,-.098,.023],.0058));
  parts.mainGear.geometry = mergeGeometries(bars);
  parts.mainGear.material = black;
  parts.wingStruts.geometry = mergeGeometries(struts);
  parts.wingStruts.material = standard(0xf4f3f1, .49, .13);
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
