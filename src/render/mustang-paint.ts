import { BufferAttribute, Color, MeshStandardMaterial, Vector3, type DataTexture, type Mesh } from 'three';
import type { LiveryChoice } from './airframe';
import { SHEET, SPREAD, letteringSheet, type Side } from './mustang-lettering';

/** What a mesh is, for its paint. */
export type MustangSkin = 'body' | 'wing' | 'stabilizer' | 'fin' | 'spinner' | 'frame' | 'tank' | 'door' | 'cover';

/** An sRGB colour as the shader's linear one. */
const ink = (hex: number) => `vec3(${new Color(hex).toArray().map((c) => c.toFixed(4)).join(',')})`;

// Metres of the 1450's drawing, painted in the neutral pose: x forward, y up, z to the right. `side` is the
// sign of the side a point is on and `z` its distance from the centreline.
const COMMON = /* glsl */ `
varying vec3 vPaint;
uniform sampler2D lettering;
uniform float wells;
const vec3 white = ${ink(0xf1f1ec)};
const vec3 black = ${ink(0x15161a)};
const vec3 roundelBlue = ${ink(0x1d2a63)};
float edge(float d) { float w=max(fwidth(d)*.6,.00002); return smoothstep(-w,w,d); }
float band(float d,float r) { return edge(r-abs(d)); }
float within(float v,float a,float b) { return edge(v-a)*edge(b-v); }
float box(vec2 p,vec2 s,float r) { vec2 q=abs(p)-s+r; return edge(r-length(max(q,0.))-min(max(q.x,q.y),0.)); }
float star(vec2 p,float r) {
  const vec2 k1=vec2(.809016994,-.587785252), k2=vec2(-.809016994,-.587785252);
  p.x=abs(p.x);
  p-=2.*max(dot(k1,p),0.)*k1;
  p-=2.*max(dot(k2,p),0.)*k2;
  p.x=abs(p.x);
  p.y-=r;
  vec2 ba=.382*vec2(.587785252,.809016994)-vec2(0.,1.);
  float h=clamp(dot(p,ba)/dot(ba,ba),0.,r);
  return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y);
}
// The national mark: a disc with its star, two white bars and one blue edge round it all.
vec3 roundel(vec3 paint,vec2 p,float r,vec3 blue) {
  float rim=r*.115;
  vec2 bars=vec2(2.*r-rim*.2,r*.25);
  float disc=length(p);
  paint=mix(paint,blue,max(edge(r+rim*.35-disc),box(p,bars+rim,.0002)));
  paint=mix(paint,white,box(p,bars,.0002)*edge(disc-r-rim*.1));
  return mix(paint,white,edge(-star(p,r*.97)));
}
float checks(vec2 cell) { vec2 q=abs(fract(cell*.5)-.5)-.25; vec2 w=max(fwidth(cell)*.5,vec2(.0005)); vec2 s=smoothstep(-w*.5,w*.5,q); return abs(s.x-s.y); }
float cloud(vec2 p) { return sin(p.x*61.+1.7*sin(p.y*47.))*.5+sin(p.x*113.+p.y*31.+1.3)*.3+sin(p.x*197.+2.1)*.2; }
`;

interface Decoration {
  readonly choice: LiveryChoice;
  /** The bare airframe's colour, and how much of a mirror it is: 0 paint, 1 polished metal. */
  readonly base: number;
  readonly polish: number;
  readonly letter: (side: Side) => void;
  /** GLSL that lays `paint` (and `metal`, how much of the base still shows) for each skin. */
  readonly dye: Readonly<Partial<Record<MustangSkin, string>>>;
}

const lay = (mask: string, colour: string) => `{ float m=${mask}; paint=mix(paint,${colour},m); metal*=1.-m; }\n`;
/** The four inks of the sheet over whatever is there, the first one on top. */
const inks = (colours: readonly (string | undefined)[]) => [3, 2, 1, 0].flatMap((i) => {
  const colour = colours[i];
  return colour === undefined ? [] : [lay(`art(${i},0.)`, colour)];
}).join('');
// Where the olive of the cowl's top ends, falling with the nose.
const GLARE = 'edge(y-(.0535-.045*(x-.17)))*edge(x+.0335)';
/** Squares round the nose, in columns of `size` back from `from`. */
const nose = (size: number, from: number) =>
  `checks(vec2((${from.toFixed(4)}-x)/${size.toFixed(4)},atan(vPaint.z,y+.018)*2.5465))`;
const mainWell = (z: string) => `max(edge(.043-length(vec2(x-.032,${z}-.094))),box(vec2(x-.043,${z}-.175),vec2(.014,.062),.004))`;

const RED = ink(0xc9161c), YELLOW = ink(0xf5c518), OLIVE = ink(0x565443), DRAB = ink(0x4a4d38), GREY = ink(0x8d9090);

const DECORATIONS: readonly Decoration[] = [
  {
    choice: { name: 'Duchess Arlene', swatch: ['#c9161c', '#c4c8cb'], cowl: 0x565443 }, base: 0xa4a9ad, polish: .5,
    letter: (s) => {
      s.write('DUCHESS', .172, -.0225, .0215, { face: 'slab', weight: .19, wide: .62, smallCaps: .80 });
      s.write('ARLENE', .150, -.0480, .0215, { face: 'slab', weight: .19, wide: .62, smallCaps: .80 });
      s.write('10', -.2050, -.0010, .0640, { weight: .15, wide: .86 });
      s.write('648', -.4330, .0350, .0120, { weight: .14, slant: .2, wide: .8 });
      s.write('NL648', -.5000, -.0350, .0085, { weight: .13, wide: .9 });
      // The lady in the red dress beside the cockpit.
      s.mark([-.0815, .0145], [-.0815, .0185], .0034, 0); s.mark([-.0835, .0100], [-.0845, .0150], .0022, 0);
      s.mark([-.0800, .0040], [-.0800, -.0060], .0046, 1); s.mark([-.0800, -.0060], [-.0830, -.0220], .0052, 1); s.mark([-.0840, -.0220], [-.0890, -.0300], .0036, 1);
      s.mark([-.0792, .0130], [-.0792, .0140], .0028, 2); s.mark([-.0740, .0050], [-.0705, -.0050], .0014, 2); s.mark([-.0705, -.0050], [-.0755, -.0090], .0014, 2);
      s.mark([-.0790, -.0260], [-.0745, -.0370], .0018, 2);
      for (let i = 0; i < 5; i++) s.mark([-.036, .0105 - i * .0052], [-.060 - (i % 2) * .004, .0105 - i * .0052], .00045, 0, true);
      s.mark([-.0710, .0415], [-.0860, .0400], .0012, 1, true);
    },
    dye: {
      body: `
        ${lay(GLARE, OLIVE)}
        float point=.316-.052*max(0.,1.-abs(y-.006)/.062);
        ${lay('edge(x-point)', RED)}
        ${lay('box(vec2(x-.226+.35*(y+.050),y+.050),vec2(.0155,.0085),.003)*edge(z-.02)', RED)}
        ${lay('edge(-x-.478-1.80*(.060-y))', RED)}
        ${lay('edge(-.094-y)*box(vec2(x-.025,z),vec2(.054,.1),.002)', RED)}
        ${inks([ink(0x17181b), RED, ink(0xd9a37e), undefined])}
        paint=roundel(paint,vec2(x+.3360,y+.0060),.0470,roundelBlue); metal*=edge(max(length(vec2(x+.336,y+.006))-.05,0.)-.0001);`,
      wing: `
        ${lay('within(z,.186,.246)', YELLOW)}
        ${lay('edge(z-.690-.10*max(0.,x-.0))', RED)}
        if (top) { ${lay('edge(.0085-length(vec2(x+.065,z-.214)))', RED)} ${lay('edge(.0065-length(vec2(x-.018,z-.206)))', 'black')} }
        if (top==(side<0.)) { vec2 p=vec2((z-.545)*(top?-side:side),x+.038); paint=roundel(paint,p,.0430,roundelBlue); }`,
      stabilizer: `paint=${RED}; metal=0.;`,
      fin: `paint=${RED}; metal=0.; ${lay('box(vec2(x+.7885,y-.153),vec2(.0060,.0300),.001)', 'black')}`,
      spinner: `paint=${RED}; metal=0.;`,
      door: `if (x>-.1) { paint=${RED}; metal=0.; }`,
      cover: `paint=${RED}; metal=0.;`,
    },
  },
  {
    choice: { name: 'Big Beautiful Doll', swatch: ['#f1f1ec', '#15161a'], cowl: 0x565443 }, base: 0xa4a9ad, polish: .5,
    letter: (s) => {
      s.write('Big Beautiful Doll', .0480, .0060, .0310, { face: 'script', ink: 1, weight: .085, slant: .22, climb: .035, wide: 1.02 });
      s.write('WZ', -.1700, -.0010, .0640, { weight: .17, wide: .92 });
      s.write('WZ', -.1700, -.0010, .0640, { weight: .25, wide: .92, ink: 1 });
      s.write('I', -.4200, .0010, .0560, { weight: .17 });
      s.write('I', -.4200, .0010, .0560, { weight: .25, ink: 1 });
      s.write('472218', -.6960, .1160, .0215, { weight: .13, wide: .86 });
      for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) s.mark([-.0660 - i * .0098, .0190 - j * .0058], [-.0715 - i * .0098, .0190 - j * .0058], .0014, 1, true);
      s.mark([-.0900, .0400], [-.1080, .0390], .0022, 1, true);
    },
    dye: {
      body: `
        ${lay(GLARE, OLIVE)}
        ${lay('band(y-(.0535-.045*(x-.17)),.0010)*within(x,-.034,.150)', RED)}
        { float m=within(x,.150,.3040); paint=mix(paint,mix(white,black,${nose(.0220, .3040)}),m); metal*=1.-m; }
        ${lay('band(x-.1495,.0022)', RED)}
        ${lay('edge(x-.3040)', RED)}
        ${inks([ink(0x15161a), ink(0xb3121d), undefined, undefined])}
        vec3 bright=${ink(0x2a49a6)};
        paint=roundel(paint,vec2(x+.3170,y+.0040),.0410,bright);`,
      wing: `
        { float m=edge(z-.648); paint=mix(paint,mix(white,black,checks(vec2((z-.648)/.0195,(x-.05)/.0195))),m); metal*=1.-m; }
        ${lay('band(z-.647,.0017)', RED)}
        if (top) { ${lay('band(z-.176,.0011)*edge(.055-x)*edge(x+.150)', RED)} ${lay('edge(.0085-length(vec2(x+.065,z-.215)))', RED)} ${lay('edge(.0065-length(vec2(x-.018,z-.206)))', 'black')} }
        if (top==(side<0.)) { vec2 p=vec2((z-.520)*(top?-side:side),x+.040); paint=roundel(paint,p,.0430,${ink(0x2a49a6)}); }`,
      stabilizer: lay('edge(z-.2230)', 'black'),
      fin: `${lay('edge(-.7265-x)', 'black')} ${lay('edge(y-.2055)', 'black')}`,
      spinner: `paint=mix(white,black,edge(y+.004)); metal=0.;`,
    },
  },
  {
    choice: { name: 'Petie 2nd', swatch: ['#1d4490', '#c4c8cb'], cowl: 0x1d4490 }, base: 0xa4a9ad, polish: .5,
    letter: (s) => {
      s.write('PETIE', .2400, -.0300, .0165, { ink: 1, weight: .20, slant: .16, wide: .86, smallCaps: .82 });
      s.write('2', .1880, -.0295, .0175, { ink: 1, weight: .20, slant: .16 });
      s.write('ND', .1705, -.0255, .0085, { ink: 1, weight: .20, slant: .12, wide: .9 });
      s.mark([.1645, -.0335], [.1765, -.0335], .0007, 1, true);
      s.write('HO', -.1500, -.0010, .0500, { weight: .17, wide: .84 });
      s.write('M', -.6900, .1470, .0330, { weight: .19, wide: .8 });
      s.write('414151', -.7060, .1050, .0225, { weight: .14, wide: .84 });
      s.write('NL51JB', -.4950, -.0330, .0100, { weight: .13, wide: .9 });
      for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) s.mark([.0290 - i * .0082, .0150 - j * .0085], [.0250 - i * .0082, .0150 - j * .0085], .0019, 2, true);
      // The round badge under the windshield.
      s.mark([-.0560, -.0050], [-.0561, -.0050], .0215, 2);
      s.mark([-.0560, .0055], [-.0500, .0000], .0030, 3); s.mark([-.0540, -.0010], [-.0590, -.0140], .0040, 3); s.mark([-.0640, .0010], [-.0680, -.0060], .0020, 3);
      s.mark([-.0710, .0415], [-.0860, .0400], .0012, 3, true);
      s.mark([-.0435, -.0060], [-.0470, -.0130], .0018, 0);
    },
    dye: {
      body: `
        vec3 blue=${ink(0x1d4490)};
        // A narrow glare panel to the windshield, then steeply down behind the exhausts to the chin.
        float line=.146+.38*max(0.,.0150-y)-3.95*max(0.,y-.0150);
        ${lay('edge(x-line)', 'blue')}
        ${lay('edge(-.0330-y)*max(within(x,-.2900,-.2560),within(x,-.3560,-.3230))', 'black')}
        ${lay('edge(-.0330-y)*within(x,-.3230,-.2900)', 'white')}
        ${inks([ink(0x15161a), 'white', YELLOW, ink(0x2f6fc4)])}
        ${lay('band(length(vec2(x+.0560,y+.0050))-.0195,.0016)', RED)}
        paint=roundel(paint,vec2(x+.2820,y+.0010),.0455,${ink(0x1d4490)});`,
      wing: `
        ${lay('max(within(z,.146,.176),within(z,.206,.236))', 'black')} ${lay('within(z,.176,.206)', 'white')}
        if (top==(side<0.)) { vec2 p=vec2((z-.530)*(top?-side:side),x+.040); paint=roundel(paint,p,.0430,${ink(0x1d4490)}); }`,
      fin: `
        ${lay('edge(-.7265-x)', ink(0x1d4490))}
        { float m=art(0,0.); paint=mix(paint,mix(black,white,edge(-.7265-x)),m); metal*=1.-m; }`,
      spinner: `paint=${ink(0x1d4490)}; metal=0.;`,
    },
  },
  {
    choice: { name: 'Old Crow', swatch: ['#4a4d38', '#f5c518'], cowl: 0x4a4d38 }, base: 0x4a4d38, polish: 0,
    letter: (s) => {
      s.write('OLD CROW', .1400, .0385, .0265, { face: 'slab', ink: 1, weight: .20, wide: .98 });
      s.write('B6', -.2250, -.0050, .0600, { ink: 1, weight: .17, wide: .80 });
      s.write('S', -.4760, .0060, .0520, { ink: 1, weight: .17, wide: .72 });
      s.write('414450', -.7050, .0950, .0205, { ink: 2, weight: .14, wide: .82 });
      s.mark([-.0560, .0270], [-.0740, .0270], .0058, 0, true);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) if (i + j < 7) {
        const x = -.0900 - i * .0088, y = .0245 - j * .0088;
        s.mark([x - .0026, y], [x + .0026, y], .0007, 0, true); s.mark([x, y - .0026], [x, y + .0026], .0007, 0, true);
      }
      s.mark([-.1050, .0400], [-.1180, .0390], .0014, 3, true);
    },
    dye: {
      body: `
        float low=-.0600+.055*smoothstep(-.25,-.72,x)-.012*smoothstep(-.2,.0,x)+.0036*cloud(vec2(x,.3));
        ${lay('edge(low-y)', GREY)}
        ${lay('edge(-.0560-y)*max(within(x,-.3180,-.2880),within(x,-.3800,-.3490))', 'white')}
        ${lay('edge(-.0560-y)*max(within(x,-.3490,-.3180),within(x,-.4100,-.3800))', 'black')}
        { float m=edge(x-.2600); paint=mix(paint,mix(${YELLOW},${RED},${nose(.0190, .3170)}),m); }
        ${lay('edge(x-.3170)', RED)}
        ${inks([ink(0x15161a), 'white', YELLOW, RED])}
        paint=roundel(paint,vec2(x+.3660,y+.0030),.0430,roundelBlue);`,
      wing: `
        if (!top) paint=${GREY};
        float lead=.110-.0265*smoothstep(.06,.146,z)-.0205*smoothstep(.146,.23,z);
        ${lay('edge(x-lead+.034)*edge(.190-z)*edge(z-.045)', 'white')}
        if (!top) { ${lay('max(within(z,.150,.176),within(z,.202,.228))', 'white')} ${lay('max(within(z,.176,.202),within(z,.228,.254))', 'black')} }
        if (top==(side<0.)) { vec2 p=vec2((z-.530)*(top?-side:side),x+.040); paint=roundel(paint,p,.0430,roundelBlue); }`,
      stabilizer: `if (vPaint.y<.0396) paint=${GREY}; ${lay('within(z,.138,.170)', 'white')}`,
      fin: `${lay('edge(-.010+.003*cloud(vec2(x,.1))-y)', GREY)} ${lay('art(2,0.)', YELLOW)}`,
      spinner: `paint=mix(${RED},${YELLOW},within(x,.3610,.3960)); metal=0.;`,
      tank: lay('edge(.0025*cloud(vec2(x*1.4,.2))-(y+.1080))', GREY),
      door: `paint=${GREY};`,
    },
  },
  {
    choice: { name: 'Kimberly Kaye', swatch: ['#f5c518', '#15161a'], cowl: 0x1b1c20 }, base: 0xc6cacd, polish: 1,
    letter: (s) => {
      s.write('Kimberly Kaye', .1880, -.0300, .0165, { face: 'script', weight: .105, slant: .2, wide: 1.1 });
      for (const [text, x] of [['SX', -.1840], ['A', -.4430]] as const) {
        s.write(text, x, -.0010, .0560, { weight: .15, wide: .92 });
        s.write(text, x, -.0010, .0560, { weight: .21, wide: .92, ink: 1 });
      }
      s.write('411153', -.7000, .0780, .0175, { weight: .15, wide: .92 });
    },
    dye: {
      body: `
        ${lay(GLARE, ink(0x1b1c20))}
        { float m=edge(x-.2480); paint=mix(paint,mix(${YELLOW},black,${nose(.0190, .3240)}),m); metal*=1.-m; }
        ${lay('edge(x-.3240)', YELLOW)}
        ${inks([ink(0x15161a), YELLOW, undefined, undefined])}
        paint=roundel(paint,vec2(x+.3250,y+.0030),.0430,${ink(0x15161f)});`,
      wing: `
        ${lay('max(within(z,.096,.132),within(z,.168,.204))', 'black')}
        if (top==(side<0.)) { vec2 p=vec2((z-.545)*(top?-side:side),x+.038); paint=roundel(paint,p,.0430,${ink(0x15161f)}); }`,
      stabilizer: lay('within(z,.140,.172)', 'black'),
      fin: `
        ${lay('edge(-.7265-x)', 'black')} ${lay('edge(-.7265-x)*within(y,.0600,.0960)', YELLOW)}
        ${lay('art(0,0.)', ink(0x15161a))}`,
      spinner: `paint=mix(black,${YELLOW},max(within(x,.3780,.4020),edge(.3480-x))); metal=0.;`,
      door: '',
    },
  },
];

/** Joints of the skins, the same on every decoration. */
const SEAMS: Readonly<Partial<Record<MustangSkin, string>>> = {
  body: `
    float joint=max(band(x-.163,.0005),max(band(x+.033,.0005)*edge(.05-y),max(band(x+.330,.0004),band(x+.486,.0004))));
    joint=max(joint,max(band(y-.0335-.02*x,.0004)*within(x,-.03,.30),max(band(y+.028,.0004)*within(x,-.62,.29),band(y-.030,.0004)*within(x,-.62,-.30))));
    paint*=1.-.38*joint;
    { vec2 g=vec2(x-.226+.35*(y+.050),y+.050); vec2 q=abs(fract(g/.0036)-.5); paint=mix(paint,paint*.18,box(g,vec2(.0140,.0070),.001)*edge(.29-length(q))*edge(z-.02)*edge(GRILLE)); }`,
  wing: `
    float joint=max(band(x+.052-.10*z,.0005)*within(z,.07,.69),max(band(x-.020-.02*z,.0004)*within(z,.16,.69),max(band(z-.345,.0004),band(z-.505,.0004))));
    paint*=1.-.30*joint*edge(z-.066);
    if (!top) { float well=${mainWell('z')}*wells; paint=mix(paint,black,well); metal*=1.-well; }`,
  stabilizer: 'paint*=1.-.30*max(band(z-.110,.0004),band(x+.632,.0004));',
  fin: 'paint*=1.-.30*max(band(y-.118,.0004)*edge(x+.7265),band(y-.060,.0004)*edge(x+.7265));',
  tank: `paint*=1.-.35*max(band(x-.040,.0005),band(y+.108,.0005)); paint=mix(paint,${ink(0xc9161c)},box(vec2(x-.022,y+.100),vec2(.017,.0035),.0005)*edge(z-.28));`,
};

/** One set of materials for an aircraft, and the decoration they wear. */
export class MustangPaint {
  readonly choices: readonly LiveryChoice[] = DECORATIONS.map(({ choice }) => choice);
  private worn = 0;
  private readonly materials: MeshStandardMaterial[] = [];
  /** Whether the wheels' wells show, 0 or 1. */
  readonly wells = { value: 0 };
  private readonly art = { value: null as DataTexture | null };

  get choice(): LiveryChoice { return this.choices[this.worn]!; }

  /** `scale` and `shift` take the drawing's metres to the model's. */
  constructor(private readonly scale: number, private readonly shift: number) {}

  /** Put on one of `choices`. The meshes keep their material, so whatever broke off changes too. */
  wear(index: number): void {
    this.worn = DECORATIONS[index] ? index : 0;
    this.art.value = sheetOf(this.worn);
    for (const material of this.materials) material.needsUpdate = true;
  }

  dress(skin: MustangSkin, ...meshes: Mesh[]): void {
    const material = new MeshStandardMaterial({ roughness: .4 });
    material.name = 'Mustang · ' + skin;
    material.userData.livery = true;
    material.customProgramCacheKey = () => `mustang-${skin}-${this.worn}`;
    material.onBeforeCompile = (shader) => {
      const { base, polish, dye } = DECORATIONS[this.worn]!;
      // The cover of a leg is a piece of the wing's skin.
      const own = dye[skin] ?? (skin === 'cover' ? dye.wing : undefined) ?? '';
      const seams = (SEAMS[skin] ?? '').replace('GRILLE', this.worn === 0 ? '-1.' : '1.');
      shader.uniforms.lettering = this.art;
      shader.uniforms.wells = this.wells;
      shader.vertexShader = 'attribute vec3 paintPoint; varying vec3 vPaint;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vPaint=paintPoint;');
      shader.fragmentShader = COMMON + `
        float art(int which,float grow) {
          vec2 at=vec2((vPaint.x-(${SHEET.x0.toFixed(3)}))/${SHEET.width.toFixed(3)},(vPaint.y-(${SHEET.y0.toFixed(3)}))/${SHEET.height.toFixed(3)});
          vec4 sheet=texture2D(lettering,vec2(at.x,.5*clamp(at.y,.002,.998)+(vPaint.z>0. ? .5 : 0.)));
          float d=(which==0 ? sheet.r : which==1 ? sheet.g : which==2 ? sheet.b : sheet.a)-.5;
          d=d*${(2 * SPREAD).toFixed(4)}+grow;
          float w=clamp(.6*length(fwidth(vPaint.xy)),.00012,${(SPREAD * .9).toFixed(5)});
          return smoothstep(-w,w,d);
        }\n` + shader.fragmentShader
        .replace('#include <color_fragment>', `
          float x=vPaint.x, y=vPaint.y, z=abs(vPaint.z), side=sign(vPaint.z);
          bool top=y>-.0710+.0875*z;
          vec3 paint=${ink(base)};
          float metal=1.;
          ${own}
          ${seams}
          diffuseColor.rgb=paint;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor=mix(.42,${(.42 - .27 * polish).toFixed(3)},metal);`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          metalnessFactor=${polish === 1 ? '.92' : (.9 * polish).toFixed(3)}*metal;`);
    };
    this.materials.push(material);
    const point = new Vector3();
    for (const mesh of meshes) {
      mesh.updateWorldMatrix(true, false);
      const position = mesh.geometry.getAttribute('position'), paint = new BufferAttribute(new Float32Array(position.count * 3), 3);
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        paint.setXYZ(i, (point.x - this.shift) / this.scale, point.y / this.scale, point.z / this.scale);
      }
      mesh.geometry.setAttribute('paintPoint', paint);
      mesh.material = material;
    }
  }
}

const sheets = new Map<number, DataTexture>();
/** Each decoration's lettering is painted the first time anybody wears it, and shared by every aircraft. */
function sheetOf(index: number): DataTexture {
  let sheet = sheets.get(index);
  if (sheet === undefined) {
    const { choice, letter } = DECORATIONS[index]!;
    sheets.set(index, sheet = letteringSheet(choice.name, letter));
  }
  return sheet;
}
