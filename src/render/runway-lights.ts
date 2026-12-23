import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4, ShaderMaterial, Vector4, type Scene,
} from 'three';
import type { Field } from './fields';

/** Where a row of lights runs: from the first to the last north, on both sides of the strip. */
interface Row { readonly first: number; readonly last: number; readonly step: number; readonly side: number; readonly height: number }
/**
 * Both airfields have markers along the strip already, so theirs are these. The school's are set in the turf
 * beside the line the aircraft takes off on, inside the goals and away from the places the pilots start from.
 */
export const EDGE_ROWS: Readonly<Record<Field, Row>> = {
  club: { first: -30, last: 150, step: 20, side: 6.88, height: .53 },
  mesa: { first: -30, last: 150, step: 15, side: 6.84, height: .46 },
  guamuchil: { first: -18, last: 54, step: 12, side: 7, height: .05 },
};
const MOST = 26;
/** Half the side of the pool on the ground and of the lamp's halo, metres. */
const POOL = 1.7, HALO = .26;
/** Warm white along the edges and amber at both ends, as Mesa Colorada's are painted. */
const EDGE = new Color(1, .86, .6), END = new Color(1, .36, .12);

/** Two squares for each light: one lies on the ground, the other faces the eye. */
function squares(): BufferGeometry {
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]] as const;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([0, 1].flatMap(() => corners.flatMap(([x, z]) => [x, 0, z])), 3));
  geometry.setAttribute('lamp', new Float32BufferAttribute([0, 1].flatMap((lamp) => corners.map(() => lamp)), 1));
  return geometry;
}

/**
 * The lights that outline the strip at night: a pool painted on the ground under each, and its lamp. No real
 * light, and one draw for all of them. At night the fields stop drawing their painted shadows, which makes room for it.
 */
export class RunwayLights {
  private readonly mesh: InstancedMesh<BufferGeometry, ShaderMaterial>;

  constructor(scene: Scene) {
    const material = new ShaderMaterial({
      uniforms: { view: { value: new Vector4() }, height: { value: 0 } },
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
      vertexShader: `
        attribute float lamp;
        uniform vec4 view;
        uniform float height;
        varying vec3 at, tint;
        void main() {
          at = vec3(position.xz, lamp);
          tint = instanceColor;
          vec4 centre = modelViewMatrix * instanceMatrix * vec4(0., lamp * height, 0., 1.);
          if (lamp < .5) gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position * ${POOL}, 1.);
          else {
            // In front of the marker that carries it, and never under a few pixels.
            centre.xyz *= max(.5, 1. - .2 / length(centre.xyz));
            gl_Position = projectionMatrix * centre;
            float least = 2.6 * gl_Position.w / 720.;
            gl_Position.xy += position.xz * max(vec2(${HALO}) * vec2(projectionMatrix[0][0], projectionMatrix[1][1]), least * vec2(view.w / view.z, 1.) * 2.);
          }
        }`,
      fragmentShader: `
        varying vec3 at, tint;
        void main() {
          float r = length(at.xy), rim = clamp(1. - r, 0., 1.);
          if (r > 1.) discard;
          gl_FragColor = vec4(at.z < .5 ? tint * (.2 * rim * rim + .34 * exp(-r * r * 22.))
            : tint * rim * rim + vec3(.9) * exp(-r * r * 30.), 1.);
        }`,
    });
    this.mesh = new InstancedMesh(squares(), material, MOST);
    this.mesh.name = 'runwayLights';
    this.mesh.frustumCulled = false;
    for (let i = 0; i < MOST; i++) this.mesh.setColorAt(i, EDGE);
    this.mesh.onBeforeRender = (renderer) => {
      renderer.getCurrentViewport(material.uniforms.view!.value as Vector4);
      material.uniformsNeedUpdate = true;
    };
    scene.add(this.mesh);
    this.show('club', false);
  }

  show(field: Field, on: boolean): void {
    const { mesh } = this, { first, last, step, side, height } = EDGE_ROWS[field];
    const matrix = new Matrix4();
    let n = 0;
    for (let x = first; x <= last; x += step) for (const z of [-side, side]) {
      mesh.setMatrixAt(n, matrix.makeTranslation(x, 0, z));
      mesh.setColorAt(n++, x === first || x === last ? END : EDGE);
    }
    mesh.visible = on;
    mesh.count = n;
    mesh.material.uniforms.height!.value = height;
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  }
}
