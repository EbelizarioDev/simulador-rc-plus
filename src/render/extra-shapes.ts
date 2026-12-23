/**
 * The Extra 300's shapes, read off D. Kolmann's 1998 three-view of the type.
 *
 * Stations are pixels of that drawing: the spinner's tip at 80, the rudder's trailing edge at 1541 and the
 * thrust line at a height of 428. `drawing` puts them on the airframe, whose published length fixes the scale.
 */
import { CatmullRomCurve3, Vector3, type BufferGeometry, type Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { AirframeModel } from './airframe';
import { local, section, type PanelStyle } from './cub-wing';
import { panelPlanformAt, type AirframeDimensions, type PanelDimensions } from './geometry';
import { loft, type Point } from './model-parts';
import { layHinge } from './ranger-shapes';

export interface Drawing {
  readonly x: (station: number) => number;
  readonly y: (height: number) => number;
  readonly k: number;
}

export function drawing(d: AirframeDimensions): Drawing {
  const k = d.length / 1461;
  return { k, x: (station) => d.noseX - (station - 80) * k, y: (height) => (428 - height) * k };
}

const power = (n: number, p: number): number => Math.sign(n) * Math.abs(n) ** p;

/**
 * One section of the hull: station, half width, crown, keel, widest height, roundness, and how much of it is
 * canopy, with the sill it stands on and its half width there. The glass and the turtle deck behind it are
 * one skin with the hull, so the frame between them is paint and there is no gap to hide.
 */
type Hull = readonly [x: number, half: number, crown: number, keel: number, widest: number, round: number,
  bubble: number, sill: number, base: number];
const HULL: readonly Hull[] = [
  [174, 2, 427, 429, 428, 1, 0, 0, 0], [175, 38, 391, 465, 428, 1, 0, 0, 0], [175.5, 60, 390, 462, 427, .92, 0, 0, 0],
  [178, 70, 387, 467, 427, .9, 0, 0, 0], [186, 77, 385, 481, 427, .88, 0, 0, 0], [205, 84, 381, 500, 427, .86, 0, 0, 0],
  [230, 89, 378, 515, 427, .83, 0, 0, 0], [262, 93, 375, 528, 427, .8, 0, 0, 0], [320, 96, 370, 543, 427, .77, 0, 0, 0],
  [380, 97, 366, 553, 427, .74, 0, 0, 0], [450, 97, 364, 558, 427, .7, 0, 0, 0], [520, 97, 363, 557, 427, .68, 0, 0, 0],
  [548, 97, 361, 556, 427, .67, .15, 368, 30], [566, 96, 345, 555, 427, .67, .7, 370, 48], [584, 96, 330, 553, 427, .66, 1, 371, 58],
  [610, 95, 313, 550, 427, .66, 1, 374, 66], [650, 94, 298, 545, 427, .65, 1, 379, 71], [700, 92, 290, 541, 427, .65, 1, 383, 74],
  [760, 89, 288, 536, 428, .65, 1, 388, 75], [830, 84, 293, 529, 429, .65, 1, 393, 73], [900, 78, 305, 522, 430, .66, 1, 398, 69],
  [965, 72, 317, 516, 431, .7, .9, 400, 64], [1040, 62, 331, 509, 432, .74, .7, 402, 55], [1100, 54, 341, 503, 433, .78, .5, 404, 47],
  [1180, 44, 354, 494, 433, .82, .3, 405, 38], [1250, 35, 365, 487, 433, .86, .1, 406, 30], [1300, 28, 373, 481, 432, .88, 0, 0, 0],
  [1360, 20, 380, 474, 431, .9, 0, 0, 0], [1415, 13, 385, 469, 430, .92, 0, 0, 0], [1428, 11, 387, 468, 430, .92, 0, 0, 0],
  [1429, .5, 427, 429, 428, 1, 0, 0, 0],
];

function hull(at: Drawing): BufferGeometry {
  // Finer rows between the drawn ones, on a curve through them; the two ends stay sharp.
  const rows: number[][] = [];
  HULL.forEach((row, i) => {
    rows.push([...row]);
    const next = HULL[i + 1];
    if (i < 5 || next === undefined || next[0] - row[0] < 15) return;
    const before = HULL[i - 1]!, after = HULL[i + 2] ?? next;
    for (const t of [1 / 3, 2 / 3]) {
      rows.push(row.map((p1, c) => {
        const p2 = next[c]!, w = next[0] - row[0];
        if (c === 0) return p1 + w * t;
        // Sill and base are 0 where there is no canopy to stand on them.
        if (c > 5 && (p1 === 0 || p2 === 0 || before[c] === 0 || after[c] === 0)) return c > 6 ? p1 || p2 : p1 + (p2 - p1) * t;
        const m1 = (p2 - before[c]!) / (next[0] - before[0]) * w, m2 = (after[c]! - p1) / (after[0] - row[0]) * w;
        return (2 * t ** 3 - 3 * t ** 2 + 1) * p1 + (t ** 3 - 2 * t ** 2 + t) * m1 + (3 * t ** 2 - 2 * t ** 3) * p2 + (t ** 3 - t ** 2) * m2;
      }));
    }
  });
  const sides = 80;
  return loft(rows.length, sides, (i, a): Point => {
    const [x, half, crown, keel, widest, round, bubble, sill, base] = rows[i]! as unknown as Hull;
    const side = Math.sign(Math.sin(a)) || 1;
    const from = Math.min(a, 2 * Math.PI - a);
    let height: number, wide: number;
    if (from <= Math.PI / 2) {
      height = widest + (crown - widest) * power(Math.cos(from), round);
      wide = half * power(Math.sin(from), round);
      if (bubble > 0) {
        const share = from / (Math.PI / 2), split = .64;
        const b = Math.PI / 2 * (share < split ? share / split : (share - split) / (1 - split));
        const glass = share < split
          ? [sill + (crown - sill) * Math.cos(b) ** .92, base * Math.sin(b) ** .88]
          : [widest + (sill - widest) * Math.cos(b) ** .8, base + (half - base) * Math.sin(b) ** .8];
        height += (glass[0]! - height) * bubble;
        wide += (glass[1]! - wide) * bubble;
      }
    } else {
      const t = power(-Math.cos(from), round * .85);
      height = widest + (keel - widest) * t;
      // Flat sides that lean in toward a narrower floor.
      wide = half * power(Math.sin(from), round * .85) * (1 - .24 * t);
    }
    return [at.x(x), at.y(height), side * wide * at.k];
  });
}

/** Spanwise ribs from the port side to the starboard one, as `section` wants them. */
const ribs = (side: number, from: number, to: number, steps: number): number[] => {
  const list = Array.from({ length: steps + 1 }, (_, i) => from + (to - from) * i / steps);
  return side < 0 ? list.reverse().map((z) => -z) : list;
};

/** One straight wing on the thrust line, with ailerons of one chord along nearly the whole trailing edge. */
function wing({ parts, dimensions: d }: AirframeModel): void {
  const panel = d.wing, semi = panel.span / 2, root = panel.rootChord;
  const linear = (z: number) => panelPlanformAt(panel, z).chord / root;
  const style: PanelStyle = { edge: .0008, half: .046, camber: 0, scallop: false,
    // The section keeps its proportions out to the tip.
    swell: (z) => linear(z) / Math.min(1, Math.sqrt(linear(z)) * 1.3) };
  const inner = .24 * semi, outer = .992 * semi;
  const hinge = (z: number) => {
    const { leadingX, chord } = panelPlanformAt(panel, z);
    return leadingX - chord + d.aileron.chord;
  };
  const fixed = [section(panel, [-inner, 0, inner], style)];
  for (const side of [-1, 1]) {
    const mesh = side < 0 ? parts.aileronLeft : parts.aileronRight;
    fixed.push(section(panel, ribs(side, inner, outer, 12), style, { hinge, moving: false }),
      section(panel, ribs(side, outer, semi, 1), style));
    const end = (z: number) => new Vector3(hinge(z), panel.midPlaneY, side * z);
    layHinge(mesh.parent as never, end(inner), end(outer));
    local(mesh, section(panel, ribs(side, inner + .0015, outer - .0015, 12), style, { hinge, moving: true }));
  }
  parts.wing.geometry = mergeGeometries(fixed);
}

/** The tailplane, above the thrust line, and an elevator in two halves that clear the rudder. */
function tailplane(model: AirframeModel, at: Drawing): PanelDimensions {
  const { parts, dimensions: d } = model;
  const panel: PanelDimensions = { ...d.tailplane, midPlaneY: at.y(397) };
  const semi = panel.span / 2, line = d.elevator.hingeX;
  const style: PanelStyle = { edge: .0007, half: .0145, camber: 0, scallop: false };
  parts.tailplane.geometry = section(panel, [...ribs(-1, 0, semi, 6), ...ribs(1, 0, semi, 6).slice(1)], style, { hinge: line, moving: false });
  layHinge(parts.elevator.parent as never, new Vector3(line, panel.midPlaneY, 0), new Vector3(line, panel.midPlaneY, 1));
  local(parts.elevator, mergeGeometries([-1, 1].map((side) =>
    section(panel, ribs(side, .024, semi, 6), style, { hinge: line, moving: true }))));
  return panel;
}

const HINGE = 1433;
/** Height, leading edge and trailing edge of the fixed fin, from inside the hull up to the balance horn. */
const FIN: readonly (readonly [number, number])[] = [
  [420, 1262], [372, 1268], [368, 1284], [361, 1297], [350, 1304], [330, 1314], [285, 1336], [240.5, 1358],
];
/** The same for the rudder. Its horn reaches forward over the fin, and its heel hangs below the tail cone. */
const RUDDER: readonly (readonly [number, number, number])[] = [
  [468.5, HINGE + 2, 1462], [466, HINGE + 1, 1496], [462, HINGE, 1518], [454, HINGE, 1532], [442, HINGE, 1539],
  [430, HINGE, 1541], [400, HINGE, 1533], [350, HINGE, 1521], [300, HINGE, 1509], [250, HINGE, 1497],
  [239.6, HINGE, 1494.5], [239.4, 1358.5, 1494.4], [220, 1368, 1489.8], [197, 1379, 1484.4], [194.5, 1381, 1483],
];

/** A tall fin and a rudder squared at the top, with its horn balance. */
function fin(model: AirframeModel, at: Drawing): void {
  const { parts } = model;
  const slab = (levels: readonly (readonly [number, number, number])[], thickest: number) => loft(levels.length, 40, (i, a): Point => {
    const [height, nose, tail] = levels[i]!;
    const f = .5 + .5 * Math.cos(a), station = tail + (nose - tail) * f;
    const cap = i === 0 || i === levels.length - 1 ? .35 : 1;
    // Thickest at the hinge line, thin toward both outer edges.
    const from = Math.abs(station - HINGE) / (station < HINGE ? 150 : 108);
    return [at.x(station), at.y(height), power(Math.sin(a), .42) * thickest * cap * (1 - .68 * Math.min(1, from) ** 1.2)];
  });
  parts.fin.geometry = slab(FIN.map(([height, nose]) => [height, nose, HINGE - .8] as const), .0125);
  const pivot = parts.rudder.parent!;
  pivot.position.set(at.x(HINGE), at.y(428), 0);
  pivot.rotation.set(0, 0, 0);
  local(parts.rudder, slab(RUDDER, .0118));
}

/** Two arched legs in one fairing each, from the belly out and down to the wheel. */
export function springGear({ gear: g }: AirframeDimensions, at: Drawing): BufferGeometry {
  return mergeGeometries([-1, 1].map((side) => {
    const x = g.mainStationX, foot = side * (g.halfTrack - g.wheelWidth / 2 - .006);
    const path = new CatmullRomCurve3([
      new Vector3(x - .006, at.y(535), side * .03), new Vector3(x - .006, at.y(545), side * .085),
      new Vector3(x - .004, at.y(550), side * (.085 + .45 * (g.halfTrack - .125))),
      new Vector3(x - .001, at.y(566), side * (g.halfTrack - .058)), new Vector3(x, at.y(588), side * (g.halfTrack - .033)),
      new Vector3(x, g.axleY, foot),
    ]);
    const rows = 26;
    return loft(rows + 1, 16, (i, a): Point => {
      const t = i / rows, p = path.getPoint(t), along = path.getTangent(t);
      const broad = .046 - .029 * Math.min(1, t * 1.4) ** .7, thin = .0085 - .004 * t;
      // The section's thin side faces outward from the arch.
      const across = new Vector3(0, -along.z, along.y).normalize().multiplyScalar(thin * Math.sin(a) * side);
      return [p.x + broad * Math.cos(a), p.y + across.y, p.z + across.z];
    });
  }));
}

/** One teardrop pant: blunt in front, longest behind the axle, with the tyre showing underneath. */
export function wheelPant({ gear: g }: AirframeDimensions, side: -1 | 1): BufferGeometry {
  const r = g.wheelRadius, rows = 24;
  return loft(rows + 1, 28, (i, a): Point => {
    const u = i / rows, s = i === 0 || i === rows ? .0002 : Math.sin(Math.PI * u ** .62) ** .72;
    const low = Math.cos(a) < 0 ? .8 : 1;
    return [g.mainStationX + r * (2 - 4.7 * u), g.axleY + r * (.34 + .28 * u + .98 * s * Math.cos(a) * low),
      side * g.halfTrack + (g.wheelWidth / 2 + .012) * s * Math.sin(a)];
  });
}

/** A pointed spinner, from the disc to the nose station. */
export function extraSpinner({ propeller: p, noseX }: AirframeDimensions, at: Drawing): BufferGeometry {
  const rings = [0, .004, .018, .05, .12, .24, .4, .58, .74, .87, .95, .99, 1, 1.04, 1.05, 1.051];
  const length = noseX - p.stationX, radius = 37 * at.k;
  return loft(rings.length, 44, (i, a): Point => {
    const t = rings[i]!, r = radius * (t > 1.04 ? .01 : t >= 1 ? .995 : Math.sqrt(1 - (1 - t) ** 1.7));
    return [(1 - t) * length, r * Math.cos(a), r * Math.sin(a)];
  });
}

/** Replace the shared rig's hull, wing and tail. The rig keeps the hinges, throws and detachable pieces. */
export function shapeExtra(model: AirframeModel): { at: Drawing; tail: PanelDimensions } {
  const at = drawing(model.dimensions), { parts, dimensions: d } = model;
  parts.fuselage.geometry = hull(at);
  wing(model);
  const tail = tailplane(model, at);
  fin(model, at);
  const lens = parts.navLightTail as Mesh;
  lens.position.set(at.x(1484) + d.navLights[2]!.radius, at.y(212), 0);
  return { at, tail };
}
