import { Color, BufferAttribute, MeshStandardMaterial, Vector3, type Mesh } from 'three';

// The paint is projected in the neutral pose, in the units its livery is declared in. It stays
// attached to the hinged skin through its full travel, and the foam's grain follows the mesh. Smooth
// the edges at the actual pixel footprint.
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

const FOAM = 'varying vec3 vFoam;\n';

export interface Skin {
  readonly name: string;
  /** Names the compiled shader, so meshes with the same paint share it. */
  readonly program: string;
  /** The one colour the picker changes. */
  readonly accent: Color;
  /** Declarations before the shader's main, after the common ones. */
  readonly declare: string;
  /** Sets `paint` and `glass` from `x`, `y`, `z` and `vPaint`. */
  readonly dye: string;
}

/** Standard Three lighting and shadows, with local paint masks instead of projecting one
 * generic texture over the entire aircraft. No external assets or canvas required. */
export function dress(skin: Skin, project: (point: Vector3) => void, meshes: readonly Mesh[]): void {
  const material = new MeshStandardMaterial({ roughness: .62 });
  material.name = skin.name;
  material.customProgramCacheKey = () => skin.program;
  const color = skin.accent.clone();
  material.userData.rangerPaint = color;
  material.onBeforeCompile = shader => {
    shader.uniforms.rangerPaint = { value: color };
    shader.vertexShader = 'attribute vec3 paintPoint; varying vec3 vPaint;\n' + FOAM + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vPaint = paintPoint;\n vFoam = position;');
    shader.fragmentShader = COMMON + FOAM + skin.declare + shader.fragmentShader
      .replace('#include <color_fragment>', `
        float x=vPaint.x, y=vPaint.y, z=abs(vPaint.z);
        vec3 paint=ivory;
        float glass=0.;
        ${skin.dye}
        // Stable, sub-millimetre variation. Fade it out as soon as it is unresolved.
        float footprint=length(fwidth(vFoam));
        float detail=1.-smoothstep(.0004,.0017,footprint);
        vec3 cell=fract(floor(vFoam*1300.)*vec3(.1031,.1030,.0973));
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
      project(point);
      paint.setXYZ(i,point.x,point.y,point.z);
    }
    mesh.geometry.setAttribute('paintPoint',paint);
    mesh.material = material;
  }
}
