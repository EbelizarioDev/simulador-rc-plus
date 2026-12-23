import {
  CircleGeometry, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Vector3,
  type Texture, type WebGLRenderer,
} from 'three';
import { eyeHeight } from './pilot-position';
import { RcPilot } from './rc-pilot';
import { backdrop } from './studio';

type Area = { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
/** The part of the figure to fill the free area with: its middle and its size, metres. */
const WHOLE = { middle: .93, height: 2.12, width: 1.05 }, CLOSE = { middle: 1.53, height: .72, width: .62 };
const DISTANCE_M = 6;
const FRONT = { north: 0, east: 0 }, AHEAD = new Vector3(0, eyeHeight, 9), SUN = new Vector3(1.6, 4, 2.4);

/** The pilot's figure on a turntable, while its look is being chosen. */
export class PilotStage {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(20, 1, .5, 40);
  private readonly pilot = new RcPilot();
  private turn = .45;
  close = false;
  /** The free part of the page; all of it without one. */
  area: Area | undefined;

  constructor(environment: Texture) {
    const floor = new Mesh(new CircleGeometry(.72, 64).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: 0x2c4356, roughness: .8 }));
    floor.receiveShadow = true;
    const sun = new DirectionalLight(0xfff5de, 3.6);
    sun.position.copy(SUN);
    sun.target.position.set(0, .9, 0);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: .1, far: 10 });
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = .006;
    const rim = new DirectionalLight(0xb3eaff, 1.6);
    rim.position.set(-2, 2.4, -3);
    this.scene.environment = environment;
    this.scene.add(backdrop(), floor, sun, sun.target, rim, new HemisphereLight(0xf4faff, 0x91acc8, 1.7), this.pilot.group);
  }

  wear(look: number): void { this.pilot.wear(look); }

  /** Turn the figure, radians. */
  rotate(by: number): void { this.turn += by; }

  draw(renderer: WebGLRenderer): void {
    const { clientWidth, clientHeight } = renderer.domElement;
    const width = Math.max(1, clientWidth), height = Math.max(1, clientHeight);
    const { left, top, ...box } = this.area?.width && this.area.height ? this.area : { left: 0, top: 0, width, height };
    const view = this.close ? CLOSE : WHOLE;
    this.pilot.pose(FRONT, AHEAD, SUN, undefined, true);
    this.pilot.group.rotation.y = this.turn;
    const { camera } = this;
    camera.position.set(0, view.middle + .55, DISTANCE_M);
    camera.lookAt(0, view.middle, 0);
    // The frame of the camera, as large as makes the view fill the area, and moved to its middle.
    const metre = Math.min(box.width / view.width, box.height / view.height);
    const tall = 2 * Math.tan(camera.fov * Math.PI / 360) * Math.hypot(DISTANCE_M, .55) * metre, wide = tall * width / height;
    camera.aspect = width / height;
    camera.setViewOffset(wide, tall, wide / 2 - left - box.width / 2, tall / 2 - top - box.height / 2, width, height);
    renderer.render(this.scene, camera);
  }
}
