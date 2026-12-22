import { Color, BufferAttribute, MeshStandardMaterial, Vector3, type Mesh } from 'three';

// Coordinates in metres, projected in the neutral pose. The colour stays attached to the
// hinged skin through its full travel. Smooth the edges at the actual pixel footprint.
const COMMON = `
varying vec3 vPaint;
const vec3 ivory = vec3(.955,.958,.947);
uniform vec3 rangerPaint;
const vec3 navy = vec3(.007,.012,.070);
float edge(float d) {
  float w = max(fwidth(d)*.56,.000018);
  return smoothstep(-w,w,d);
}
float band(float d,float r) { return edge(r-abs(d)); }
float rangeMask(float u,float a,float b) { return edge(u-a)*edge(b-u); }
float pane(vec2 p,vec2 size,float r) {
  vec2 q=abs(p)-size+r;
  return r-length(max(q,0.))-min(max(q.x,q.y),0.);
}
`;

// Original single-line lettering, read from left to right from either side.
const LETTERS = `
float lineTo(vec2 p,vec2 a,vec2 b){
  vec2 ab=b-a;
  return length(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.));
}
float ranger(vec2 p){
  p.x-=.23*p.y;
  float slot=floor(p.x/1.26);
  vec2 q=vec2(mod(p.x,1.26)-.13,p.y);
  float d=10.;
  if (slot==0. || slot==5.) {
    d=min(lineTo(q,vec2(0),vec2(0,1)),lineTo(q,vec2(0,1),vec2(.88,1)));
    d=min(d,lineTo(q,vec2(.91,.99),vec2(.91,.5)));
    d=min(d,lineTo(q,vec2(.91,.5),vec2(0,.5)));
    d=min(d,lineTo(q,vec2(.55,.5),vec2(.94,.0)));
  } else if (slot==1.) {
    d=min(lineTo(q,vec2(.0),vec2(.45,1)),lineTo(q,vec2(.45,1),vec2(.94,.0)));
    d=min(d,lineTo(q,vec2(.18,.35),vec2(.76,.35)));
  } else if (slot==2.) {
    d=min(lineTo(q,vec2(.0),vec2(0,1)),lineTo(q,vec2(0,1),vec2(.94,.0)));
    d=min(d,lineTo(q,vec2(.94,.0),vec2(.94,1)));
  } else if (slot==3.) {
    d=abs(pane(q-vec2(.47,.5),vec2(.47,.5),.23));
    if (q.y>.45 && q.y<.8 && q.x>.6) d=10.;
    d=min(d,lineTo(q,vec2(.48,.45),vec2(.93,.45)));
  } else if (slot==4.) {
    d=min(lineTo(q,vec2(0),vec2(0,1)),lineTo(q,vec2(0,1),vec2(.97,1)));
    d=min(d,lineTo(q,vec2(0,.52),vec2(.8,.52)));
    d=min(d,lineTo(q,vec2(0),vec2(.97,.0)));
  }
  float fw=max(length(fwidth(p)),.001);
  return (1.-smoothstep(.073-.45*fw,.073+.45*fw,d))*(1.-smoothstep(.4,.85,fw));
}
`;

const BODY = `
float belt=.001 + .013*x;
float cowl=x-.238-.11*y;
float slash=x+.175-.58*y;
paint=mix(ivory,rangerPaint,edge(y-belt)*edge(-cowl)*(1.-band(slash,.010)));
// Navy chequers and a tapering belt, interrupted at the rear hatch.
float stripe=y-belt+.005;
float u=x+.46*stripe;
float depth=clamp(.004+.045*(x+.16),.001,.023);
float decal=rangeMask(stripe,-depth,0.)*rangeMask(x,-.155,.159);
decal=max(decal,rangeMask(u,.195,.231)*rangeMask(stripe,-.021,0.));
decal=max(decal,rangeMask(u,.159,.195)*rangeMask(stripe,-.042,-.021));
decal=max(decal,rangeMask(x,-.228,-.16)*band(stripe+.002,.0015+.017*(x+.228)));
decal=max(decal,band(slash-.0125,.002)*rangeMask(y,belt-.007,belt+.026));
paint=mix(paint,navy,decal*edge(z-.017));
vec2 letters=vec2((x+.3)*sign(vPaint.z)+.065, y+.025);
paint=mix(paint,navy,ranger(letters/vec2(.0169,.016))*edge(z-.014));
// A narrow mould joint and small hatch fasteners on both sides.
float seam=band(x-.165+.02*y,.00044)+band(cowl+.001,.0003);
float latch=band(length(vec2(x-.16,y-.019)),.0016)*edge(z-.04);
paint*=1.-.23*clamp(seam,0.,1.)-.6*latch;
float sideWindow=pane(vec2(x-.010-.048*y,y-.057-.045*x),vec2(.048,.021),.006);
float frontWindow=min(min(x-.076+.16*y,.128-x),min(y-.034,.094-y));
float backWindow=min(min(-x-.055,x+.151),min(y-.036,.09-y));
float glaze=max(sideWindow,max(frontWindow,backWindow));
glass=edge(glaze);
paint=mix(paint,vec3(.007,.015,.024)+vec3(.015,.024,.035)*smoothstep(.035,.086,y),edge(glaze+.0016));
paint=mix(paint,vec3(.005,.008,.014),band(glaze,.0013));
paint*=1.-.35*band(y-.093,.004);
`;

const CHEQUERS = `float checkX=bottom>.5 ? .0095 : .0014;
float chess=rangeMask(z,.477,.585)*rangeMask(x,checkX,checkX+.054);
float cells=sin((z-.477)*116.355)*sin((x-checkX)*116.355);
paint=mix(paint,navy,chess*edge(cells));
`;

const WING = `
float bottom=1.-edge(y-.096);
float white=max(edge(x-.001),max(edge(.069-z),edge(z-.585)));
paint=mix(rangerPaint,ivory,max(white,bottom));
${CHEQUERS}// The real foam wing has moulded, shallow ribs near the trailing edge.
float ribs=sin((z-.08)*445.);
float relief=rangeMask(z,.081,.584)*rangeMask(x,-.130,-.086);
paint*=1.-.065*relief*max(ribs,0.)*(1.-smoothstep(.002,.008,fwidth(z)));
paint*=1.-.24*band(x+.07666,.00055)*rangeMask(z,.3965,.5932);
paint*=1.-.12*band(z-.069,.0004);
paint*=1.-.26*band(x+.045,.00045)*edge(.058-z);
`;

const TAIL = `
float rim=max(edge(x+.514),edge(z-.201));
paint=mix(ivory,rangerPaint,rim);
paint*=1.-.29*band(x+.5479,.00052);
`;

const FIN = `
float lead=x+.38+.815*y;
float cap=y-.111-.08*(x+.54);
paint=mix(ivory,rangerPaint,edge(max(lead,cap-.009)));
float flag=min(-lead-.004,min(cap+.022,-cap));
paint=mix(paint,navy,edge(flag));
paint=mix(paint,ivory,band(cap+.011,.002)*edge(-x-.542)*edge(-.559-x+.44*y));
paint*=1.-.25*band(x+.477+.43*y,.0006);
`;

// On the largest size flaps and ailerons are separate parts with real gaps, so the
// painted hinge goes and the moulded ribs cover both of them. Its rounded leading edge
// also shows where the two chequer patterns meet: blend them, as one shifted pattern
// has no usable pixel derivative across the join.
const CUT_WING = WING.replace(CHEQUERS,`
float across=sin((z-.477)*116.355)*rangeMask(z,.477,.585);
float over=edge(across*sin((x-.0014)*116.355))*rangeMask(x,.0014,.0554);
float under=edge(across*sin((x-.0095)*116.355))*rangeMask(x,.0095,.0635);
paint=mix(paint,navy,mix(over,under,bottom)*rangeMask(z,.477,.585));
`).replace('rangeMask(z,.081,.584)*rangeMask(x,-.130,-.086)','rangeMask(z,.063,.562)*rangeMask(x,-.127,-.092)')
  .replace('paint*=1.-.24*band(x+.07666,.00055)*rangeMask(z,.3965,.5932);','');

const DYES = { body: BODY, wing: WING, cutWing: CUT_WING, tail: TAIL, fin: FIN };

/** Standard Three lighting and shadows, with local paint masks instead of projecting one
 * generic texture over the entire aircraft. No external assets or canvas required. */
export function paintRanger(
  family: keyof typeof DYES,
  toDrawing: ((point: Vector3) => void) | undefined,
  ...meshes: Mesh[]
): void {
  const material = new MeshStandardMaterial({ roughness: .62 });
  material.name = 'Ranger · ' + family;
  material.customProgramCacheKey = () => 'ranger-skin-' + family;
  const color = new Color(.79,.009,.014);
  material.userData.rangerPaint = color;
  material.onBeforeCompile = shader => {
    shader.uniforms.rangerPaint = { value: color };
    shader.vertexShader = 'attribute vec3 paintPoint; varying vec3 vPaint;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vPaint = paintPoint;');
    shader.fragmentShader = COMMON + (family === 'body' ? LETTERS : '') + shader.fragmentShader
      .replace('#include <color_fragment>', `
        float x=vPaint.x, y=vPaint.y, z=abs(vPaint.z);
        vec3 paint=ivory;
        float glass=0.;
        ${DYES[family]}
        // Stable, sub-millimetre variation. Fade it out as soon as it is unresolved.
        float footprint=length(fwidth(vPaint));
        float detail=1.-smoothstep(.0004,.0017,footprint);
        vec3 cell=fract(floor(vPaint*1300.)*vec3(.1031,.1030,.0973));
        cell+=dot(cell,cell.yxz+33.33);
        float grain=(fract((cell.x+cell.y)*cell.z)-.5)*detail*(1.-glass);
        diffuseColor.rgb=paint*(1.+.055*grain);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.62+.21*grain,.145,glass);
      `)
      .replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        metalnessFactor=.18*glass;
      `);
  };
  const point = new Vector3();
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const p = mesh.geometry.getAttribute('position');
    const paint = new BufferAttribute(new Float32Array(p.count * 3), 3);
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
      toDrawing?.(point);
      paint.setXYZ(i,point.x,point.y,point.z);
    }
    mesh.geometry.setAttribute('paintPoint',paint);
    mesh.material = material;
  }
}
