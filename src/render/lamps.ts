import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Mesh, MeshStandardMaterial, Points, ShaderMaterial, SpotLight, Vector3, Vector4,
  type Material, type Scene, type WebGLRenderer,
} from 'three';
import { TIP_BREAK_FRACTION, type LostPart } from '../core/damage';
import type { AirframeModel } from './airframe';
import { isOff } from './detach';

/** As the model was painted, switched off, or switched on. By day an aircraft stays as it was painted. */
export type LampState = 'drawn' | 'dark' | 'lit';

/** The most lamps that light the scene at once. */
const POOL = 2;
/** How far a beam reaches, metres. */
const REACH = 110;
/** How far below the nose a beam points: the approach looks down, and the run on the ground needs its near edge. */
const DIP = .16;
const HALF_ANGLE = .5;
/** The whole aircraft's lamps, however many share it. */
const POWER = 140;
/** How fast a beam fades with distance. A real one's square would burn out the grass before the wheels and not reach the strip from the approach. */
const FADE = .75;

/** A double flash every 1.2 s, read from the flight's own clock. */
function strobeFlash(time: number): boolean {
  const phase = time % 1.2;
  return phase < .05 || (phase > .15 && phase < .2);
}
/** The brightness of a strobe's lens as the model is drawn by day. */
export const strobeLens = (time: number): number => strobeFlash(time) ? 5 : .15;

type Kind = 'nav' | 'landing' | 'strobe';
/** Lens brightness, glow size in metres, and the smallest it is drawn, in pixels. */
const LIT = {
  nav: { lens: 5, size: .17, least: 5 }, landing: { lens: 9, size: .34, least: 7 }, strobe: { lens: 9, size: .22, least: 9 },
} as const satisfies Record<Kind, unknown>;

interface Lamp {
  readonly kind: Kind;
  readonly lens: MeshStandardMaterial;
  /** The lens as the model painted it. */
  readonly drawn: number;
  /** Its centre, in the airframe's axes. */
  readonly at: Vector3;
  /** The piece that takes it away. */
  readonly part: LostPart | undefined;
  on: boolean;
}

/** Points of light that keep a few pixels however far they are. A lamp with a direction shows from ahead only. */
function glowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { height: { value: 720 } },
    transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    vertexShader: `
      attribute vec3 color, facing;
      attribute float level, size, least;
      uniform float height;
      varying vec3 tint;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.);
        float away = length(view.xyz);
        // Clear of the lens or the marker it sits in.
        view.xyz *= max(.5, 1. - .03 / away);
        gl_Position = projectionMatrix * view;
        float ahead = length(facing) < .5 ? 1.
          : smoothstep(.0, .75, dot(normalize(mat3(modelViewMatrix) * facing), -view.xyz / away));
        tint = color * level * ahead;
        gl_PointSize = level * ahead > 0. ? max(least * height / 720., size * height * projectionMatrix[1][1] * .5 / -view.z) : 0.;
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        if (r > 1.) discard;
        float halo = (1. - r) * (1. - r);
        gl_FragColor = vec4(tint * halo + mix(tint, vec3(1.) * step(.001, length(tint)), .3) * exp(-r * r * 30.), 1.);
      }`,
  });
}

const viewport = new Vector4();
/** The points measure themselves against whichever view is drawing them. */
function sizeGlow(points: Points<BufferGeometry, ShaderMaterial>): void {
  points.onBeforeRender = (renderer: WebGLRenderer) => {
    points.material.uniforms.height!.value = renderer.getCurrentViewport(viewport).w;
    points.material.uniformsNeedUpdate = true;
  };
}

const lampAt = new Vector3();

/** The lights one model carries. They follow its group, so they are the aircraft's in any view and the peers' too. */
export class AircraftLights {
  private readonly lamps: Lamp[] = [];
  private readonly glow: Points<BufferGeometry, ShaderMaterial> | undefined;
  private state: LampState = 'drawn';

  constructor(private readonly model: AirframeModel) {
    const { parts, group, dimensions: { wing } } = model;
    const add = (kind: Kind, mesh: Mesh, at: Vector3) => {
      const lens = mesh.material as MeshStandardMaterial;
      const out = Math.abs(at.z), side = at.z < 0 ? 'left' : 'right';
      const part = out < .05 ? undefined : out > TIP_BREAK_FRACTION * wing.span / 2 ? `${side}Tip` as const : `${side}Wing` as const;
      this.lamps.push({ kind, lens, drawn: lens.emissiveIntensity, at, part, on: false });
    };
    for (const lens of [parts.navLightLeft, parts.navLightRight, parts.navLightTail]) if (lens.visible) add('nav', lens, lens.position.clone());
    for (const child of group.children) {
      if (!(child instanceof Mesh) || (child.name !== 'landing-light' && child.name !== 'strobes')) continue;
      child.geometry.computeBoundingBox();
      const { min, max } = child.geometry.boundingBox!, centre = min.clone().add(max).multiplyScalar(.5).add(child.position);
      if (child.name === 'landing-light') add('landing', child, centre);
      // One mesh draws both, a lens at each end.
      else for (const z of [min.z, max.z]) add('strobe', child, new Vector3(centre.x, centre.y, z + child.position.z));
    }
    if (!this.any) return;
    const geometry = new BufferGeometry(), count = this.lamps.length;
    const fill = (name: string, width: number, of: (lamp: Lamp) => readonly number[]) =>
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(this.lamps.flatMap(of)), width));
    fill('position', 3, ({ at }) => at.toArray());
    fill('color', 3, ({ kind, lens }) => kind === 'nav' ? lens.emissive.toArray() : kind === 'strobe' ? [1, 1, 1] : [1, .9, .68]);
    fill('facing', 3, ({ kind }) => kind === 'landing' ? [1, 0, 0] : [0, 0, 0]);
    fill('size', 1, ({ kind }) => [LIT[kind].size]);
    fill('least', 1, ({ kind }) => [LIT[kind].least]);
    geometry.setAttribute('level', new BufferAttribute(new Float32Array(count), 1));
    const glow = this.glow = new Points(geometry, glowMaterial());
    glow.name = 'aircraftGlow';
    glow.frustumCulled = false;
    glow.visible = false;
    sizeGlow(glow);
    group.add(glow);
  }

  /** Whether the model has any light to switch. */
  get any(): boolean { return this.lamps.length > 0; }

  /** Follow one frame, once the model has its pose: `time` is the flight's clock, or the recording's. */
  show(state: LampState, time: number, lost: readonly LostPart[] = []): void {
    const back = state === 'drawn' && this.state !== 'drawn';
    this.state = state;
    if (this.glow) this.glow.visible = state === 'lit';
    if (state === 'drawn') {
      for (const lamp of this.lamps) {
        lamp.on = false;
        if (back) lamp.lens.emissiveIntensity = lamp.kind === 'strobe' ? strobeLens(time) : lamp.drawn;
      }
      return;
    }
    const flash = strobeFlash(time), level = this.glow?.geometry.getAttribute('level');
    this.lamps.forEach((lamp, i) => {
      const { kind, lens, part } = lamp;
      lamp.on = state === 'lit' && (kind !== 'strobe' || flash) && !(part && isOff(lost, part));
      // Both strobes share a lens, which goes out only with the switch or the flash.
      lens.emissiveIntensity = lamp.on || (kind === 'strobe' && state === 'lit' && flash) ? LIT[kind].lens : 0;
      const now = lamp.on ? 1 : 0;
      if (level && level.getX(i) !== now) { level.setX(i, now); level.needsUpdate = true; }
    });
  }

  /** Where the lamps that light the ground are, in the airframe's axes. */
  get beams(): readonly Vector3[] {
    return this.lamps.flatMap(({ kind, on, at }) => kind === 'landing' && on ? [at] : []);
  }

  /** The power of each: a lamp left alone by a lost wing keeps its own. */
  get power(): number { return POWER / Math.max(1, this.lamps.filter(({ kind }) => kind === 'landing').length); }

  get group() { return this.model.group; }
  /** Ahead of everything the aircraft has in front of a lamp in its cowl. */
  get nose(): number { return this.model.dimensions.noseX; }

  dispose(): void {
    this.glow?.removeFromParent();
    this.glow?.geometry.dispose();
    this.glow?.material.dispose();
  }
}

/** What the scenery drawn without lights needs to know of the beams. One pool, one set. */
const beamUniforms = {
  beamAt: { value: Array.from({ length: POOL }, () => new Vector3()) },
  beamWay: { value: Array.from({ length: POOL }, () => new Vector3(1, 0, 0)) },
  beamPower: { value: new Array<number>(POOL).fill(0) },
};
const COLOUR = 0xffe9c4;

/** Let the beams reach a material that has its light painted in: the leaves and the nets. Without a beam it is unchanged. */
export function catchBeams(material: Material, share: number): void {
  const before = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey() + '-beams' + share;
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, beamUniforms);
    shader.vertexShader = 'varying vec3 beamPoint;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      vec4 beamWorld = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        beamWorld = instanceMatrix * beamWorld;
      #endif
      beamPoint = (modelMatrix * beamWorld).xyz;
      #include <project_vertex>`);
    shader.fragmentShader = `varying vec3 beamPoint;
      uniform vec3 beamAt[${POOL}], beamWay[${POOL}];
      uniform float beamPower[${POOL}];\n` + shader.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
      vec3 beam = vec3(0.);
      for (int i = 0; i < ${POOL}; i++) {
        vec3 way = beamPoint - beamAt[i];
        float away = max(.01, length(way));
        float edge = clamp(1. - pow(away / ${REACH.toFixed(1)}, 4.), 0., 1.);
        beam += vec3(1., .81, .55) * beamPower[i] * ${share.toFixed(4)} * edge * edge / pow(max(1., away), ${FADE})
          * smoothstep(${Math.cos(HALF_ANGLE).toFixed(5)}, 1., dot(way / away, beamWay[i]));
      }
      vec4 diffuseColor = vec4( diffuse + min(beam, vec3(1.1)), opacity );`);
  };
}

/**
 * The lamps that light the field: a fixed few, in the scene and never in the aircraft, which the view from the
 * cabin hides. Unlit is intensity zero, because a light that comes or goes makes every lit material compile again.
 */
export class LampPool {
  readonly lights = Array.from({ length: POOL }, () => {
    const light = new SpotLight(COLOUR, 0, REACH, HALF_ANGLE, 1, FADE);
    light.name = 'aircraftLamp';
    return light;
  });
  private economy = false;

  constructor(scene: Scene) {
    for (const light of this.lights) scene.add(light, light.target);
  }

  /** Light graphics keep one lamp for all of them. A choice in a menu, so it can afford the one compilation. */
  setEconomy(on: boolean): void {
    this.economy = on;
    this.lights.forEach((light, i) => { light.visible = !on || i === 0; });
  }

  /** Put the lamps where the aircraft carries them this frame, or put them out. */
  aim(lights: AircraftLights | undefined): void {
    const beams = lights?.beams ?? [], shared = this.economy && beams.length > 1;
    this.lights.forEach((light, i) => {
      const at = shared && i > 0 ? undefined : beams[i];
      light.intensity = 0;
      if (at && lights) {
        const { position, quaternion } = lights.group;
        lampAt.copy(at);
        if (shared) lampAt.set(0, 0, 0).addScaledVector(beams[0]!, .5).addScaledVector(beams[1]!, .5);
        // A lamp in the cowl, or one that stands for both wings, shines from ahead of the propeller, or it would light its blades and little else.
        if (Math.abs(lampAt.z) < .05) lampAt.x = Math.max(lampAt.x, lights.nose + .12);
        light.position.copy(lampAt).applyQuaternion(quaternion).add(position);
        light.target.position.set(Math.cos(DIP), -Math.sin(DIP), 0).applyQuaternion(quaternion);
        beamUniforms.beamWay.value[i]!.copy(light.target.position);
        beamUniforms.beamAt.value[i]!.copy(light.position);
        light.target.position.add(light.position);
        light.intensity = lights.power * (shared ? beams.length : 1);
      }
      beamUniforms.beamPower.value[i] = light.intensity;
    });
  }
}
