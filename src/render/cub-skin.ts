import { BufferAttribute, MeshStandardMaterial, Vector3, type Mesh } from 'three';

import { cubMarkings, cubSheet } from './cub-markings';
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
  const vec3 trim = vec3(.19,.205,.225);
  const vec3 cowlGrey = vec3(.255,.285,.325);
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
`;

const glsl = (n: number) => n.toFixed(4);
const { side, fin, label } = cubSheet;
// Letter height of the registration, in metres.
const LETTER = .0395;

const artwork = /* glsl */ `
  // The sheet is addressed in its own units; every drawing carries its own coverage.
  vec4 decal(vec2 p) {
    return texture2D(markings,p/vec2(${glsl(cubSheet.width)},${glsl(cubSheet.height)}));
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
    // Matt grey cowl. It covers the top of the hood back to the windscreen; on the sides the
    // white rises in one arc from the chin, round the tip of the dart and up to the hood corner.
    float crown = .0345+.0175*pow(clamp((.285-x)/.111,0.,1.),.85);
    vec2 arc = vec2(x-.166,max(0.,y-crown+.057))/vec2(.066,.0515);
    float grey = min(length(arc)-1.,1.)*.055;
    grey = min(max(grey,min(0.,y+.02)*.10+x-.232),x-.150);
    paint = mix(paint,cowlGrey,edge(grey));
    float dart = min(.0078-abs(y-.0035),min(.72*(.2350-x-.9*(y-.0005)),x-.170+.45*(y-.0035)));
    dart = min(dart,.72*(.2350-x+1.1*(y-.0005)));
    paint = mix(paint,foam,edge(dart+.0013)*edge(z-.036));
    paint = mix(paint,ink,edge(dart)*edge(z-.036));
    // Raven, mountains and stripe, cut along the lower corner of the fuselage.
    float corner = .45*clamp(.0075+.0885*(x+.72),.0095,.066);
    vec4 art = decal(vec2(${glsl(side.x)},${glsl(side.y)})+vec2(.160-x,.040-y)*${glsl(1000*side.scale)});
    paint = mix(paint,art.rgb,art.a*edge(z-corner)*spanMask(x,-.70,.182));
  }
  // The windscreen is everything ahead of a slanted pillar and above the hood, up to the
  // wing. Behind the same pillar, three door panes and a D-shaped rear window that ends
  // 130 mm aft of the CG. The sill is 14 mm above the thrust line (kit side view, manual
  // p. 3, fig. A), and the posts lean aft as in the product photos.
  float pillar = .835*(x-.130+.66*(y-.0145));
  float hood = .754*(y-.0145-.872*(x-.131));
  // Over the panes the roof stays black too, so the glass runs unbroken into the wing.
  float windscreen = max(min(pillar-.0034,hood),min(y-.1125,x-.030));
  float postX = x + .14*(y-.0145);
  float post = min(abs(postX-.062),min(abs(postX+.002),abs(postX+.066)));
  vec2 rear = vec2(min(0.,x+.068)/.062,y-.030);
  rear.y /= rear.y > 0. ? .0845 : .0215;
  float pane = min(min(y-.0145,.1085-y),min(-pillar-.0034,(1.-length(rear))*.055));
  pane = min(min(pane,post-.0024),z-.036);
  float panes = max(pane,windscreen);
  glass = edge(panes);
  vec3 glazing = mix(vec3(.003,.003,.005),vec3(.013,.015,.019),smoothstep(.02,.09,y));
  // White surround, including the line where the hood meets the windscreen.
  paint = mix(paint,foam,edge(panes+.0030)*spanMask(x,-.24,.2));
  paint = mix(paint,glazing,glass);

  // Read left to right on both sides. The baseline follows the rear stripe.
  vec2 text = vec2((x+.337)*sign(cubPoint.z),-.0085-.0283*(x+.337)-y)/${glsl(LETTER)};
  if (classicCub) text = vec2((x+.388)*sign(cubPoint.z),-.0035-.014*(x+.388)-y)/.022;
  text += vec2(${glsl(label.width/2)},.5);
  vec4 letters = decal(vec2(${glsl(label.x)},${glsl(label.y)})+text*${glsl(label.scale)});
  float lettered = letters.a*edge(z-.007)*spanMask(text.x,-.28,${glsl(label.width+.2)})*spanMask(text.y,-.12,1.12);
  if (classicCub) paint = mix(paint,ink,lettered*(1.-smoothstep(.02,.8,letters.r)));
  else paint = mix(paint,letters.rgb,lettered);

  // Smooth cowl: only the nose-piece seam, and two dark oval intakes beside the spinner.
  paint *= 1.-.38*stroke(x-.258+.05*y,.0004);
  if (classicCub) paint = mix(paint,ink,.8*stroke(x-.188+.04*y,.0007));
  vec2 mouth = vec2(z-.0392,y+.004)/vec2(.0145,.0132);
  float intake = (1.-pow(pow(abs(mouth.x),2.6)+pow(abs(mouth.y),2.6),1./2.6))*.0125;
  float front = edge(x-.2655);
  paint *= 1.-.30*edge(intake+.0011)*front;
  // The far wall catches a little light, so the opening reads as a hole and not as paint.
  vec3 hole = mix(vec3(.004,.0045,.005),vec3(.045,.05,.056),
    smoothstep(.25,1.,mouth.x)*smoothstep(.6,-.6,mouth.y));
  paint = mix(paint,hole,edge(intake)*front);
  paint = mix(paint,ink,edge(.0252-length(vec2(z,y)))*edge(x-.279));
`;

const wing = /* glsl */ `
  // Black leading-edge tape, 36 mm wide. Round the tips the distance is taken square to
  // the edge and the tape narrows to a point before the tip turns aft.
  float radius = .109;
  vec2 tip = vec2(x-(.0825-radius),max(0.,z-.741));
  float fore = tip.y > 0. ? radius-length(tip) : .0825-x;
  float turn = tip.x > 0. ? tip.y/length(tip) : 1.;
  float band = .036*(1.-.97*turn*turn*turn);
  float rib = abs(fract((z-.034)/.066)-.5)*.066;
  float ribbed = spanMask(z,.069,.765)*spanMask(x,-.163,.041);
  paint *= 1. - ribbed * (.064*stroke(rib,.00072)+.031*stroke(rib,.0023));
  if (classicCub) paint = mix(paint,blue,stroke(z-.703-.065*x,.0024));
  else {
    // Cut to a point, so it doesn't end in a square block on the tip's edge.
    float ahead = tip.y > 0. ? edge(tip.x-2.6*abs(y-.1285)) : 1.;
    paint = mix(paint,ink,edge(band-fore)*ahead);
    paint = mix(paint,trim,stroke(fore-band-.0062,.0014*(1.-.6*turn))*ahead);
    // The white joint where each panel meets the windscreen and the centre section.
    paint = mix(paint,foam,stroke(z-.0685,.0021)*edge(.047-fore));
    float mould = abs(fract((z-.011)/.018)-.5)*.018;
    paint += vec3(.008)*stroke(mould,.00083)*spanMask(fore,.018,.024)*spanMask(z,.072,.74);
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
`;

const tail = /* glsl */ `
  if (y>.064) {
    // Its own drawing on the sheet, across the hinge. Both halves follow the rudder.
    vec2 print = vec2(-.613-x,.183-y)*${glsl(1000*fin.scale)};
    vec4 art = decal(vec2(${glsl(fin.x)},${glsl(fin.y)})+clamp(print,vec2(-5.,-3.),vec2(178.,102.)));
    paint = classicCub ? mix(paint,blue,edge(-x-.767+.54*(y-.08))) : mix(paint,art.rgb,art.a);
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
    shader.fragmentShader = common + (region !== 'wing' ? artwork : '') + shader.fragmentShader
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
