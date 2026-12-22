import { BufferAttribute, MeshStandardMaterial, Vector3, type Mesh } from 'three';

import type { AirframeDimensions } from './geometry';

// Metres in the airframe's body axes (x forward, y up, z right), painted in the neutral pose.
// The white/red/blue sunburst is an original scheme; the registration lives in the generated atlas.
const COMMON = /* glsl */ `
varying vec3 vPaint;
uniform float wingY;
uniform float wingLE;
uniform float wingChord;
uniform float propX;
uniform float tailHalf;
const vec3 white = vec3(.948,.953,.958);
const vec3 red = vec3(.78,.05,.06);
const vec3 blue = vec3(.03,.10,.40);
const vec3 ink = vec3(.012,.015,.021);
float edge(float d) {
  float w = max(fwidth(d)*.6,.000018);
  return smoothstep(-w,w,d);
}
float band(float d,float r) { return edge(r-abs(d)); }
float rangeMask(float v,float a,float b) { return edge(v-a)*edge(b-v); }
`;

const BODY = /* glsl */ `
// The bubble canopy: an elliptical greenhouse over the cockpit, framed in dark trim.
float pane = min(1. - length(vec2((x + .105)/.195, (y - .072)/.082)), y - .064);
glass = edge(pane);
float frame = glass * (1. - edge(pane - .006));
paint = white;
// Blue belly under a red cheat line, swept slightly with the fuselage.
float belt = -.008 + .016*x;
paint = mix(paint, blue, edge(belt - y - .007));
paint = mix(paint, red, band(y - belt, .0045));
// A dark anti-glare panel on top of the nose ahead of the windshield.
float glare = rangeMask(x, wingLE - .02, propX - .11) * edge(y - .045) * edge(z - .032);
paint = mix(paint, ink, .82*glare);
// Cowl seam and a thin panel joint behind the cockpit.
paint *= 1. - .3*band(x - (propX - .135), .0007);
paint *= 1. - .22*band(x - (wingLE - wingChord), .0006)*edge(y - .04);
// Glazing and its frame.
paint = mix(paint, ink, frame);
paint = mix(paint, vec3(.012,.018,.028) + vec3(.012,.020,.030)*smoothstep(.06,.15,y), glass);
`;

const WING = /* glsl */ `
paint = white;
// Sunburst rays fanning from the root trailing edge, alternating red and blue with white gaps.
float pivotX = wingLE - wingChord;
vec2 ray = vec2(x - pivotX, abs(z));
float angle = atan(ray.y, ray.x);
float wedge = angle * 4.2 / 1.5708;
float cell = floor(wedge);
float f = fract(wedge);
float gap = band(f, .055) + band(f - 1., .055);
float spanMask = rangeMask(abs(z), .035, .64);
float rays = (1. - gap) * spanMask * edge(y - wingY);
vec3 rayColour = mod(cell, 2.) < .5 ? red : blue;
paint = mix(paint, rayColour, rays);
// The underside stays white with a blue outer band, so the two faces read differently.
paint = mix(paint, blue, edge(wingY - y) * edge(abs(z) - .52));
// A thin ink line at the hinge and the tip edge.
paint *= 1. - .45*band(abs(z) - .5975, .0009);
paint *= 1. - .32*band(x - (wingLE - wingChord*.7), .0006);
`;

const TAILPLANE = /* glsl */ `
paint = white;
float reach = abs(z);
paint = mix(paint, red, band(reach - (tailHalf - .035), .010));
paint = mix(paint, blue, band(reach - (tailHalf - .016), .006));
paint *= 1. - .35*band(reach - (tailHalf - .05), .0007);
`;

const FIN_BODY = /* glsl */ `
paint = white;
float sweep = (x - wingLE)*6.5 + y*4.2;
float cell = floor(sweep);
float f = fract(sweep);
float gap = band(f, .09) + band(f - 1., .09);
paint = mix(paint, mod(cell, 2.) < .5 ? red : blue, (1. - gap) * edge(y - .015));
`;

const DYES = { body: BODY, wing: WING, tailplane: TAILPLANE, fin: FIN_BODY } as const;

export type ExtraPaintFamily = keyof typeof DYES;

/** The aerobatic monoplane's continuous paint: white with red/blue sunburst and trim. */
export function paintExtra(
  dimensions: AirframeDimensions,
  family: ExtraPaintFamily,
  ...meshes: Mesh[]
): void {
  const material = new MeshStandardMaterial({ roughness: 0.58 });
  material.name = 'Acrobático · ' + family;
  material.customProgramCacheKey = () => 'extra-skin-' + family;
  const uniforms = {
    wingY: { value: dimensions.wing.midPlaneY },
    wingLE: { value: dimensions.wing.leadingEdgeX },
    wingChord: { value: dimensions.wing.rootChord },
    propX: { value: dimensions.propeller.stationX },
    tailHalf: { value: dimensions.tailplane.span / 2 },
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wingY = uniforms.wingY;
    shader.uniforms.wingLE = uniforms.wingLE;
    shader.uniforms.wingChord = uniforms.wingChord;
    shader.uniforms.propX = uniforms.propX;
    shader.uniforms.tailHalf = uniforms.tailHalf;
    shader.vertexShader =
      'attribute vec3 paintPoint; varying vec3 vPaint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vPaint = paintPoint;',
      );
    shader.fragmentShader =
      COMMON +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        float x = vPaint.x, y = vPaint.y, z = abs(vPaint.z);
        vec3 paint = white;
        float glass = 0.;
        ${DYES[family]}
        float footprint = length(fwidth(vPaint));
        float detail = 1. - smoothstep(.0004,.0017,footprint);
        vec3 cell = fract(floor(vPaint*1300.)*vec3(.1031,.1030,.0973));
        cell += dot(cell,cell.yxz+33.33);
        float grain = (fract((cell.x+cell.y)*cell.z)-.5)*detail*(1.-glass);
        diffuseColor.rgb = paint*(1.+.05*grain);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           roughnessFactor = mix(.58+.2*grain,.12,glass);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
           metalnessFactor = .18*glass;`,
        );
  };
  const point = new Vector3();
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const position = mesh.geometry.getAttribute('position');
    const paint = new BufferAttribute(new Float32Array(position.count * 3), 3);
    for (let index = 0; index < position.count; index += 1) {
      point.fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld);
      paint.setXYZ(index, point.x, point.y, point.z);
    }
    mesh.geometry.setAttribute('paintPoint', paint);
    mesh.material = material;
  }
}
