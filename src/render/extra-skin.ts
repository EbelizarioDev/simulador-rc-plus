import { BufferAttribute, MeshStandardMaterial, Vector3, type Mesh } from 'three';

import type { AirframeDimensions } from './geometry';

// Metres in the airframe's body axes (x forward, y up, z right), painted in the neutral pose.
// The white/red/blue sunburst is an original scheme; the registration lives in the generated atlas.
const COMMON = /* glsl */ `
varying vec3 vPaint;
uniform float wingY;
uniform float propX;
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
paint = white;
float belt = .015 - .024*x - .039*sin(4.*x + .3);
paint = mix(paint, blue, edge(belt - y - .023));
paint = mix(paint, red, band(y - belt, .014));
paint = mix(paint, blue, band(y - belt - .023, .003));
paint = mix(paint, red, edge(x - propX + .12));
paint *= 1. - .42*band(x - propX + .155, .001);
paint = mix(paint, ink, edge(y - .093)*rangeMask(x, .06, .409));
`;

const WING = /* glsl */ `
float r = abs(z);
float ray = (x + .29) / (.08 + r);
float top = edge(y - wingY);
paint = mix(white, blue, edge(.074-ray));
paint = mix(paint, red, band(ray - .153,.046));
paint = mix(paint, blue, band(ray - .283,.046));
paint = mix(paint, red, band(ray - .445,.065));
paint = mix(paint, blue, band(ray - .683,.094));
paint = mix(paint, red, edge(ray - .91));
paint = mix(mix(white,blue,edge(r-.69)),paint,top);
paint = mix(paint, white, edge(r-.91));
paint = mix(paint, red, edge(r-.933));
paint = mix(paint, blue, edge(r-.98));
`;

const TAILPLANE = /* glsl */ `
float ray = (x + 1.17)/(.055 + abs(z));
paint = mix(white,blue,band(ray-.19,.10));
paint = mix(paint,red,band(ray-.54,.15));
paint = mix(paint,blue,edge(abs(z)-.34));
`;

const FIN_BODY = /* glsl */ `
float ray = (x + 1.17)/(.07 + y);
paint = mix(white,blue,band(ray-.095,.06));
paint = mix(paint,red,band(ray-.30,.09));
paint = mix(paint,blue,band(ray-.65,.12));
paint = mix(paint,red,edge(y-.39));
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
    propX: { value: dimensions.propeller.stationX },
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.wingY = uniforms.wingY;
    shader.uniforms.propX = uniforms.propX;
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
