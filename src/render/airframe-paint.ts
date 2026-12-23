import { BufferAttribute, MeshStandardMaterial, Vector3, type Mesh } from 'three';

import type { AirframeDimensions } from './geometry';

// Metres in the airframe's body axes (x forward, y up, z right), painted in the neutral pose.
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

export function paintPanels(
  dimensions: AirframeDimensions,
  family: string,
  dye: string,
  ...meshes: Mesh[]
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 0.58 });
  material.name = dimensions.profile.label + ' · ' + family;
  material.customProgramCacheKey = () => dimensions.profile.textureStem + '-skin-' + family;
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
        ${dye}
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
  return material;
}
