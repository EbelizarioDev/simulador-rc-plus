import {
  Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera,
  type OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector3, type Texture, type WebGLRenderer,
} from 'three';
import { restingPitchRad } from '../core/ground';
import type { Aircraft } from '../core/aircraft';
import { initialState } from '../core/simulation';
import { NEUTRAL_CONTROLS, type ControlInputs } from '../core/forces';
import { ContactShade } from './contact-shade';
import type { AirframeModel } from './airframe';

export type Viewpoint = 'three' | 'side' | 'front' | 'top' | 'nose' | 'gear' | 'rear' | 'below';
type Axis = Exclude<keyof ControlInputs, 'flap' | 'gearUp'>;
type Area = { left: number; top: number; width: number; height: number };
// View angles and projected envelope in spans. Viewed from behind, positive
// right stick movement and the starboard wing are on the right of the screen.
const teachingViews: Record<Axis | 'ready', readonly [number,number,number,number]> = {
  throttle: [134, 12, 1.02, .52], elevator: [-7, 6, .85, .59],
  aileron: [-90, 9, 1.14, .69], rudder: [-90, 56, 1.14, .83],
  ready: [141, 16, 1.08, .56],
};
const views: Record<Viewpoint, readonly [number, number, number]> = {
  three: [140, 18, 1.09], side: [180, 0, 1.32], front: [90, 0, 1],
  top: [-90, 89.99, 1], nose: [145, 8, 2.55], gear: [163, 1, 3], rear: [-42, 19, 1],
  below: [25, -32, 1.06],
};

/** The dark sweep behind whatever is on a stage. */
export function backdrop(): Mesh {
  const back = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthWrite: false, depthTest: false,
    vertexShader: 'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 st;
      void main(){
        float t = smoothstep(.0,.88,length((st-vec2(.54,.47))*vec2(.9,1.3)));
        gl_FragColor = vec4(mix(vec3(.135,.205,.27),vec3(.008,.016,.026),t),1.);
        #include <colorspace_fragment>
      }`,
  }));
  back.frustumCulled = false;
  back.renderOrder = -10;
  return back;
}

/** One inspection stage. The same aircraft is moved here while the simulation is paused. */
export class Studio {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(29, 1, 0.004, 100);
  projection: OrthographicCamera | undefined;
  private readonly target = new Vector3();
  private readonly floor: Mesh;
  private readonly shade = new ContactShade();
  private readonly neutral = initialState();
  private restingPitch = 0;
  private yaw = 0;
  private pitch = 0;
  private zoom = 1;
  private span = 1;
  private preset: Viewpoint = 'three';
  private teaching: { axis: Axis | 'ready'; area: Area } | undefined;

  constructor(environment: Texture) {
    this.scene.environment = environment;
    this.scene.background = new Color(0x243445);
    const back = backdrop();
    const floor = new MeshStandardMaterial({ color: 0x405266, roughness: .82, metalness: .05 });
    floor.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 station;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n station = position.xy;',
      );
      shader.fragmentShader = 'varying vec2 station;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>', `
          #include <map_fragment>
          float r = length(station);
          vec2 grid = abs(fract(station * 4. + .5) - .5) / max(fwidth(station * 4.), vec2(.0001));
          float ink = 1. - smoothstep(.0, .88, min(grid.x,grid.y));
          float sweep = (1. - smoothstep(.68, 2.25, r)) * .35 + exp(-r*r*.81);
          float d = abs(r - 1.);
          float rim = 1. - smoothstep(.0008,.0015+fwidth(r),d);
          diffuseColor.rgb *= (.105 + .68 * sweep);
          diffuseColor.rgb += (ink * .015 * sweep + rim * .05) * vec3(.56,.87,1.);
        `);
    };
    this.floor = new Mesh(new PlaneGeometry(50,50), floor);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    const key = new DirectionalLight(0xfff5de, 2.15);
    key.position.set(2, 4, 2);
    key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -1.25, right: 1.25, top: 1.25, bottom: -1.25, near: 0.1, far: 10 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 3;
    key.shadow.normalBias = 0.001;
    key.shadow.bias = -0.00015;
    const rim = new DirectionalLight(0xb3eaff, 2.2);
    rim.position.set(-1, 2, -3);
    this.scene.add(back, this.floor, this.shade.mesh, key, rim, new HemisphereLight(0xf4faff, 0x91acc8, 0.95));
  }

  mount(model: AirframeModel, aircraft: Aircraft): void {
    this.teaching = undefined;
    this.camera.clearViewOffset();
    this.span = model.dimensions.wing.span;
    this.projection = undefined;
    this.scene.add(model.group);
    this.restingPitch = restingPitchRad(aircraft);
    model.group.visible = true;
    model.setDamage(undefined);
    this.floor.position.y = -model.dimensions.restHeight - 0.0001;
    this.controls(model, NEUTRAL_CONTROLS);
    this.choose('three', model);
  }

  /** Exercise the actual hinges and steering linkage with the motor off. */
  controls(model: AirframeModel, channels: ControlInputs): void {
    model.update(this.neutral, 0, { ...channels, throttle: 0 });
    model.group.rotation.set(0, 0, this.restingPitch);
    this.shade.place(model, this.floor.position.y);
  }

  /** The surfaces and propeller use their normal travel. The exaggerated
   * attitude illustrates the effect of one channel, independently of physics. */
  demonstrate(model: AirframeModel, axis: Axis | undefined, controls: ControlInputs,
    pose: number, seconds: number, area: Area): void {
    this.teaching = { axis: axis ?? 'ready', area };
    [this.yaw, this.pitch] = teachingViews[this.teaching.axis];
    model.update(this.neutral, seconds, controls);
    model.group.position.set(0,0,0);
    model.group.rotation.set(
      axis === 'aileron' ? pose*.49 : 0,
      axis === 'rudder' ? -pose*.5 : 0,
      axis === 'elevator' ? pose*.35 : 0,
    );
    const d = model.dimensions;
    this.target.set((d.noseX+d.tailX)*.5, .012, 0);
  }

  choose(name: Viewpoint, model: AirframeModel): void {
    this.preset = name;
    const [yaw, pitch, zoom] = views[name];
    this.yaw = yaw;
    this.pitch = pitch;
    this.zoom = zoom;
    const d = model.dimensions;
    const centre = (d.noseX + d.tailX) * 0.5;
    this.target.set(centre, 0.03, 0);
    if (name === 'nose') this.target.set(d.noseX * 0.62, 0, 0);
    if (name === 'gear') this.target.set(d.gear.mainStationX, d.gear.axleY * 0.65, 0);
    if (name === 'front') this.target.x = 0;
    if (name === 'top') this.target.y = 0;
    this.target.applyQuaternion(model.group.quaternion);
  }

  orbit(dx: number, dy: number): void {
    this.yaw += dx * 0.38;
    this.pitch = Math.max(-85, Math.min(89.99, this.pitch + dy * 0.35));
  }

  magnify(ratio: number): void {
    this.zoom = Math.max(0.6, Math.min(6, this.zoom * ratio));
  }

  draw(renderer: WebGLRenderer): void {
    const { clientWidth, clientHeight } = renderer.domElement;
    const aspect = clientWidth / Math.max(1, clientHeight);
    const pitch = this.pitch * Math.PI / 180;
    const yaw = this.yaw * Math.PI / 180;
    const top = this.preset === 'top';
    let distance = this.span * Math.max(top ? 2.42 : 1.72, 2.42 / aspect) / this.zoom;
    if (this.teaching) {
      const { axis, area } = this.teaching;
      const [,,width,height] = teachingViews[axis];
      const w = Math.max(1,clientWidth), h = Math.max(1,clientHeight);
      const box = area.width && area.height ? area : { left:0, top:0, width:w, height:h };
      distance = this.span * 2.18 * Math.max(width*h/box.width, height*h/box.height);
      this.camera.setViewOffset(w,h,(w-box.width)/2-box.left,(h-box.height)/2-box.top,w,h);
    }
    const eye = this.camera.position;
    eye.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(distance).add(this.target);
    this.floor.visible = !this.teaching && !this.projection && this.pitch > 3 && eye.y > this.floor.position.y;
    this.shade.mesh.visible = this.floor.visible;
    this.camera.lookAt(this.target);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const exposure = renderer.toneMappingExposure;
    renderer.toneMappingExposure = 1.02;
    try {
      renderer.render(this.scene, this.projection ?? this.camera);
    } finally {
      renderer.toneMappingExposure = exposure;
    }
  }
}
