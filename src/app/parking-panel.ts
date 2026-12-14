import { PerspectiveCamera } from 'three';
import { parking, parkingTarget } from '../render/parking';
import type { Viewer } from '../render/viewer';
import type { AppFlight } from './flight';
import { cycleDialogFocus } from './dialog-focus';

const views = ['both', 'accord', 'vento', 'back'] as const;
export type ParkingView = typeof views[number];
const byId = (id: string) => document.getElementById(id)!;

/** The temporary camera never replaces the pilot's camera or moves the aeroplane. */
export function frameParking(camera: PerspectiveCamera, view: ParkingView, aspect: number,
  yaw = 0, rise = 0): void {
  const target = parkingTarget();
  const close = view === 'accord' || view === 'vento';
  const back = view === 'back';
  let angle = back ? Math.PI : 0;
  if (close) {
    const car = parking[view === 'accord' ? 0 : 1]!;
    target.set(car.x,car.height/2,car.z);
    angle = view === 'accord' ? .39 : -.47;
  }
  const distance = (close ? 5.46 : back ? 8.90 : 8.55) * Math.max(1, 1.63 / aspect);
  camera.aspect = aspect;
  camera.fov = close ? 34 : 40;
  camera.position.set(Math.sin(angle+yaw)*distance, (.128+rise)*distance, Math.cos(angle+yaw)*distance);
  camera.position.add(target);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}

export class ParkingPanel {
  readonly camera = new PerspectiveCamera(40,1,.08,1800);
  private readonly panel = byId('parking-view');
  private readonly choices = this.panel.querySelectorAll<HTMLButtonElement>('[data-parking]');
  private view: ParkingView = 'both';
  private pointer: { id: number; x: number; y: number } | undefined;
  private yaw = 0;
  private rise = 0;

  constructor(private redraw: () => void, private leave: () => void) {
    this.choices.forEach(button => button.addEventListener('click', () => {
      this.choose(button.dataset.parking as ParkingView);
    }));
    byId('parking-close').addEventListener('click', () => this.close());
    this.panel.addEventListener('pointerdown', event => {
      if (event.target !== this.panel || event.button !== 0) return;
      this.panel.setPointerCapture(event.pointerId);
      this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    this.panel.addEventListener('pointermove', event => {
      if (event.pointerId !== this.pointer?.id) return;
      this.yaw -= (event.clientX-this.pointer.x)*.006;
      this.rise = Math.max(-.095,Math.min(.77,this.rise + (event.clientY-this.pointer.y)*.004));
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
      this.redraw();
    });
    this.panel.addEventListener('lostpointercapture', () => { this.pointer = undefined; });
  }

  get active(): boolean { return !this.panel.hidden; }

  open(): void {
    this.panel.hidden = false;
    this.choose('both');
    this.choices[0]?.focus();
  }

  private close(): void {
    this.panel.hidden = true;
    this.pointer = undefined;
    this.leave();
  }

  private choose(view: ParkingView): void {
    this.view = view;
    this.yaw = this.rise = 0;
    this.choices.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.parking === view));
    });
    this.redraw();
  }

  key(event: KeyboardEvent): void {
    if (event.code === 'Escape') this.close();
    else if (event.code === 'Tab') cycleDialogFocus(this.panel,event);
    else if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      event.preventDefault();
      const next = (views.indexOf(this.view)+(event.code === 'ArrowRight' ? 1 : -1)+views.length) % views.length;
      this.choose(views[next]!);
      this.choices[next]?.focus();
    }
  }

  draw(viewer: Viewer, flight: AppFlight): void {
    frameParking(this.camera, this.view, viewer.cameras.camera.aspect, this.yaw, this.rise);
    const offset = viewer.fields.parkingOffset;
    this.camera.position.x += offset.x;
    this.camera.position.z += offset.z;
    viewer.render(flight.state, 0, flight.controls, flight.damage, undefined, this.camera);
  }
}
