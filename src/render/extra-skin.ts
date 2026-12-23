import { Color, type Mesh, type MeshStandardMaterial } from 'three';
import type { AirframeDimensions } from './geometry';
import { paintPanels } from './airframe-paint';
import type { Drawing } from './extra-shapes';

/** Which of the two paints is on. One object per model, shared by every material of it. */
export interface PaintChoice { value: number }

/** Colours of the solid pieces, factory paint and second one. */
export const EXTRA_TRIM = { spinner: [0xd3262e, 0xff5a12], pants: [0xd3262e, 0x1636a8], legs: [0xf0f2f4, 0x1636a8] } as const;

// Factory: white with a red and blue sunburst. Second: blue and orange with a pale wing.
const COLOURS = /* glsl */ `
bool second = alt > .5;
vec3 orange = vec3(1.,.115,.008);
vec3 royal = vec3(.012,.035,.36);
vec3 sky = vec3(.06,.34,.80);
vec3 pale = vec3(.88,.90,.93);
`;

const BODY = /* glsl */ `
${COLOURS}
float along = (NOSE - x) / LONG;
float rise = smoothstep(.02,.95,along);
// Distance ahead of the canopy's raked rear frame.
float rake = (.569-along)*LONG + (y-.0363)*.623;
if (!second) {
  // A blue keel under a red line that climbs from the chin to the tail.
  float belt = mix(-.050,.034,rise) + .010*sin(6.*along);
  paint = mix(paint,blue,edge(belt-y-.021));
  paint = mix(paint,red,band(y-belt,.0125));
  paint = mix(paint,blue,band(y-belt-.022,.0028));
  // The red cowl ends in a blade that runs back along the side.
  float blade = along - .115 - .20*smoothstep(.055,-.03,abs(y-.018)-.004);
  paint = mix(paint,red,edge(-blade));
  paint = mix(paint,white,band(blade-.008,.006)*edge(y-belt-.02));
  paint = mix(paint,blue,band(blade-.018,.0035)*edge(y-belt-.02));
  // Blue spine behind the glass.
  paint = mix(paint,blue,edge(-rake-.020)*edge(along-.50)*edge(y-.061+.145*(along-.60)));
} else {
  paint = royal;
  float flame = along - .13 - .16*smoothstep(.06,-.02,abs(y+.02)-.01);
  paint = mix(paint,sky,edge(.018-flame));
  paint = mix(paint,pale,edge(.010-flame));
  paint = mix(paint,orange,edge(-flame));
  float dart = y - mix(-.030,.040,rise);
  paint = mix(paint,sky,band(dart,.013*smoothstep(.98,.35,along))*edge(along-.33));
  paint = mix(paint,pale,edge(-y-mix(.115,.012,rise)-.09*smoothstep(.58,.30,along)));
}
// Cooling inlets either side of the spinner, and the scoop under it.
float mouth = max(abs(z-.0665)-.0245, abs(y-.006-.16*(.0665-z))-.0165+.0065*abs(z-.0665)/.0245);
paint = mix(paint,ink,edge(-mouth)*edge(x-SCOOP));
paint = mix(paint,ink,edge(.021-z)*band(y+.0665,.0085)*edge(x-SCOOP));
paint *= 1.-.45*band(x-COWL,.0009);
// One-piece canopy: its sill, that frame and the painted rim around them.
float sill = along < .383 ? mix(.0840,.0626,(along-.320)/.063) : mix(.0626,.0363,(along-.383)/.186);
float pane = min(min(y-sill,rake*.85),(along-.3205)*LONG);
glass = edge(pane);
vec3 rim = second ? sky : blue;
paint = mix(paint,rim,edge(pane+.0075)*(1.-glass));
paint = mix(paint,vec3(.016,.040,.062)+vec3(.05,.085,.11)*smoothstep(.05,.17,y),glass);
`;

const WING = /* glsl */ `
${COLOURS}
float r = abs(z);
float ray = (x + REAR) / (.10 + r);
float top = edge(y - wingY);
if (!second) {
  vec3 burst = mix(white,blue,edge(.052-ray));
  burst = mix(burst,red,band(ray-.128,.046));
  burst = mix(burst,blue,band(ray-.262,.048));
  burst = mix(burst,red,band(ray-.424,.068));
  burst = mix(burst,blue,band(ray-.672,.098));
  burst = mix(burst,red,edge(ray-.90));
  // Broad stripes under the wing, so the pilot can tell the bottom from the top.
  paint = mix(mix(white,blue,band(fract(r*2.2-.1)-.5,.24)*edge(r-.16)),burst,top);
  paint = mix(paint,white,edge(r-.905));
  paint = mix(paint,red,edge(r-.925));
  paint = mix(paint,blue,edge(r-.975));
} else {
  float lead = (LEAD - .0748*r - x) / (.575*(1.-.54*r));
  float sweep = lead - .16 - .95*smoothstep(.34,.10,r) - 1.1*smoothstep(.80,.97,r);
  vec3 up = mix(pale,royal,edge(-sweep));
  up = mix(up,sky,band(sweep-.028,.017));
  float tip = r - .855 - .10*lead;
  up = mix(up,sky,edge(tip+.016));
  up = mix(up,orange,edge(tip));
  vec3 down = mix(pale,royal,band(fract(r*2.2-.1)-.5,.24)*edge(r-.16));
  paint = mix(mix(down,orange,edge(tip)),up,top);
}
`;

const TAILPLANE = /* glsl */ `
${COLOURS}
float r = abs(z), ray = (x + STERN)/(.055 + r);
if (!second) {
  paint = mix(white,blue,band(ray-.17,.09));
  paint = mix(paint,red,band(ray-.50,.14));
  paint = mix(paint,blue,edge(r-.335));
} else {
  float tip = r - .285 - .35*(x+STERN);
  paint = mix(pale,royal,edge(.20+.5*(x+STERN)-r));
  paint = mix(paint,sky,edge(tip+.012));
  paint = mix(paint,orange,edge(tip));
}
`;

const FIN = /* glsl */ `
${COLOURS}
float ray = (x - TAIL)/(.10 + y);
if (!second) {
  paint = mix(white,blue,band(ray-.075,.052));
  paint = mix(paint,red,band(ray-.255,.078));
  paint = mix(paint,blue,band(ray-.52,.10));
  paint = mix(paint,red,band(ray-.80,.09));
  paint = mix(paint,red,edge(y-HORN));
  paint = mix(paint,white,band(y-HORN,.004));
} else {
  float cap = y - .175 - .55*(x-TAIL);
  paint = royal;
  paint = mix(paint,sky,edge(cap+.022));
  paint = mix(paint,pale,edge(cap+.012));
  paint = mix(paint,orange,edge(cap));
}
`;

const DYES = { body: BODY, wing: WING, tailplane: TAILPLANE, fin: FIN } as const;

export type ExtraPaintFamily = keyof typeof DYES;

/** The two liveries, painted across every panel in the airframe's own axes. */
export function paintExtra(
  dimensions: AirframeDimensions, at: Drawing, choice: PaintChoice, family: ExtraPaintFamily, ...meshes: Mesh[]
): void {
  const { wing, tailplane, noseX, length, tailX } = dimensions;
  const metres = (value: number): string => value.toFixed(5);
  const places: Record<string, number> = {
    NOSE: noseX, LONG: length, COWL: at.x(380), SCOOP: at.x(206), TAIL: tailX, HORN: at.y(239.5), LEAD: wing.leadingEdgeX,
    // The rays of the sunburst meet just behind each trailing edge.
    REAR: -(wing.leadingEdgeX - wing.rootChord - .02), STERN: -(tailplane.leadingEdgeX - tailplane.rootChord - .02),
  };
  const dye = DYES[family].replace(/\b[A-Z]{4,5}\b/g, (name) => `(${metres(places[name]!)})`);
  const material = paintPanels(dimensions, family, dye, ...meshes);
  const paint = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    paint(shader, renderer);
    shader.uniforms.alt = choice;
    shader.fragmentShader = 'uniform float alt;\n' + shader.fragmentShader;
  };
}

/** Put one of the two trims on the pieces of a single colour. */
export function trimExtra(choice: PaintChoice, pieces: Readonly<Record<keyof typeof EXTRA_TRIM, MeshStandardMaterial>>): void {
  for (const [name, colours] of Object.entries(EXTRA_TRIM)) {
    pieces[name as keyof typeof EXTRA_TRIM].color = new Color(colours[choice.value]);
  }
}
