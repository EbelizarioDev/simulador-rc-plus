/**
 * The Twin Otter's measures, read off the kit itself.
 *
 * Plan stations and widths come from the maker's own silhouette, 0.8837 mm to the pixel at the published
 * length. Heights come from the side photograph through its recovered camera, 1.73 m to the side of the
 * keel. In every table `s` runs aft of the nose tip, `h` up from it and `z` out, in millimetres.
 * See docs/calibration/twin-otter-1450.md.
 */
import type { FinEdgePoint, MeasuredFuselageStation, PanelPlanformPoint, ShapeProfile } from './geometry';

export const LENGTH = 1044;
const HALF_SPAN = 725, HALF_TAIL = 259;
/** The wing's leading edge, the CG behind it and the CG above the nose tip. */
const LEADING = 328.5, CG = { aft: 51, up: 40 } as const;

/** Metres forward of the CG and up from it. */
export const atS = (s: number) => (LEADING+CG.aft-s)/1000;
export const atH = (h: number) => (h-CG.up)/1000;

export type Line = readonly (readonly [number, number])[];
/** A measured line's value at a station. Level beyond both ends. */
export function along(line: Line, at: number): number {
  let i = 1;
  while (i < line.length-1 && at > line[i]![0]) i++;
  const [a,b] = line[i-1]!, [c,d] = line[i]!;
  return b+(d-b)*Math.min(1,Math.max(0,(at-a)/(c-a)));
}

/** The fuselage from the side: nose, windscreen, the flat roof over the wing and the straight taper to the rudder. */
export const CROWN: Line = [[0,0],[1.5,5],[4,10],[9,15.5],[17,21.5],[36.5,29.5],[69,40],[102,50],[125,55.5],[141,58],[147,61],[173,80],[181,84.5],
  [192,88],[205,90],[225,91],[330,91],[503,88.5],[551,86.5],[640,82.5],[695,79.5],[822,75.5],[925,72]];
export const KEEL: Line = [[0,0],[1.5,-4.5],[4,-7.5],[9,-10],[17,-12.5],[36.5,-17.5],[69,-24],[105,-30],[134,-33.5],[199,-37],[238,-38.5],[395,-40],
  [525,-38],[565,-35],[597,-31],[656,-23.5],[753,-10],[851,4],[910,11.5],[925,13.5]];
/** Half width from above. */
export const BEAM: Line = [[0,0],[1.5,6.5],[4,9.2],[8,12],[15,15.8],[22,19],[36,25],[50,30],[57,32.5],[75,36.7],[93,40.6],[110,44.2],[128,46.8],[146,48.8],
  [163,50.6],[181,52.2],[199,53.5],[216,55.2],[252,56.5],[287,57],[340,57],[517,53],[552,49.8],[587,47.2],[623,44],[693,36.7],[764,28.3],[835,19.6],[925,9]];
/** The foot and the head of the windscreen on the centreline. Both sweep aft with the square of the distance out. */
export const SCREEN = { foot: 145, head: 173, footSweep: .0058, headSweep: .0066 } as const;

const WING_FRONT: Line = [[0,328.5],[688,328.5],[697,329.8],[703,331.8],[710,336.5],[716,344.6],[720.6,353.5],[723,362],[724.4,371],[725,380]];
const WING_REAR: Line = [[0,503.7],[688,503.7],[695,502],[703.5,495],[707.5,486],[712,468],[716,450.7],[719.8,433],[722.5,415],[724.4,398],[725,381]];
const TAIL_FRONT: Line = [[0,865],[240,865],[247,866],[253.4,869.6],[257,876.6],[258,883.7],[259,898]];
const TAIL_REAR: Line = [[0,989.8],[240,989.8],[246,988],[251.7,982.7],[255,968.6],[257.8,947],[259,926]];
/** A panel's outline as the shared planform, from its two measured edges. */
function planform(front: Line, rear: Line, half: number): readonly PanelPlanformPoint[] {
  const lead = front[0]![1], chord = rear[0]![1]-lead;
  return [...new Set([...front,...rear].map(([z]) => z))].sort((a,b) => a-b).map((z) => ({
    u: z/half, chordToRootChord: (along(rear,z)-along(front,z))/chord, leadingShiftToRootChord: (along(front,z)-lead)/chord,
  }));
}
/** Hinges, stations aft; and where the panels part, out from the keel. */
export const HINGE = { wing: 466.7, tail: 930, horn: 903 } as const;
export const PARTS = { root: 58.6, split: 334.9, aileronEnd: 693, horn: 225, elevator: 16 } as const;

/** Fin and rudder by height: the leading edge with its fillet, the raked hinge and the trailing edge. */
export const FIN_FRONT: Line = [[14,900],[60,812],[70,800],[76,818],[85,840],[96,853],[107,861],[272,937],[277,940.5],[279,947]];
export const FIN_REAR: Line = [[14,924],[24,1000],[31,1002],[274,1044],[279,1040]];
export const FIN_TOP = 279;
export const rudderHinge = (h: number) => 924+.328*(h-14);

/** The left nacelle's lines, and how far out both are. */
export const NACELLE = {
  out: 179.5, axis: 77, prop: 238,
  top: [[248,91],[250,94],[254,97.5],[262,100.5],[276,103],[325,104],[362,104],[400,101],[422,97],[431,93]] as Line,
  low: [[248,63],[249.5,50],[252,42.5],[257,38.8],[264,38.3],[322,45],[357,54],[389,63],[415,67],[431,69]] as Line,
  half: [[248,14],[251,16],[257,18],[268,20],[285,21.3],[340,22],[371,21.5],[425,19],[431,17]] as Line,
} as const;

const share = (s: number) => s/LENGTH;
const STATIONS: readonly MeasuredFuselageStation[] = [0,17,36.5,69,105,141,173,205,252,330,503,552,623,693,764,835,925,1044].map((s) => ({
  t: share(s), halfWidthToLength: share(Math.max(3,along(BEAM,s))), topToLength: (along(CROWN,s)-CG.up)/LENGTH,
  bottomToLength: (along(KEEL,s)-CG.up)/LENGTH, shoulder: .35, corner: .35,
}));
const FIN_FOOT = 72, FIN_CHORD = LENGTH-812;
const finEdge = (line: Line): FinEdgePoint[] => Array.from({ length: 13 },(_,i) => {
  const v = i/12;
  return { v, forwardToRootChord: (LENGTH-along(line,FIN_FOOT+(FIN_TOP-FIN_FOOT)*v))/FIN_CHORD };
});

export const TWIN_OTTER_PROFILE: ShapeProfile = {
  aircraftNamePrefix: 'Twin Otter',
  label: 'Twin Otter · 1450 mm',
  fuselage: { widthToWingspan: .114/1.45, heightToWingspan: .131/1.45, stations: STATIONS },
  wing: {
    mount: 'flushCrown', dihedralRad: .0436, midPlaneToLength: (71-CG.up)/LENGTH,
    chordToSpan: .2485/1.45**2, thicknessToChord: .14, taperRatio: 1, tipCornerToTipChord: 0,
    planform: planform(WING_FRONT,WING_REAR,HALF_SPAN), aileronEndToHalfSpan: PARTS.aileronEnd/HALF_SPAN,
  },
  tailplane: { planform: planform(TAIL_FRONT,TAIL_REAR,HALF_TAIL), trailingEdgeToLength: share(989.8), midPlaneToLength: (101-CG.up)/LENGTH },
  fin: { heightToTailplaneSpan: (FIN_TOP-FIN_FOOT)/(2*HALF_TAIL), outline: { leadingEdge: finEdge(FIN_FRONT), trailingEdge: finEdge(FIN_REAR) } },
  elevator: { hinge: 'constantChord', chordToLocalChordMax: .6 },
  cabin: {
    layout: { frontRamp: share(141), roofFront: share(205), roofRearIsWingTrailingEdge: true, rearRamp: share(551), wingLeadingEdge: share(LEADING), roofIsChord: false },
    base: 'skin', deckFrom: 'skin', riseToFuselageDepth: .02, widthToFuselageWidth: 1, widthFrom: 'hull',
    cornerToHalfWidth: .3, sillToHeight: .1, frontEdgeShare: .02,
  },
  nose: { spinnerLengthToPropRadius: 0, cowling: 'round' },
  livery: {
    body: 0xf4f5f6, underside: 0xf4f5f6, accent: 0xd0241a, glass: 0x3b434d, spinner: 0xc6cbd8, hub: 0xc9cdd6,
    propeller: 0x1d1f23, propellerTip: 0xf4f5f6, checkerDark: 0x1d1f23, checkerLight: 0xf4f5f6,
    hardwareDark: 0x25282c, hardwareMetal: 0xb4b8ba, hardwareLight: 0xe6e8ec,
  },
  textureStem: 'twinOtter',
  navLightRadiusToWheelRadius: .13,
  wheelWidthToRadius: .76,
  noseWheelToMainRadius: .6,
  markings: { wingTipCheckers: false },
};
