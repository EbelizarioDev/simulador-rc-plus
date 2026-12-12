import {
  Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, ShaderMaterial, Vector3, type Texture, type WebGLRenderer,
} from 'three';
import { restingPitchRad } from '../core/ground';
import type { Aircraft } from '../core/aircraft';
import type { AirframeModel } from './airframe';

export type Viewpoint = 'three' | 'side' | 'front' | 'top' | 'nose' | 'gear' | 'rear';
const views: Record<Viewpoint, readonly [number, number, number]> = {
  three: [140, 18, 1.09], side: [180, 0, 1.32], front: [90, 0, 1],
  top: [-90, 89.99, 1], nose: [145, 8, 2.55], gear: [163, 1, 3], rear: [-42, 19, 1],
};

/** One inspection stage. The same aircraft is moved here while the simulation is paused. */
export class Studio {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(29, 1, 0.004, 100);
  private readonly target = new Vector3();
  private readonly floor: Mesh;
  private yaw = 0;
  private pitch = 0;
  private zoom = 1;
  private span = 1;
  private preset: Viewpoint = 'three';

  constructor(environment: Texture) {
    this.scene.environment = environment;
    this.scene.background = new Color(0x243445);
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
    this.floor = new Mesh(new PlaneGeometry(50,50), new MeshStandardMaterial({
      color: 0x506071, roughness: 0.85, metalness: 0.07,
    }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    const key = new DirectionalLight(0xfff5de, 2.15);
    key.position.set(2, 4, 2);
    key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -1.25, right: 1.25, top: 1.25, bottom: -1.25, near: 0.1, far: 10 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = 0.001;
    key.shadow.bias = -0.00015;
    const rim = new DirectionalLight(0xb3eaff, 2.2);
    rim.position.set(-1, 2, -3);
    this.scene.add(back, this.floor, key, rim, new HemisphereLight(0xf4faff, 0x91acc8, 0.95));
  }

  mount(model: AirframeModel, aircraft: Aircraft): void {
    this.span = model.dimensions.wing.span;
    this.scene.add(model.group);
    model.group.position.set(0, 0, 0);
    model.group.rotation.set(0, 0, restingPitchRad(aircraft));
    this.floor.position.y = -model.dimensions.restHeight - 0.0001;
    this.choose('three', model);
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
    const distance = this.span * Math.max(top ? 2.42 : 1.72, 2.42 / aspect) / this.zoom;
    const eye = this.camera.position;
    eye.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(distance).add(this.target);
    this.floor.visible = this.pitch > 3 && eye.y > this.floor.position.y;
    this.camera.lookAt(this.target);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const exposure = renderer.toneMappingExposure;
    renderer.toneMappingExposure = 1.02;
    try {
      renderer.render(this.scene, this.camera);
    } finally {
      renderer.toneMappingExposure = exposure;
    }
  }
}
