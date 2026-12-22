import { Color, type Mesh, type Vector3 } from 'three';
import type { AirframeModel } from './airframe';
import { panelPlanformAt, type PanelDimensions } from './geometry';
import type { DrawnRanger } from './ranger-shapes';
import { dress } from './ranger-skin';

export type RangerSize = 'ranger' | 'ranger850' | 'ranger1800';

/** The colour each Ranger leaves the factory with, which the colour picker replaces. */
const ACCENTS: Readonly<Record<RangerSize, string>> = {
  ranger: '#e6181f', ranger850: '#f5660a', ranger1800: '#4fc422',
};

/** A model's factory accent as a CSS colour, or nothing when its paint has none to change. */
export function factoryAccent(model: Pick<AirframeModel, 'dimensions'>): string | undefined {
  return (ACCENTS as Readonly<Record<string, string>>)[model.dimensions.profile.textureStem];
}

type Pair = readonly [number, number];
/** Along the stroke, then its two edges there. */
type Edge = readonly [number, number, number];

const f = (n: number) => { const s = String(Math.round(n*1e4)/1e4); return /[.e]/.test(s) ? s : s+'.'; };

/** A smooth curve through points, never past them, as a shader function. */
function curve(name: string, source: readonly Pair[]): string {
  const p = [...source].sort((a,b) => a[0]-b[0]);
  const slope = p.slice(1).map((b,i) => (b[1]-p[i]![1])/(b[0]-p[i]![0]));
  const m = p.map((_,i) => {
    const a = slope[i-1], b = slope[i];
    if (a === undefined || b === undefined) return a ?? b ?? 0;
    return a*b <= 0 ? 0 : 2*a*b/(a+b);
  });
  const pieces = p.slice(1).map((b,i) => {
    const a = p[i]!, w = b[0]-a[0];
    const call = `hermite((t-${f(a[0])})/${f(w)},vec4(${[a[1],b[1],m[i]!*w,m[i+1]!*w].map(f).join(',')}))`;
    return i < p.length-2 ? `t<${f(b[0])} ? ${call} : ` : call;
  });
  return `float ${name}(float t){ t=clamp(t,${f(p[0]![0])},${f(p.at(-1)![0])}); return ${pieces.join('')}; }\n`;
}

/** Curves shared by one shader: strokes with two edges, and the masks that lay them. */
class Strokes {
  code = `float hermite(float t,vec4 k){ float s=1.-t;
  return k.x*s*s*(1.+2.*t)+k.y*t*t*(3.-2.*t)+k.z*t*s*s-k.w*t*t*s; }\n`;
  private count = 0;

  line(points: readonly Pair[]): string {
    const name = 'c'+this.count++;
    this.code += curve(name,points);
    return name;
  }

  /** The area between a stroke's edges, for a point `along` and `across` it. */
  lay(points: readonly Edge[], along: string, across: string): string {
    const low = this.line(points.map(([t,a,b]) => [t,Math.min(a,b)]));
    const high = this.line(points.map(([t,a,b]) => [t,Math.max(a,b)]));
    const ends = points.map(([t]) => t);
    return `rangeMask(${along},${f(Math.min(...ends))},${f(Math.max(...ends))})`
      + `*edge(min(${across}-${low}(${along}),${high}(${along})-${across}))`;
  }
}

// "Ranger" in upright strokes, one unit from the baseline to the top of the capital. Each letter
// takes .62 and the stroke's weight thickens it.
const WORD = `
float bar(vec2 p,vec2 a,vec2 b){ vec2 ab=b-a; return length(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.)); }
float ring(vec2 p,vec2 c,vec2 s,float r){ return abs(pane(p-c,s,r)); }
float ranger(vec2 p,float weight){
  float slot=floor(p.x/.62);
  vec2 q=vec2(p.x-.62*slot-.14,p.y);
  float d=9.;
  if (slot==0.) {
    d=min(bar(q,vec2(0.,.1),vec2(0.,.9)),ring(q,vec2(.17,.68),vec2(.17,.22),.1));
    d=min(d,bar(q,vec2(.2,.46),vec2(.34,.1)));
  } else if (slot==1.) {
    d=min(ring(q,vec2(.17,.25),vec2(.17,.15),.09),bar(q,vec2(.34,.1),vec2(.34,.54)));
    d=min(d,min(bar(q,vec2(.34,.54),vec2(.26,.63)),bar(q,vec2(.26,.63),vec2(.02,.63))));
  } else if (slot==2.) {
    d=min(bar(q,vec2(0.,.1),vec2(0.,.63)),bar(q,vec2(.34,.1),vec2(.34,.54)));
    d=min(d,min(bar(q,vec2(.34,.54),vec2(.26,.63)),bar(q,vec2(0.,.63),vec2(.26,.63))));
  } else if (slot==3.) {
    d=min(ring(q,vec2(.17,.38),vec2(.17,.25),.1),bar(q,vec2(.34,.63),vec2(.34,-.05)));
    d=min(d,min(bar(q,vec2(.34,-.05),vec2(.26,-.14)),bar(q,vec2(.26,-.14),vec2(.03,-.14))));
  } else if (slot==4.) {
    d=ring(q,vec2(.17,.365),vec2(.17,.265),.1);
    if (q.x>.18 && q.y>.15 && q.y<.34) d=max(d,min(q.y-.12,.38-q.y)+weight*.6);
    d=min(d,bar(q,vec2(0.,.375),vec2(.34,.375)));
  } else if (slot==5.) {
    d=min(bar(q,vec2(0.,.1),vec2(0.,.63)),bar(q,vec2(0.,.52),vec2(.12,.63)));
    d=min(d,bar(q,vec2(.12,.63),vec2(.26,.63)));
  }
  vec2 g=vec2(length(dFdx(p)),length(dFdy(p)));
  float w=max(length(g)*.45,.004);
  return 1.-smoothstep(weight-w,weight+w,d);
}
`;

const INK = 'vec3(.011,.012,.015)';

interface Livery {
  readonly declare: string;
  readonly body: string;
  readonly wing: string;
  readonly tail: string;
  readonly fin: string;
}

const lay = (mask: string, paint: string) => `paint=mix(paint,${paint},${mask});\n`;
const GLASS = `glass=edge(glaze);
paint=mix(paint,vec3(.0045,.006,.009),glass);
`;

/**
 * The 850: strokes that flow from the nose along both sides, repeated in small on the wing and the
 * tailplane, and blocks underneath.
 *
 * The side strokes are traced on the manufacturer's side photograph and carried onto the manual's
 * drawing by the features both show, the strut's foot and the cabin's windows.
 */
function livery850(): Livery {
  const s = new Strokes();
  const GREY = 'vec3(.17,.18,.18)';
  const side = (points: readonly Edge[]) => s.lay(points.map(([p,a,b]): Edge =>
    [2154-2.83*p,444+(a-492)*2.83,444+(b-492)*2.83]),'x','y');
  const black = side([[318,500,501],[330,498.7,504],[380,498.5,505.5],[420,498.3,505.5],[460,499,506],[480,500,508.5],
    [500,504,514],[520,511,524],[540,517,530.5],[562,522,533],[585,520,531],[605,515.5,522.5],[625,507.5,514.5],
    [645,498.5,506],[663,493,499.5],[676,490.5,497.3],[690,492,496.8],[708,496,496.6]]);
  const grey = side([[363,514,514.5],[380,519.5,522.5],[400,523.5,527],[440,526,531],[470,522.5,529],[490,517.5,523.5],
    [510,511.5,517.5],[535,505,510],[560,499.5,503.5],[600,493.5,497],[640,489.5,492.3],[665,489.5,490.3]]);
  const orange = side([[243,492.8,496.5],[300,490.5,496.3],[380,487,495.3],[420,485.6,494.7],[460,484.4,494.6],
    [488,484,496.5],[505,484.8,501],[520,487,508.5],[540,491,519],[560,496.5,528],[580,504,534],[600,512,537],
    [620,519,538],[640,523,537],[660,523,533],[680,517,524.5],[697,506.5,507]]);
  const branch = side([[545,487,487.6],[560,488.5,492],[580,494,500],[600,501.5,508.5],[620,508.5,515],[640,513,518.7],
    [660,514,518.7],[675,511,514.5],[689,505.5,506]]);
  // The word follows the belly, which falls towards the nose.
  const text = 'ranger(vec2((z0>0. ? 1324.-x : x-1136.)/51.,(533.+.085*(1230.-x)-y)/55.),.145)*edge(z-.017)';
  const foot = s.line([[347,376],[372,389],[400,401],[425,405],[451,405]]);
  const rear = s.line([[837,405],[900,404],[940,400],[975,393]]);

  // On the wing the first coordinate is the share of the root chord behind its leading edge and the
  // third the share of the half span.
  const nib = [[.99,.268,.272],[.93,.206,.245],[.86,.160,.232],[.764,.120,.212],[.64,.090,.186],[.54,.076,.170],
    [.43,.066,.160],[.37,.068,.168],[.335,.071,.182],[.31,.075,.206],[.296,.078,.25],[.27,.085,.25],[.245,.10,.25],
    [.225,.12,.25],[.212,.17,.25]] as const;
  const wingBlack = s.lay(nib,'z','x');
  const wingOrange = s.lay([[.165,.25,.252],[.24,.244,.274],[.315,.242,.298],[.464,.282,.362],[.614,.333,.430],
    [.764,.385,.500],[.84,.418,.545],[.872,.435,.60],[.884,.443,.72],[.89,.447,1.2],[.92,.467,1.2],[.94,.49,1.2],
    [.952,.525,1.2],[.957,.58,1.2]],'z','x');
  const wingGrey = s.lay([[.045,1.02,1.03],[.09,.915,1.03],[.127,.85,1.02],[.165,.79,.93],[.24,.695,.80],[.315,.625,.715],
    [.39,.565,.65],[.464,.525,.592],[.54,.507,.557],[.614,.505,.532],[.70,.522,.524]],'z','x');
  const small = 'float along=(z-.16)/.84, across=x*1.38;\n';
  const tailBlack = s.lay(nib,'along','across');
  const tailOrange = s.lay([[.10,.25,.252],[.315,.246,.30],[.464,.276,.352],[.614,.33,.445],[.764,.385,.503],[.82,.41,.54],
    [.85,.435,.62],[.86,.445,.99],[.90,.47,.99],[.925,.52,.99],[.935,.6,.99]],'along','across');
  const tailGrey = s.lay([[.127,.85,.99],[.165,.79,.93],[.24,.695,.80],[.315,.625,.715],[.464,.525,.592],[.614,.505,.532],
    [.70,.522,.524]],'along','across');

  const up = (points: readonly Edge[]) => s.lay(points.map(([q,a,b]): Edge =>
    [38+(q-337)*2.62,1965-(a-46)*2.726,1965-(b-46)*2.726]),'y','x');
  const finOrange = up([[335.5,96,118],[345,100,121],[360,110,127],[375,119,134.5],[385,125,138.5],[405,137.5,145],
    [420,145,149.5],[435,150.5,154.5],[443,156,160],[450,169,170]]);
  const finBranch = up([[335.5,112,118],[350,121,128],[363,130.5,137.5],[371,138,144],[377.5,147.5,148.5]]);
  const across = (points: readonly Edge[]) => s.lay(points.map(([p,a,b]): Edge =>
    [1965-(p-46)*2.726,38+(a-337)*2.62,38+(b-337)*2.62]),'x','y');
  const finBlack = across([[93.5,367.5,369],[98,369.5,376.5],[110,379,386.5],[130,386,396],[145,390.5,400.5],[160,398,406.5],
    [175,408,415],[185,420,425.5],[193,434,438],[200,451,452]]);
  const finGrey = across([[139,390,391.5],[150,405,414.5],[165,417.5,426.5],[180,429.5,436.5],[200,443.5,447.5],[219,456,456.6]]);

  return {
    declare: s.code+WORD,
    body: `
float z0=vPaint.z;
${lay(black,INK)}${lay(grey,GREY)}${lay(orange,'rangerPaint')}${lay(branch,'rangerPaint')}${lay(text,'rangerPaint')}
// The cowl's joints and the dark cooling slots beside the spinner.
paint*=1.-.22*clamp(band(x-152.-.012*(y-440.),.8),0.,1.);
paint=mix(paint,vec3(.008),edge(pane(vec2(x-112.,y-428.+.3*(x-112.)),vec2(12.,24.),9.))*edge(z-.0125));
// The windscreen runs up into the notch in the wing.
float front=min(max(451.-x,min(min(303.-y,(.034-z)*3000.),482.-x)),${foot}(x)-y);
float window=pane(vec2(x-645.,y-352.),vec2(89.,51.),13.);
float back=min(x-(766.+(y-303.)*.703),${rear}(x)-y);
float glaze=max(window,max(front,back));
${GLASS}`,
    wing: `
float side=sign(vPaint.z), low=1.-edge(y);
vec3 top=paint;
{ vec3 paint=ivory;
  ${lay(wingBlack,INK)}
  float bar=z-(.205+.065*x);
  ${lay('edge(bar)*edge(.082-bar)*edge(x-.19)',INK)}
  ${lay(wingGrey,GREY)}${lay(wingOrange,'rangerPaint')}
  // The word lies along the aileron, whose edges run forward to the tip.
  float reach=(side>0. ? z-.527 : .730-z)*2.66, aft=x+.41*(z-.411);
  ${lay('ranger(vec2(reach/.147,(.950-aft)/.128),.145)','rangerPaint')}
  top=paint; }
vec3 under=ivory;
{ vec3 paint=ivory;
  float chord=rangeMask(x,.080+.068*max(0.,(z-.411)/.547),.762-.21*max(0.,(z-.411)/.547));
  ${lay('chord*rangeMask(z,.365,.485)','rangerPaint')}${lay('chord*rangeMask(z,.575,.685)',INK)}
  ${lay('chord*rangeMask(z,.77,.875)',GREY)}
  float reach=(side>0. ? .835-z : z-.632)*2.66, aft=x+.41*(z-.411);
  ${lay('ranger(vec2(reach/.147,(.955-aft)/.128),.145)','rangerPaint')}
  under=paint; }
paint=mix(top,under,low);
paint*=1.-.10*band(z-.411,.0009)*edge(x-.07);
`,
    tail: `
float low=1.-edge(y);
vec3 top=ivory, under=ivory;
{ vec3 paint=ivory; ${small}
  ${lay(`(${tailBlack})*edge(.62-x)`,INK)}
  float bar=along-(.17+.10*across);
  ${lay('edge(bar)*edge(.10-bar)*edge(across-.13)*edge(.64-x)',INK)}
  ${lay(`(${tailGrey})*edge(.64-x)`,GREY)}${lay(`(${tailOrange})*edge(mix(.655,.515,step(.868,z))-x)`,'rangerPaint')}
  top=paint; }
{ vec3 paint=ivory;
  float chord=rangeMask(x,.07+.165*z,.62);
  ${lay('chord*rangeMask(z,.20,.38)','rangerPaint')}${lay('chord*rangeMask(z,.45,.62)',INK)}
  ${lay('chord*rangeMask(z,.70,.85)',GREY)}
  under=paint; }
paint=mix(top,under,low);
`,
    fin: `
${lay(finBlack,INK)}${lay(finGrey,GREY)}${lay(finBranch,'rangerPaint')}${lay(finOrange,'rangerPaint')}
paint=mix(paint,ivory,edge(y-430.));
`,
  };
}

/**
 * The 1800: a coloured cowl top, one long stripe over twin dark bars that break into chequers at the
 * nose, the same bands on the wing and tail, and chequers underneath.
 */
function livery1800(): Livery {
  const s = new Strokes();
  const GREY = 'vec3(.055,.068,.090)';
  const stripeTop = s.line([[176,247],[230,241.5],[400,238.5],[800,229],[1430,197],[1470,195]]);
  const stripeDeep = s.line([[176,5],[230,10],[400,17],[700,21],[1300,23],[1470,22]]);
  const cowl = s.line([[142,236],[170,231],[230,229],[320,231],[405,234],[432,232],[448,226],[466,219]]);
  const foot = s.line([[403,193],[418,199.5],[440,210],[466,220]]);
  const rear = s.line([[858,210],[905,204],[950,195],[988,184]]);
  // The dark bars narrow and rise with the tail.
  const barTop = s.line([[470,261],[800,261],[1080,258],[1300,247],[1640,232]]);
  const barDeep = s.line([[470,27],[1080,27],[1300,22],[1640,14]]);
  const cells = (u: string, v: string, name: string) =>
    `vec2 ${name}=floor(vec2(${u},${v})); float ${name}On=abs(mod(${name}.x+${name}.y,2.));\n`;
  return {
    declare: s.code+WORD,
    body: `
float z0=vPaint.z;
float stripe=${stripeTop}(x), deep=${stripeDeep}(x);
${lay(`edge(${cowl}(x)-y)*edge(470.-x)`,'rangerPaint')}
${lay('edge(y-stripe)*edge(stripe+deep-y)*rangeMask(x,176.,1452.-1.4*(y-196.))','rangerPaint')}
float top=${barTop}(x), depth=${barDeep}(x), row=y-top;
float bars=rangeMask(x,1092.,1640.)+rangeMask(x,534.,768.);
${lay('bars*rangeMask(row,0.,depth)*(1.-band(x-1486.,5.))',INK)}
${lay('min(1.,bars+rangeMask(x,480.,535.))*rangeMask(row,depth+3.5,2.*depth+3.5)*(1.-band(x-1486.,5.))',GREY)}
// Chequers from the bars to the nose, dark first and then the livery's colour.
float cell=(534.-x)/54.;
float odd=mod(floor(cell),2.);
float square=rangeMask(cell,1.,6.)*mix(rangeMask(row,28.,56.),rangeMask(row,0.,28.),odd);
paint=mix(paint,mix(${INK},rangerPaint,step(3.,cell)),square);
paint=mix(paint,rangerPaint,ranger(vec2((z0>0. ? 1086.-x : x-776.)/84.,(334.-y)/75.),.10));
// Cowl joints, the hatch and the doors.
float seam=band(x-206.-.165*(y-214.),.8)+band(x-398.,.7)
  +band(pane(vec2(x-648.+.06*(y-230.),y-229.),vec2(117.,102.),30.),.8)*edge(y-240.);
paint*=1.-.22*clamp(seam,0.,1.);
paint=mix(paint,vec3(.008),edge(pane(vec2(x-157.,y-252.),vec2(6.,13.),5.))*edge(z-.026));
float front=min(max(462.+(219.-y)*.562-x,min(min(128.-y,(.072-z)*3000.),507.-x)),${foot}(x)-y);
float window=pane(vec2(x-655.+.05*(y-180.),y-179.5),vec2(104.,46.),20.);
float back=min(min(x-(807.+(y-140.)*.7286),${rear}(x)-y),max(y-137.-.02*(905.-x),x-905.));
float glaze=max(window,max(front,back));
${GLASS}`,
    wing: `
float side=sign(vPaint.z), low=1.-edge(y);
float outer=max(0.,(z-.44)/.517), lead=x-.077*outer;
vec3 top=ivory, under=ivory;
{ vec3 paint=ivory;
  float begin=z-.135-.30*lead;
  ${lay('edge(begin)*edge(.215-lead)','rangerPaint')}
  float bars=edge(begin-.018);
  ${lay('bars*edge(.665-z)*rangeMask(lead,.236,.362)*(1.-band(z-.53+.05*lead,.004))',INK)}
  ${lay('bars*edge(.655-z)*rangeMask(lead,.384,.458)','rangerPaint')}
  ${lay('bars*edge(.665-z)*rangeMask(lead,.480,.552)',GREY)}
  vec2 q=vec2((z-.675)/.062,(lead-.236)/.106);
  ${cells('q.x','q.y','c')}
  ${lay('cOn*rangeMask(q.x,0.,4.)*rangeMask(q.y,0.,3.)','rangerPaint')}
  // The tips are painted over the front, down to a slanted edge.
  ${lay('edge(z-.945-.03*edge(.4-x))*edge(.62-x)','rangerPaint')}
  // Moulded ribs on the moving panels.
  float ribs=abs(fract(z*${f(.9/.0262)})-.5);
  paint*=1.-.2*edge(ribs-.36)*rangeMask(x,.80-.33*outer*.55,1.)*edge(.895-z)*(1.-smoothstep(.004,.02,fwidth(z)));
  top=paint; }
{ vec3 paint=ivory;
  ${lay('edge(z-.135)*edge(.040-lead)','rangerPaint')}
  vec2 q=vec2((z-.688)/.075,(lead-.10)/.175);
  ${cells('q.x','q.y','c')}
  ${lay('(1.-cOn)*rangeMask(q.x,0.,3.)*rangeMask(q.y,0.,3.)','rangerPaint*.8')}
  ${lay('edge(z-.928)','rangerPaint*.8')}
  float ribs=abs(fract(z*${f(.9/.0262)})-.5);
  paint*=1.-.10*edge(ribs-.36)*rangeMask(x,.80-.33*outer*.55,1.)*edge(.895-z)*(1.-smoothstep(.004,.02,fwidth(z)));
  under=paint; }
paint=mix(top,under,low);
`,
    tail: `
float low=1.-edge(y), lead=x-.188*max(0.,z-.107);
vec3 top=ivory, under=ivory;
{ vec3 paint=ivory;
  float begin=z-.17-.12*lead;
  ${lay('edge(begin)*edge(.045-lead)*edge(.72-z)','rangerPaint')}
  ${lay('edge(begin)*edge(.66-z)*rangeMask(lead,.085,.215)*(1.-band(z-.52,.005))',INK)}
  ${lay('edge(begin)*edge(.66-z)*rangeMask(lead,.24,.30)','rangerPaint')}
  ${lay('edge(begin)*edge(.80-z)*rangeMask(lead,.325,.405)',GREY)}
  vec2 q=vec2((z-.68)/.075,(lead-.085)/.075);
  ${cells('q.x','q.y','c')}
  ${lay('cOn*rangeMask(q.x,0.,3.)*rangeMask(q.y,0.,3.)','rangerPaint')}
  top=paint; }
{ vec3 paint=ivory;
  vec2 q=vec2((z-.34)/.155,(lead-.09)/.145);
  ${cells('q.x','q.y','c')}
  ${lay('(1.-cOn)*rangeMask(q.x,0.,3.)*rangeMask(q.y,0.,3.)','rangerPaint*.8')}
  under=paint; }
paint=mix(top,under,low);
`,
    fin: `
// Two rows of chequers over the root, the second one carried onto the rudder.
float hinge=1645.+(195.-y)*.4858, lean=x-hinge;
float first=rangeMask(y,106.,144.), second=rangeMask(y,144.,182.);
${lay('first*rangeMask(lean,-190.,-10.)','rangerPaint')}
${lay('first*rangeMask(lean,-122.,-66.)',INK)}
${lay('second*rangeMask(lean,-122.,-66.)','rangerPaint')}
${lay('second*rangeMask(lean,12.,62.)+first*rangeMask(lean,62.,116.)',INK)}
`,
  };
}

let liveries: Partial<Record<RangerSize, Livery>> | undefined;

/** Paint a drawn Ranger. Every mask is declared in its drawing's units and shares of the panels, so
 * the moving surfaces carry the paint that crosses them. */
export function paintDrawnRanger(model: AirframeModel, shape: DrawnRanger, size: 'ranger850' | 'ranger1800'): void {
  const { parts: p, flaps, dimensions: { wing } } = model;
  liveries ??= {};
  const livery = liveries[size] ??= size === 'ranger850' ? livery850() : livery1800();
  const accent = new Color(ACCENTS[size]);
  const paint = (family: Exclude<keyof Livery, 'declare'>, project: (point: Vector3) => void, meshes: Mesh[]) => {
    dress({ name: 'Ranger · '+family, program: size+'-skin-'+family, accent, declare: livery.declare,
      dye: `{ ${livery[family]} }`, drawn: true },project,meshes);
  };
  const panel = (d: PanelDimensions, rise?: (absZ: number) => number) => (point: Vector3) => {
    const z = Math.abs(point.z);
    const { leadingX, chord } = panelPlanformAt(d,z);
    // The leading edge is where the two skins meet, whatever the section's camber.
    const middle = d.midPlaneY+(rise?.(z) ?? 0);
    point.set((d.leadingEdgeX-point.x)/d.rootChord,point.y-middle+(leadingX-point.x < .004*chord ? 1e-5 : 0),2*point.z/d.span);
  };
  paint('body',shape.at.unplace,[p.fuselage]);
  paint('wing',panel(wing,shape.rise),[p.wing,p.aileronLeft,p.aileronRight,...(flaps ? [flaps.left,flaps.right] : [])]);
  paint('tail',panel(shape.tail),[p.tailplane,p.elevator]);
  paint('fin',shape.at.unplace,[p.fin,p.rudder]);
}
