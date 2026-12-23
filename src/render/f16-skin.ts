import type { Mesh, MeshStandardMaterial } from 'three';
import { paintPanels } from './airframe-paint';
import type { PaintChoice } from './extra-skin';
import { PITCH, SHEET, f16Lettering } from './f16-marks';
import type { AirframeDimensions } from './geometry';

/** Colours of the solid pieces: the grey paint, and the display one. */
export const F16_TRIM = {
  pitot: [0x2c3138, 0xb5202a], struts: [0xd5d9dc, 0xd5d9dc], doors: [0x98a2aa, 0xe9ebee], frame: [0x87929b, 0xe9ebee],
} as const;

// Millimetres of the kit: s aft from the pitot, h up, w out. Both paints are measured on the photographs.
const COMMON = /* glsl */ `
bool show = alt > .5;
float s = (NOSE-x)*UNIT, h = y*UNIT, w = z*UNIT, side = sign(vPaint.z);
const vec3 navy = vec3(.010,.040,.125);
const vec3 scarlet = vec3(.66,.008,.018);
const vec3 pearl = vec3(.80,.815,.835);
const vec3 ghost = vec3(.245,.285,.315);
const vec3 slate = vec3(.095,.122,.168);
const vec3 pale = vec3(.44,.49,.53);
const vec3 night = vec3(.020,.024,.030);
`;
const HELP = /* glsl */ `
uniform float alt;
uniform sampler2D lettering;
/** Ink of a line of text. p runs along it and down from its top, in letter heights. */
float text(vec2 p, float row, float letters) {
  vec2 at = p + vec2(${SHEET.margin.toFixed(2)}, ${SHEET.margin.toFixed(2)} + row*${SHEET.row.toFixed(2)});
  float inside = edge(p.x+.15)*edge(letters*${PITCH.toFixed(2)}-p.x)*edge(p.y+.15)*edge(1.15-p.y);
  return inside*texture2D(lettering, at/vec2(${SHEET.wide.toFixed(1)}, ${SHEET.tall.toFixed(1)})).a;
}
float star(vec2 p, float r) {
  float a = atan(p.x,p.y), n = mod(a+.62832,1.25664)-.62832;
  vec2 q = length(p)*vec2(cos(n),abs(sin(n)));
  return dot(vec2(r,0.)-q, normalize(vec2(.3633*r*.809+.02*r, r-.309*r)));
}
/** The national star and bars, r the radius of its disc. ink is the dark of it, light the pale. */
vec3 insignia(vec3 under, vec2 p, float r, vec3 ink, vec3 light, vec3 bar) {
  vec2 q = abs(p);
  float box = min(2.02*r-q.x,.52*r-q.y), inner = min(1.92*r-q.x,.42*r-q.y);
  under = mix(under,ink,max(edge(box),edge(1.06*r-length(p))));
  under = mix(under,light,edge(inner));
  under = mix(under,bar,edge(inner)*edge(.14*r-q.y));
  under = mix(under,ink,edge(1.*r-length(p)));
  return mix(under,light,edge(star(p,.93*r)));
}
/** Distance over a line through two points, positive on its right going from a to b. */
float past(vec2 p, vec2 a, vec2 b) { vec2 d = normalize(b-a); return dot(p-a, vec2(d.y,-d.x)); }
float line(float d, float r) { return edge(r-abs(d)); }
`;

const BODY = /* glsl */ `
vec2 q = vec2(s,h);
float under = edge(-1.5-h);
if (show) {
  paint = pearl;
  // Red radome, in an arrow that points aft along the sides.
  float tip = h > -7. ? past(q,vec2(139.,-7.),vec2(84.,9.)) : past(q,vec2(116.,-34.),vec2(139.,-7.));
  paint = mix(paint,scarlet,edge(-tip));
  // Navy chevron: up over the nose, back to a point under the strake, and forward again to the keel.
  float front = h > -6. ? past(q,vec2(203.,-6.),vec2(118.,20.5)) : past(q,vec2(152.,-32.),vec2(203.,-6.));
  float rear = h > 0. ? past(q,vec2(297.,0.),vec2(150.,28.)) : past(q,vec2(215.,-31.),vec2(297.,0.));
  paint = mix(paint,navy,edge(front)*edge(-rear)*edge(303.-s));
  // Navy belly with a white keyline, round the white cheek of the intake and the white panel aft of the wheels.
  float cheek = s < 440. ? -61.5-h - 4.*edge(s-440.) : 0.;
  vec2 c = vec2(max(0.,s-425.)/86.,(h-3.)/-66.);
  cheek = s < 425. ? -63.5-h : (length(c)-1.)*66.;
  vec2 p = vec2((s-752.)/(s < 752. ? 104. : 118.), (h-4.)/-54.);
  float panel = (length(p)-1.)*54.;
  float zig = max(-past(q,vec2(858.,-33.),vec2(884.,-8.)), past(q,vec2(900.,-40.),vec2(930.,-12.)));
  float belly = min(cheek,panel);
  float dark = under*edge(belly)*edge(930.-s+.6*h)*edge(s-300.);
  paint = mix(paint,navy,dark);
  paint = mix(paint,pearl,under*(line(belly-4.,1.)+line(s-873.+.5*(h+30.),1.1)*edge(-10.-h)*edge(s-640.)*edge(belly)));
  // Lettering and star along the back, the right way round on each side.
  float away = side < 0. ? s-515. : 715.-s;
  paint = mix(paint,night,text(vec2(away,36.8-h)/8.1*vec2(.69,1.),0.,23.)*edge(h-20.)*edge(s-505.)*edge(725.-s));
  if (abs(s-815.) < 32. && h > 12.) paint = insignia(paint,vec2((s-815.)*side,h-32.),9.,navy,pearl,scarlet);
  // The flags of the countries it has flown in, a cell each.
  vec2 flag = vec2(s-450.,w-58.);
  if (h > 5. && abs(flag.x) < 21. && abs(flag.y) < 12.) {
    vec2 cell = floor(flag/vec2(4.2,2.7)), in4 = fract(flag/vec2(4.2,2.7));
    float n = fract(sin(dot(cell,vec2(12.99,78.23)))*4375.5);
    vec3 hue = n < .3 ? scarlet : n < .5 ? navy : n < .62 ? vec3(.02,.2,.06) : n < .74 ? vec3(.7,.45,.02) : pearl;
    paint = mix(paint,mix(hue,n > .5 ? pearl : scarlet,edge(in4.y-.55)),edge(in4.x-.1)*edge(in4.y-.12)*.9);
  }
  if (abs(s-438.) < 14. && h < -30. && w > 40.) {
    vec2 r = vec2(s-438.,h+45.);
    paint = mix(paint,night,edge(1.-abs(length(r)-8.))*edge(.3-abs(fract(atan(r.x,r.y)*1.9099)-.5)));
  }
} else {
  // Light grey below and round the nose, blue grey above from the cockpit back, with the stepped white walkway line.
  paint = ghost;
  float step1 = s < 470. ? 392.+.62*w : 392.+.62*w;
  float upper = min(s-step1, 1.2*(h-2.+edge(w-47.)*30.));
  paint = mix(paint,slate,edge(upper));
  paint = mix(paint,pale,line(s-step1,1.)*edge(h-6.));
  paint = mix(paint,pale,edge(h-10.)*max(line(w-24.,.9)*edge(s-560.)*edge(646.-s),line(abs(s-603.)-43.,.9)*edge(w-24.)*edge(48.-w)));
  // A dark radome with a soft edge.
  paint = mix(paint,vec3(.060,.075,.095),smoothstep(126.,104.,s));
  if (abs(s-815.) < 32. && h > 10.) paint = insignia(paint,vec2((s-815.)*side,h-30.),10.,vec3(.045,.055,.075),pale,vec3(.10,.12,.15));
  float away = side < 0. ? s-318. : 372.-s;
  paint = mix(paint,night,.8*text(vec2(away,14.-h)/5.2*vec2(.69,1.),2.,9.)*edge(h-5.)*edge(s-316.)*edge(374.-s));
  paint = mix(paint,night,.75*(line(abs(s-438.)-7.,.8)*edge(7.-abs(h+45.))+line(abs(h+45.)-7.,.8)*edge(7.-abs(s-438.)))*edge(w-40.));
}
// The hoop behind the pilot and the fixed glass that ends in a point on the spine.
float back = 27.-.36*(s-345.);
float pane = min(min(s-359.,h-sill()),(418.-s)*.4);
glass = edge(pane)*edge(s-352.)*edge(h-60.);
vec3 rim = show ? pearl : ghost;
paint = mix(paint,rim,edge(s-344.)*edge(428.-s)*edge(h-60.5));
paint = mix(paint,vec3(.012,.017,.024)+vec3(.05,.06,.07)*smoothstep(62.,79.,h),glass);
// The cockpit tub.
paint = mix(paint,vec3(.030,.034,.040),edge(s-201.)*edge(345.2-s)*edge(tub()));
// Panel joints, the gun port and the inlets ahead of the canopy.
vec3 seam = show ? vec3(.80) : vec3(.72);
float joints = max(max(line(s-136.5,.45),line(s-262.,.4)*edge(tub()*-1.)),max(line(s-470.,.45),max(line(s-655.,.4),max(line(s-747.,.4),line(s-912.,.45)))));
joints = max(joints,line(w-28.+.12*(s-410.),.4)*edge(s-400.)*edge(520.-s)*edge(h-20.));
paint *= mix(vec3(1.),seam,joints);
vec2 gun = vec2((s-388.)/30.,(h-13.)/5.5);
if (side < 0. && h > 6. && w > 36.) {
  paint *= 1.-.22*line(length(gun)-1.,.12);
  paint = mix(paint,night,edge(4.-abs(s-372.))*edge(2.-abs(h-13.5)));
}
paint = mix(paint,night,.7*edge(h-20.)*edge(6.-abs(s-178.))*edge(1.1-abs(abs(abs(w)-5.)-3.)));
`;

const WING = /* glsl */ `
float top = edge(h-5.);
if (show) {
  paint = pearl;
  paint = mix(paint,navy,line(w-307.5,7.6));
  paint = mix(paint,scarlet,edge(w-331.)*edge(346.-w));
  if (h > 5.) {
    if (side < 0.) paint = insignia(paint,vec2(w-176.6,687.-s),20.,navy,pearl,scarlet);
    else paint = mix(paint,night,text(vec2(w-104.,s-648.)/57.*vec2(.725*1.7,1.),1.,4.));
  } else {
    // Dark under the wing, so the pilot can tell the bottom from the top.
    paint = mix(paint,navy,edge(262.-w)*edge(s-(511.+.7355*max(0.,w-112.))-22.));
  }
} else {
  paint = mix(ghost,slate,top);
  float lead = s-(511.+.7355*max(0.,w-112.));
  paint = mix(paint,pale,top*edge(334.-w)*line(lead-34.,.95));
  if (side < 0. && h > 5.) paint = insignia(paint,vec2(w-255.,714.-s),13.,vec3(.045,.055,.075),pale,vec3(.10,.12,.15));
  else if (h > 5.) paint = mix(paint,vec3(.045,.055,.075),text(vec2(w-226.,s-704.)/20.*vec2(.725*1.7,1.),1.,4.));
}
float hinge = 726.+(w-80.5)*.149, lead = s-(511.+.7355*max(0.,w-112.));
float joints = max(line(s-hinge,.75)*edge(286.5-w),max(line(w-286.,.6)*edge(s-hinge),line(w-81.,.6)));
joints = max(joints,.5*max(line(lead-20.,.4),line(w-190.,.35)*edge(hinge-s)));
paint *= 1.-(show ? .42 : .5)*joints*edge(346.-w);
`;

const TAIL = /* glsl */ `
if (show) {
  paint = pearl;
  paint = mix(paint,navy,line(w-177.5,8.));
  paint = mix(paint,scarlet,edge(w-200.));
} else paint = mix(ghost,slate,edge(h-5.+.18*max(0.,w-74.)));
paint *= 1.-.45*line(s-1003.,.8);
paint *= 1.-.2*line(w-122.,.4)*edge(1003.-s);
`;

const FIN = /* glsl */ `
vec2 q = vec2(s,h);
if (show) {
  // Red, with the white scalloped cloud and its navy stars.
  float cloud = max(max(30.-length((q-vec2(1020.,232.))/vec2(1.05,1.)), 33.-length((q-vec2(970.,167.))/vec2(1.05,1.))),
    34.-length((q-vec2(912.,vec2(clamp(h,96.,108.))))/vec2(1.02,1.)));
  cloud = max(cloud, min(past(q,vec2(911.,62.),vec2(1034.,262.)),257.-h));
  paint = mix(scarlet,pearl,edge(cloud)*edge(h-62.8));
  float navyStars = -1.;
  navyStars = max(navyStars,star(q-vec2(1010.,236.),7.4)); navyStars = max(navyStars,star(q-vec2(1020.,170.),7.4));
  navyStars = max(navyStars,star(q-vec2(937.,133.),7.4)); navyStars = max(navyStars,star(q-vec2(953.,85.),7.4));
  vec2 small[8];
  small[0]=vec2(1046.,250.); small[1]=vec2(1056.,234.); small[2]=vec2(1034.,228.); small[3]=vec2(1002.,212.);
  small[4]=vec2(1033.,202.); small[5]=vec2(963.,184.); small[6]=vec2(911.,121.); small[7]=vec2(980.,80.);
  for (int i = 0; i < 8; i++) navyStars = max(navyStars,star(q-small[i],3.3));
  paint = mix(paint,navy,edge(navyStars));
  // A plain round badge.
  float badge = length((q-vec2(988.,167.))/vec2(.8,1.));
  paint = mix(paint,night,max(line(badge-14.,.6),edge(8.5-badge)));
  paint = mix(paint,scarlet,edge(5.-abs(s-988.)-.5*abs(h-168.)));
} else {
  paint = ghost;
  // The dark band across the top, with its pale line, and a serial low on the fin.
  paint = mix(paint,night*1.4,edge(h-222.));
  paint = mix(paint,pale,line(h-222.,1.)+.8*line(h-240.,3.2)*edge(s-980.)*edge(1046.-s));
  paint = mix(paint,slate*.8,edge(h-64.)*edge(80.-length((q-vec2(1000.,196.))/vec2(.55,1.))+26.*sin(.11*s+.09*h))*edge(222.-h)*.55);
  float away = side < 0. ? s-868. : 940.-s;
  paint = mix(paint,night,text(vec2(away,93.-h)/11.*vec2(1.02,1.),2.,9.)*edge(s-864.)*edge(944.-s));
}
float hinge = h > 101. ? 957.+(h-101.)*.51 : 944.+(h-68.)*.394;
paint *= 1.-.4*line(s-hinge,.7)*edge(257.-h);
paint *= 1.-.22*line(h-98.,.45)*edge(957.-s);
`;

const NOZZLE = /* glsl */ `
float turn = atan(vPaint.z*UNIT,h-5.)/6.28318*15., r = length(vec2(w,h-5.));
float petal = abs(fract(turn)-.5);
paint = mix(vec3(.24,.27,.31),vec3(.12,.14,.17),smoothstep(1000.,1046.,s));
paint = mix(paint,vec3(.42,.45,.48),edge(984.5-s));
// Dark wedges open between the petals toward the exit.
paint = mix(paint,vec3(.012,.014,.017),edge(petal-.5+.11*smoothstep(992.,1046.,s)+.012)*edge(s-990.));
paint *= 1.-.35*line(s-1004.,.7);
// Inside: bare metal that darkens toward the fan.
float bore = r < mix(34.6,29.9,smoothstep(990.,1046.,s)) ? 1. : 0.;
paint = mix(paint,mix(vec3(.02,.022,.025),vec3(.16,.15,.14),smoothstep(960.,1046.,s)),bore);
`;

const DYES = { body: BODY, wing: WING, tail: TAIL, fin: FIN, nozzle: NOZZLE } as const;

/** The height of the sill beside the fixed rear glass, and how far inside the cockpit a point is. */
const PLACES = /* glsl */ `
float sillAt(float s, float w) { return 63.+.10*max(0.,s-359.)*.2+.12*w*0.; }
`;

/** Both paints in one material, so a change of livery is one number. */
export function paintF16(d: AirframeDimensions, choice: PaintChoice, family: keyof typeof DYES, ...meshes: Mesh[]): MeshStandardMaterial {
  const unit = 1090 / d.length;
  const dye = (COMMON + DYES[family]).replace(/\bNOSE\b/g, d.noseX.toFixed(5)).replace(/\bUNIT\b/g, unit.toFixed(4))
    .replace(/sill\(\)/g, 'sillAt(s,w)')
    // Half the cockpit's width along the bubble, minus the distance out, while below the sill.
    .replace(/tub\(\)/g, 'min(w < 27. ? 25.8*sqrt(clamp((s-198.)/75.,0.,1.))-w : -1., 60.-h)');
  const material = paintPanels(d, family, dye, ...meshes), paint = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    paint(shader, renderer);
    shader.uniforms.alt = choice;
    shader.uniforms.lettering = { value: f16Lettering() };
    // After the helpers these lean on.
    shader.fragmentShader = shader.fragmentShader.replace('float rangeMask(', HELP + PLACES + 'float rangeMask(');
  };
  return material;
}
