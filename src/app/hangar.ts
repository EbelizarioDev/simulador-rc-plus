import type { Aircraft } from '../core/aircraft';
import type { Viewer } from '../render/viewer';
import type { Viewpoint } from '../render/studio';
import { Inspection } from './inspection';
import type { GarageHeading } from './selector';

const byId = (id: string) => document.getElementById(id)!;
const button = (id: string) => byId(id) as HTMLButtonElement;

export type GarageOrigin = 'home' | 'flight';

/** What the page does around the garage. */
export interface HangarHost {
  /** Pause and prepare the page; no aircraft means the garage may not open now. */
  enter(): Aircraft | undefined;
  redraw(): void;
  heading(): GarageHeading;
  /** An aircraft is fixed while in a room: the garage only shows it. */
  locked(): boolean;
  step(direction: 1 | -1): void;
  /** Fly the aircraft on the stage. `changed` when it is not the one the garage opened on. */
  fly(origin: GarageOrigin, changed: boolean): void;
  /** Return without flying: to the start board, or to the flight left in pause. */
  back(origin: GarageOrigin): void;
  /** The way out to the start board, from wherever the garage was opened. */
  home(origin: GarageOrigin): void;
}

/**
 * The garage: the studio stage with the aircraft in the middle, the arrows that change
 * it and the panel with its figures and parts. Its inspection view keeps the reference
 * views, the rulers and the control test. Looking never changes the flight; only a
 * choice of aircraft or part does, through the selector's own seam.
 */
export class Hangar {
  private readonly fingers = new Map<number, PointerEvent>();
  private readonly inspection: Inspection;
  private readonly presets = document.querySelectorAll<HTMLButtonElement>('#hangar [data-view]');
  private readonly root = byId('hangar');
  private readonly stage = byId('garage-stage');
  private origin: GarageOrigin = 'home';
  private opened: Aircraft | undefined;
  private shown: Aircraft | undefined;

  constructor(private canvas: HTMLCanvasElement, private viewer: Viewer, private readonly host: HangarHost) {
    this.inspection = new Inspection(viewer, name => this.choose(name), () => host.redraw());
    byId('open-garage').addEventListener('click', () => { button('open-garage').blur(); this.open('flight'); });
    byId('leave-hangar').addEventListener('click', () => { const from = this.origin; this.close(); host.home(from); });
    byId('garage-fly').addEventListener('click', () => {
      const changed = this.shown !== this.opened;
      const from = this.origin;
      this.close();
      host.fly(from, changed);
    });
    byId('garage-inspect').addEventListener('click', () => this.inspect(!this.inspecting));
    for (const [id, direction] of [['hangar-prev', -1], ['hangar-next', 1]] as const) {
      byId(id).addEventListener('click', () => host.step(direction));
    }
    this.presets.forEach(button => button.addEventListener('click', () => {
      this.choose(button.dataset.view as Viewpoint);
    }));
    byId('closer').addEventListener('click', () => this.zoom(1.2));
    byId('further').addEventListener('click', () => this.zoom(1 / 1.2));
    canvas.addEventListener('wheel', event => {
      if (!viewer.inspecting) return;
      event.preventDefault();
      this.zoom(Math.exp(-event.deltaY * 0.001));
    }, { passive: false });
    canvas.addEventListener('pointerdown', event => {
      if (!viewer.inspecting || this.fingers.size >= 2) return;
      this.fingers.set(event.pointerId, event);
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      const previous = this.fingers.get(event.pointerId);
      if (!previous || !viewer.inspecting) return;
      const other = [...this.fingers.values()].find(item => item.pointerId !== event.pointerId);
      if (other) {
        const distance = (point: PointerEvent) =>
          Math.max(1, Math.hypot(point.clientX - other.clientX, point.clientY - other.clientY));
        this.zoom(distance(event) / distance(previous));
      } else {
        this.inspection.exitPlan();
        viewer.studio?.orbit(event.clientX - previous.clientX, event.clientY - previous.clientY);
        this.presets.forEach(button => button.setAttribute('aria-pressed', 'false'));
        this.host.redraw();
      }
      this.fingers.set(event.pointerId, event);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      canvas.addEventListener(name, event => this.fingers.delete(event.pointerId));
    }
  }

  private get inspecting(): boolean { return this.root.dataset.mode === 'inspect'; }

  private choose(name: Viewpoint): void {
    this.viewer.studio?.choose(name, this.viewer.airframe);
    this.inspection.setView(name);
    this.presets.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === name)));
    this.host.redraw();
  }

  private zoom(ratio: number): void {
    this.inspection.exitPlan();
    this.viewer.studio?.magnify(ratio);
    this.host.redraw();
  }

  /** Swap the parts panel for the reference views, the rulers and the control test. */
  private inspect(on: boolean): void {
    this.root.dataset.mode = on ? 'inspect' : 'garage';
    byId('garage-inspect').textContent = on ? 'Ver piezas' : 'Inspeccionar';
    byId('garage-shop').hidden = on;
    byId('hangar-info').hidden = byId('hangar-tools').hidden = !on;
    if (this.shown) this.inspection.open(this.shown);
    this.choose('three');
  }

  open(origin: GarageOrigin): void {
    if (this.viewer.inspecting) return;
    const aircraft = this.host.enter();
    if (!aircraft) return;
    this.origin = origin;
    this.opened = aircraft;
    byId(origin === 'home' ? 'home' : 'inflight').hidden = true;
    this.root.hidden = false;
    this.canvas.style.touchAction = 'none';
    byId('garage-restart').hidden = origin === 'home';
    this.show(aircraft);
    this.inspect(false);
    byId('garage-shop').scrollTop = 0;
    byId('hangar-name').focus({ preventScroll: true });
  }

  /** Put an airframe on the stage and write its name, keeping the garage open. */
  show(aircraft: Aircraft): void {
    this.shown = aircraft;
    this.viewer.inspect(aircraft);
    this.inspection.open(aircraft);
    const { name, role, position, total } = this.host.heading();
    byId('hangar-name').textContent = name;
    byId('garage-role').textContent = `${role} · ${position} de ${total}`;
    const d = this.viewer.airframe.dimensions;
    byId('hangar-info').textContent = Math.round(d.wing.span * 1000) + ' mm de envergadura · '
      + Math.round(d.length * 1000) + ' mm de largo · ' + Math.round(aircraft.mass.allUpMass * 1000) + ' g en el modelo';
    button('hangar-prev').disabled = button('hangar-next').disabled = this.host.locked();
    this.choose('three');
  }

  /** Before each picture: the panels may have changed size, so ask for the free area again. */
  frame(seconds: number): void {
    this.inspection.advance(Math.min(0.1, Math.max(0, seconds)));
    if (this.viewer.inspecting && !this.root.hidden) {
      this.viewer.frameStudio(this.inspecting ? undefined : this.stage.getBoundingClientRect());
    }
  }

  /** The garage's keys. The arrows stay with a slider or a list that has the focus. */
  key(event: KeyboardEvent): void {
    if (event.code === 'Escape' && this.inspecting) this.inspect(false);
    else if (event.code === 'Escape' || event.code === 'KeyH') {
      const from = this.origin;
      this.close();
      this.host.back(from);
    } else if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
      event.preventDefault();
      this.host.step(event.code === 'ArrowLeft' ? -1 : 1);
    }
  }

  /** Take the aircraft off the stage. Where to go next is the caller's. */
  close(): void {
    this.fingers.clear();
    this.viewer.leaveStudio();
    this.root.hidden = true;
    if (this.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.canvas.style.touchAction = '';
    this.host.redraw();
  }
}
