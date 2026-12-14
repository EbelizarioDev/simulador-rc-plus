import { BufferAttribute, MeshStandardMaterial, Vector3, type Mesh } from 'three';

import { cubMarkings } from './cub-markings';
import { cubBays } from './cub-wing';

// All distances in metres. Moving surfaces carry the position of the neutral
// skin. The decoration stays registered when a hinge or the entire aircraft moves.
const common = /* glsl */ `
  varying vec3 cubPoint;
  uniform bool classicCub;
  uniform sampler2D markings;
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

  vec3 emblem (vec2 point) {
    return texture2D(markings,(point+vec2(32.,60.))/vec2(1024.,256.)).rgb;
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
    // The eagle under the cabin is drawn 22 mm lower so its head clears the deeper glazing, as in
    // the photos; behind the cabin the mountains and stripe keep their height beside the registration.
    vec2 sidePrint = vec2(.160-x,.040-.022*smoothstep(-.07,.0,x)-y)*1000.;
    float sideMask = spanMask(x,-.705,.167)*edge(z-.009)
      * smoothstep(.004,.018,z-.018*smoothstep(-.56,-.10,x));
    paint = mix(foam,emblem(sidePrint),sideMask);
    // White cowling with a black sweep and a finer grey trim underneath.
    float sweep = y-.011+.087*(x-.201);
    float dash = spanMask(x-.53*sweep,.192,.267);
    paint = mix(paint,graphite,stroke(sweep+.0005,.0079)*dash*edge(z-.041));
    paint = mix(paint,ink,stroke(sweep,.0066)*dash*edge(z-.038));
  }
  // Side glazing traced from the FMS kit side view (manual p. 3, fig. A) and the
  // pilot's product photos, shifted 29 mm forward so it sits under this wing:
  // sill 14 mm and head 81 mm above the thrust line, a slanted A-pillar, two
  // door posts and a D-shaped rear window ending 130 mm aft of the CG, ahead of
  // the trailing edge. The windscreen runs down to the hood. Above the head the
  // wing saddle stays white.
  float sideX = x - .065*(y-.048);
  float side = min(y-.0145,.0805-y);
  float bow = .130 - x + 2.14*(y-.015);
  float quarter = .033-length(vec2(min(0.,x+.083)*.70,y-.0475));
  float pane = min(min(side,bow),quarter);
  float post = min(abs(sideX-.063),min(abs(sideX+.001),abs(sideX+.064)));
  float aPillar = abs((x-.127)+.79*(y-.015))*.78;
  pane = min(pane,min(post-.0034,aPillar-.0034));
  pane = min(pane,z-.036);
  float fwd = min(min(x-.077,.172-x),min(y-.044,.128-y));
  float windscreen = min(fwd,.058-z-.127*(y-.067));
  float panes = max(pane,windscreen);
  glass = edge(panes);
  vec3 glazing = mix(vec3(.003,.003,.005),vec3(.017,.021,.028),smoothstep(.02,.09,y));
  glazing += vec3(.006,.006,.009)*stroke(x+.54*y+.066,.014);
  glazing *= 1.-.47*stroke(panes-.0027,.001);
  paint = mix(paint,foam,edge(panes+.0033)*spanMask(x,-.24,.2));
  paint = mix(paint,ink,edge(panes+.0008));
  paint = mix(paint,glazing,glass);

  // Read left to right on both sides. The baseline follows the longeron.
  vec2 label = vec2((x+.423)*sign(cubPoint.z),y-.018+.014*(x+.423));
  float letters = registration(classicCub ? vec2(2.37+label.x/.022,(label.y+.021)/.022)
    : vec2(2.37+(label.x-.07*label.y)/.039,label.y/.044));
  float coverage = edge(z-.014)*(1.-smoothstep(.11,.8,length(fwidth(label))/.045));
  if (!classicCub) paint = mix(paint,foam,coverage*edge(.109-letters));
  paint = mix(paint,ink,coverage*edge(.078-letters));

  float cowl = x-.188+.04*y;
  float chin = edge(-y-.050)*edge(cowl-.004);
  if (!classicCub) paint = mix(paint,vec3(.34,.35,.38),chin);
  paint = mix(paint,ink,stroke(cowl,.00096) + stroke(x-.258,.00062)*.46);
  float lip = rounded(vec2(z-.040,y+.008),vec2(.015,.014),.0065);
  paint = mix(paint,graphite,edge(lip+.0015)*edge(x-.278));
  paint = mix(paint,ink,edge(lip)*edge(x-.277));
  float vent = rounded(vec2(x-.226,y+.047),vec2(.022,.006),.003);
  paint = mix(paint,graphite,edge(vent)*edge(z-.016)*edge(.035-z));
  paint = mix(paint,aluminium,.45*edge(vent)*edge(.035-z)*stroke(fract(x*155.)-.5,.12));
  // Upper hatch and cooling slots.
  float hatch = rounded(vec2(x-.077,z),vec2(.090,.046),.01);
  paint = mix(paint,graphite,stroke(hatch,.00071)*edge(y-.108));
  float latch = rounded(vec2(x-.213,z-.019),vec2(.008,.004),.003);
  paint = mix(paint,ink,edge(latch)*edge(y-.025));
  float stud = length(vec2(x-.196,abs(y+.008)-.024));
  paint = mix(paint,graphite,edge(.002-stud)*edge(z-.043));
`;

const wing = /* glsl */ `
  // Black leading-edge tape follows the curved tips instead of falling off the end.
  float radius = .109;
  float tip = max(0.,z-.741);
  float leading = .0825 - radius + sqrt(max(0.,radius*radius - tip*tip));
  float fore = leading-x;
  float rib = abs(fract((z-.034)/.066)-.5)*.066;
  float ribbed = spanMask(z,.069,.765)*spanMask(x,-.163,.041);
  paint *= 1. - ribbed * (.064*stroke(rib,.00072)+.031*stroke(rib,.0023));
  if (classicCub) paint = mix(paint,blue,stroke(z-.703-.065*x,.0024));
  else {
    paint = mix(paint,ink,edge(.024-fore));
    paint = mix(paint,graphite,stroke(fore-.029,.0012));
    float mould = abs(fract((z-.011)/.018)-.5)*.018;
    paint += vec3(.008)*stroke(mould,.00083)*spanMask(fore,.010,.016)*spanMask(z,.062,.74);
  }
  float hinge = z < ${cubBays.split} ? -.09456 : -.09956;
  float gap = stroke(x-hinge,.0008)*spanMask(z,.067,.741);
  float panel = stroke(z-${cubBays.split},.00058)*edge(-.094-x) + stroke(z-.741,.00056)*edge(-.1-x);
  paint = mix(paint,ink,.74*clamp(gap+panel+stroke(z-.067,.00069),0.,1.));
  float fitting = min(abs(z-${cubBays.flapServo}),abs(z-${cubBays.aileronServo}));
  float plate = rounded(vec2(x+.014,fitting),vec2(.033,.018),.003);
  float underside = edge(.1345-y);
  paint = mix(paint,vec3(.62,.635,.645),edge(plate)*underside);
  paint = mix(paint,graphite,stroke(plate,.00057)*underside);
  float fastener = length(vec2(abs(x+.014)-.026,fitting-.012));
  paint = mix(paint,ink,edge(.0017-fastener)*underside);
  float backingPlate = rounded(vec2(x+.053,z-.067),vec2(.024,.018),.002);
  paint *= 1.-.135*edge(backingPlate)*edge(y-.135);
  paint = mix(paint,aluminium,edge(.003-length(vec2(x-.036,z-.063)))*edge(y-.135));
`;

const tail = /* glsl */ `
  if (y>.064) {
    // Independent projection into the atlas. Both halves follow the rudder.
    vec2 decal = vec2(780.,191.) + vec2((-.595-x)*1460.,(.177-y)*802.);
    vec2 cell = (clamp(decal,vec2(775.,187.),vec2(1018.,254.)))/vec2(1024.,256.);
    paint = classicCub ? mix(paint,blue,edge(-x-.767+.54*(y-.08))) : texture2D(markings,cell).rgb;
    paint = mix(paint,graphite,.65*stroke(x+.683+.137*(y-.081),.00069));
    paint *= 1.-.062*stroke(fract((y-.087)*40.)-.5,.034);
  } else {
    paint *= 1. - .58*stroke(x+.6916,.00083);
    paint *= 1. - .085*stroke(sin(z*77.),.095);
  }
`;

const regions = { body, wing, tail };

export function paintCub(classic: { value: boolean }, region: keyof typeof regions, ...meshes: Mesh[]): void {
  const finish = new MeshStandardMaterial({ roughness: .67 });
  finish.name = 'Super Cub · ' + region;
  finish.customProgramCacheKey = () => 'cub-finish-' + region;
  finish.onBeforeCompile = shader => {
    shader.uniforms.classicCub = classic;
    if (region !== 'wing') shader.uniforms.markings = { value: cubMarkings() };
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
