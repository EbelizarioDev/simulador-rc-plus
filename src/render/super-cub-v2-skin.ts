import { BufferAttribute, MeshStandardMaterial, Vector3, type Mesh } from 'three';
import { cubMarkings, cubSheet } from './cub-markings';
import { GLASS_FOOT, KIT, SIDE } from './super-cub-v2-shape';

type Line = readonly (readonly [number, number])[];
const f = (n: number) => { const s = n.toFixed(4); return s.startsWith('-') ? `(${s})` : s; };
/** A drawn line as a shader expression: straight runs, level beyond both ends. */
function ramp(t: string, line: Line): string {
  const [first] = line, last = line.at(-1)!, at = `clamp(${t},${f(first![0])},${f(last[0])})`;
  let slope = 0, text = f(first![1]);
  for (let i = 1; i < line.length; i++) {
    const [a,b] = line[i-1]!, [c,d] = line[i]!, next = (d-b)/(c-a);
    text += `+${(next-slope < 0 ? '(' : '')}${(next-slope).toFixed(6)}${(next-slope < 0 ? ')' : '')}*max(0.,${at}-${f(a)})`;
    slope = next;
  }
  return `(${text})`;
}
/** Depth inside a convex outline of drawing points, given clockwise on the page. */
function convex(points: Line): string {
  return points.map(([u0,v0],i) => {
    const [u1,v1] = points[(i+1)%points.length]!, l = Math.hypot(u1-u0,v1-v0), nu = -(v1-v0)/l, nv = (u1-u0)/l;
    return `dot(p,vec2(${f(nu)},${f(nv)}))-${f(nu*u0+nv*v0)}`;
  }).reduce((a,b) => `min(${a},${b})`);
}

// Every distance below is in the drawing units of super-cub-v2-shape.ts: 1.72 to the millimetre.
const COMMON = /* glsl */ `
  varying vec3 cubPoint;
  uniform bool classicCub;
  uniform sampler2D markings;
  const vec3 foam = vec3(.87,.894,.903);
  const vec3 yellow = vec3(.99,.551,.011);
  const vec3 ink = vec3(.005,.007,.011);
  const vec3 charcoal = vec3(.0115,.0135,.017);
  const vec3 cowlGrey = vec3(.255,.285,.325);
  float edge(float d) {
    float w = max(fwidth(d)*.63,.00002);
    return smoothstep(-w,w,d);
  }
  float stroke(float d, float r) { return edge(r - abs(d)); }
  float between(float x, float a, float b) { return edge(x-a)*edge(b-x); }
  vec4 decal(vec2 at) { return texture2D(markings,at/vec2(${f(cubSheet.width)},${f(cubSheet.height)})); }
`;

/** The rear window: straight at the post, round behind it. */
const D_WINDOW: Line = [[883,187],[905,191.5],[927,198.5],[948,208],[967,219],[983,232],[993,244],[998,255],[995,267],[985,278],[969,287.5],[945,296],[920,301.5],[893,304]];
const PANES = [
  [[531,304],[626,184],[655,184],[655,304]], [[663,184],[770,184],[770,304],[663,304]], [[778,184],[875,186],[885,304],[778,304]], D_WINDOW,
] as const satisfies readonly Line[];
/** The grey of the cowl, from the hood's corner round to the chin: how far aft it reaches at each height. */
const GREY: Line = [[262,440],[266,415],[275,350],[285,300],[300,257],[316,231],[330,218],[345,211],[380,219],[419,242],[450,262]];
/** Half width of the grey on top of the hood, metres. */
const HOOD: Line = [[212,.08],[262,.061],[300,.052],[350,.042],[400,.033],[440,.028]];
const DART = convex([[226,324],[256,310.5],[366,308.5],[352,331],[259,333.5]]);
/** Where a point of the side lies on the traced sheet, found by projecting both through the photograph. */
const SHEET_X: Line = [[437,-14],[531,32],[660,98],[775,162],[923,244],[1210,401],[1557,594],[1985,830]];
const SHEET_Y: Line = [[437,31.5],[923,33.6],[1210,37],[1557,43.6],[1985,52.5]];
const SHEET_K: Line = [[437,.545],[775,.548],[923,.58],[1210,.603],[1557,.633],[1985,.655]];
const { side, fin, label } = cubSheet;
const LETTER = .0395*KIT.scale;

const BOLT = [
  [[214,323],[262,311],[930,322],[880,358],[262,337]], [[905,322],[945,322],[806,390],[766,390]], [[832,352],[1900,266],[1900,274],[800,392]],
] as const satisfies readonly Line[];

const body = /* glsl */ `
  float wide = ${ramp('u',[[409,.0685],[412,.0505],...SIDE.slice(1)])};
  float flank = z-.72*wide;
  if (classicCub) {
    float bolt = max(max(${convex(BOLT[0])},${convex(BOLT[1])}),${convex(BOLT[2])});
    paint = mix(paint,ink,edge(bolt)*edge(flank));
  } else {
    float grey = (${ramp('v',GREY)}-u)*.7;
    // On top the white closes in towards the foot of the windscreen.
    grey = min(grey,(${ramp('u',HOOD)}-z)*1400.);
    paint = mix(paint,cowlGrey,edge(grey)*edge(${f(KIT.firewall+.5)}-u));
    float dart = ${DART};
    paint = mix(paint,foam,edge(dart+2.2)*edge(z-.05));
    paint = mix(paint,ink,edge(dart)*edge(z-.05));
    // Raven, mountains and stripe. The photograph's verticals lean, so the sheet's do too.
    float lean = u-.235*(v-310.);
    vec2 sheet = vec2(${ramp('lean',SHEET_X)},${ramp('lean',SHEET_Y)}+${ramp('lean',SHEET_K)}*(v-314.));
    vec4 art = decal(vec2(${f(side.x)},${f(side.y)})+vec2(sheet.x,min(sheet.y,117.)));
    float flat_ = edge(flank)*edge(z-wide+.006+.016*max(0.,(564.-u)/160.));
    paint = mix(paint,art.rgb,art.a*flat_*between(sheet.x,-12.,751.));
    // The rear stripe runs on to the tailpost.
    float stripe = sheet.y-49.+13.*(sheet.x-240.)/460.;
    float rear = edge(sheet.x-744.)*edge(1949.-u)*flat_;
    paint = mix(paint,foam,stroke(stripe,6.5)*rear);
    paint = mix(paint,ink,stroke(stripe,4.8)*rear);
  }
  // Everything over the glass's foot and ahead of the raked pillar is one black windscreen, up to the wing.
  float screen = min(min(${ramp('u',GLASS_FOOT.slice(0,5))}-v,${f(.783)}*(607.8-u)-${f(.622)}*(v-187.)),u-434.);
  screen = max(screen,min(171.-v,min(672.-u,u-590.)));
  float pane = ${PANES.map(convex).reduce((a,b) => `max(${a},\n    ${b})`)};
  float panes = max(min(pane,(z-.030)*2000.),screen);
  paint = mix(paint,foam,edge(panes+4.)*edge(1006.-u)*(1.-edge(434.-u))*step(z,2.)*(classicCub ? 0. : 1.));
  glass = edge(panes);
  paint = mix(paint,mix(ink,charcoal,edge(screen)),glass);
  glass *= 1.-.6*edge(screen);

  // The registration reads from left to right on both sides.
  vec2 text = classicCub ? vec2((u-1500.)*-sign(cubPoint.z)/30.,(v-346.+.115*(u-1500.))/30.)
    : vec2((u-1390.)*-sign(cubPoint.z),v-333.+.048*(u-1390.))/${f(LETTER)};
  text += vec2(${f(label.width/2)},.5);
  vec4 letters = decal(vec2(${f(label.x)},${f(label.y)})+text*${f(label.scale)});
  float lettered = letters.a*edge(flank)*between(text.x,-.28,${f(label.width+.2)})*between(text.y,-.12,1.12);
  paint = classicCub ? mix(paint,ink,lettered*(1.-smoothstep(.02,.8,letters.r))) : mix(paint,letters.rgb,lettered);

  // The nose ring's seam, the edge of the cowl, and the dark well behind the spinner.
  paint *= 1.-.45*stroke(u-205.-.09*(v-267.),.7);
  float well = .0256-length(vec2(z,y));
  paint = mix(paint,ink,edge(well)*edge(230.-u));
`;

const wing = /* glsl */ `
  // Black leading-edge tape, 36 mm wide, square to the edge round the tips.
  float radius = .1115;
  vec2 tip = vec2(x-(.0825-radius),max(0.,z-(.85-radius)));
  float fore = tip.y > 0. ? radius-length(tip) : .0825-x;
  float turn = tip.x > 0. ? tip.y/length(tip) : 1.;
  float band = .036*(1.-.97*turn*turn*turn);
  float rib = abs(fract((z-.0585)/.0682+.5)-.5)*.0682;
  float ribbed = between(z,.064,.765)*between(x,-.115,.041);
  paint *= 1. - ribbed*(.05*stroke(rib,.0006)+.03*stroke(rib,.0022));
  if (!classicCub) {
    float middle = .0995+.036*z;
    float ahead = tip.y > 0. ? edge(tip.x-1.6*abs(y-middle)) : 1.;
    paint = mix(paint,charcoal,edge(band-fore)*ahead);
    paint = mix(paint,vec3(.19,.205,.225),stroke(fore-band-.0062,.0013*(1.-.6*turn))*ahead*step(middle,y));
    // Moulded chevrons on the tape, and the white joint beside the windscreen.
    float notch = abs(fract((z-.07)/.0224)-.5)*.0224;
    paint += vec3(.018)*stroke(fore-.024-.55*notch,.0009)*between(notch,.0018,.0085)*between(z,.075,.735)*step(middle,y);
    paint = mix(paint,foam,stroke(z-.0585,.0022)*edge(.05-fore));
  }
  float gap = stroke(x+.118,.0007)*between(z,.0585,.74);
  float parts = max(stroke(z-.323,.0006),stroke(z-.74,.0006))*edge(-.118-x);
  paint = mix(paint,ink,.62*clamp(gap+parts+.7*stroke(z-.0582,.0005),0.,1.));
  // The servos' covers.
  float plate = min(.017-abs(x+.026),.012-min(abs(z-.462),abs(z-.178)));
  paint *= 1.-.35*stroke(plate,.0005)*edge(.094+.036*z-y);
`;

const finPaint = /* glsl */ `
  if (!classicCub) {
    vec2 print = vec2(.4411*u-.1493*v-760.88,.0181*u+.5355*v-36.37);
    vec4 art = decal(vec2(${f(fin.x)},${f(fin.y)})+clamp(print,vec2(-5.,-3.),vec2(178.,102.))*${f(fin.scale)});
    paint = mix(paint,art.rgb,art.a);
  }
  paint *= 1.-.5*max(stroke(u-${f(KIT.post)},1.1)*edge(v-8.),stroke(v-8.,1.)*edge(${f(KIT.post)}-u));
`;
const stabiliser = /* glsl */ `
  paint *= 1.-.42*stroke(x+.6725,.0007);
`;
const regions = { body, wing, fin: finPaint, stabiliser };

export function paintCubV2(classic: { value: boolean }, region: keyof typeof regions, ...meshes: Mesh[]): void {
  const finish = new MeshStandardMaterial({ roughness: .67 });
  finish.name = 'Super Cub V2 · ' + region;
  finish.customProgramCacheKey = () => 'cub-v2-finish-' + region;
  finish.onBeforeCompile = (shader) => {
    shader.uniforms.classicCub = classic;
    if (region === 'body' || region === 'fin') shader.uniforms.markings = { value: cubMarkings() };
    shader.vertexShader = 'attribute vec3 cubRest; varying vec3 cubPoint;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n cubPoint = cubRest;');
    shader.fragmentShader = COMMON + shader.fragmentShader
      .replace('#include <color_fragment>', `
        float x = cubPoint.x, y = cubPoint.y, z = abs(cubPoint.z);
        vec2 p = vec2(${f(KIT.leading+.0825*KIT.scale)}-x*${f(KIT.scale)},${f(KIT.thrust)}-y*${f(KIT.scale)});
        float u = p.x, v = p.y, glass = 0.;
        vec3 paint = classicCub ? yellow : foam;
        ${regions[region]}
        vec3 cell = fract(floor(1220.*cubPoint)*vec3(.1031,.1030,.0973));
        cell += dot(cell,cell.yxz+33.33);
        float noise = (fract((cell.x+cell.y)*cell.z)-.5) * (1.-glass)
          * (1.-smoothstep(.0005,.0017,length(fwidth(cubPoint))));
        diffuseColor.rgb = paint * (1.+.07*noise);
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.68+.16*noise,.24,glass);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = .12*glass;');
  };
  // Moving parts carry where they lie at rest, so the drawing stays put across a hinge.
  const point = new Vector3();
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true,false);
    const spots = mesh.geometry.getAttribute('position'), rest = new BufferAttribute(new Float32Array(spots.count*3),3);
    for (let i = 0; i < spots.count; i++) {
      point.fromBufferAttribute(spots,i).applyMatrix4(mesh.matrixWorld);
      rest.setXYZ(i,point.x,point.y,point.z);
    }
    mesh.geometry.setAttribute('cubRest',rest);
    mesh.material = finish;
  }
}
