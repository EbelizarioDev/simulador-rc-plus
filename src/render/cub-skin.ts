import { BufferAttribute, MeshStandardMaterial, Vector3, type Mesh } from 'three';

// All distances in metres. Moving surfaces carry the position of the neutral
// skin. The decoration stays registered when a hinge or the entire aircraft moves.
const common = /* glsl */ `
  varying vec3 cubPoint;
  uniform bool classicCub;
  const vec3 foam = vec3(.87,.894,.903);
  const vec3 yellow = vec3(.99,.551,.011);
  const vec3 blue = vec3(.013,.076,.305);
  const vec3 aluminium = vec3(.399,.432,.456);
  const vec3 graphite = vec3(.047,.056,.066);
  const vec3 ink = vec3(.005,.007,.011);
  float edge(float d) {
    float w = max(fwidth(d)*.63,.000024);
    return smoothstep(-w,w,d);
  }
  float stroke(float d, float r) { return edge(r - abs(d)); }
  float spanMask(float x, float a, float b) { return edge(x-a)*edge(b-x); }
  float rounded(vec2 p, vec2 size, float corner) {
    vec2 d = abs(p) - size + corner;
    return corner - length(max(d,0.)) - min(max(d.x,d.y),0.);
  }
  float lineDist(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b-a;
    return length(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.));
  }
`;

const artwork = /* glsl */ `
  // Hand-lettered N3817Z. The white keyline holds the figures against the ridges.
  float registration(vec2 p) {
    float cell = floor(p.x / .79);
    vec2 q = vec2(mod(p.x,.79)-.395,p.y);
    float d = 5.;
    vec2 tl = vec2(-.245,.424), tr = vec2(.245,.424);
    if (cell == 0.) {
      d = min(lineDist(vec2(abs(q.x),q.y),tr,-tl),lineDist(q,tl,-tl));
    } else if (cell == 1.) {
      vec2 a = vec2(q.x,abs(q.y));
      d = min(lineDist(a,tl,tr),lineDist(a,tr,vec2(.245,.04)));
      d = min(d,lineDist(a,vec2(.245,.04),vec2(.12,0.)));
      d = min(d,lineDist(a,vec2(.12,0.),vec2(-.14,0.)));
    } else if (cell == 2.) {
      d = abs(rounded(vec2(q.x,abs(q.y)-.212),vec2(.247,.212),.105));
    } else if (cell == 3.) {
      d = min(lineDist(q,vec2(.025,.424),vec2(.025,-.424)),lineDist(q,vec2(-.19,.245),vec2(.025,.424)));
      d = min(d,lineDist(q,-tr,-tl));
    } else if (cell == 4.) {
      d = min(lineDist(q,tl,tr),lineDist(q,tr,vec2(-.135,-.424)));
    } else if (cell == 5.) {
      d = min(lineDist(vec2(q.x,abs(q.y)),tl,tr),lineDist(q,tr,-tr));
    }
    return min(.29,d);
  }

  // Three scales of angular ridges. This is drawn in the shell's coordinates,
  // including the changing depth of the rear fuselage, with no external decal.
  float ridge(float u) { return 1.-2.*abs(fract(u)-.5); }
  float rangeHeight(float u) {
    return .026*ridge(7.3*u) + .015*ridge(15.7*u) + .009*ridge(26.6*u)+.002*ridge(85.4*u);
  }
  vec3 peaks(float x, float y, float z) {
    float stretch = .25 + .75*smoothstep(-.73,-.14,x);
    float u = x + .11*y;
    float v = (y+.07*x+.002)/stretch;
    float crest = rangeHeight(u-.057) + .007;
    float face = v + ridge(76.*u)*.004 - crest;
    float lower = rangeHeight(u+.138) - .027;
    vec3 color = mix(foam,vec3(.56,.60,.63),edge(crest-v));
    color = mix(color,vec3(.295,.328,.354),edge(-.003-face)*edge(.49-fract((u-.057)*7.3)));
    color = mix(color,vec3(.18,.205,.225),edge(lower-v+.012));
    color = mix(color,graphite,edge(rangeHeight(u-.025)-.040-v));
    color = mix(color,ink,edge(rangeHeight(u+.074)-.063-v));
    float area = edge(.196-x)*edge(x+.700)*edge(z-.006);
    return mix(foam,color,area);
  }
`;

const body = /* glsl */ `
  if (classicCub) {
    float zig = smoothstep(-.13,-.06,x) - smoothstep(.072,.133,x);
    float band = y-.006+.052*x+.011*zig;
    float width = .001+.010*smoothstep(-.75,-.12,x);
    paint = mix(yellow,blue,stroke(band,width)*spanMask(x,-.71,.237)*edge(z-.009));
    paint = mix(paint,ink,.85*stroke(band+width+.003,.001)*spanMask(x,-.675,.15)*edge(z-.015));
  } else {
    paint = peaks(x,y,z);
  }
  float frontPanel = rounded(vec2(x-.009,y-.037),vec2(.058,.081),.006);
  float metalEdge = stroke(frontPanel,.0007)*edge(z-.05);
  paint = mix(paint,ink,.76*metalEdge);
  float belt = .035+.009*x;
  float front = min(min(x-.064-.067*(y-.085),.151-x),min(y-.068,.124-y));
  float side = rounded(vec2(x+.053,y-.081-.011*x),vec2(.112,.041),.007);
  float rear = min(min(-.173-x,x+.300+.64*(y-.08)),min(y-.046+.05*(x+.17),.115-y));
  side = min(side,min(abs(x+.046)-.004,y-belt));
  // Cabin posts, rubber channel and reflected sky on the printed black glazing.
  float panes = max(front,max(side,rear));
  glass = edge(panes);
  vec3 pane = mix(vec3(.004,.007,.011),vec3(.024,.045,.064),smoothstep(.043,.126,y));
  pane += vec3(.012,.018,.022)*stroke(x+.54*y+.066,.014);
  pane *= 1.-.48*stroke(panes-.0027,.001);
  paint = mix(paint,aluminium,edge(panes+.0028));
  paint = mix(paint,ink,edge(panes+.0021));
  paint = mix(paint,pane,glass);

  // Read left to right on both sides. The baseline follows the longeron.
  vec2 label = vec2((x+.427)*sign(cubPoint.z),y-.026+.070*(x+.427));
  float letters = registration(classicCub ? vec2(2.37+label.x/.022,(label.y+.021)/.022)
    : vec2(2.37+label.x/.045,label.y/.045));
  float coverage = edge(z-.014)*(1.-smoothstep(.11,.8,length(fwidth(label))/.045));
  if (!classicCub) paint = mix(paint,foam,coverage*edge(.117-letters));
  paint = mix(paint,ink,coverage*edge(.076-letters));

  float cowl = x-.188+.04*y;
  float chin = edge(-y-.050)*edge(cowl-.004);
  if (!classicCub) paint = mix(paint,graphite,chin);
  paint = mix(paint,ink,stroke(cowl,.00096) + stroke(x-.258,.00062)*.46);
  float lip = rounded(vec2(z-.040,y+.008),vec2(.015,.014),.0065);
  paint = mix(paint,graphite,edge(lip+.0015)*edge(x-.278));
  paint = mix(paint,ink,edge(lip)*edge(x-.277));
  float vent = rounded(vec2(x-.227,y+.034),vec2(.020,.009),.005);
  paint = mix(paint,ink,edge(vent)*edge(z-.029));
  paint = mix(paint,aluminium,.55*edge(vent)*edge(z-.029)*stroke(fract((x+.32*y)*163.)-.5,.104));
  // Upper hatch and cooling slots.
  float hatch = rounded(vec2(x-.077,z),vec2(.090,.046),.01);
  paint = mix(paint,graphite,stroke(hatch,.00071)*edge(y-.108));
  float latch = rounded(vec2(x-.213,z-.019),vec2(.008,.004),.003);
  paint = mix(paint,ink,edge(latch)*edge(y-.025));
  float doorPin = rounded(vec2(x-.061,abs(y+.001)-.025),vec2(.002,.006),.001);
  paint = mix(paint,aluminium,edge(doorPin)*edge(z-.05));
  float stud = length(vec2(x-.196,abs(y+.008)-.024));
  paint = mix(paint,graphite,edge(.002-stud)*edge(z-.043));
`;

const wing = /* glsl */ `
  // Black leading-edge tape follows the curved tips instead of falling off the end.
  float radius = .109;
  float tip = max(0.,z-.741);
  float leading = .0825 - radius + sqrt(max(0.,radius*radius - tip*tip));
  float fore = leading-x;
  float rib = abs(fract((z-.01)/.058)-.5)*.058;
  float ribbed = spanMask(z,.069,.765)*spanMask(x,-.163,.041);
  paint *= .99+.01*cos(108.33*(z-.039));
  paint *= 1. - ribbed * (.099*stroke(rib,.00072)+.043*stroke(rib,.0023));
  if (classicCub) paint = mix(paint,blue,stroke(z-.703-.065*x,.0024));
  else {
    paint = mix(paint,ink,edge(.018-fore));
    paint = mix(paint,graphite,stroke(fore-.021,.00088));
  }
  float hinge = z < .51 ? -.09456 : -.09956;
  float gap = stroke(x-hinge,.0008)*spanMask(z,.067,.741);
  float panel = stroke(z-.51,.00058)*edge(-.094-x) + stroke(z-.741,.00056)*edge(-.1-x);
  paint = mix(paint,ink,.74*clamp(gap+panel+stroke(z-.067,.00069),0.,1.));
  float fitting = min(abs(z-.334),abs(z-.601));
  float plate = rounded(vec2(x+.014,fitting),vec2(.033,.018),.003);
  float underside = edge(.1345-y);
  paint = mix(paint,vec3(.62,.635,.645),edge(plate)*underside);
  paint = mix(paint,graphite,stroke(plate,.00057)*underside);
  float fastener = length(vec2(abs(x+.014)-.026,fitting-.012));
  paint = mix(paint,ink,edge(.0017-fastener)*underside);
  vec2 fuel = vec2(x+.025,z-.17);
  float inspection = rounded(fuel,vec2(.056,.059),.009);
  paint *= 1.-.22*stroke(inspection,.00055);
  paint = mix(paint,aluminium,edge(.008-length(fuel))*edge(y-.135));
  paint = mix(paint,graphite,stroke(length(fuel)-.007,.0008)*edge(y-.135));
  paint = mix(paint,graphite,stroke(z-.012,.00058)*.52);
`;

const tail = /* glsl */ `
  if (y>.064) {
    // Original angular raven in profile, split across the fin and moving rudder.
    vec2 q = vec2(x+.700,y-.158)/.067;
    float crown = .57-length((q-vec2(-.19,.097))*vec2(.96,1.13));
    float neck = min(min(.35-q.y,.47+q.y+.34*q.x),min(q.x+.8,-q.x+.5*q.y+.09));
    float tuft = min(.50+.56*q.x-q.y,min(.17+q.y-.18*q.x,-q.x-.34));
    float beak = min(.49-.34*q.x-q.y,min(q.y-.108+.13*q.x,.873-q.x-.84*q.y));
    float hook = min(min(q.x-.51+.35*q.y,.875-q.x-.84*q.y),min(q.y-.68*q.x+.677,q.y+.132));
    float bird = max(max(crown,max(neck,tuft)),max(min(q.x-.059,beak),min(hook,.164-q.y)));
    paint = classicCub ? mix(paint,blue,edge(-x-.767+.54*(y-.08))) : mix(paint,ink,edge(bird));
    float eye = .07-length(q-vec2(.153,.255));
    float cut = lineDist(q,vec2(-.417,.108),vec2(.216,.315));
    float feather = min(lineDist(q,vec2(-.798,-.383),vec2(-.273,-.024)),
                        lineDist(q,vec2(-.722,-.571),vec2(-.23,-.154)));
    if (!classicCub) {
      paint = mix(paint,foam,edge(max(eye,max(.03-cut,.035-feather))));
      paint = mix(paint,ink,edge(.032-length(q-vec2(.188,.266))));
    }
    paint = mix(paint,graphite,.65*stroke(x+.683+.137*(y-.081),.00069));
    paint *= 1.-.062*stroke(fract((y-.087)*40.)-.5,.034);
  } else {
    paint *= 1. - .58*stroke(x+.6916,.00083);
    paint *= 1. - .085*stroke(sin(z*77.),.095);
    float tip = max(0.,z-.107)/.122;
    float tape = -.587-x-.070*(1.-sqrt(max(0.,1.-tip*tip)));
    if (!classicCub) paint = mix(paint,ink,edge(.009-tape));
  }
`;

const regions = { body, wing, tail };

export function paintCub(classic: { value: boolean }, region: keyof typeof regions, ...meshes: Mesh[]): void {
  const finish = new MeshStandardMaterial({ roughness: .67 });
  finish.name = 'Super Cub · ' + region;
  finish.customProgramCacheKey = () => 'cub-finish-' + region;
  finish.onBeforeCompile = shader => {
    shader.uniforms.classicCub = classic;
    shader.vertexShader = 'attribute vec3 cubRest; varying vec3 cubPoint;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n cubPoint = cubRest;');
    shader.fragmentShader = common + (region === 'body' ? artwork : '') + shader.fragmentShader
      .replace('#include <color_fragment>', `
        float x = cubPoint.x, y = cubPoint.y, z = abs(cubPoint.z);
        float glass = .0;
        vec3 paint = classicCub ? yellow : foam;
        ${regions[region]}
        vec3 cell = fract(floor(1220.*cubPoint)*vec3(.1031,.1030,.0973));
        cell += dot(cell,cell.yxz+33.33);
        float noise = (fract((cell.x+cell.y)*cell.z)-.5) * (1.-glass)
          * (1.-smoothstep(.0005,.0017,length(fwidth(cubPoint))));
        diffuseColor.rgb = paint * (1.+.086*noise);
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.68+.16*noise,.185,glass);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = .18*glass;');
  };
  const point = new Vector3();
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const p = mesh.geometry.getAttribute('position');
    const neutral = new BufferAttribute(new Float32Array(p.count * 3), 3);
    for (let i = 0; i < p.count; i++) {
      point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
      neutral.setXYZ(i, point.x, point.y, point.z);
    }
    mesh.geometry.setAttribute('cubRest', neutral);
    mesh.material = finish;
  }
}
