/**
 * The viewer: one WebGL renderer, one scene, one airframe, one camera rig.
 *
 * This is the only file in `src/render/` that needs a browser. Everything it
 * draws comes from the modules beside it — the world from `world.ts`, the model
 * from `airframe.ts`, the viewpoint from `cameras.ts` — so the parts that can be
 * measured are measurable in Node and only the plumbing lives here.
 *
 * The sun and its shadow box travel with the aircraft: the direction never
 * changes (it is still one directional light), but the shadow map stays sharp
 * wherever the model is over the field, which is what makes the shadow usable as a
 * height cue on a flare anywhere along a 180 m strip.
 *
 * **The light is a gradient and the picture has a curve.** The scene's environment is
 * a sky/ground gradient generated in code and baked by `PMREMGenerator` — there is no
 * HDRI and no fetched image, which is the airfield's own rule — and its mean radiance
 * is published as an ambient light beside it, so the software instrument in `tools/fit`
 * can shade an airframe with the same fill without a GPU. The renderer then writes the
 * frame through ACES filmic tone mapping at a declared exposure into sRGB, and both
 * numbers live in `world.ts` so the browser and the instrument cannot drift apart.
 *
 * The wind sock is the field's own instrument, so it is told the air the model is
 * flying in — `windAt(simulated time)`, the same wind the core integrates — and not
 * a number the renderer invents. It is refreshed twice a second rather than every
 * frame: a sock is a visual average, and the per-frame path then allocates nothing.
 */

import {
  ACESFilmicToneMapping,
  DefaultLoadingManager,
  PCFShadowMap,
  PMREMGenerator,
  SRGBColorSpace,
  WebGLRenderer,
  type DirectionalLight,
  type PerspectiveCamera,
  type Scene,
  type Texture,
} from 'three';

import { STILL_AIR, constantWind, type Atmosphere } from '../core/atmosphere';
import { exhaustDensity, propellerLever } from '../app/engine-status';
import { readingsFrom } from '../app/readings';
import { Cockpit } from './cockpit';
import { ContactShade } from './contact-shade';
import type { Aircraft } from '../core/aircraft';
import { hasCriticalDamage, hasLostPropeller, type DamageState } from '../core/damage';
import { NEUTRAL_CONTROLS, type ControlInputs } from '../core/forces';
import { magnitude, sub, type Vec3 } from '../core/frames';
import type { FlightState } from '../core/simulation';
import { buildFlightModel } from './ranger';
import { disposeAirframe, type AirframeModel } from './airframe';
import { Studio } from './studio';
import { Sky, type Daylight } from './sky';
import { AircraftLights, LampPool, type LampState } from './lamps';
import { FieldSurface } from './surface';
import { Fields } from './fields';
import { RcPilot } from './rc-pilot';
import { Crew } from './crew';
import { PilotStage } from './pilot-stage';
import type { Spot } from './pilot-position';
import { frameObserver } from './observer-framing';
export { observerZoom } from './observer-framing';
import { Breakup, Debris } from './breakup';
import { Smoke } from './exhaust';
import { nedToThree } from './frame';
import { CameraRig, type CameraMode } from './cameras';
import {
  TONE_MAPPING_EXPOSURE,
  applyEnvironment,
  buildWorld,
  type WindSock,
} from './world';

/** How often the wind sock is told the wind, in simulated seconds. */
const WIND_SOCK_PERIOD_SECONDS = 0.5;

/** The air a viewer flies in when nobody has handed it one: still air, always. */
const STILL_AIR_AT_ALL_TIMES = (): Atmosphere => STILL_AIR;

/** A free rectangle of the page, in CSS pixels. */
export interface FreeArea {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** What a three-quarter view of any of the aircraft takes up, in wingspans. */
const SUBJECT_WIDTH = 1.12;
const SUBJECT_HEIGHT = 0.6;

/** `PerspectiveCamera.setViewOffset` arguments. */
type ViewOffset = readonly [fullWidth: number, fullHeight: number, x: number, y: number, width: number, height: number];

/**
 * The view offset that puts the subject of a `spans`-tall frame in the middle of a free
 * area, as large as fits. The camera itself does not move, so an orbit stays steady.
 */
export function fitArea(width: number, height: number, spans: number, area: FreeArea): ViewOffset {
  const pixelsPerSpan = Math.min(area.width / SUBJECT_WIDTH, area.height / SUBJECT_HEIGHT);
  const fullHeight = pixelsPerSpan * spans;
  const fullWidth = fullHeight * width / height;
  return [fullWidth, fullHeight, fullWidth / 2 - area.left - area.width / 2,
    fullHeight / 2 - area.top - area.height / 2, width, height];
}

/**
 * The part of a `spans`-tall frame a photograph of the given proportions keeps: the whole
 * aircraft, against the right edge of a wide tile so its caption has room.
 */
export function photoFrame(width: number, height: number, spans: number, ratio: number): ViewOffset {
  const pixelsPerSpan = height / spans;
  const cutSpans = Math.max(SUBJECT_WIDTH, SUBJECT_HEIGHT * ratio);
  const cutWidth = pixelsPerSpan * cutSpans;
  const side = 1 - SUBJECT_WIDTH / cutSpans / 2;
  return [width, height, width / 2 - side * cutWidth, height / 2 - cutWidth / ratio / 2, cutWidth, cutWidth / ratio];
}

/** Height of the studio camera's frame, in wingspans, as `Studio.draw` places it. */
function studioSpans(aspect: number): number {
  return 2 * Math.tan(29 * Math.PI / 360) * Math.max(1.72, 2.42 / aspect) / 1.09;
}

/** The whole view, ready to be called once per animation frame. */
export class Viewer {
  preview = false;
  /** Where the start board leaves room for the live aircraft; the classic framing without it. */
  previewArea: FreeArea | undefined;
  private classicCub = false;
  private loadedTextures = 0;

  get classicPaint(): boolean { return this.classicCub; }

  /** Grows each time a batch of textures arrives, so a picture taken before it can be redone. */
  get texturesReady(): number { return this.loadedTextures; }

  setSecondPaint(enabled: boolean): void {
    this.classicCub = enabled;
    this.airframe.setClassicPaint?.(enabled);
  }
  autoFrame = false;
  keepGround = false;
  readonly pilot = new RcPilot();
  /** The other pilots of the room, at their stations. */
  readonly crew: Crew;
  private stage: PilotStage | undefined;
  /** The stage of the pilot's own figure while its editor is open. */
  portrait: PilotStage | undefined;

  /** Put a figure of its own on a stage; the field comes back with `closePortrait`. */
  openPortrait(look: number): PilotStage {
    this.portrait = this.stage ??= new PilotStage(this.environment);
    this.portrait.wear(look);
    return this.portrait;
  }

  closePortrait(): void {
    this.portrait = undefined;
  }

  studio?: Studio;
  inspecting = false;

  inspect(aircraft: Aircraft): Studio {
    const studio = this.studio ??= new Studio(this.environment);
    this.lights.show('drawn', 0);
    studio.mount(this.airframe, aircraft);
    this.inspecting = true;
    this.chaseState = undefined;
    return studio;
  }

  leaveStudio(): void {
    this.inspecting = false;
    this.scene.add(this.airframe.group);
  }

  /** Keep the studio's aircraft inside a free area of the page, or give it the whole frame. */
  frameStudio(area?: FreeArea): void {
    const camera = this.studio?.camera;
    if (!camera) return;
    const { clientWidth, clientHeight } = this.renderer.domElement;
    if (area && area.width > 0 && area.height > 0) {
      camera.setViewOffset(...fitArea(clientWidth, clientHeight, studioSpans(clientWidth / clientHeight), area));
    } else if (camera.view?.enabled) camera.clearViewOffset();
  }

  /**
   * Photograph the current airframe on the studio stage into a small 2D canvas. The page's
   * own canvas holds the photograph until the next `render`, which the caller owes it.
   */
  photograph(target: HTMLCanvasElement, aircraft: Aircraft): void {
    const paper = target.getContext('2d');
    if (!paper) return;
    const canvas = this.renderer.domElement;
    const { clientWidth, clientHeight } = canvas;
    const studio = this.studio ??= new Studio(this.environment);
    this.lights.show('drawn', 0);
    studio.mount(this.airframe, aircraft);
    // The cut fills the whole buffer; copying it to the tile's shape undoes the stretch.
    studio.camera.setViewOffset(...photoFrame(clientWidth, clientHeight,
      studioSpans(clientWidth / clientHeight), target.width / target.height));
    studio.draw(this.renderer);
    paper.drawImage(canvas, 0, 0, target.width, target.height);
    this.scene.add(this.airframe.group);
    this.chaseState = undefined;
  }

  private chaseState: FlightState | undefined;
  readonly renderer: WebGLRenderer;

  readonly scene: Scene;
  private wreck: Breakup | undefined;
  private wreckState: FlightState | undefined;
  private readonly debris: Debris;
  private debrisField: string | undefined;
  get falling(): boolean { return (this.wreck?.moving ?? false) || this.debris.moving; }

  /** The camera rig over the model on the screen; rebuilt with it by `setAircraft`. */
  cameras: CameraRig;

  /** The model on the screen. Replaced, and the old one disposed, by `setAircraft`. */
  airframe: AirframeModel;

  /** The baked environment map the scene's materials sample, kept so it can be disposed. */
  readonly environment: Texture;

  private readonly sun: DirectionalLight;
  private readonly sky: Sky;
  readonly fields: Fields;
  private readonly cockpit = new Cockpit();
  private readonly shade = new ContactShade();
  /** The nitro's trail. It follows simulated time, so a pause holds it, and clears itself when the flight jumps. */
  readonly smoke: Smoke;
  private aircraft: Aircraft;
  private lights: AircraftLights;
  private readonly lamps: LampPool;
  /** The pilot's switch. Off by day leaves the lenses as the model was painted. */
  lightsOn = false;
  readonly surface: FieldSurface;

  private readonly windSock: WindSock;

  /**
   * The air the model is flying in, so the sock can show it.
   *
   * A provider and not a value: the browser switches the wind on and off while it
   * flies (`G`), and a sock built with the air it happened to start in would lie the
   * moment that key is pressed. It defaults to still air, which is the honest
   * reading when nobody has handed the viewer an atmosphere; the browser hands it
   * `() => flight.atmosphere` from `src/app/main.ts`, pinned by
   * `tests/render/world.test.ts` › "the browser hands the viewer the live air".
   */
  private readonly air: () => Atmosphere;

  /** Simulated seconds since the sock was last told the wind. */
  private windElapsed = WIND_SOCK_PERIOD_SECONDS;

  /**
   * The stick the model draws with, allocated once.
   *
   * `render` accepts either the whole stick the core was handed — which is what
   * `src/app/main.ts` passes now, so the ailerons, the elevator, the rudder and the
   * nose wheel follow the pilot in the browser — or a bare throttle, for a caller
   * that has nothing but a lever. A bare throttle is written into this object, so
   * the fallback costs no allocation on the per-frame path either, and
   * `tests/render/airframe.test.ts` pins that `main.ts` keeps passing the whole
   * stick (`odd/tasks/airframe-fidelity.md`, L4).
   */
  private readonly stick: {
    aileron: number;
    elevator: number;
    rudder: number;
    throttle: number;
    flap: number;
  } = {
    aileron: NEUTRAL_CONTROLS.aileron,
    elevator: NEUTRAL_CONTROLS.elevator,
    rudder: NEUTRAL_CONTROLS.rudder,
    throttle: NEUTRAL_CONTROLS.throttle,
    // A caller with only a throttle has no flap lever, and a closed lever is a clean wing.
    flap: 0,
  };

  constructor(
    canvas: HTMLCanvasElement,
    aircraft: Aircraft,
    air: () => Atmosphere = STILL_AIR_AT_ALL_TIMES,
  ) {
    DefaultLoadingManager.onLoad = () => { this.loadedTextures += 1; };
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    // **The display transform.** ACES filmic at a declared exposure, written into an sRGB buffer:
    // the curve is `toneMap` in `world.ts`, which the software instrument in `tools/fit` calls, so a
    // golden measures the picture this renderer writes and not a linear buffer nobody displays.
    // `tests/render/world.test.ts` holds the two to three's own shader, numerically.
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = TONE_MAPPING_EXPOSURE;
    this.renderer.outputColorSpace = SRGBColorSpace;

    const world = buildWorld();
    this.scene = world.scene;
    this.sun = world.sun;
    this.sky = new Sky(world);
    this.surface = new FieldSurface(world.scene);
    this.scene.add(this.cockpit.group, this.shade.mesh, this.pilot.group);
    this.crew = new Crew(world.scene);
    this.aircraft = aircraft;
    this.fields = new Fields(world.scene, this.sky, this.surface);
    this.windSock = world.windSock;
    this.air = air;

    // **The light.** A sky/ground gradient generated in code, baked into the cube map the standard
    // materials sample, so a metal has something to reflect and a shadow is lit by a sky instead of
    // by a constant. No image, no fetch: the airfield stays code (ADR 0005).
    const pmrem = new PMREMGenerator(this.renderer);
    this.environment = applyEnvironment(this.scene, pmrem);
    pmrem.dispose();

    this.airframe = buildFlightModel(aircraft);
    this.scene.add(this.airframe.group);
    this.lights = new AircraftLights(this.airframe);
    this.lamps = new LampPool(this.scene);
    this.debris = new Debris(this.scene);
    this.smoke = new Smoke(this.scene);
    this.smoke.fit(aircraft);

    this.cameras = new CameraRig(1, this.airframe.dimensions, this.airframe.cockpitSeat);
    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
  }

  /**
   * Mount another airframe: rebuild the model from the new dimensions, and dispose
   * the one being replaced.
   *
   * The model is rebuilt rather than rescaled because an airframe's dimensions are
   * its own data file's (`airframeDimensions`): the two aircraft are 1.22 m and
   * 1.70 m apart in span, and a model that kept the old mesh would be drawing an
   * airframe the owner did not select. Every geometry and material of the old model
   * is disposed exactly once, so switching does not leak a mesh per press.
   *
   * The camera rig is rebuilt with it, for the same reason the model is: the
   * cockpit eye sits in the greenhouse the dimensions place, and a rig left over
   * from the previous airframe would look out of a cabin the new model does not
   * have. The view the owner was in is kept, so `C` does not jump when he switches.
   */
  setAircraft(aircraft: Aircraft): void {
    this.aircraft = aircraft;
    const mode = this.cameras.mode;
    const aspect = this.cameras.camera.aspect;

    this.wreck?.dispose();
    this.wreck = undefined;
    this.debris.clear();
    this.lights.dispose();
    disposeAirframe(this.airframe);
    this.airframe = buildFlightModel(aircraft);
    this.lights = new AircraftLights(this.airframe);
    this.airframe.setClassicPaint?.(this.classicCub);
    this.scene.add(this.airframe.group);
    this.smoke.fit(aircraft);

    const cameras = new CameraRig(aspect, this.airframe.dimensions, this.airframe.cockpitSeat);
    cameras.setMode(mode);
    this.cameras = cameras;
  }

  /** Appearance only. The weather driving the aircraft stays unchanged. */
  setDaylight(mode: Daylight): void {
    this.fields.light(mode);
    this.lightsOn = this.cockpit.night = this.smoke.night = this.fields.night;
  }

  get hasLights(): boolean { return this.lights.any; }
  /** The other pilots' lights: on at night, as painted by day. */
  get peerLights(): LampState { return this.fields.night ? 'lit' : 'drawn'; }

  setEconomy(enabled: boolean): void {
    this.sky.setEconomy(enabled);
    this.lamps.setEconomy(enabled);
    this.smoke.enabled = !enabled;
    this.renderer.setPixelRatio(enabled ? 0.75 : Math.min(globalThis.devicePixelRatio || 1, 2));
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
    this.cameras.setAspect(width / height);
  }

  cycleCamera(): CameraMode {
    return this.cameras.cycle();
  }

  /**
   * Draw one frame from the core's state. `dt` is real seconds since the last.
   *
   * The third argument is the stick the core was handed, or a bare throttle for a
   * caller that only has one; see `stick`.
   */
  render(
    state: FlightState,
    dt: number,
    throttleOrControls: number | ControlInputs,
    damage?: DamageState,
    recordedWind?: Vec3,
    overview?: PerspectiveCamera,
    placement?: { spot: Spot; close: boolean; walk: {heading: number; phase: number} | undefined },
  ): void {
    if (this.portrait) {
      this.portrait.draw(this.renderer);
      return;
    }
    if (this.inspecting && this.studio) {
      this.studio.draw(this.renderer);
      return;
    }
    let controls: ControlInputs;
    if (typeof throttleOrControls === 'number') {
      this.stick.throttle = throttleOrControls;
      this.stick.aileron = NEUTRAL_CONTROLS.aileron;
      this.stick.elevator = NEUTRAL_CONTROLS.elevator;
      this.stick.rudder = NEUTRAL_CONTROLS.rudder;
      // The bare-throttle fallback means a clean wing, on every airframe.
      this.stick.flap = 0;
      controls = this.stick;
    } else {
      controls = throttleOrControls;
    }
    this.airframe.setDamage(damage);
    const crashed = damage !== undefined && hasCriticalDamage(damage);
    const lost = damage !== undefined && hasLostPropeller(damage);
    const flown = state;
    // The propeller turns at the engine's own speed, which on a combustion one is not the lever's:
    // it idles, lags and stops. Read from the state, so a replay shows what the engine did.
    const engine = { aircraft: this.aircraft, state, controls };
    const airspeed = magnitude(sub(state.velocity, recordedWind ?? this.air().windAt(state.time)));
    const throttle = this.preview ? controls.throttle : propellerLever(engine, airspeed, lost);
    this.airframe.update(state, crashed ? 0 : dt, throttle === controls.throttle ? controls : { ...controls, throttle });
    this.lights.show(this.lightsOn && !crashed ? 'lit' : this.fields.night ? 'dark' : 'drawn', state.time, damage?.lost);
    this.lamps.aim(this.lights);
    if (this.debrisField !== this.fields.current) {
      this.debrisField = this.fields.current;
      this.debris.clear();
    }
    this.debris.draw(this.airframe, state, damage?.lost, dt,
      recordedWind ? 'recorded' : this.preview || overview ? 'still' : 'live');
    const broken = crashed && !this.preview && !overview && !recordedWind;
    if (this.wreck && (!broken || state !== this.wreckState)) {
      this.wreck.dispose();
      this.wreck = undefined;
    }
    if (broken) {
      if (!this.wreck) {
        this.wreck = new Breakup(this.scene,this.airframe,nedToThree(state.velocity),Math.round(state.position.y*10));
        this.wreckState = state;
        if (this.cameras.mode === 'cockpit') this.cameras.setMode('chase');
      }
      this.wreck.step(dt);
      const {x,y,z} = this.wreck.center;
      state = { ...state, position:{x,y:z,z:-y} };
    }
    this.cameras.pilotSpot = this.fields.pilotSpot;
    // A zero delta normally snaps the chase rig to its station. On pause
    // keep its actual framing, including any lag accumulated in fast flight.
    if (dt > 0 || state !== this.chaseState || this.cameras.mode !== 'chase') {
      this.cameras.update(state, dt);
    }
    this.chaseState = !this.preview && this.cameras.mode === 'chase' ? state : undefined;

    this.windElapsed += dt;
    if (this.fields.current === 'mesa') this.fields.wind(recordedWind ?? this.air().windAt(state.time), state.time);
    if (recordedWind) {
      this.windSock.setWind(recordedWind);
      this.windElapsed = WIND_SOCK_PERIOD_SECONDS;
    } else if (this.windElapsed >= WIND_SOCK_PERIOD_SECONDS) {
      this.windElapsed = 0;
      this.windSock.setWind(this.air().windAt(state.time));
    }

    const { position } = this.airframe.group;
    // The close walk view borrows the small shadow camera while paused.
    if (placement?.close) this.sun.target.position.set(placement.spot.north,.9,placement.spot.east);
    else this.sun.target.position.copy(position);
    this.sun.position.copy(this.sun.target.position).add(this.sky.offset);
    this.sun.target.updateMatrixWorld();

    const camera = this.cameras.camera;
    // Keep both wingtips inside narrow portrait screens in chase view.
    let zoom = !this.preview && this.cameras.mode === 'chase' ? Math.min(1, camera.aspect / 0.84) : 1;
    if (this.cameras.mode === 'side' || this.cameras.mode === 'pilot-station') {
      zoom = frameObserver(camera, position, this.airframe.dimensions.wing.span, this.autoFrame,
        this.keepGround && this.cameras.mode === 'pilot-station' && !this.fields.spots.lesson);
    }
    if (zoom !== camera.zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    if (this.preview && this.previewArea) {
      const { clientWidth, clientHeight } = this.renderer.domElement;
      const distance = 2 * this.airframe.dimensions.wing.span;
      camera.position.set(0.72, 0.38, 0.72).normalize().multiplyScalar(distance).add(position);
      camera.lookAt(position);
      camera.setViewOffset(...fitArea(clientWidth, clientHeight,
        4 * Math.tan(camera.fov * Math.PI / 360), this.previewArea));
    } else if (this.preview) {
      // Photograph the actual model in place. Offset the optical centre to
      // reserve the left (or lower) part of the frame for the device choice.
      const portrait = camera.aspect < 1 && this.renderer.domElement.clientWidth <= 640;
      const compact = this.renderer.domElement.clientWidth <= 740;
      const short = portrait && this.renderer.domElement.clientHeight < 750;
      const distance = (portrait ? 1.6 : compact ? 2.84 : 2.55) / camera.aspect;
      camera.position.set(0.72, 0.38, 0.72).normalize().multiplyScalar(
        Math.max(1.1, distance) * this.airframe.dimensions.wing.span / 1.22,
      ).add(position);
      camera.lookAt(position);
      camera.setViewOffset(camera.aspect, 1, portrait ? 0 : -(compact ? .25 : .225) * camera.aspect,
        portrait ? (short ? .26 : .21) : 0, camera.aspect, 1);
    } else if (camera.view?.enabled) {
      camera.clearViewOffset();
    }
    const inside = !overview && !this.preview && this.cameras.mode === 'cockpit';
    if (inside) {
      const air = recordedWind ? constantWind(recordedWind) : this.air();
      this.cockpit.place(camera, readingsFrom(this.aircraft, state, controls, 0, air),
        this.airframe.dimensions.profile.textureStem.startsWith('cub'),
        this.renderer.domElement.clientHeight > 500 && this.renderer.domElement.clientWidth > 734,
        this.classicCub, this.airframe.livery?.().cowl, !!this.aircraft.prop.fan);
    }
    this.cockpit.group.visible = inside;
    if (this.preview) this.smoke.reset();
    else this.smoke.update(flown, crashed || lost ? 0 : exhaustDensity(engine, airspeed), { dt, hidden: inside });
    this.airframe.group.visible = !inside && !broken;
    const spot = placement?.spot ?? this.fields.pilotSpot;
    const eye = (overview ?? camera).position;
    const distance = Math.hypot(eye.x-spot.north,eye.z-spot.east);
    this.pilot.group.visible = !this.preview && !this.fields.spots.lesson &&
      (distance > 1.1 || eye.y > 2.8) && distance < 500;
    if (this.pilot.group.visible) this.pilot.pose(spot,position,this.sky.offset,placement?.walk,placement?.close);
    this.crew.draw(eye,this.sky.offset);
    this.shade.place(this.airframe);
    if (broken) this.shade.mesh.visible = false;
    this.renderer.render(this.scene, overview ?? camera);
    this.airframe.group.visible = true;
  }
}
