/**
 * The Super Cub V2's measures, read off the kit's own drawings.
 *
 * Every station below is in the pixels of the manual's side view (p. 4), whose two fuselage halves are
 * joined, so a number here can be checked on the page: `u` runs aft and `v` down. The scale is the
 * published 1136 mm between the cowl's face and the rudder, and six photographs with recovered cameras
 * agree with it within 1 %. Widths come from the plan view (p. 12). See docs/supercub-referencias.md.
 */
import { CatmullRomCurve3, Vector3 } from 'three';
import type { FinEdgePoint, MeasuredFuselageStation, PanelPlanformPoint, ShapeProfile } from './geometry';

export const KIT = {
  /** Drawing units per metre. */
  scale: 1719.2,
  /** The wing's leading edge, the thrust line, the cowl's face and the rudder's aft edge. */
  leading: 601, thrust: 328, face: 168, tail: 2121,
  /** Where the cowl ends over the body, and the tailpost, on which the rudder hangs. */
  firewall: 409, post: 1951,
} as const;
/** The centre of gravity behind the leading edge, metres: the middle of the published range. */
const CG = .0825;
const LENGTH = (KIT.tail-KIT.face)/KIT.scale;

/** Metres forward of the centre of gravity, and up from the thrust line. */
export const atU = (u: number) => CG-(u-KIT.leading)/KIT.scale;
export const atV = (v: number) => (KIT.thrust-v)/KIT.scale;

type Line = readonly (readonly [number, number])[];
/** A drawn line's height at a station. */
export function along(line: Line, at: number): number {
  let i = 1;
  while (i < line.length-1 && at > line[i]![0]) i++;
  const [a,b] = line[i-1]!, [c,d] = line[i]!;
  return b+(d-b)*Math.min(1,Math.max(0,(at-a)/(c-a)));
}

/** A drawn curve through its measured points, without their corners. */
const curve = (line: Line): Line => new CatmullRomCurve3(line.map(([a,b]) => new Vector3(a,b,0)),false,'centripetal')
  .getPoints(4*(line.length-1)).map(({ x, y }) => [x,y] as const);

/** The hood, the windscreen, the roof under the wing and the spine back to the fin. */
export const CROWN: Line = [[400,259.5],[434,258.5],[601,140],[625,133.5],[640,131],[660,128.5],[880,137],[907,131.5],[950,139],[1042,153],
  [1090,160],[1150,168],[1200,174],[1250,180],[1300,183.5],[1350,185.5],[1435,188],[1532,190],[1641,192],[1700,196],[1951,203]];
/** Where the flat sides roll into that crown. */
export const SHOULDER: Line = [[907,132],[950,141.5],[1042,161],[1100,171],[1200,188],[1340,199],[1482,203],[1700,206],[1951,210]];
export const KEEL: Line = [[400,449],[450,459],[500,469.5],[564,482],[757,482],[1482,382],[1875,328],[1951,317.5]];
/** Half width over the flat sides, metres. */
export const SIDE: Line = [[400,.0505],[760,.0515],[1042,.0444],[1482,.0324],[1951,.0165]];
/** The foot of the windscreen as it wraps round to the first pillar, and that pillar up to the wing. */
export const GLASS_FOOT: Line = [[434,259],[450,274],[470,287],[497,297],[520,301],[626,184],[640,168]];

/** Fin and rudder, each as `[v, u]` from the apex down: the front edge with its fillet, and the aft one. */
export const FIN_FRONT = curve([[-128.5,1933],[-125,1912],[-118,1891],[-110,1876],[-100,1863],[-88,1851],[-75,1841],[8,1791],[130,1721],[155,1706],[170,1693],[180,1681],[186,1661],[192,1641]]);
export const FIN_REAR = curve([[-128.5,1933],[-125.5,1955],[-121,1971],[-114,1988],[-104,2001],[-92,2014],[-77,2025],[-40,2043],[3,2061],[78,2091],[153,2111],[183,2119],[196,2121],[208,2120],[238,2112],[263,2096],[278,2076],[289,2046],[313,1955]]);
/** The rudder's cap runs forward over the fin above this height, as its balance. */
export const FIN_SPLIT = 8;

const HALF_SPAN = 454.6;
/** Straight wing with a quarter ellipse at each side of the tip: 111 mm long in front, 171 mm behind. */
const WING: readonly PanelPlanformPoint[] = Array.from({ length: 25 },(_,i) => {
  // From the straight panel's end outwards, closer together where the outline turns.
  const d = i === 0 ? HALF_SPAN : 91.5*(1-Math.sin((i-1)*Math.PI/46));
  const front = 60*(1-Math.sqrt(1-Math.max(0,1-d/59.5)**2)), rear = 78*(1-Math.sqrt(1-Math.max(0,1-d/91.5)**2));
  return { u: 1-d/HALF_SPAN, chordToRootChord: Math.max(0,1-(front+rear)/138), leadingShiftToRootChord: front/138 };
});

// The stabiliser's two edges (p. 3, fig. C): distance out from the centreline, then aft of the root's leading edge.
const STAB_SPAN = 223.5, STAB_CHORD = 182.5;
export const STAB_HINGE = 121.5/STAB_CHORD;
const STAB_FRONT = curve([[0,0],[32,.5],[70,4],[110,13.5],[140,22.5],[170,35.5],[188,48],[205,65.5],[215,82],[221,99],[223.5,120]]);
const STAB_REAR = curve([[0,121.6],[15,122],[19,134],[25,146],[33,156],[43,165],[65,177.5],[100,182.5],[140,179.5],[180,168.5],[205,152.5],[217,137],[221.5,127],[223.5,120.2]]);
const STABILISER: readonly PanelPlanformPoint[] = [...new Set([...STAB_FRONT,...STAB_REAR].map(([out]) => out))]
  .sort((a,b) => a-b).map((out) => {
    const front = along(STAB_FRONT,out), rear = along(STAB_REAR,out);
    return { u: out/STAB_SPAN, chordToRootChord: (rear-front)/STAB_CHORD, leadingShiftToRootChord: front/STAB_CHORD };
  });

/** The profile's stations: the skin under the glass, which the generic parts are seated on. */
const DECK: Line = [[168,290],[205,267.5],[300,264],[434,259],[1090,171],...CROWN.filter(([u]) => u > 1100)];
const STATIONS: readonly MeasuredFuselageStation[] = [168,205,300,409,434,520,601,700,800,950,1090,1200,1350,1482,1641,1800,1951,2121]
  .map((u) => ({
    t: (u-KIT.face)/(KIT.tail-KIT.face),
    halfWidthToLength: along([[168,.052],[205,.0685],[409,.0685],...SIDE],u)/LENGTH,
    topToLength: atV(along(DECK,u))/LENGTH,
    bottomToLength: atV(along([[168,372],[218,414],[302,434],...KEEL,[2121,300]],u))/LENGTH,
    shoulder: .3, corner: .15,
  }));

const edge = (line: Line, foot: number, top: number): FinEdgePoint[] => Array.from({ length: 13 },(_,i) => {
  const v = i/12, u = along(line,foot+(top-foot)*v);
  return { v, forwardToRootChord: (KIT.tail-u)/(KIT.tail-1641) };
});
const share = (u: number) => (u-KIT.face)/(KIT.tail-KIT.face);

export const CUB_V2_PROFILE: ShapeProfile = {
  aircraftNamePrefix: 'FMS PA-18 Super Cub V2',
  label: 'Super Cub V2',
  fuselage: { widthToWingspan: .103/1.7, heightToWingspan: .18/1.7, stations: STATIONS },
  wing: {
    dihedralRad: .036,
    // The published area over the span: with this outline it gives a 256 mm root, as drawn.
    chordToSpan: .42/1.7**2,
    thicknessToChord: .135, taperRatio: 1, tipCornerToTipChord: 0,
    mount: 'onRoof', planform: WING, aileronEndToHalfSpan: .871,
    midPlaneToLength: .0995/LENGTH,
  },
  tailplane: { planform: STABILISER, trailingEdgeToLength: share(1649+STAB_CHORD*2.061), midPlaneToLength: atV(233)/LENGTH },
  fin: {
    heightToTailplaneSpan: .186/.536,
    outline: { leadingEdge: edge(FIN_FRONT,192,-128.5), trailingEdge: edge(FIN_REAR,192,-128.5) },
  },
  elevator: { hinge: 'chordFraction', chordToLocalChordMax: .5 },
  cabin: {
    layout: {
      frontRamp: share(434), roofFront: share(KIT.leading), roofRearIsWingTrailingEdge: true,
      rearRamp: share(1160), wingLeadingEdge: share(KIT.leading), roofIsChord: false,
    },
    base: 'skin', deckFrom: 'skin', riseToFuselageDepth: .2, widthToFuselageWidth: 1, widthFrom: 'hull',
    cornerToHalfWidth: .2, sillToHeight: .07, frontEdgeShare: .02,
  },
  // The published length starts at the cowl's face, so the propeller turns 8 mm ahead of it.
  nose: { spinnerLengthToPropRadius: -.0525, cowling: 'round' },
  livery: {
    body: 0xf4f5f6, underside: 0xf4f5f6, accent: 0x15171b, glass: 0x15181c, spinner: 0x191a22, hub: 0xf4f5f6,
    propeller: 0x24252a, propellerTip: 0x24252a, checkerDark: 0x15171b, checkerLight: 0xf4f5f6,
    hardwareDark: 0x2a2c30, hardwareMetal: 0xacb1b3, hardwareLight: 0xf4f5f6,
  },
  textureStem: 'cubV2',
  navLightRadiusToWheelRadius: .0504,
  // 48 mm across in the photographs. The manual's plan draws 57, but with that the outline overlaps the picture.
  wheelWidthToRadius: .6,
  markings: { wingTipCheckers: false },
};
