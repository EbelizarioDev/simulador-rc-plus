import {
  BoxGeometry, CatmullRomCurve3, DoubleSide, Group, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TubeGeometry,
  Vector3, type BufferGeometry, type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Aircraft } from '../core/aircraft';
import { gearAt } from '../core/gear';
import type { AirframeModel } from './airframe';
import { local, section, skinAt, type PanelStyle } from './cub-wing';
import { panelPlanformAt, type PanelDimensions } from './geometry';
import { loft, mount, rod, rotor, standard, TAU, turn, type Point } from './model-parts';
import { MustangPaint } from './mustang-paint';
import { layHinge } from './ranger-shapes';

/**
 * The P-51D, drawn once in the metres of the 1450 mm model and scaled to the 800.
 *
 * Stations and heights are read off the side view in the 1450's manual (figure 76), widths and outlines
 * off its plan (figure 77), and the details off the maker's photographs: x runs forward from the CG, y up
 * from the thrust line and z to the right.
 */
const LENGTH = 1.24, NOSE = .424;

/** One geometry out of several, whatever each was made by. The paint needs no texture coordinates. */
function join(parts: readonly BufferGeometry[]): BufferGeometry {
  for (const part of parts) part.deleteAttribute('uv');
  const loose = parts.some(({ index }) => index === null);
  return mergeGeometries(parts.map((part) => loose && part.index ? part.toNonIndexed() : part));
}

const power = (n: number, p: number) => Math.sign(n) * Math.abs(n) ** p;
const smooth = (t: number) => { const s = Math.min(1, Math.max(0, t)); return s * s * (3 - 2 * s); };

/** Station, half width, crown, keel, the height of the widest point, and how square the lower half is. */
type Rib = readonly [x: number, half: number, top: number, low: number, wide: number, square: number];
const HULL: readonly Rib[] = [
  [.3322, .0445, .0462, -.0440, 0, 1], [.3305, .0455, .0475, -.0475, 0, 1], [.322, .0466, .0505, -.0560, -.001, .98],
  [.305, .0478, .0545, -.0680, -.003, .94], [.280, .0492, .0592, -.0800, -.006, .88], [.248, .0505, .0640, -.0890, -.010, .82],
  [.205, .0518, .0695, -.0970, -.014, .78], [.150, .0535, .0752, -.1030, -.018, .74], [.095, .0550, .0785, -.1065, -.021, .72],
  [.035, .0565, .0803, -.1080, -.022, .72], [-.025, .0572, .0805, -.1080, -.022, .72], [-.034, .0572, .0640, -.1080, -.022, .72],
  [-.040, .0572, .0520, -.1080, -.022, .72], [-.090, .0570, .0505, -.1070, -.022, .72], [-.150, .0560, .0520, -.1040, -.021, .72],
  [-.210, .0540, .0560, -.0990, -.018, .74], [-.262, .0515, .0640, -.0945, -.014, .76], [-.288, .0498, .0770, -.0930, -.010, .78],
  [-.330, .0470, .0738, -.0900, -.006, .80], [-.393, .0420, .0675, -.0830, 0, .82], [-.440, .0380, .0622, -.0750, .004, .84],
  [-.486, .0335, .0578, -.0635, .008, .86], [-.545, .0275, .0535, -.0545, .012, .88], [-.610, .0205, .0500, -.0450, .015, .9],
  [-.670, .0140, .0465, -.0360, .016, .92], [-.715, .0090, .0430, -.0295, .015, .95], [-.727, .0078, .0420, -.0280, .015, .95],
  [-.7272, .0002, .0100, .0060, .008, 1],
];

function hull(): BufferGeometry {
  return loft(HULL.length, 64, (i, a) => {
    const [x, half, top, low, wide, square] = HULL[i]!;
    const c = Math.cos(a), s = Math.sin(a);
    // Rounded shoulders over nearly flat sides. The cockpit's floor is flat.
    const crown = x < -.030 && x > -.270 ? .42 : .9;
    return [x, c > 0 ? wide + (top - wide) * power(c, crown) : wide + (wide - low) * power(c, square),
      half * power(s, c > 0 ? .86 : .78)];
  });
}

/** The radiator's deep housing under the wing, with its lip and the mouth it is hollow behind. */
const SCOOP: readonly (readonly [x: number, half: number, top: number, low: number])[] = [
  [-0.1500, 0.0350, -0.1165, -0.1350], [-0.1220, 0.0385, -0.1150, -0.1385], [-0.1125, 0.0405, -0.1135, -0.1405], [-0.1115, 0.0420, -0.1122, -0.1420],
  [-0.1160, 0.0438, -0.1110, -0.1438], [-0.1350, 0.0456, -0.1080, -0.1452], [-0.1900, 0.0470, -0.0960, -0.1455], [-0.2500, 0.0464, -0.0880, -0.1438],
  [-0.3000, 0.0440, -0.0820, -0.1385], [-0.3450, 0.0405, -0.0780, -0.1300], [-0.3930, 0.0360, -0.0730, -0.1170], [-0.4400, 0.0300, -0.0670, -0.0965],
  [-0.4860, 0.0262, -0.0580, -0.0785], [-0.5200, 0.0235, -0.0500, -0.0640],
];
function scoop(): BufferGeometry {
  return loft(SCOOP.length, 40, (i, a) => {
    const [x, half, top, low] = SCOOP[i]!;
    return [x, (top + low) / 2 + (top - low) / 2 * power(Math.cos(a), .55), half * power(Math.sin(a), .5)];
  });
}

/** The fairing that carries the wing's upper skin into the side of the fuselage and past its trailing edge. */
function fillet(side: number, wing: PanelDimensions, style: PanelStyle, k: number, dx: number): BufferGeometry {
  const at = [.112, .098, .070, .030, -.020, -.080, -.140, -.190, -.230, -.262, -.290, -.312];
  return loft(at.length, 14, (i, a) => {
    const x = at[i]!, t = i / (at.length - 1);
    // Out along the wing and up along the side: more of both towards the trailing edge.
    const out = .0125 + .020 * smooth(t * 1.5), up = .010 + .024 * smooth(t * 1.7);
    const z0 = .0525 - .022 * Math.max(0, (t - .55) / .45), fade = i === 0 ? .1 : 1 - .72 * Math.max(0, (t - .62) / .38) ** 1.4;
    const inside = Math.max(x, -.236);
    const { middle, half } = skinAt(wing, style, inside * k + dx, (z0 + out) * k);
    const y0 = (middle + half) / k - .0006 + .045 * Math.max(0, -.236 - x);
    const j = a / TAU * 14;
    if (j > 8.5) return [x, y0 - .008, side * (z0 - .012)];
    const c = j / 8;
    // Concave: a quarter circle seen from outside.
    const u = 1 - Math.sin(c * Math.PI / 2), v = 1 - Math.cos(c * Math.PI / 2);
    return [x, y0 + up * fade * u, side * (z0 + out * fade * v)];
  });
}

const FIN: readonly (readonly [y: number, front: number, half: number])[] = [
  [.040, -.470, .0040], [.0585, -.482, .0036], [.0660, -.532, .0042], [.0770, -.585, .0052], [.0900, -.632, .0070], [.1050, -.6455, .0082],
  [.1400, -.6640, .0084], [.1750, -.6790, .0078], [.2020, -.6905, .0070], [.2120, -.6990, .0058], [.2165, -.7085, .0036], [.2180, -.7200, .0010],
];
const RUDDER: readonly (readonly [y: number, rear: number, half: number])[] = [
  [-.0290, -.742, .0020], [-.0270, -.768, .0050], [-.0180, -.793, .0066], [-.0050, -.808, .0074], [.0120, -.8150, .0078], [.0300, -.8160, .0082],
  [.0700, -.8090, .0084], [.1100, -.8010, .0084], [.1500, -.7930, .0082], [.1900, -.7850, .0074], [.2070, -.7810, .0062], [.2150, -.7745, .0040], [.2180, -.7600, .0010],
];
const HINGE_X = -.727;

function fin(): BufferGeometry {
  return loft(FIN.length, 30, (i, a) => {
    const [y, front, half] = FIN[i]!, f = .5 + .5 * Math.cos(a);
    return [HINGE_X + .0008 + (front - HINGE_X) * f, y, power(Math.sin(a), .5) * half * Math.min(1, .25 + 1.35 * (1 - f))];
  });
}
function rudder(): BufferGeometry {
  return loft(RUDDER.length, 30, (i, a) => {
    const [y, rear, half] = RUDDER[i]!, f = .5 + .5 * Math.cos(a);
    return [(rear - HINGE_X) * (1 - f), y, power(Math.sin(a), .5) * half * (1 - .82 * (1 - f) ** 1.2)];
  });
}

/** One paddle blade, or the painted end of it. */
function blade(p: { radius: number; pitch: number }, from: number, to: number, grow = 1): BufferGeometry {
  const outline = [[.16, .30], [.24, .44], [.34, .66], [.46, .86], [.58, .97], [.70, 1], [.80, .98], [.88, .92], [.93, .82], [.965, .64], [.985, .44], [.996, .22], [1, .02]] as const;
  const chordAt = (f: number) => {
    const i = Math.max(1, outline.findIndex(([at]) => at >= f)), [a, u] = outline[i - 1]!, [b, v] = outline[i]!;
    return u + (v - u) * Math.min(1, Math.max(0, (f - a) / (b - a)));
  };
  const rows = [from, ...outline.map(([f]) => f).filter((f) => f > from + .004 && f < to - .0005), to];
  return loft(rows.length, 16, (i, theta) => {
    const f = rows[i]!, r = f * p.radius, angle = Math.atan2(p.pitch * 1.15, TAU * r);
    const w = chordAt(f), chord = .082 * p.radius * w * Math.sin(theta) * grow;
    const thick = .017 * p.radius * Math.cos(theta) * (1.25 - f) * Math.sqrt(w) * grow;
    return [thick * Math.cos(angle) + chord * Math.sin(angle), r, chord * Math.cos(angle) - thick * Math.sin(angle)];
  });
}

/** A flat plate with a thickness, from an outline of its own two axes. */
function plate(outline: readonly (readonly [number, number])[], thick: number, place: (u: number, v: number, w: number) => Point): BufferGeometry {
  const cu = outline.reduce((s, [u]) => s + u / outline.length, 0), cv = outline.reduce((s, [, v]) => s + v / outline.length, 0);
  const ring = [[0, -.5], [1, -.5], [1, .5], [0, .5]] as const;
  return loft(ring.length, outline.length, (i, a) => {
    const [u, v] = outline[Math.round(a / TAU * outline.length) % outline.length]!, [share, w] = ring[i]!;
    return place(cu + (u - cu) * Math.max(.001, share), cv + (v - cv) * Math.max(.001, share), w * thick);
  });
}

export function finishMustang(model: AirframeModel, aircraft: Aircraft): AirframeModel {
  const { group, dimensions: d, parts: p, flaps } = model;
  const k = d.length / LENGTH, dx = d.noseX - NOSE * k;
  const X = (x: number) => x * k + dx;
  /** From the drawing's metres to this size's. */
  const fit = (g: BufferGeometry) => g.scale(k, k, k).translate(dx, 0, 0);
  for (const mesh of [p.cabin, p.canopy, p.canopyFrame, p.fuselageStripe, p.externalHardware, p.panelLines, p.wingStruts, p.wingTipCheckers]) {
    mesh.visible = false;
  }
  const small = flaps === undefined, folding = aircraft.gear.retract !== undefined;
  const paint = new MustangPaint(k, dx);
  const dark = standard(0x17191b, .62, .1), steel = standard(0xb9bec2, .3, .75), black = standard(0x0e0f10, .85);

  p.fuselage.geometry = fit(hull());
  const housing = mount(group, 'scoop', fit(scoop()), dark);

  // The wing: one kinked panel with its flaps and ailerons cut out along straight hinges.
  const wing = d.wing, semi = wing.span / 2, rise = Math.tan(wing.dihedralRad ?? 0);
  const style: PanelStyle = {
    edge: .0007 * k, half: .0325 * k, camber: .0030 * k, scallop: false,
    rise: (z) => rise * z, swell: (z) => (1 - .56 * z / semi) * (z > .974 * semi ? 1 - .5 * ((z / semi - .974) / .026) ** 2 : 1),
  };
  const rear = (z: number) => { const { leadingX, chord } = panelPlanformAt(wing, z); return leadingX - chord; };
  const strip = (s: number, from: number, to: number, pitch: number) => {
    const steps = Math.max(1, Math.ceil((to - from) / pitch));
    const ribs = Array.from({ length: steps + 1 }, (_, i) => from + (to - from) * i / steps);
    for (const { u } of wing.planform!) if (u * semi > from + .001 && u * semi < to - .001) ribs.push(u * semi);
    ribs.sort((a, b) => a - b);
    return s < 0 ? ribs.reverse().map((z) => -z) : ribs;
  };
  const inner = .062 * k, split = .58 * semi, outer = .954 * semi;
  const between = (a: number, b: number, from: number, to: number) => (z: number) => rear(z) + (a + (b - a) * (z - from) / (to - from)) * k;
  const flapHinge = between(.079, .049, inner, split), aileronHinge = between(.050, .036, split, outer);
  const fixed = [section(wing, [-inner, 0, inner], style)];
  for (const s of [-1, 1]) {
    const pair = (mesh: Mesh, from: number, to: number, hinge: (z: number) => number) => {
      fixed.push(section(wing, strip(s, from, to, .03 * k), style, { hinge, moving: false }));
      const end = (z: number) => new Vector3(hinge(z), skinAt(wing, style, hinge(z), z).middle, s * z);
      layHinge(mesh.parent as Group, end(from), end(to));
      local(mesh, section(wing, strip(s, from + .0008 * k, to - .0008 * k, .03 * k), style, { hinge, moving: true }));
    };
    if (flaps) pair(s < 0 ? flaps.left : flaps.right, inner, split, flapHinge);
    else fixed.push(section(wing, strip(s, inner, split, .03 * k), style));
    pair(s < 0 ? p.aileronLeft : p.aileronRight, split, outer, aileronHinge);
    fixed.push(section(wing, strip(s, outer, semi - .0002, .006 * k), style));
  }
  p.wing.geometry = join(fixed);
  const under = (x: number, z: number) => { const { middle, half } = skinAt(wing, style, X(x), Math.abs(z) * k); return (middle - half) / k; };
  const over = (x: number, z: number) => { const { middle, half } = skinAt(wing, style, X(x), Math.abs(z) * k); return (middle + half) / k; };
  const fairings = mount(group, 'wingFillets', join([-1, 1].map((s) => fit(fillet(s, wing, style, k, dx)))), dark);
  (fairings.material as MeshStandardMaterial).side = DoubleSide;

  // Tail.
  const tail: PanelDimensions = {
    ...d.tailplane, rootChord: .1855 * k, tipChord: .05 * k, leadingEdgeX: X(-.554), midPlaneY: .0396 * k, dihedralRad: 0,
    planform: [
      { u: 0, chordToRootChord: 1, leadingShiftToRootChord: 0 }, { u: .9, chordToRootChord: .565, leadingShiftToRootChord: .285 },
      { u: .95, chordToRootChord: .52, leadingShiftToRootChord: .310 }, { u: .98, chordToRootChord: .45, leadingShiftToRootChord: .345 },
      { u: .995, chordToRootChord: .36, leadingShiftToRootChord: .395 }, { u: 1, chordToRootChord: .28, leadingShiftToRootChord: .44 },
    ],
  };
  const reach = tail.span / 2 - .0002, elevatorHinge = X(-.672);
  const tailStyle: PanelStyle = { edge: .0005 * k, half: .0125 * k, camber: 0, scallop: false, swell: (z) => 1 - .35 * z / reach };
  const outline = [.012 * k, .05 * k, .11 * k, .17 * k, ...tail.planform!.slice(1).map(({ u }) => u * reach)];
  const mirror = [...outline].reverse().map((z) => -z);
  const cut = { hinge: elevatorHinge };
  p.tailplane.geometry = section(tail, [...mirror, 0, ...outline], tailStyle, { ...cut, moving: false });
  layHinge(p.elevator.parent as Group, new Vector3(elevatorHinge, tail.midPlaneY, 0), new Vector3(elevatorHinge, tail.midPlaneY, 1));
  local(p.elevator, join([mirror, outline].map((ribs) => section(tail, ribs, tailStyle, { ...cut, moving: true }))));
  p.fin.geometry = fit(fin());
  const post = p.rudder.parent!;
  post.position.set(X(HINGE_X), 0, 0);
  post.quaternion.identity();
  p.rudder.geometry = rudder().scale(k, k, k);

  paint.dress('body', p.fuselage, housing, fairings);
  (fairings.material as Material).side = DoubleSide;
  paint.dress('wing', p.wing, p.aileronLeft, p.aileronRight, ...(flaps ? [flaps.left, flaps.right] : []));
  paint.dress('stabilizer', p.tailplane, p.elevator);
  paint.dress('fin', p.fin, p.rudder);

  cockpit(group, fit, paint, dark, black);
  fittings(group, fit, { under, over }, dark, steel, black);

  // The nose: a long pointed spinner and four paddle blades with yellow ends.
  rotor(model);
  const { propeller } = model;
  const nose = (name: string) => propeller.getObjectByName(name) as Mesh;
  const cone = (NOSE - .3335) * k, base = .0452 * k, ahead = d.noseX - d.propeller.stationX;
  const rings = [0, .004, .015, .035, .07, .12, .19, .28, .39, .52, .66, .8, .92, 1, 1, 1];
  nose('spinner').geometry = loft(rings.length, 56, (i, a) => {
    const t = rings[i]!, last = i > 13;
    const r = last ? base * (i === 14 ? .96 : .02) : base * (1 - (1 - t) ** 1.72) ** .74;
    return [ahead - t * cone, r * Math.cos(a), r * Math.sin(a)];
  });
  nose('backplate').visible = nose('spinner-bolts').visible = false;
  paint.dress('spinner', nose('spinner'));
  const quarter = (from: number, to: number, grow?: number) =>
    join([0, 1, 2, 3].map((i) => blade(d.propeller, from, to, grow).rotateX(TAU * i / 4)));
  nose('propellerBlades').geometry = quarter(.16, .885);
  p.propellerTips.geometry = quarter(.885, 1);
  p.propellerTips.visible = true;
  (p.propellerTips.material as MeshStandardMaterial).color.setHex(0xf2cf12);
  (p.propellerTips.material as MeshStandardMaterial).side = DoubleSide;

  // Lamps where the plan has them. The 800 is sold without any, like the smallest trainer.
  const lamp = d.navLights[0]!.radius, tipZ = semi - lamp;
  for (const [light, s] of [[p.navLightLeft, -1], [p.navLightRight, 1]] as const) {
    light.visible = !small;
    light.position.set(panelPlanformAt(wing, .97 * semi).leadingX - .016 * k, wing.midPlaneY + rise * tipZ, s * tipZ);
  }
  p.navLightTail.visible = !small;
  p.navLightTail.position.set(X(-.8155) + lamp, .036 * k, 0);
  if (!small) {
    const lens = standard(0xfff6d8, .2, .1);
    lens.emissive.setHex(0xffe9a8);
    lens.emissiveIntensity = 1.2;
    const z = .345, x = .049;
    mount(group, 'landing-light', fit(rod([x - .004, wing.midPlaneY / k + rise * z, -z], [x + .0012, wing.midPlaneY / k + rise * z, -z], .0055, .0052, 20)), lens).castShadow = false;
  }

  if (aircraft.pointMasses.items.some(({ label }) => label.startsWith('dropTank'))) {
    const bodies: BufferGeometry[] = [], racks: BufferGeometry[] = [];
    for (const s of [-1, 1]) {
      const z = .305, y = under(-.015, z) - .046;
      const profile = [[0, .02], [.02, .22], [.06, .42], [.13, .66], [.23, .88], [.35, .99], [.45, 1], [.57, .95], [.70, .79], [.82, .55], [.92, .28], [.98, .09], [1, .01]] as const;
      bodies.push(loft(profile.length, 32, (i, a) => {
        const [t, r] = profile[i]!;
        return [.095 - .221 * t, y + .0325 * r * Math.cos(a), s * z + .0325 * r * Math.sin(a)];
      }));
      racks.push(rod([.012, y + .026, s * z], [.012, y + .054, s * z], .0032, .0032, 10).translate(-.012, 0, 0).scale(5, 1, 1).translate(-.012, 0, 0));
    }
    paint.dress('tank', mount(group, 'dropTanks', fit(join(bodies)), dark));
    mount(group, 'tankRacks', fit(join(racks)), dark);
  }

  const legs = undercarriage(model, k, dx, paint, { dark, steel, black }, { under }, folding);
  p.mainGear.geometry = fit(join([-1, 1].map((s) => rod([.044, under(.044, .235) + .004, s * .235], [.044, under(.044, .235) + .022, s * .235], .009, .009, 12))));
  p.mainGear.material = dark;
  legs(1);
  paint.wear(0);
  return {
    ...model,
    cockpitSeat: new Vector3(X(-.095), .098 * k, 0),
    liveries: paint.choices,
    setLivery: (index) => paint.wear(index),
    livery: () => paint.choice,
    ...(folding ? { setGear: legs } : {}),
    update(state, dt, controls) {
      model.update(state, dt, controls);
      if (folding) legs(gearAt(state));
    },
  };
}

/** The open cockpit with its pilot, the armoured windshield and the bubble slid a little back, as in the photographs. */
function cockpit(group: Group, fit: (g: BufferGeometry) => BufferGeometry, paint: MustangPaint, dark: Material, black: Material): void {
  const glass = new MeshStandardMaterial({
    color: 0x70838c, roughness: .08, metalness: .2, transparent: true, opacity: .32, side: DoubleSide, depthWrite: false,
  });
  const base: [number, number, number][] = [[-.024, .0800, .0195], [-.072, .0560, .0445]];
  const top: Point = [-.076, .1175, .0225], shoulder: Point = [-.0765, .1035, .0365];
  // A flat pane between two curved quarters, on a frame.
  const [front, back] = base as [Point, Point];
  const side = (s: number) => (([x, y, z]: Point): Point => [x, y, s * z]);
  const rows: Point[][] = [-1, 1].map((s) => {
    const at = side(s);
    return [at(front), at([-.050, .0700, .0375]), at(back)];
  });
  const quarter = (s: number) => {
    const low = rows[s < 0 ? 0 : 1]!, up = [side(s)(top), side(s)([-.0762, .1125, .0310]), side(s)(shoulder)];
    return loft(2, 6, (i, a) => {
      const j = Math.round(a / TAU * 6), n = j < 3 ? j : 5 - j;
      const q = (i ? up : low)[n]!;
      return [q[0], q[1], q[2] - (j < 3 ? 0 : s * .0006)];
    });
  };
  const pane = loft(2, 4, (i, a) => {
    const j = Math.round(a / TAU * 4), s = j === 0 || j === 3 ? -1 : 1, q = i ? top : front;
    return [q[0] - (j > 1 ? .0006 : 0), q[1], s * q[2]];
  });
  const shield = mount(group, 'windshield', fit(join([quarter(-1), quarter(1), pane])), glass);
  shield.castShadow = false;
  shield.renderOrder = 2;
  const bars: BufferGeometry[] = [], tube = (points: readonly Point[], r: number) =>
    new TubeGeometry(new CatmullRomCurve3(points.map((q) => new Vector3(...q)), false, 'catmullrom', .2), 28, r, 8, false);
  for (const s of [-1, 1]) {
    const at = side(s);
    bars.push(tube([at(front), at(top)], .0028), tube([at(front), at([-.050, .0700, .0378]), at(back)], .0026));
  }
  bars.push(tube([side(-1)(back), side(-1)([-.0755, .0820, .0432]), side(-1)(shoulder), side(-1)([-.0765, .1130, .0305]), side(-1)(top),
    side(1)(top), side(1)([-.0765, .1130, .0305]), side(1)(shoulder), side(1)([-.0755, .0820, .0432]), side(1)(back)], .0040));
  bars.push(tube([side(-1)(front), side(1)(front)], .0018));
  paint.dress('frame', mount(group, 'windshieldFrame', fit(join(bars)), dark));

  // The hood: station, half width, crown and the rail it runs on.
  const hood: readonly (readonly [number, number, number, number])[] = [
    [-.100, .0425, .1195, .0600], [-.112, .0436, .1225, .0598], [-.130, .0445, .1245, .0596], [-.155, .0446, .1240, .0594], [-.180, .0436, .1205, .0594],
    [-.205, .0415, .1145, .0597], [-.230, .0382, .1068, .0605], [-.252, .0338, .0985, .0620], [-.272, .0285, .0900, .0650], [-.288, .0225, .0825, .0690], [-.300, .0160, .0775, .0720],
  ];
  const arch = (i: number, c: number, grow = 0): Point => {
    const [x, half, crown, rail] = hood[i]!;
    return [x, rail + (crown + grow - rail) * power(Math.sin(c), .92), (half + grow) * power(Math.cos(c), .8)];
  };
  const bubble = loft(hood.length, 34, (i, a) => {
    const j = Math.round(a / TAU * 34);
    return j < 17 ? arch(i, Math.PI * (.0 + j / 16.001)) : arch(i, Math.PI * (1 - (j - 17) / 16.001), -.0007);
  });
  const canopy = mount(group, 'bubble', fit(bubble), glass);
  canopy.castShadow = false;
  canopy.renderOrder = 2;
  const frame: BufferGeometry[] = [];
  frame.push(new TubeGeometry(new CatmullRomCurve3(Array.from({ length: 15 }, (_, j) => new Vector3(...arch(0, Math.PI * j / 14, .0006)))), 40, .0042, 8, false));
  // The metal skirt the glass sits in, down to the fuselage.
  for (const s of [-1, 1]) {
    frame.push(loft(hood.length, 6, (i, a) => {
      const [x, half, , rail] = hood[i]!, j = Math.round(a / TAU * 6);
      const [h, w] = ([[.0045, .0008], [.0045, -.0020], [-.018, -.0040], [-.020, .0010], [-.012, .0044], [0, .0026]] as const)[j % 6]!;
      return [x, rail + h, s * (half + w + (h < -.01 ? .003 : 0))];
    }));
  }
  frame.push(loft(4, 20, (i, a) => {
    const [x, half, top0, low] = ([[-.296, .0205, .0800, .0600], [-.305, .0170, .0782, .0600], [-.320, .0120, .0760, .0620], [-.336, .0020, .0730, .0700]] as const)[i]!;
    return [x, (top0 + low) / 2 + (top0 - low) / 2 * Math.cos(a), half * Math.sin(a)];
  }));
  paint.dress('frame', mount(group, 'canopyFrameRail', fit(join(frame)), dark));

  const box = (w: number, h: number, l: number, x: number, y: number, z = 0) => new BoxGeometry(w, h, l).translate(x, y, z);
  // Instrument hood and sight, seat and armour, and the radio behind it.
  mount(group, 'cockpitTrim', fit(join([box(.030, .020, .066, -.045, .0590), box(.012, .010, .010, -.062, .0750), box(.006, .062, .036, -.146, .0790),
    box(.010, .018, .024, -.147, .1080), box(.052, .026, .040, -.196, .0670), box(.105, .006, .074, -.095, .0500)].map((g) => g.toNonIndexed()))), black);
  pilot(group, fit, black);
}

/** The bust in the gap between the windshield and the hood: helmet, goggles, mask and leather jacket. */
function pilot(group: Group, fit: (g: BufferGeometry) => BufferGeometry, black: Material): void {
  const x = -.103, y = .1015;
  const ball = (r: number, dx: number, dy: number, z = 0, sx = 1, sy = 1, sz = 1) => new SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x + dx, y + dy, z);
  const both = (make: (s: number) => BufferGeometry) => [make(-1), make(1)];
  const part = (name: string, pieces: BufferGeometry[], material: Material) => mount(group, name, fit(join(pieces)), material);
  part('pilotBody', [ball(.022, -.006, -.034, 0, .8, 1, 1.3), ball(.0125, -.004, -.016, 0, 1, .6, 1.2), ...both((s) => ball(.0095, .006, -.040, s * .025, 1.6, 1, 1))], standard(0x3d2417, .7));
  part('pilotFace', [ball(.0122, 0, 0, 0, .95, 1.08, .9)], standard(0xb07b5c, .7));
  part('pilotHelmet', [ball(.0142, -.0035, .0022), ...both((s) => ball(.0052, -.0030, -.0010, s * .0135))], standard(0x1f1511, .5));
  part('pilotGoggles', [ball(.0050, .0105, .0040, 0, .7, .8, 2.1)], black);
  part('pilotMask', [ball(.0068, .0110, -.0068, 0, 1, 1.1, 1.05), rod([x + .015, y - .012, .001], [x + .012, y - .040, .006], .0026, .0026, 8)], standard(0x4d5a58, .6));
  part('pilotStraps', both((s) => rod([x + .0125, y - .046, s * .008], [x + .0060, y - .0165, s * .0125], .0024, .0024, 8)), standard(0xc9782a, .7));
}

interface Skins { readonly under: (x: number, z: number) => number; readonly over: (x: number, z: number) => number }

/** Exhausts, intakes, guns and the mast. */
function fittings(group: Group, fit: (g: BufferGeometry) => BufferGeometry, { under, over }: Skins, dark: Material, steel: Material, black: Material): void {
  const plates: BufferGeometry[] = [], stubs: BufferGeometry[] = [], barrels: BufferGeometry[] = [], housings: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    plates.push(rod([.166, .0135, s * .0500], [.300, .0150, s * .0462], .0056, .0056, 12).translate(0, -.0142, 0).scale(1, 1.15, .6).translate(0, .0142, s * .0190));
    for (let i = 0; i < 6; i++) {
      const x = .290 - i * .0215, z = .0478 + (.300 - x) * .028;
      stubs.push(rod([x, .0142, s * (z - .004)], [x - .0125, .0135, s * (z + .0052)], .0046, .0042, 10));
    }
    for (const z of [.262, .286, .310]) {
      const y = (under(.04, z) + over(.04, z)) / 2 + .0005, x = .0665 - (z - .235) * .05;
      housings.push(rod([x - .016, y, s * z], [x + .0045, y, s * z], .0062, .0052, 14), new SphereGeometry(.0052, 12, 8).translate(x + .0045, y, s * z));
      barrels.push(rod([x + .004, y, s * z], [x + .0165, y, s * z], .0021, .0021, 10));
    }
  }
  mount(group, 'exhaustPlates', fit(join(plates)), black);
  mount(group, 'exhaustStacks', fit(join(stubs)), standard(0x3a3431, .55, .5));
  mount(group, 'gunHousings', fit(join(housings)), standard(0xb4b8ba, .4, .4));
  mount(group, 'guns', fit(join(barrels)), dark);
  // The carburettor's mouth under the spinner, the dark throat of the radiator and the mast behind the cockpit.
  mount(group, 'chinIntake', fit(rod([.3300, -.0500, 0], [.3325, -.0500, 0], .0125, .0125, 28).translate(-.33, 0, 0).scale(1, 1, 1.25).translate(.33, 0, 0)), black);
  mount(group, 'scoopMouth', fit(new BoxGeometry(.002, .021, .070).translate(-.135, -.1255, 0)), black);
  mount(group, 'mast', fit(rod([-.452, .0580, 0], [-.444, .1330, 0], .0052, .0018, 12).translate(.448, 0, 0).scale(1, 1, .3).translate(-.448, 0, 0)), steel);
}

interface Metals { readonly dark: Material; readonly steel: Material; readonly black: Material }

/**
 * The legs, and the one function that moves them: 1 down, 0 up. The mains swing inward about the outer end of
 * the leg until the wheel lies in the root, with its cover flush. The inner doors open only for the passage,
 * and the tail wheel goes forward and up into the stern between its own.
 */
function undercarriage(
  model: AirframeModel, k: number, dx: number, paint: MustangPaint, { dark, steel, black }: Metals,
  { under }: Pick<Skins, 'under'>, folding: boolean,
): (position: number) => void {
  const { group, dimensions: { gear: g }, wheels, wheelHubs, steer, thirdWheel, thirdWheelHub } = model;
  const rubber = standard(0x15161a, .9), alloy = standard(0xd3d7d9, .32, .55);
  const tyre = (r: number, half: number) => turn([
    [.52, -.70], [.58, -.90], [.70, -1], [.83, -.92], [.93, -.68], [.985, -.36], [1, -.1], [1, .1], [.985, .36], [.93, .68], [.83, .92], [.70, 1], [.58, .90], [.52, .70], [.52, -.70],
  ], r, half);
  const rim = (r: number, half: number) => turn([[0, -.62], [.16, -.62], [.20, -.46], [.42, -.40], [.47, -.70], [.55, -.74], [.55, .74], [.47, .70], [.42, .40], [.20, .46], [.16, .62], [0, .62]], r, half);
  for (const [wheel, hub, r, w] of [[wheels.mainLeft, wheelHubs.mainLeft, g.wheelRadius, g.wheelWidth], [wheels.mainRight, wheelHubs.mainRight, g.wheelRadius, g.wheelWidth],
    [thirdWheel, thirdWheelHub, g.thirdWheelRadius, g.thirdWheelWidth]] as const) {
    wheel.geometry = tyre(r, w / 2);
    wheel.material = rubber;
    hub.geometry = rim(r, w / 2);
    hub.material = alloy;
    const holes: BufferGeometry[] = [];
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      holes.push(rod([.31 * r * Math.cos(a), .31 * r * Math.sin(a), s * w * .19], [.31 * r * Math.cos(a), .31 * r * Math.sin(a), s * w * .235], .062 * r, .062 * r, 8));
    }
    mount(hub, 'hub-holes', join(holes), black);
  }

  // Everything of a leg is placed from its trunnion, in metres of this size.
  const px = .044 * k + dx, track = g.halfTrack, py = (under(.044, track / k) + .0126) * k;
  const down = new Vector3(g.mainStationX - px, g.axleY - py, 0), up = new Quaternion(), swing = [-1, 1].map((s) => {
    const pivot = new Group();
    pivot.name = s < 0 ? 'legLeft' : 'legRight';
    pivot.position.set(px, py, s * track);
    group.add(pivot);
    const wheel = s < 0 ? wheels.mainLeft : wheels.mainRight, hw = g.wheelWidth / 2;
    pivot.add(wheel);
    wheel.position.copy(down);
    const z = -s * (hw + .0065 * k), at = (t: number): Point => [down.x * t, down.y * t, z * Math.min(1, .25 + t)];
    const chrome = [rod(at(.52), at(.86), .0040 * k, .0040 * k, 14), rod([down.x, down.y, z], [down.x, down.y, s * hw * .8], .0030 * k, .0030 * k, 10)];
    const cast = [rod([-.012 * k, 0, 0], [.012 * k, 0, 0], .0075 * k, .0075 * k, 14), rod(at(0), at(.56), .0064 * k, .0058 * k, 16),
      rod(at(.84), [down.x, down.y - .002 * k, z], .0056 * k, .0050 * k, 14)];
    // The torque link, ahead of the leg.
    const a = at(.54), b = at(.86), bend: Point = [(a[0] + b[0]) / 2 + .013 * k, (a[1] + b[1]) / 2, z];
    cast.push(rod(a, bend, .0016 * k), rod(bend, b, .0016 * k));
    mount(pivot, 'legChrome', join(chrome), steel);
    mount(pivot, 'legCast', join(cast), alloy);
    // The outer cover, as wide as the well and round behind the wheel.
    const outline = ([[-.020, .004], [.016, .004], [.018, -.050], [.026, -.090], [.034, -.112], [.030, -.128], [.012, -.136], [-.012, -.134], [-.021, -.118], [-.023, -.070]] as const);
    const cover = mount(pivot, 'legCover', plate(outline, .0016, (u, v, w) => [(u + down.x / k * -v / .142 * .55) * k, v * k, s * (.0148 + w) * k]), dark);
    if (!folding) mount(pivot, 'legSocket', rod([-.018 * k, .006 * k, 0], [.018 * k, .006 * k, 0], .011 * k, .011 * k, 12), dark);
    // Folded, the cover follows the wing's lower skin down to the root.
    const inboard = track - down.length();
    const fold = new Vector3(-.014 * k, (under(.03, inboard / k) + .0126) * k - py, -s * down.length()).normalize();
    return { s, pivot, cover, turn: new Quaternion().setFromUnitVectors(down.clone().normalize(), fold) };
  });

  // The inner doors lie flush under the root and swing down about the keel.
  const inside = [-1, 1].map((s) => {
    const door = new Group();
    door.name = s < 0 ? 'doorLeft' : 'doorRight';
    const y = -.1092, z = .010;
    door.position.set(dx, y * k, s * z * k);
    group.add(door);
    // A thin sheet that follows the keel and then the wing, rounded at its outer corners.
    const across = 12, rows = [-.030, -.026, -.016, 0, .020, .040, .060, .074, .081, .084];
    const skin = mount(door, 'wheelDoor', loft(rows.length, 2 * across, (i, a) => {
      const x = rows[i]!, j = Math.round(a / TAU * 2 * across), back = j >= across;
      const reach = .1045 - .020 * Math.max(0, (-.010 - x) / .020) ** 2 - .030 * Math.max(0, (x - .052) / .032) ** 2;
      const out = reach * (back ? 2 * across - 1 - j : j) / (across - 1), from = out + z;
      const keel = -.1092 + .0022 * Math.max(0, x - .035) / .045, skirt = under(x, Math.max(.058, from)) - .0016;
      const low = keel + (skirt - keel) * smooth((from - .036) / .034);
      return [x * k, (Math.min(low, skirt) - y + (back ? .0014 : 0)) * k, s * out * k];
    }), dark);
    return { s, door, skin };
  });

  // The steering group turns about its own post; the tail leg folds with it.
  const stern = new Group();
  stern.name = 'tailLegPivot';
  const tx = g.thirdStationX + .017 * k, ty = -.044 * k;
  stern.position.set(tx, ty, 0);
  steer.position.set(g.thirdStationX - tx, -ty, 0);
  group.add(stern);
  stern.add(steer);
  const fork = steer.getObjectByName('tailLeg') as Mesh, half = g.thirdWheelWidth / 2 + .0022 * k, r3 = g.thirdWheelRadius;
  const crown = g.thirdAxleY + 1.22 * r3;
  const pieces = [rod([.015 * k, -.040 * k, 0], [.004 * k, crown, 0], .0042 * k, .0036 * k, 12), rod([.004 * k, crown, -half], [.004 * k, crown, half], .0028 * k, .0028 * k, 10)];
  for (const s of [-1, 1]) pieces.push(rod([.004 * k, crown, s * half], [0, g.thirdAxleY, s * half], .0024 * k, .0020 * k, 10));
  pieces.push(rod([0, g.thirdAxleY, -half], [0, g.thirdAxleY, half], .0024 * k, .0024 * k, 10));
  fork.geometry = join(pieces);
  fork.material = steel;
  const flapsAft = (folding ? [-1, 1] : []).map((s) => {
    // Along the keel, which rises to the stern.
    const line = new Group(), door = new Group();
    line.position.set(-.544 * k + dx, -.0555 * k, s * .0165 * k);
    line.rotation.z = -.147;
    group.add(line);
    line.add(door);
    const skin = mount(door, 'tailDoor', plate([[-.044, 0], [-.044, -.0162], [.044, -.0162], [.044, 0]], .0014, (x, v, w) => [x * k, v * k, s * w * k]), dark);
    return { s, door, skin };
  });

  const doors = [...inside.map(({ skin }) => skin), ...flapsAft.map(({ skin }) => skin)];
  // The covers are painted as they lie closed, so that the bands of the wing run across them.
  const pose = (position: number) => {
    // Folded, the covers close the wells.
    paint.wells.value = folding && position > 0 ? 1 : 0;
    const legs = smooth((position - .22) / .78);
    // Open for the passage, shut at both ends.
    const open = smooth(Math.min(position / .2, (1 - position) / .12));
    for (const { pivot, turn: folded } of swing) pivot.quaternion.copy(folded).slerp(up, legs);
    for (const { s, door } of inside) door.rotation.x = s * 1.5 * (folding ? open : 0);
    stern.rotation.z = (1 - legs) * 1.95;
    // The tail's doors stay open while its wheel is out.
    for (const { s, door } of flapsAft) door.rotation.x = s * 1.5 * (1 - smooth(position / .25));
  };
  pose(0);
  paint.dress('cover', ...swing.map(({ cover }) => cover));
  paint.dress('door', ...doors);
  if (!folding) for (const { door } of inside) door.visible = false;
  return pose;
}
