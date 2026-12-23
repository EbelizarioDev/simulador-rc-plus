import type { Mesh, MeshStandardMaterial } from 'three';
import { paintPanels } from './airframe-paint';
import type { AirframeDimensions } from './geometry';
import { SHEET, SPREAD } from './mustang-lettering';
import { otterMarks } from './otter-marks';
import { FIN_FRONT, HINGE, PARTS, SCREEN, atH, atS, rudderHinge, type Line } from './otter-shape';

const f = (n: number) => { const s = n.toFixed(4); return s.startsWith('-') ? `(${s})` : s; };
/** A drawn line as a shader expression: straight runs, level beyond both ends. */
function ramp(t: string, line: Line): string {
  const [first] = line, last = line.at(-1)!, at = `clamp(${t},${f(first![0])},${f(last[0])})`;
  let slope = 0, text = f(first![1]);
  for (let i = 1; i < line.length; i++) {
    const [a,b] = line[i-1]!, [c,d] = line[i]!, next = (d-b)/(c-a);
    text += `+(${(next-slope).toFixed(6)})*max(0.,${at}-${f(a)})`;
    slope = next;
  }
  return `(${text})`;
}
/** Depth inside a convex outline given clockwise in s and h, seen with the nose to the left. */
function convex(points: Line): string {
  return points.map(([a,b],i) => {
    const [c,d] = points[(i+1)%points.length]!, l = Math.hypot(c-a,d-b), n = (d-b)/l, m = -(c-a)/l;
    return `dot(q,vec2(${f(n)},${f(m)}))-${f(n*a+m*b)}`;
  }).reduce((a,b) => `min(${a},${b})`);
}

// Millimetres of the kit in every dye: s aft of the nose tip, h up from it, w out.
const COMMON = /* glsl */ `
bool isle = alt > .5;
float s = ${f(1000*atS(0))}-1000.*x, h = 1000.*y-${f(1000*atH(0))}, w = 1000.*z, side = sign(vPaint.z);
vec2 q = vec2(s,h);
const vec3 foam = vec3(.86,.865,.87);
const vec3 scarlet = vec3(.56,.014,.007);
const vec3 mist = vec3(.50,.545,.66);
const vec3 night = vec3(.010,.011,.014);
const vec3 navy = vec3(.012,.018,.115);
const vec3 gold = vec3(.80,.50,.02);
`;
const HELP = /* glsl */ `
uniform float alt;
uniform sampler2D lettering;
float line(float d, float r) { return edge(r-abs(d)); }
/** Ink of one of the sheet's four. */
float art(vec4 pick) {
  vec2 at = vec2((vPaint.x-(${SHEET.x0.toFixed(3)}))/${SHEET.width.toFixed(3)},(vPaint.y-(${SHEET.y0.toFixed(3)}))/${SHEET.height.toFixed(3)});
  float d = (dot(texture2D(lettering,vec2(at.x,.5*clamp(at.y,.002,.998)+(vPaint.z > 0. ? .5 : 0.))),pick)-.5)*${(2*SPREAD).toFixed(4)};
  float r = clamp(.6*length(fwidth(vPaint.xy)),.00012,${(.9*SPREAD).toFixed(5)});
  return smoothstep(-r,r,d);
}
/** Inside a rounded box, millimetres. */
float box(vec2 p, vec2 size, float r) { vec2 e = abs(p)-size+r; return r-length(max(e,0.))-min(max(e.x,e.y),0.); }
`;

/** Red paint reaches down to here: round the nose, under the cockpit and over the cabin windows. */
const RED: Line = [[0,-4],[8.6,0],[44,9],[72.5,17.3],[101,25.5],[151.7,34.4],[202,34.4],[234,37.5],[259,47],[285,56],[405,58.4],[551,57.8],[709,53.4],[836,48.3],[918,44]];
/** The bottom of the pale band under it. */
const BAND: Line = [[72,17.2],[101,23],[151.7,27.4],[265,28],[417,25.5],[452,23],[462,27],[474,36],[487,37.5],[589,39.4],[684,41.3],[817,42],[918,43.2]];
/** The sweep that crosses the flank and closes under the belly. */
const SWEEP_TOP: Line = [[75,17.3],[101,22.3],[151.7,27.4],[266,28],[418,25.5],[481,20.4],[538,10.9],[589,-3],[642,-14],[684,-20.5],[700,-30]];
const SWEEP_LOW: Line = [[75,16.4],[126,20.4],[202,19.8],[329,16.6],[392,12.8],[456,5.9],[506,-4.9],[551,-15],[590,-23],[621,-28.8],[650,-44]];
/** Aft of this the stern is red below the band too. */
const STERN: Line = [[12,893],[22,874],[30,858],[36,842],[40,823],[43,800]];
const CABIN = [322,367,399,434,468,504.5,562] as const;
const PANE = convex([[182,48],[191.5,75],[206,73.5],[203.5,46]]), QUARTER = convex([[166.5,47],[180.8,67],[179,45.5]]);

/** The second paint's cheat line and its yellow wave. */
const CHEAT: Line = [[0,3],[20,10],[59,20],[103,27],[214,31],[325,33.5],[470,34],[613,38],[768,42],[934,45.5]];
const WAVE: Line = [[48,-24],[158,1],[269,20],[325,29],[362,31.5],[395,31],[436,23],[480,14],[546,5],[657,0],[768,6],[879,20],[934,33],[962,48],[985,68],[1000,90],[1012,112]];

const BODY = /* glsl */ `
float under = ${ramp('s',RED)}, sweepTop = ${ramp('s',SWEEP_TOP)}, sweepLow = ${ramp('s',SWEEP_LOW)};
if (isle) {
  paint = foam;
  float cheat = ${ramp('s',CHEAT)}, wave = ${ramp('s',WAVE)};
  paint = mix(paint,night,line(h-cheat-2.6,.7));
  paint = mix(paint,scarlet,edge(cheat-h));
  paint = mix(paint,navy,edge(cheat-7.5-h));
  paint = mix(paint,navy,edge(s-836.-.25*(h-70.))*edge(h-cheat-1.));
  paint = mix(paint,gold,line(h-wave,1.6)*edge(s-50.));
  paint = mix(paint,gold,art(vec4(0.,1.,0.,0.))*edge(s-280.)*edge(380.-s));
  paint = mix(paint,night,art(vec4(0.,0.,1.,0.))*edge(s-690.)*edge(760.-s));
} else {
  paint = foam;
  paint = mix(paint,mist,edge(h-${ramp('s',BAND)})*edge(s-72.));
  paint = mix(paint,scarlet,edge(sweepTop-h)*edge(h-sweepLow));
  paint = mix(paint,scarlet,edge(h-under));
  paint = mix(paint,scarlet,edge(s-${ramp('h',STERN)})*edge(43.-h));
  paint = mix(paint,scarlet,art(vec4(1.,0.,0.,0.))*edge(s-215.)*edge(290.-s));
  paint = mix(paint,night,art(vec4(0.,0.,0.,1.))*edge(s-600.)*edge(625.-s));
}
// The dark panel ahead of the windscreen.
float foot = ${f(SCREEN.foot)}+${f(SCREEN.footSweep)}*w*w, head = ${f(SCREEN.head)}+${f(SCREEN.headSweep)}*w*w;
paint = mix(paint,vec3(.018,.019,.022),edge(s-(96.+.0255*w*w))*edge(foot-s)*edge(h-48.));
// Two panes that wrap round to the door pillar, in black seals.
float screen = min(min(s-foot-1.6,head-s-1.2),min(w-1.7,h-51.));
screen = min(screen,min(45.5-w,.85*(h-51.-.52*(s-150.))));
float cabin = -9.;
${CABIN.map((at) => `cabin = max(cabin,box(q-vec2(${f(at)},48.),vec2(8.4,9.),3.6));`).join('\n')}
float door = max(${PANE},${QUARTER})-.8;
float flank = edge(w-20.), pane = max(max(min(cabin,(w-20.)),min(door,(w-20.))),screen);
paint = mix(paint,night,edge(pane+1.5));
glass = edge(pane);
paint = mix(paint,mix(vec3(.10,.115,.13),mix(vec3(.27,.295,.32),vec3(.42,.45,.48),edge(screen)),smoothstep(-.5,4.5,pane)),glass);
// Doors, the nose cap's joint and the hatch over the wing.
float seams = line(box(q-vec2(563.,28.),vec2(24.,35.),13.),.45)*flank;
seams = max(seams,line(box(q-vec2(196.,28.),vec2(19.,38.),7.),.4)*flank);
seams = max(seams,line(s-29.,.35)+line(s-105.-.004*w*w,.35)*edge(h-12.));
seams = max(seams,line(box(vec2(s-443.,w),vec2(52.,37.),7.),.4)*edge(h-70.));
paint *= 1.-.3*seams*(1.-glass);
// A filler cap each side.
float cap = length(q-vec2(305.,3.));
if (!isle) paint = mix(paint,mix(night,scarlet,edge(3.4-cap)),edge(5.-cap)*flank*.9);
`;

const WING = /* glsl */ `
float level = 71.+.0436*w, aft = edge(s-${f(HINGE.wing)}), over = edge(h-level);
float ahead = s-328.5;
paint = foam;
if (isle) paint = mix(paint,scarlet,edge(w-701.-.05*(s-415.)));
else paint = mix(paint,scarlet,edge(w-413.-1.27*ahead));
// De-icing boot, with the lamp's dark fairing at its inner end.
paint = mix(paint,night,edge(mix(9.,6.2,over)-ahead)*edge(w-256.)*edge(688.-w));
paint = mix(paint,night,box(vec2(ahead-4.,w-242.),vec2(13.,13.5),4.) > 0. ? 1. : 0.);
// Corrugated flaps and ailerons, and the joints round them.
float rib = .5+.5*cos(6.28318*w/4.3);
float ribbed = aft*edge(w-61.)*edge(690.-w)*edge(s-475.);
paint *= 1.-.13*rib*ribbed*(1.-smoothstep(1.,3.2,1000.*length(fwidth(vPaint))));
float joints = max(line(s-${f(HINGE.wing)},.55)*edge(${f(PARTS.aileronEnd)}-w)*edge(w-57.),aft*max(line(w-${f(PARTS.split)},.5),line(w-${f(PARTS.aileronEnd)},.5)));
joints = max(joints,.5*line(w-84.,.4)*edge(${f(HINGE.wing)}-s));
paint *= 1.-.5*joints;
`;

const TAIL = /* glsl */ `
paint = foam;
float hinge = w > ${f(PARTS.horn)} ? ${f(HINGE.horn)} : ${f(HINGE.tail)};
if (isle) paint = mix(paint,navy,edge(26.-w));
else paint = mix(paint,scarlet,max(edge(26.-w),edge(w-149.)));
paint = mix(paint,night,edge(mix(8.,5.6,edge(h-101.))-(s-865.))*edge(w-26.)*edge(240.-w));
float rib = .5+.5*cos(6.28318*w/5.2);
paint *= 1.-.13*rib*edge(s-944.)*edge(212.-w)*edge(w-30.)*(1.-smoothstep(1.,3.2,1000.*length(fwidth(vPaint))));
paint *= 1.-.5*max(line(s-hinge,.55),line(w-${f(PARTS.horn)},.5)*edge(s-${f(HINGE.horn)})*edge(${f(HINGE.tail)}-s));
`;

/** Red climbs the fin in a curve from its root to the top of the rudder. */
const FIN_RED: Line = [[60,790],[100,840],[108,854],[118,884],[133,916],[153,949],[185,981],[237,1014],[279,1030]];
const FIN = /* glsl */ `
float hinge = ${f(rudderHinge(0))}+.328*h;
if (isle) {
  paint = navy;
  paint = mix(paint,foam,line(s-hinge+7.,1.3)*edge(h-44.));
  paint = mix(paint,scarlet,line(s-hinge,5.6)*edge(h-44.));
  float cheat = ${ramp('s',CHEAT)}, wave = ${ramp('s',WAVE)};
  paint = mix(paint,scarlet,line(h-cheat+3.8,3.7)*edge(hinge+5.-s));
  paint = mix(paint,gold,line(h-wave,s > 960. ? 2.4 : 1.6));
  paint = mix(paint,gold,art(vec4(0.,1.,0.,0.))*edge(h-120.));
} else {
  paint = foam;
  paint = mix(paint,scarlet,edge(s-${ramp('h',FIN_RED)}));
  paint = mix(paint,scarlet,art(vec4(1.,0.,0.,0.))*edge(h-120.));
  // The pale cap round the rudder's balance.
  float notch = max(line(h-248.,2.2)*edge(s-972.)*edge(1008.-s),line(s-972.+.33*(279.-h),2.2)*edge(h-248.));
  paint = mix(paint,mist,.8*notch*edge(${ramp('h',FIN_RED)}-s));
}
float rib = .5+.5*cos(6.28318*h/5.);
paint *= 1.-.13*rib*edge(s-hinge-6.)*edge(243.-h)*edge(h-36.)*(1.-smoothstep(1.,3.2,1000.*length(fwidth(vPaint))));
paint *= 1.-.5*line(s-hinge,.6);
paint *= 1.-.25*line(s-${ramp('h',FIN_FRONT)}-26.,.4)*edge(h-108.);
`;

const NACELLE = /* glsl */ `
float out_ = w-179.5, split = 40.5+.1896*(s-263.);
if (isle) {
  paint = mix(foam,vec3(.020,.022,.027),edge(h-82.+.10*(s-250.)));
  paint = mix(paint,night,edge(s-398.)*edge(h-60.));
} else {
  paint = scarlet;
  paint = mix(paint,mist,edge(split-h)*edge(396.-s)*edge(s-256.));
}
// The air intake under the spinner and the ring behind it.
float mouth = 1.-length(vec2(out_/11.5,(h-53.)/8.6));
paint = mix(paint,isle ? foam : scarlet*.55,edge(mouth*9.+1.6)*edge(258.-s));
paint = mix(paint,night,edge(mouth*9.)*edge(258.-s));
paint = mix(paint,night,edge(15.4-length(vec2(out_,h-77.)))*edge(249.6-s));
paint *= 1.-.35*max(line(s-300.,.4),line(s-263.,.35));
`;

const DYES = { body: BODY, wing: WING, tail: TAIL, fin: FIN, nacelle: NACELLE } as const;
/** Which paint a model wears: 0 the kit's, 1 the islands'. */
export interface PaintChoice { value: number }

/** Both paints in one material, so a change of decoration is one number. */
export function paintOtter(d: AirframeDimensions, choice: PaintChoice, family: keyof typeof DYES, ...meshes: Mesh[]): MeshStandardMaterial {
  const material = paintPanels(d,family,COMMON+DYES[family],...meshes), paint = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    paint(shader,renderer);
    shader.uniforms.alt = choice;
    shader.uniforms.lettering = { value: otterMarks() };
    shader.fragmentShader = shader.fragmentShader.replace('float rangeMask(',HELP+'float rangeMask(');
  };
  return material;
}
