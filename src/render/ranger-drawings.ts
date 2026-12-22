import { planformMeanChordRatio, type PanelDimensions } from './geometry';

export type RangerSize = 'ranger' | 'ranger850' | 'ranger1800';

/** [station, crown, keel] in the drawing's own units, then the half width in metres, how round the
 * section is (1 an ellipse, 0.3 nearly a box), how much its roof narrows and how much its belly does. */
export type HullStation = readonly [number, number, number, number, number, number, number?];
/** [height, leading edge, hinge line, trailing edge] of the fin and its rudder. */
export type FinLevel = readonly [number, number, number, number];

/**
 * One size of the Ranger as its instruction manual draws it.
 *
 * Side-view numbers are read off the kit drawings on page 3 of each manual, in the units of that
 * drawing: x grows aft, y grows down and the thrust line is `thrustLine`. The published length sets
 * the scale and the wing's leading edge places the drawing on the airframe. Widths come from the
 * plan and rear views. The livery is declared in the same units, so shape and paint line up.
 */
export interface RangerDrawing {
  readonly metresPerUnit: number;
  readonly leadingEdge: number;
  readonly thrustLine: number;
  /** Height of the thrust line over the CG in metres. */
  readonly lift?: number;
  readonly hull: readonly HullStation[];
  /** The rudder's lower end, which closes the stern. */
  readonly stern: readonly HullStation[];
  readonly fin: readonly FinLevel[];
  readonly finHalfThickness: number;
  readonly wing: {
    readonly half: number;
    readonly camber: number;
    readonly rootZ: number;
    /** Outer end of the inboard trailing edge, or of the flaps. */
    readonly split: number;
    readonly aileronInner: number;
    readonly aileronChord: number;
    readonly aileronOuter?: number;
    readonly droop: number;
    /** How much of the thickness the last few centimetres lose. */
    readonly fade?: number;
    /** The wing as drawn, where the flight data's own outline is another. */
    readonly panel?: Pick<PanelDimensions, 'rootChord' | 'planform' | 'dihedralRad'>;
    /** The one-piece wing is cut back over the cabin: from the leading and the trailing edge. */
    readonly notch?: { readonly halfWidth: number; readonly front: number; readonly rear: number };
  };
  readonly tail: { readonly span: number; readonly rootChord: number; readonly leading: number;
    readonly height: number; readonly hinge: number; readonly half: number;
    readonly outline?: NonNullable<PanelDimensions['planform']>;
    /** The elevator's halves stand clear of the rudder: half the gap at the hinge, and its growth aft. */
    readonly gap?: readonly [number, number] };
  readonly strut: { readonly foot: readonly [number, number, number]; readonly tip: readonly [number, number];
    readonly radius: number };
  readonly gear: { readonly hip: readonly [number, number, number]; readonly noseTop: readonly [number, number];
    /** Radius and width of the tyres, where they are not the flight data's. */
    readonly mainTyre?: readonly [number, number]; readonly noseTyre?: readonly [number, number] };
  /** `tip` and `disc` are the stations of its point and of the propeller, unless the data gives them. */
  readonly spinner: { readonly length: number; readonly radius: number; readonly tip?: number; readonly disc?: number };
  /** The catch of the battery hatch, on the cowl: its two ends. */
  readonly latch?: readonly [number, number, number, number];
  /** The landing light, low in the cowl. */
  readonly lamp?: readonly [number, number];
}

/** The 850 and the 1800 carry the same tailplane outline, drawn on page 3 of the larger one's manual. */
export const TAIL_OUTLINE: NonNullable<PanelDimensions['planform']> = [
  { u: 0, chordToRootChord: 1, leadingShiftToRootChord: 0 },
  { u: .107, chordToRootChord: .982, leadingShiftToRootChord: 0 },
  { u: .87, chordToRootChord: .708, leadingShiftToRootChord: .152 },
  { u: .914, chordToRootChord: .68, leadingShiftToRootChord: .162 },
  { u: .945, chordToRootChord: .645, leadingShiftToRootChord: .186 },
  { u: .968, chordToRootChord: .55, leadingShiftToRootChord: .222 },
  { u: .985, chordToRootChord: .4, leadingShiftToRootChord: .272 },
  { u: .996, chordToRootChord: .235, leadingShiftToRootChord: .33 },
  { u: 1, chordToRootChord: .11, leadingShiftToRootChord: .385 },
];

export const RANGER_850_DRAWING: RangerDrawing = {
  metresPerUnit: .657/1938,
  leadingEdge: 437,
  thrustLine: 441,
  hull: [
    [105,440,442,.0001,1,0], [105.5,405,476,.0125,.95,0], [108,398,484,.0175,.9,0],
    [113,393,496,.0225,.86,0], [122,389,512,.0272,.82,0], [135,386.5,528,.0312,.78,0],
    [152,385,542,.0343,.74,0], [192,382,560,.0372,.68,0], [240,380,571,.0388,.62,0],
    [300,377,581,.0405,.57,0], [340,375.5,587,.0420,.54,0], [354,369,588,.0424,.52,.02],
    [378,345,592,.0430,.49,.06], [404,319,595,.0435,.46,.10], [428,296,597,.0437,.44,.13],
    [448,280,598,.0437,.43,.15], [470,270,599,.0437,.42,.16], [530,268,600,.0437,.42,.13],
    [600,268,598,.0437,.42,.11], [720,271,592,.0410,.43,.11], [790,275,586,.0392,.45,.12],
    [830,286,583,.0382,.46,.14], [870,308,580,.0373,.48,.14], [915,344,576,.0361,.51,.11],
    [950,375,573,.0350,.55,.06], [975,393,571,.0343,.60,.02], [1000,395,569,.0336,.64,0],
    [1050,397,566,.0320,.68,0], [1200,407,554,.0272,.72,0], [1400,419,540,.0196,.76,0],
    [1550,427,528,.0138,.80,0], [1662,433,518,.0095,.82,0], [1668,434,517,.0093,.82,0],
  ],
  stern: [
    [1669,434,517,.0092,.82,0], [1700,433,512,.0082,.82,0], [1735,431,503,.0068,.82,0],
    [1765,428,491,.0052,.85,0], [1790,424,476,.0036,.88,0], [1806,420,466,.0022,.92,0],
    [1812,416,461,.0008,1,0],
  ],
  fin: [
    [445,1045,1668,1812], [397,1045,1695,1813], [390,1124,1699,1818], [380,1238,1704.5,1823], [370,1352,1710,1827.5],
    [359,1477,1716.5,1832.5], [355,1492,1718.5,1834], [345,1500,1724.5,1838.5], [300,1541,1750.5,1858.5],
    [200,1631,1807.5,1903], [110,1713,1859,1942.5], [95,1726.5,1867,1949], [92,1729.5,1864,1950.5], [68,1751,1823,1961],
    [58,1760,1825.5,1965], [53,1765,1828,1966], [48,1770,1831,1946], [43,1779,1834,1912], [39,1790,1836,1880], [35.5,1812,1838,1848],
  ],
  finHalfThickness: .0040,
  wing: {
    half: .0118, camber: .0016, rootZ: .0342, split: .411*.425, aileronInner: .411*.425, aileronChord: .0365,
    droop: .0065, notch: { halfWidth: .0342, front: .0119, rear: .0365 },
  },
  tail: { span: .322, rootChord: .1041, leading: 1468, height: 453, hinge: 1671, half: .0040 },
  strut: { foot: [490,541,.0385], tip: [.33,.232], radius: .0021 },
  gear: { hip: [715,573,.036], noseTop: [240,566] },
  spinner: { length: 74, radius: .0119 },
  lamp: [122,494],
};

export const RANGER_1800_DRAWING: RangerDrawing = {
  metresPerUnit: 1.335/1832,
  leadingEdge: 506,
  thrustLine: 270,
  hull: [
    [142,269,271,.0001,1,0], [142.6,236,302,.026,.95,0], [146,227,310,.034,.9,0],
    [152,222.5,318,.042,.86,0], [162,219,328,.050,.82,0], [178,216,343,.057,.78,0],
    [206,213,365,.064,.72,0], [240,209.5,386,.069,.66,0], [270,206.5,395,.072,.62,0],
    [310,202,401,.075,.58,0], [360,197,404,.078,.55,0], [398,193.5,405,.080,.52,0],
    [410,186,405,.0805,.50,.02], [430,170,406,.081,.48,.05], [465,139,407,.0818,.45,.08],
    [495,113,407,.0822,.42,.10], [506,101,407,.0824,.41,.10], [518,91,407,.0825,.40,.10],
    [540,83,407,.0825,.38,.09], [580,77,406,.0825,.37,.07], [620,75,404,.0825,.37,.06],
    [700,80,398,.080,.38,.06], [775,92,389,.077,.40,.08], [830,103,383,.0745,.43,.10],
    [870,117,379,.0725,.45,.11], [905,133,375,.071,.48,.11], [950,160,370,.0685,.53,.07],
    [980,180,366,.0665,.58,.02], [995,184,364,.0655,.61,0], [1065,184,355,.0605,.66,0],
    [1250,185,335,.0460,.72,0], [1450,187,313,.0302,.77,0], [1500,195,307,.0263,.79,0],
    [1640,203,293,.0155,.82,0], [1643,203,292,.0153,.82,0],
  ],
  stern: [
    [1644.5,203,292,.0152,.82,0], [1675,204,287,.0138,.82,0], [1705,206,277,.0112,.82,0],
    [1732,209,264,.0078,.85,0], [1748,212,250,.0046,.88,0], [1757,216,238,.0018,.95,0], [1759,220,234,.0006,1,0],
  ],
  fin: [
    [222,1174,1645,1764], [185,1174,1650,1776.5], [178,1210,1654,1779], [165,1278,1660,1784], [145,1382,1670,1791.5], [128,1470,1679,1798],
    [124,1483,1681,1799], [110,1495,1688,1804.5], [50,1545,1717,1827], [0,1587,1741,1845.5], [-45,1624.5,1763,1862],
    [-52,1630.5,1766,1865], [-55,1633,1760,1866], [-70,1645,1726,1871.5], [-111,1679,1741,1887], [-122,1690.5,1746.5,1891],
    [-130,1703,1750,1894], [-134,1711,1752,1880], [-138,1721,1754,1843], [-142,1741,1756,1764],
  ],
  finHalfThickness: .0085,
  wing: { half: .0225, camber: .003, rootZ: .084, split: .396, aileronInner: .396, aileronChord: .060, droop: .018 },
  tail: { span: .68, rootChord: .2193, leading: 1450, height: 213, hinge: 1627, half: .0088 },
  strut: { foot: [526,365,.070], tip: [.28,.387], radius: .0048 },
  gear: { hip: [741,384,.058], noseTop: [345,392] },
  spinner: { length: 80, radius: .0275 },
  lamp: [160,322],
};

/** The V2's wing in plan (page 10 of its manual): straight to the break, then two sweeps and the tip. */
const PLAN_1220: NonNullable<PanelDimensions['planform']> = [
  { u: 0, chordToRootChord: 1, leadingShiftToRootChord: 0 },
  { u: .4244, chordToRootChord: 1, leadingShiftToRootChord: 0 },
  { u: .9552, chordToRootChord: .795, leadingShiftToRootChord: .0595 },
  { u: .9731, chordToRootChord: .775, leadingShiftToRootChord: .0744 },
  { u: .9843, chordToRootChord: .742, leadingShiftToRootChord: .104 },
  { u: .9922, chordToRootChord: .695, leadingShiftToRootChord: .149 },
  { u: .9978, chordToRootChord: .641, leadingShiftToRootChord: .202 },
  { u: 1, chordToRootChord: .589, leadingShiftToRootChord: .253 },
];

/**
 * The 1220 V2, from the front and rear fuselage on page 3 of its manual joined at their seam. The
 * whole side view, spinner to fin, is the published 947 mm.
 *
 * The flight data was estimated before this drawing was read, and it stays as it is: the drawing is
 * placed by the wing. Its leading edge is where the CG range puts it and its middle at the height the
 * flight gives it, which leaves the thrust line 13 mm above the CG. The wheels stand where the core
 * touches the strip, so their stations and track are the data's; the tyres are the real sizes.
 */
export const RANGER_1220_DRAWING: RangerDrawing = {
  metresPerUnit: .947/1966,
  leadingEdge: 496.6,
  thrustLine: 340,
  lift: .013,
  hull: [
    [144,338,340,.0001,1,0], [144.4,304,358,.026,.8,0], [145.5,291,371,.0385,.68,0,.06],
    [148,286,378.5,.0448,.62,0,.12], [153,282.5,385,.0484,.59,0,.16], [161,279,393,.0511,.57,0,.18],
    [174,275.5,406,.0536,.56,0,.20], [190,272.5,420,.0553,.55,0,.22], [212,269.5,434,.0565,.58,0,.27],
    [240,266,446.5,.0573,.57,0,.27], [272,262.5,454.5,.0577,.56,0,.27], [310,258.5,459,.0580,.55,0,.27],
    [355,254.5,462,.0582,.54,0,.27], [393,251.5,464,.0583,.53,0,.23], [402,242.5,464.3,.0583,.51,.02,.22],
    [420,221,465,.0583,.48,.05,.21], [450,193,466,.0584,.44,.06,.18], [470,176,466.5,.0584,.38,.06,.16],
    [485,164.5,466.5,.0584,.35,.05,.14], [500,155.5,466.3,.0584,.29,.03,.13], [517,148.5,466,.0584,.23,.01,.13],
    [534,144,465.8,.0584,.19,0,.13], [556,144,465.3,.0584,.19,0,.13], [574,154,465,.0584,.25,0,.13],
    [600,161,464,.0584,.32,0,.13], [700,161,459,.0583,.34,.01,.13], [785,161,451.5,.0575,.36,.03,.13],
    [840,163,446,.0561,.38,.06,.13], [872,166,443,.0545,.45,.10,.13], [895,170.5,440.5,.0530,.48,.12,.13],
    [920,179,438,.0514,.51,.13,.13], [945,189.5,435.5,.0498,.54,.12,.13], [970,203,433,.0483,.57,.10,.13],
    [995,218,430.5,.0472,.60,.07,.13], [1018,233.5,428,.0463,.60,.03,.13], [1033,241.5,426.5,.0458,.62,0,.13],
    [1050,242,425,.0452,.63,0,.13], [1080,242,421,.0441,.64,0,.13], [1200,242.5,408.5,.0392,.66,0,.13],
    [1350,243,393,.0328,.69,0,.13], [1500,243.5,378,.0267,.73,0,.13], [1650,243.5,362.5,.0208,.77,0,.13],
    [1768,244,350.5,.0148,.80,0,.13], [1770,244,350.3,.0147,.80,0,.13],
  ],
  stern: [
    [1770.7,244,350,.0142,.80,0,.08], [1795,244,344.5,.0122,.80,0,.08], [1816,244,338,.0104,.81,0,.08],
    [1832,244,331.5,.0090,.82,0,.06], [1846,244,324,.0076,.84,0], [1861,244,312,.0060,.87,0],
    [1874,244,290,.0044,.90,0], [1881,244,268,.0030,.93,0], [1886,244.5,253,.0016,.96,0], [1888,245.5,247,.0005,1,0],
  ],
  fin: [
    [270,1116,1751.5,1880], [242,1116,1767,1889], [229,1227,1774.5,1893], [217,1329,1781,1897.5],
    [202,1457,1789,1903], [190,1563,1795.5,1907.5], [186,1594,1798,1909], [172,1608,1805.5,1914],
    [143,1632,1821.5,1925], [72,1692,1860.5,1951.7], [-8,1758,1904.5,1981.5], [-14.5,1764,1908,1984],
    [-16,1765,1905.5,1984.5], [-40,1785,1858,1993.5], [-48,1792,1862.5,1997], [-58,1801.5,1868,2001],
    [-66,1813.5,1872.5,2004], [-69,1819,1874,2006], [-72.5,1827,1876,1974], [-75.5,1838,1878,1940],
    [-77.5,1850,1880,1912], [-78.5,1862,1881,1886],
  ],
  finHalfThickness: .0056,
  wing: {
    half: .0118, camber: .003, rootZ: .0585, split: .2589, aileronInner: .2589, aileronOuter: .518, aileronChord: .0438,
    droop: .015, fade: .25, notch: { halfWidth: .0585, front: .0262, rear: .0343 },
    // The outline encloses the published 25.4 dm2.
    panel: { planform: PLAN_1220, rootChord: .254/1.22/planformMeanChordRatio(PLAN_1220), dihedralRad: .015 },
  },
  tail: {
    span: .42, rootChord: .1431, leading: 1587, height: 311, hinge: 1761, half: .0068, gap: [.0149,.32],
    outline: [
      { u: 0, chordToRootChord: 1, leadingShiftToRootChord: 0 },
      { u: .0913, chordToRootChord: .9675, leadingShiftToRootChord: .0171 },
      { u: .913, chordToRootChord: .6726, leadingShiftToRootChord: .1724 },
      { u: .9456, chordToRootChord: .651, leadingShiftToRootChord: .1838 },
      { u: .961, chordToRootChord: .621, leadingShiftToRootChord: .2165 },
      { u: .9728, chordToRootChord: .541, leadingShiftToRootChord: .2365 },
      { u: .9883, chordToRootChord: .379, leadingShiftToRootChord: .2906 },
      { u: .996, chordToRootChord: .214, leadingShiftToRootChord: .342 },
      { u: 1, chordToRootChord: .05, leadingShiftToRootChord: .42 },
    ],
  },
  strut: { foot: [511,419,.0490], tip: [.162,.283], radius: .0029 },
  // Both legs keep the rake and the shape they have on the real one, over the data's wheels.
  gear: { hip: [668,437,.0445], noseTop: [397,459], mainTyre: [.0325,.0205], noseTyre: [.025,.0155] },
  spinner: { length: 93, radius: .0203, tip: 40, disc: 113 },
  latch: [272,266,257,258],
};
