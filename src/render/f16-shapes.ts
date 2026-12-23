/**
 * The F-16's shapes, in millimetres of the kit: `s` aft from the pitot's tip, `h` up from the CG, `z` out.
 *
 * The plan is measured on the kit's photograph from above, row by row. The heights come from its side
 * photograph, through a camera fitted to that plan. The published 1090 mm fix the scale.
 */
import { BufferAttribute, BufferGeometry, CylinderGeometry, type Group, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { local, section, type PanelStyle } from './cub-wing';
import { panelPlanformAt, type AirframeDimensions, type PanelDimensions } from './geometry';
import { loft, rod, TAU, type Point } from './model-parts';
import { layHinge } from './ranger-shapes';

export interface Kit {
  readonly k: number;
  readonly at: (s: number, h: number, z: number) => Point;
}
export function kit(d: AirframeDimensions): Kit {
  const k = d.length / 1090;
  return { k, at: (s, h, z) => [d.noseX - s * k, h * k, z * k] };
}

/** A curve through table rows, sharp where two rows are closer than 3 mm. */
function along(rows: readonly (readonly number[])[], s: number): number[] {
  let i = 0;
  while (i < rows.length - 2 && s > rows[i + 1]![0]!) i++;
  const a = rows[i]!, b = rows[i + 1]!, w = b[0]! - a[0]!, t = Math.min(1, Math.max(0, (s - a[0]!) / w));
  const near = (p: readonly number[] | undefined, q: readonly number[]) => p === undefined || Math.abs(p[0]! - q[0]!) < 3 ? undefined : p;
  const before = near(rows[i - 1], a), after = near(rows[i + 2], b);
  return a.map((p, c) => {
    const q = b[c]!, chord = (q - p) / w;
    const m = before ? (q - before[c]!) / (b[0]! - before[0]!) * w : chord * w;
    const n = after ? (after[c]! - p) / (after[0]! - a[0]!) * w : chord * w;
    const v = (2 * t ** 3 - 3 * t ** 2 + 1) * p + (t ** 3 - 2 * t ** 2 + t) * m + (3 * t ** 2 - 2 * t ** 3) * q + (t ** 3 - t ** 2) * n;
    // Never past the two rows it joins by more than a hair.
    return Math.min(Math.max(p, q) + 1.5, Math.max(Math.min(p, q) - 1.5, v));
  });
}
function stationsOf(rows: readonly (readonly number[])[], step: number): number[] {
  return rows.flatMap((row, i) => {
    const next = rows[i + 1];
    if (!next) return [row[0]!];
    const n = Math.max(1, Math.round((next[0]! - row[0]!) / step));
    return Array.from({ length: n }, (_, j) => row[0]! + (next[0]! - row[0]!) * j / n);
  });
}

/**
 * The hull with the strakes blended into it: station, half width in plan, height of the edge, its half
 * thickness, half width of the body, crown, half width of the belly, keel, and the cockpit's half width and depth.
 */
const HULL: readonly (readonly number[])[] = [
  [35, .6, -21, 0, .6, -20, .6, -22, .3, 0], [41, 4.3, -20, 0, 4.3, -16, 4.3, -24, 2, 0], [58.5, 12.2, -17, 0, 12.2, -5.5, 12.2, -27, 5, 0],
  [84.5, 21.5, -13.5, 0, 21.5, 5, 21.5, -31, 9, 0], [102, 26.5, -11, 0, 26.5, 12, 26.5, -32.3, 11, 0], [136.5, 32.9, -6, 0, 32.9, 23, 32.9, -32.8, 14, 0],
  [171, 38, -2, 0, 38, 34, 37, -32.5, 14, 0], [198, 40.5, 0, 0, 40.5, 39.5, 38, -31.8, 14, 0], [204, 41, 0, 0, 41, 40, 38, -31.6, 10, 5],
  [214, 43, .5, 0, 41.5, 41, 38, -31.3, 16, 22], [240.5, 48.7, 1.5, .8, 42.5, 43, 38, -30.5, 23, 26], [262, 51.2, 2, 1.2, 43.3, 46, 38, -30, 25, 26],
  [292.5, 55, 2.7, 1.8, 44, 53, 38, -29.4, 26.3, 26], [327, 59.4, 3, 2.3, 44.5, 60, 38, -28.8, 26, 26], [343, 61.7, 3.1, 2.5, 44.7, 62, 38, -28.6, 25.2, 26],
  [345, 62, 3.1, 2.5, 44.7, 62.5, 38, -28.5, 25, 0], [362, 65.8, 3.2, 2.7, 45, 64, 38, -28.3, 23, 0], [396.5, 74.4, 3.5, 3.2, 45.4, 64.5, 39, -28, 18, 0],
  [431, 84.4, 3.8, 3.7, 45.7, 63.5, 40, -29, 16, 0], [448.5, 90, 4, 4, 46, 62.5, 41, -31, 16, 0], [466, 94.4, 4.2, 4.2, 46, 61, 42, -34, 16, 0],
  [483, 98, 4.4, 4.6, 46, 59.5, 43, -39, 16, 0], [500, 99.5, 4.6, 5, 46, 58, 44, -44, 16, 0], [540, 99.5, 5, 6, 46, 57, 45, -54, 16, 0],
  [541, 80.5, 5, 8, 46, 57, 45, -54, 16, 0], [600, 80.5, 5, 8.5, 46, 56, 46, -62, 16, 0], [654, 80.5, 5, 8.5, 46, 56, 46, -66, 16, 0],
  [720, 80.5, 5, 8.5, 46, 56, 46, -65, 16, 0], [800, 80.5, 5, 8.2, 46, 56, 46, -59.5, 16, 0], [880, 80.5, 5, 7.5, 46, 54.5, 46, -53, 16, 0],
  [934, 80.5, 5, 6.5, 45.5, 52, 45.5, -46.5, 16, 0], [935, 45.6, 5, 0, 45.5, 52, 45.5, -46.5, 16, 0], [979, 44, 5, 0, 44, 49, 44, -39.5, 15, 0],
  [980, 34, 5, 0, 34, 39, 34, -29, 12, 0],
];
const TOP = 17, SIDE = 32;

/** The hull's upper skin at a distance from its middle plane. */
function upper([, wide, edge, thin, body, crown]: readonly number[], z: number): number {
  const u = Math.min(1, z / body!), dome = edge! + (crown! - edge!) * Math.sqrt(1 - u * u);
  const flat = edge! + thin! * (z > body! ? 1 - .75 * (z - body!) / Math.max(1, wide! - body!) : 1);
  const r = Math.min(9, (wide! - body!) * .5);
  if (r < .5) return z >= wide! - .01 ? edge! : dome;
  // A round fillet where the side meets the strake.
  const gap = Math.max(0, r - Math.abs(dome - flat));
  return Math.max(dome, flat) + gap * gap / (4 * r);
}
function lower([, wide, edge, thin, , , body, keel]: readonly number[], z: number): number {
  const u = Math.min(1, z / body!), bowl = edge! + (keel! - edge!) * (1 - u ** 2.3) ** .5;
  const flat = edge! - thin! * (z > body! ? 1 - .75 * (z - body!) / Math.max(1, wide! - body!) : 1);
  return wide! - body! < .8 && z >= wide! - .01 ? edge! : Math.min(bowl, flat);
}

function hull({ at }: Kit): BufferGeometry {
  const stations = stationsOf(HULL, 11), rows = stations.map((s) => along(HULL, s));
  const spread = (row: readonly number[], j: number): number => {
    const [, wide, , , body, , belly, , sill, ] = row as [number, number, number, number, number, number, number, number, number, number];
    if (j < 4) return [0, .5 * sill, Math.max(.2, sill - 1.6), sill][j]!;
    const angle = (from: number, to: number, half: number, t: number) => half * Math.sin(from + (to - from) * t);
    if (j <= 12) return angle(Math.asin(Math.min(.97, sill / body)), 1.5, body, (j - 3) / 9);
    if (j <= TOP) return body * .9975 + (wide - body * .9975) * (j - 12) / (TOP - 12);
    if (j <= 22) return wide + (belly * .9975 - wide) * (j - TOP) / 5;
    return angle(1.5, 0, belly, (j - 22) / (SIDE - 22));
  };
  return loft(rows.length, 2 * SIDE, (i, a) => {
    const at64 = Math.round(a / TAU * 2 * SIDE), side = at64 > SIDE ? -1 : 1, j = side > 0 ? at64 : 2 * SIDE - at64;
    const row = rows[i]!, z = Math.max(0, spread(row, j));
    let h = j === TOP ? row[2]! : j < TOP ? upper(row, z) : lower(row, z);
    // The cockpit is a tub sunk between the sills.
    if (j < 3) h -= row[9]!;
    return at(row[0]!, h, side * z);
  });
}

/** The chin's outer skin, from the intake's lip until the round rear hull has swallowed it. */
const CHIN: readonly (readonly number[])[] = [
  [294.5, 48.6, -33.6, -60, .62], [296.5, 50.2, -32, -61.8, .62], [303, 51.6, -31, -64, .63], [317, 53, -30.5, -67.5, .64], [346, 55, -29, -71, .66],
  [408, 57, -22, -75, .7], [507, 58, -14, -77, .74], [576, 58, -8, -77, .78], [650, 56.5, 0, -74.5, .84], [720, 52.5, 4, -68.5, .92], [800, 46, 6, -58.5, 1], [840, 30, 6, -40, 1],
];
const oval = ({ at }: Kit, rows: readonly (readonly number[])[], step: number): BufferGeometry => {
  const all = stationsOf(rows, step).map((s) => along(rows, s));
  return loft(all.length, 48, (i, a) => {
    const [s, half, top, bottom, n] = all[i] as [number, number, number, number, number];
    const c = Math.cos(a), t = Math.sin(a), middle = (top + bottom) / 2, tall = (top - bottom) / 2;
    return at(s, middle + tall * Math.sign(c) * Math.abs(c) ** n, half * Math.sign(t) * Math.abs(t) ** n);
  });
};
/** The dark duct behind the lip, closed at its far end. */
export const intakeDuct = (kitOf: Kit): BufferGeometry => oval(kitOf, [
  [294.5, 48.6, -33.6, -60, .62], [297, 47, -35, -58.6, .62], [320, 45.5, -34.5, -59.5, .66], [380, 38, -30, -60, .8], [450, 30, -25, -58, 1], [451, .1, -41, -41.2, 1],
], 20);

/** An open skin over a grid of stations and angles, seen from both sides. */
function sheet(rows: number, columns: number, sample: (i: number, t: number) => Point): BufferGeometry {
  const points: number[] = [], faces: number[] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j <= columns; j++) {
    points.push(...sample(i, j / columns));
    if (i === 0 || j === 0) continue;
    const b = i * (columns + 1) + j, a = b - 1, up = columns + 1;
    faces.push(a - up, a, b, b, b - up, a - up);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

/** The bubble: station, crown, half width at the sill. */
const BUBBLE: readonly (readonly number[])[] = [
  [198, 40.2, .4], [203, 46.5, 9], [210, 53, 14.5], [223, 62, 19.4], [241, 71, 23], [262, 77, 25], [290, 80.6, 26.3], [318, 81.2, 26.3], [345, 80.2, 25],
];
const sill = (s: number, z: number): number => upper(along(HULL, s < 345 ? s : 345.1), z);

export function canopy({ at }: Kit): { glass: BufferGeometry; frame: BufferGeometry } {
  const stations = stationsOf(BUBBLE, 6), rows = stations.map((s) => along(BUBBLE, s));
  const glass = sheet(rows.length, 28, (i, t) => {
    const [s, crown, half] = rows[i] as [number, number, number], a = (t - .5) * Math.PI, base = Math.min(crown, sill(s, half)) - .4;
    return at(s, base + (crown - base) * Math.cos(a) ** .86, half * Math.sin(a));
  });
  // A rail along both sills, which the glass stands on.
  const rails = [-1, 1].map((side) => loft(rows.length, 8, (i, a) => {
    const [s, , half] = rows[i] as [number, number, number], r = i === 0 || i === rows.length - 1 ? .2 : 1.5;
    return at(s, sill(s, half) + .3 + r * Math.cos(a), side * half + r * Math.sin(a));
  }));
  return { glass, frame: mergeGeometries(rails) };
}

/** The hoop behind the pilot and the fixed glass that fades into the spine, in one skin. */
const FAIRING: readonly (readonly number[])[] = [
  [344.5, 78.5, 24.2], [345.5, 80.6, 25.4], [358, 79.6, 25], [359, 79, 24.4], [377, 75, 20.5], [396, 71, 14.5], [418, 66.5, 7.2], [440, 62, 1.5],
];
function fairing({ at }: Kit): BufferGeometry {
  const rows = stationsOf(FAIRING, 6).map((s) => along(FAIRING, s));
  return loft(rows.length + 1, 36, (i, a) => {
    const [s, crown, half] = rows[Math.max(0, i - 1)] as [number, number, number], c = Math.cos(a), share = i === 0 ? .02 : 1;
    const base = Math.min(crown, 60) - 8, up = c > 0 ? (crown - base) * c ** .86 : 4 * c;
    return at(s, base + 4 + (up - 4) * share, half * Math.sin(a) * share);
  });
}

/** The pilot and his office: dash, seat, shoulders, helmet and visor, each with its colour. */
export function office({ at, k }: Kit): readonly (readonly [string, BufferGeometry, number])[] {
  const block = (from: number, to: number, low: number, high: number, half: number, slope = 0): BufferGeometry => loft(4, 4, (i, a) => {
    const end = i > 1, closed = i === 0 || i === 3, t = a + TAU / 8, up = Math.cos(t) > 0;
    const h = up ? high - (end ? 0 : slope) : low;
    return closed ? at(end ? to : from, (low + high) / 2, 0) : at(end ? to : from, h, half * Math.sign(Math.sin(t)));
  }).toNonIndexed();
  const flat = (g: BufferGeometry) => { g.computeVertexNormals(); return g; };
  const ball = (s: number, h: number, r: number, long = 1) => new SphereGeometry(r * k, 20, 14).scale(long, 1, .92).translate(...at(s, h, 0));
  return [
    ['dash', flat(block(226, 260, 24, 56, 17, 13)), 0x17191c],
    ['seat', flat(mergeGeometries([block(306, 336, 22, 69, 10, 3), block(300, 338, 20, 50, 15)])), 0x2c2f33],
    ['shoulders', mergeGeometries([ball(291, 38, 14, .8), ...[-1, 1].map((z) => new SphereGeometry(7 * k, 14, 10).translate(...at(289, 41, z * 13)))]), 0x37477a],
    ['vest', new CylinderGeometry(8.5 * k, 10 * k, 7 * k, 18).translate(...at(288, 48, 0)), 0xe2c21c],
    ['helmet', ball(288, 60.5, 11.2, 1.08), 0xd9dde2],
    ['visor', new SphereGeometry(11.5 * k, 20, 10, 0, TAU, .9, 1).rotateZ(-Math.PI / 2 + .25).scale(1, 1, .92).translate(...at(287.4, 60.2, 0)), 0x1b2a55],
  ];
}

/** A flat plate between a root edge and an outer one, each a front and a rear point. */
function plate(kitOf: Kit, root: readonly [Point, Point], tip: readonly [Point, Point], half: number): BufferGeometry {
  const [a, b] = [root, tip].map((edge) => edge.map((p) => new Vector3(...kitOf.at(...p)))) as [Vector3[], Vector3[]];
  const normal = new Vector3().crossVectors(a[1]!.clone().sub(a[0]!), b[0]!.clone().sub(a[0]!)).normalize().multiplyScalar(half * kitOf.k);
  return loft(4, 12, (i, angle) => {
    const [front, rear] = (i < 2 ? a : b) as [Vector3, Vector3], thin = i === 0 || i === 3 ? .15 : 1;
    const t = .5 - .5 * Math.cos(angle), p = front.clone().lerp(rear, t).addScaledVector(normal, thin * Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** .5);
    return p.toArray() as Point;
  });
}

/** Under-fuselage fins, the split shelves beside the nozzle and the splitter over the intake. */
function trimmings(kitOf: Kit): BufferGeometry[] {
  const { at } = kitOf;
  const splitter = loft(4, 4, (i, a) => {
    const s = [262, 262.5, 300, 300.5][i]!, wide = [24, 25, 40, 40][i]!, t = a + TAU / 8;
    return at(s, -28.6 + (Math.cos(t) > 0 ? 2.4 : -1.1), wide * Math.sign(Math.sin(t)));
  });
  return [splitter, ...[-1, 1].flatMap((side) => [
    plate(kitOf, [[718, -46, side * 31], [828, -44, side * 31]], [[764, -90, side * 43], [834, -84, side * 42]], 1.7),
    loft(5, 16, (i, a) => {
      const s = [920, 921, 980, 1025, 1026][i]!, half = [0, 7, 6, 1.6, 0][i]!, c = Math.cos(a), t = Math.sin(a);
      return at(s, 5 + half * Math.sign(c) * Math.abs(c) ** .4, side * (61.5 + 11 * Math.sign(t) * Math.abs(t) ** .4));
    }),
  ])];
}

/** Hinge and trailing edge of the rudder, and the levels the fin is drawn at. */
const finHinge = (h: number): number => h > 101 ? 957 + (h - 101) * .51 : 944 + (h - 68) * .394;
const FIN: readonly (readonly [h: number, front: number, thick: number])[] = [
  [48, 650, 9], [55, 655, 9.6], [61, 680, 9.4], [66, 699, 9.2], [77, 741, 8], [88, 779, 6.6], [98, 813, 5.6], [106, 824, 5.2], [115, 832, 5], [160, 880, 4.4], [206, 929, 3.7], [257.4, 984, 2.9],
];
const RUDDER: readonly (readonly [h: number, rear: number, thick: number])[] = [
  [63, 991, 2.6], [64, 992, 3.6], [72, 1004, 3.8], [98.8, 1006.5, 3.8], [99.6, 1003, 3.8], [103, 1003, 3.8], [180, 1041, 3.2], [255.8, 1078.6, 2.4], [256.6, 1079, 1.4],
];
function finSlab({ at }: Kit, levels: readonly (readonly [h: number, front: number, rear: number, thick: number])[], hinged: 'front' | 'rear' | 'none') {
  return loft(levels.length, 40, (i, a) => {
    const [h, front, rear, thick] = levels[i]!, t = .5 - .5 * Math.cos(a), out = Math.sin(a);
    // Blunt at the hinge, sharp at the outer edge.
    const fade = hinged === 'front' ? 1 - .85 * t : hinged === 'rear' ? .55 + .45 * Math.sin(Math.PI * Math.min(1, .15 + t * .8)) : 1 - .5 * t;
    return at(front + (rear - front) * t, h, Math.sign(out) * Math.abs(out) ** (hinged === 'none' ? .5 : .4) * thick * fade);
  });
}

function fin({ parts }: AirframeModel, kitOf: Kit): void {
  const fixed = FIN.map(([h, front, thick]) => [h, front, finHinge(h) - .5, thick] as const);
  const cap = [[257.6, 985, 1085, 1], [258.6, 984.5, 1089.5, 3.4], [264, 989, 1090, 3.6], [266.8, 992, 1090, 2.4], [267.4, 994, 1088, .6]] as const;
  parts.fin.geometry = mergeGeometries([finSlab(kitOf, fixed, 'rear'), finSlab(kitOf, cap, 'none')]);
  const pivot = parts.rudder.parent!, foot = new Vector3(...kitOf.at(finHinge(68), 68, 0)), head = new Vector3(...kitOf.at(finHinge(257), 257, 0));
  // The rig turns the rudder about its own upright: lay that along the raked hinge.
  pivot.position.copy(foot);
  pivot.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), head.sub(foot).normalize());
  local(parts.rudder, finSlab(kitOf, RUDDER.map(([h, rear, thick]) => [h, finHinge(h) + .5, rear, thick] as const), 'front'));
}

const ribs = (side: number, from: number, to: number, steps: number): number[] => {
  const list = Array.from({ length: steps + 1 }, (_, i) => from + (to - from) * i / steps);
  return side < 0 ? list.reverse().map((z) => -z) : list;
};

/** The cropped delta with its flaperons, and the launch rail on each tip. */
function wing({ parts, dimensions: d }: AirframeModel, kitOf: Kit): void {
  const { k } = kitOf, panel = d.wing, share = (z: number) => panelPlanformAt(panel, z).chord / panel.rootChord;
  const style: PanelStyle = { edge: .0006, half: .0122, camber: .0006, scallop: false,
    swell: (z) => share(z) / Math.min(1, Math.sqrt(share(z)) * 1.3) };
  const inner = 80.8 * k, outer = 286 * k, tip = 348 * k;
  const hinge = (z: number) => d.noseX - (726 + (z / k - 80.5) * .149) * k;
  const fixed: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const mesh = side < 0 ? parts.aileronLeft : parts.aileronRight;
    fixed.push(section(panel, ribs(side, 38 * k, inner, 1), style), section(panel, ribs(side, inner, outer, 14), style, { hinge, moving: false }),
      section(panel, ribs(side, outer, tip, 4), style),
      loft(6, 12, (i, a) => {
        const s = [606, 607, 613, 790, 799, 800][i]!, r = [.2, 3, 5.4, 5.4, 4.6, .2][i]!, c = Math.cos(a), t = Math.sin(a);
        return kitOf.at(s, 5 + r * Math.sign(c) * Math.abs(c) ** .5, side * (352.6 + r * Math.sign(t) * Math.abs(t) ** .5));
      }));
    const end = (z: number) => new Vector3(hinge(z), panel.midPlaneY, side * z);
    layHinge(mesh.parent as Group, end(inner), end(outer));
    local(mesh, section(panel, ribs(side, inner + .0008, outer - .0008, 14), style, { hinge, moving: true }));
  }
  parts.wing.geometry = mergeGeometries(fixed);
}

/** Stabilators that droop outward, with the kit's hinged elevators. */
function tailplane({ parts, dimensions: d }: AirframeModel, kitOf: Kit): void {
  const { k } = kitOf, panel: PanelDimensions = { ...d.tailplane, midPlaneY: 5 * k };
  const style: PanelStyle = { edge: .0006, half: .0085, camber: 0, scallop: false, rise: (z) => -.18 * Math.max(0, z - 74 * k),
    swell: (z) => 1 - .45 * z / (panel.span / 2) };
  const line = d.noseX - 1003 * k, semi = panel.span / 2;
  // The stabilizers are joined by a carry-through inside the hull, ahead of the nozzle.
  const bridge = section({ ...panel, midPlaneY: -35 * k, leadingEdgeX: d.noseX - 891 * k, rootChord: 36 * k,
    planform: [0, 1].map(u => ({ u, leadingShiftToRootChord: 0, chordToRootChord: 1 })) },
    [-73, -50, -33, 33, 50, 73].map(z => z * k), {
      ...style, half: 3 * k, rise: z => Math.min(40 * k, Math.max(0, z - 33 * k) * 40 / 17),
    });
  parts.tailplane.geometry = mergeGeometries([bridge, ...[-1, 1].map((side) =>
    section(panel, ribs(side, 72 * k, semi, 12), style, { hinge: line, moving: false }))]);
  const pivot = parts.elevator.parent as Group, height = -7 * k;
  layHinge(pivot, new Vector3(line, height, 0), new Vector3(line, height, 1));
  local(parts.elevator, mergeGeometries([-1, 1].map((side) => section(panel, ribs(side, 76 * k, semi, 12), style, { hinge: line, moving: true }))));
}

/** The nozzle, from the hull's last ring over its petals and back in to the fan. */
export function nozzle({ at }: Kit): BufferGeometry {
  const rings = [[977, 43.9], [980, 45], [984, 45], [985, 43.4], [1000, 42.6], [1016, 39.8], [1032, 35.4], [1045.6, 30.8], [1047, 30.2], [1046.6, 29], [1035, 31],
    [1015, 32.8], [990, 33.4], [940, 33.6], [740, 33.6]] as const;
  return loft(rings.length, 60, (i, a) => at(rings[i]![0], 5 + rings[i]![1] * Math.cos(a), rings[i]![1] * Math.sin(a)));
}

/** Twelve swept blades and their hub, about the rotor's own axis. */
export function fanRotor({ prop }: { readonly prop: { readonly blades: number; readonly diameter: number } }): { blades: BufferGeometry; hub: BufferGeometry } {
  const r = prop.diameter / 2;
  const blades = Array.from({ length: prop.blades }, (_, n) => loft(5, 8, (i, a) => {
    const f = .42 + .57 * i / 4, chord = r * (.3 + .08 * i / 4) * Math.cos(a), pitch = 1.05 - .55 * i / 4, thin = r * .02 * Math.sin(a);
    return [chord * Math.cos(pitch) - thin * Math.sin(pitch), f * r, chord * Math.sin(pitch) + thin * Math.cos(pitch)];
  }).rotateX(TAU * n / prop.blades));
  const rings = [[-.95, .02], [-.9, .12], [-.6, .3], [-.2, .42], [.3, .44], [.31, .02]] as const;
  return { blades: mergeGeometries(blades), hub: loft(rings.length, 24, (i, a) => [rings[i]![0] * r, rings[i]![1] * r * Math.cos(a), rings[i]![1] * r * Math.sin(a)]) };
}

/** Struts of the main legs and the fixed brace of the nose leg, and the doors of the three bays. */
export function gear({ gear: g }: AirframeDimensions, kitOf: Kit): { struts: BufferGeometry; doors: BufferGeometry } {
  const { at, k } = kitOf, struts: BufferGeometry[] = [], doors: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const hub: Point = [g.mainStationX, g.axleY, side * (g.halfTrack - g.wheelWidth / 2 - 4 * k)];
    const knee: Point = [hub[0] + 4 * k, hub[1] + 9 * k, hub[2] - side * 5 * k];
    struts.push(rod(at(606, -68, side * 24), knee, 3 * k), rod(at(668, -62, side * 30), knee, 3 * k), rod(at(636, -70, side * 14), knee, 2.1 * k),
      rod(knee, hub, 3.6 * k), rod(hub, [hub[0], hub[1], side * (g.halfTrack + g.wheelWidth / 2)], 2.2 * k));
    doors.push(plate(kitOf, [[622, -66, side * 50], [682, -62, side * 49]], [[628, -88, side * 56], [676, -86, side * 56]], .8));
  }
  const s = (at(0, 0, 0)[0] - g.thirdStationX) / k;
  struts.push(rod(at(s + 38, -73, 0), at(s + 5, -96, 0), 1.9 * k));
  doors.push(plate(kitOf, [[s + 14, -74, 15], [s + 54, -75, 15]], [[s + 16, -93, 18], [s + 50, -93, 18]], .8));
  return { struts: mergeGeometries(struts), doors: mergeGeometries(doors) };
}

/** The leg that steers, about its own upright. */
export function noseLeg({ gear: g }: AirframeDimensions, { k }: Kit): BufferGeometry {
  const crown = g.thirdAxleY + 1.25 * g.thirdWheelRadius, half = g.thirdWheelWidth / 2 + 2.5 * k;
  return mergeGeometries([rod([0, -70 * k, 0], [0, crown + 10 * k, 0], 2.6 * k), rod([0, crown + 14 * k, 0], [0, crown, 0], 3.8 * k),
    rod([-5 * k, crown + 16 * k, 0], [-9 * k, crown + 7 * k, 0], 1.3 * k), rod([-9 * k, crown + 7 * k, 0], [-3 * k, crown, 0], 1.3 * k),
    rod([0, crown, 0], [0, crown, half], 2 * k), rod([0, crown, half], [0, g.thirdAxleY, half], 2 * k), rod([0, g.thirdAxleY, half], [0, g.thirdAxleY, -half], 1.6 * k)]);
}

/** What the grey version carries: missiles on the tips and under the wing, and two tanks. `pale` pieces are white. */
export function stores({ dimensions: d }: AirframeModel, kitOf: Kit): { grey: BufferGeometry; pale: BufferGeometry; dark: BufferGeometry } {
  const { at, k } = kitOf, y = d.wing.midPlaneY / k, grey: BufferGeometry[] = [], pale: BufferGeometry[] = [], dark: BufferGeometry[] = [];
  const body = (s: number, h: number, z: number, long: number, r: number, blunt: number) => loft(11, 16, (i, a) => {
    const t = [0, .02, .06, .14, .26, .5, .72, .86, .95, .99, 1][i]!;
    const w = r * (t < blunt ? Math.sqrt(1 - (1 - t / blunt) ** 2) : t > .72 ? 1 - .6 * ((t - .72) / .28) ** 1.6 * (blunt > .2 ? 1 : .25) : 1) * (t === 1 ? .02 : 1);
    return at(s + long * t, h + w * Math.cos(a), z + w * Math.sin(a));
  });
  const fins = (s: number, h: number, z: number, r: number, reach: number, chord: number) => [0, 1, 2, 3].map((n) => {
    const a = TAU * (n / 4), c = Math.cos(a), t = Math.sin(a);
    return plate(kitOf, [[s, h + r * .8 * c, z + r * .8 * t], [s + chord, h + r * .8 * c, z + r * .8 * t]],
      [[s + chord * .55, h + reach * c, z + reach * t], [s + chord, h + reach * c, z + reach * t]], .5);
  });
  const missile = (skin: BufferGeometry[], s: number, h: number, z: number, long: number, r: number, reach: number) => {
    skin.push(body(s, h, z, long, r, .09));
    dark.push(...fins(s + long * .24, h, z, r, reach * .85, 15), ...fins(s + long - 20, h, z, r, reach, 19));
  };
  for (const side of [-1, 1]) {
    // The tip missile hangs outside its rail, and its fins are the published span.
    missile(pale, 566, y, side * 361.2, 204, 4.6, 8.8);
    missile(grey, 628, y - 23, side * 296, 178, 5, 13);
    missile(pale, 592, y - 27, side * 236, 206, 7, 17);
    grey.push(body(548, y - 36, side * 158, 268, 18, .34));
    grey.push(...fins(780, y - 36, side * 158, 8, 26, 34).slice(1, 2), ...fins(780, y - 36, side * 158, 8, 26, 34).slice(3));
    for (const [z, from, to, low] of [[296, 668, 730, 19], [236, 640, 730, 21], [158, 600, 724, 20]] as const) {
      grey.push(plate(kitOf, [[from - 14, y - 3, side * z], [to, y - 3, side * z]], [[from, y - low, side * z], [to - 8, y - low, side * z]], 2));
    }
  }
  return { grey: mergeGeometries(grey), pale: mergeGeometries(pale), dark: mergeGeometries(dark) };
}

/** Replace the shared rig's hull, wing and tail. The rig keeps the hinges, the throws and the detachable pieces. */
export function shapeF16(model: AirframeModel): Kit {
  const { parts, dimensions: d } = model, kitOf = kit(d);
  parts.fuselage.geometry = mergeGeometries([hull(kitOf), oval(kitOf, CHIN, 14), fairing(kitOf), ...trimmings(kitOf)]);
  wing(model, kitOf);
  tailplane(model, kitOf);
  fin(model, kitOf);
  return kitOf;
}
