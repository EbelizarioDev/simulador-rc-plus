import { PerspectiveCamera, Vector3 } from 'three';
import { CAMERA_FIELD_OF_VIEW_DEGREES } from '../render/cameras';
import { nedToThree } from '../render/frame';
import { frameObserver } from '../render/observer-framing';
import {
  eyeHeight, fieldOverview, homeSpot, landmarks, pickSpot, safeSpot, walk, type Spot,
} from '../render/pilot-position';
import type { Viewer } from '../render/viewer';
import type { AppFlight } from './flight';
import { cycleDialogFocus } from './dialog-focus';

const element = (id: string) => document.getElementById(id)!;
const views = ['map','walk','eye'] as const;
type View = typeof views[number];
const keys = ['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'];
const hints: Record<View,string> = {
  map: 'Toca el campo o muévete con las flechas o WASD.',
  walk: 'Camina con la palanca o WASD. Arrastra para mirar alrededor.',
  eye: 'Vista del piloto a 1,65 m. Cambia de puesto para comparar.',
};

/** A paused edit of the observer, with an independent camera. Even the eye
 * preview leaves the live camera untouched until the pilot accepts. */
export class PilotPanel {
  private readonly panel = element('pilot-view');
  private readonly tabs = this.panel.querySelectorAll<HTMLButtonElement>('[data-pilot-view]');
  private readonly places = this.panel.querySelectorAll<HTMLButtonElement>('#pilot-landmarks button');
  private readonly top = this.panel.querySelector('header')!;
  private readonly bottom = this.panel.querySelector('footer')!;
  private readonly camera = new PerspectiveCamera(48,1,.05,4000);
  private readonly held = new Set<string>();
  private readonly stick = element('walk-stick');
  private readonly lever = this.stick.querySelector('i')!;
  private pointer: {id: number; x: number} | undefined;
  private pad: number | undefined;
  private forward = 0;
  private right = 0;
  private mode: View = 'map';
  private draft: Spot = homeSpot;
  private heading = 0;
  private phase = 0;
  private dirty = false;
  private moving = false;
  private plane = new Vector3();

  constructor(private viewer: Viewer, private flight: AppFlight, private leave: (apply: boolean) => void) {
    this.tabs.forEach((button,i) => button.addEventListener('click', () => this.choose(views[i]!)));
    this.places.forEach((button,i) => button.addEventListener('click', () => {
      this.move(landmarks(viewer.fields.current)[i]!);
      this.look();
    }));
    element('walk-face').addEventListener('click', () => this.look());
    element('pilot-cancel').addEventListener('click', () => this.close(false));
    element('pilot-fly').addEventListener('click', () => this.close(true));
    this.panel.addEventListener('pointerdown', event => {
      if (event.target !== this.panel || event.button !== 0 || this.pointer || this.mode === 'eye') return;
      this.panel.setPointerCapture(event.pointerId);
      this.pointer = {id: event.pointerId, x: event.clientX};
      if (this.mode === 'map') this.pick(event);
    });
    this.panel.addEventListener('pointermove', event => {
      if (this.pointer?.id !== event.pointerId) return;
      if (this.mode === 'map') this.pick(event);
      if (this.mode === 'walk') this.heading -= (event.clientX-this.pointer.x)*.009;
      this.pointer.x = event.clientX;
      this.dirty = true;
    });
    this.panel.addEventListener('lostpointercapture', event => {
      if (event.pointerId === this.pointer?.id) this.pointer = undefined;
    });

    const moveStick = (event: PointerEvent) => {
      if (this.pad !== event.pointerId) return;
      const {left,top,width} = this.stick.getBoundingClientRect();
      const x = event.clientX-left-width*.5, y = event.clientY-top-width*.5;
      const range = width*.32, scale = range / Math.max(range,Math.hypot(x,y));
      this.right = x*scale/range;
      this.forward = -y*scale/range;
      this.lever.style.transform = 'translate(' + x*scale + 'px,' + y*scale + 'px)';
    };
    this.stick.addEventListener('pointerdown', event => {
      if (this.pad !== undefined) return;
      this.stick.setPointerCapture(event.pointerId);
      this.pad = event.pointerId;
      moveStick(event);
    });
    this.stick.addEventListener('pointermove',moveStick);
    this.stick.addEventListener('lostpointercapture', () => this.releaseStick());
  }

  get active(): boolean { return !this.panel.hidden; }

  open(): void {
    const {fields} = this.viewer;
    this.panel.hidden = false;
    this.plane = nedToThree(this.flight.state.position);
    this.draft = safeSpot(fields.current,fields.pilotSpot,this.flight.state.position);
    element('pilot-field').textContent = element('preview-site').textContent;
    const labels = landmarks(fields.current);
    this.places.forEach((button,i) => { button.textContent = labels[i]!.label; });
    this.choose('map');
    this.tabs[0]?.focus();
  }

  invalidate(): void { this.dirty = true; }

  private close(apply: boolean): void {
    if (apply) {
      const {fields,cameras} = this.viewer;
      fields.spots.save(fields.current,this.draft);
      cameras.setMode('pilot-station');
    }
    this.release();
    this.panel.hidden = true;
    this.leave(apply);
  }

  private releaseStick(): void {
    this.pad = undefined;
    this.forward = this.right = 0;
    this.lever.style.transform = '';
  }

  release(code?: string): void {
    if (code) this.held.delete(code);
    else {
      this.held.clear();
      this.pointer = undefined;
      this.releaseStick();
    }
  }

  key(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (keys.includes(event.code)) {
      if (!event.code.startsWith('Shift')) event.preventDefault();
      if (this.mode !== 'eye') this.held.add(event.code);
      this.dirty = true;
      return;
    }
    if (event.code === 'Tab') cycleDialogFocus(this.panel,event);
    if (event.repeat) return;
    if (event.code === 'Escape') this.close(false);
    if (event.code === 'KeyC') this.choose(views[(views.indexOf(this.mode)+1)%views.length]!);
    if (event.code === 'KeyJ') this.choose(this.mode === 'eye' ? 'map' : 'eye');
    if (event.code === 'KeyK') this.close(true);
  }

  private choose(mode: View): void {
    this.release();
    this.mode = this.panel.dataset.mode = mode;
    this.tabs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pilotView === mode)));
    element('pilot-marks').hidden = mode !== 'map';
    element('pilot-walk').hidden = mode !== 'walk';
    element('pilot-hint').textContent = hints[mode];
    this.look();
  }

  private look(): void {
    if (this.mode === 'walk') {
      this.heading = Math.atan2(this.plane.z-this.draft.east,this.plane.x-this.draft.north);
    }
    this.dirty = true;
  }

  private move(spot: Spot): void {
    this.draft = safeSpot(this.viewer.fields.current,spot,this.flight.state.position);
    this.dirty = true;
  }

  private pick(event: PointerEvent) {
    const rect = this.panel.getBoundingClientRect();
    this.move(pickSpot(this.camera,(event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height));
  }

  private pin(id: string, position: Vector3): void {
    const mark = element(id);
    const {x,y,z} = position.clone().project(this.camera);
    mark.hidden = Math.abs(x) > .965 || Math.abs(y) > .97 || Math.abs(z) > 1;
    mark.style.left = (1+x)*50 + '%';
    mark.style.top = (1-y)*50 + '%';
  }

  draw(dt: number): void {
    const held = (...codes: string[]) => Number(codes.some(code => this.held.has(code)));
    const dx = this.right+held('ArrowRight','KeyD')-held('ArrowLeft','KeyA');
    const dy = this.forward+held('ArrowUp','KeyW')-held('ArrowDown','KeyS');
    if (!this.dirty && !this.moving && !dx && !dy) return;
    const {camera, viewer, flight, plane} = this;
    const width = this.panel.clientWidth, height = this.panel.clientHeight;
    if (!width || !height) return;
    if (this.mode === 'map') {
      this.heading = fieldOverview(camera,viewer.fields.current,{
        width,height,top:this.top.getBoundingClientRect().bottom+9,
        bottom:height-this.bottom.getBoundingClientRect().top+12,
      });
      element('pilot-north').textContent = this.heading === 0 ? 'N ↑' : 'N →';
    }
    this.moving = false;
    if (dx || dy) {
      const fast = held('ShiftLeft','ShiftRight');
      const speed = this.mode === 'map' ? (fast ? 30 : 8) : (fast ? 4.3 : 1.85);
      const prev = this.draft;
      this.move(walk(prev,dy,dx,this.heading,dt*speed));
      const stride = Math.hypot(prev.north-this.draft.north,prev.east-this.draft.east);
      this.moving = stride > .0001 && this.mode === 'walk';
      this.phase += stride*4.3;
    }
    const {north,east} = this.draft;
    if (this.mode === 'map') {
      this.pin('pilot-pin',new Vector3(north,0,east));
      this.pin('aircraft-pin',plane);
    } else {
      camera.clearViewOffset();
      camera.aspect = width/height;
      if (this.mode === 'eye') {
        camera.position.set(north,eyeHeight,east);
        camera.fov = CAMERA_FIELD_OF_VIEW_DEGREES;
        camera.zoom = frameObserver(camera,plane,viewer.airframe.dimensions.wing.span,viewer.autoFrame,viewer.keepGround);
      } else {
        camera.zoom = 1;
        camera.fov = 46;
        // The avatar's soles must clear the footer, including in landscape.
        const top = this.top.getBoundingClientRect().bottom;
        const bottom = height-this.bottom.getBoundingClientRect().top;
        const distance = Math.max(3.94,2.77*height/Math.max(112,height-top-bottom));
        camera.position.set(north-distance*Math.cos(this.heading),2.09,east-distance*Math.sin(this.heading));
        camera.lookAt(north,1.04,east);
        camera.setViewOffset(width,height,0,(bottom-top)/2,width,height);
      }
      camera.updateProjectionMatrix();
    }
    element('pilot-distance').textContent = Math.round(Math.hypot(north-plane.x,east-plane.z)) + ' m al avión';
    landmarks(viewer.fields.current).forEach((spot,i) => {
      const active = Math.hypot(spot.north-north,spot.east-east) < .1;
      this.places[i]!.setAttribute('aria-pressed',String(active));
    });
    const pose = { spot:this.draft, close:this.mode === 'walk',
      walk:this.moving ? {heading:this.heading+Math.atan2(dx,dy),phase:this.phase} : undefined };
    viewer.render(flight.state,0,flight.controls,flight.damage,undefined,camera,pose);
    this.dirty = false;
  }
}
