import type { Aircraft } from '../core/aircraft';
import type { Viewer } from '../render/viewer';
import type { Viewpoint } from '../render/studio';
import { Inspection } from './inspection';

const byId = (id: string) => document.getElementById(id)!;

/** Inspection never changes the flight state, throttle or selected flight camera. */
export class Hangar {
  private readonly fingers = new Map<number, PointerEvent>();
  private readonly inspection: Inspection;
  private readonly presets = document.querySelectorAll<HTMLButtonElement>('#hangar [data-view]');
  private fromHome = false;

  constructor(private canvas: HTMLCanvasElement, private viewer: Viewer,
    private enter: () => Aircraft | undefined, private redraw: () => void,
    private readonly returnFromHome?: () => void) {
    this.inspection = new Inspection(viewer, name => this.choose(name), redraw);
    byId('inspect').addEventListener('click', () => this.open());
    byId('leave-hangar').addEventListener('click', () => this.close());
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
        this.redraw();
      }
      this.fingers.set(event.pointerId, event);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      canvas.addEventListener(name, event => this.fingers.delete(event.pointerId));
    }
  }

  private choose(name: Viewpoint): void {
    this.viewer.studio?.choose(name, this.viewer.airframe);
    this.inspection.setView(name);
    this.presets.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === name)));
    this.redraw();
  }

  private zoom(ratio: number): void {
    this.inspection.exitPlan();
    this.viewer.studio?.magnify(ratio);
    this.redraw();
  }

  open(fromHome = false): void {
    const aircraft = this.enter();
    if (!aircraft) return;
    this.fromHome = fromHome;
    this.show(aircraft);
    if (fromHome) byId('home').hidden = true;
    else byId('inflight').hidden = true;
    byId('hangar').hidden = false;
    this.canvas.style.touchAction = 'none';
    byId('leave-hangar').textContent = fromHome ? 'Volver al inicio · Esc' : 'Volver al vuelo · Esc';
    byId('leave-hangar').focus({ preventScroll: true });
  }

  /** Re-mount the current airframe after the arrows changed it, keeping the hangar open. */
  show(aircraft: Aircraft): void {
    this.viewer.inspect(aircraft);
    this.inspection.open(aircraft);
    const d = this.viewer.airframe.dimensions;
    byId('hangar-name').textContent = d.profile.label;
    byId('hangar-info').textContent = Math.round(d.wing.span * 1000) + ' mm de envergadura · '
      + Math.round(d.length * 1000) + ' mm de largo · ' + Math.round(aircraft.mass.allUpMass * 1000) + ' g en el modelo';
    this.choose('three');
  }

  close(): void {
    this.fingers.clear();
    this.viewer.leaveStudio();
    byId('hangar').hidden = true;
    byId('leave-hangar').textContent = 'Volver al vuelo · Esc';
    if (this.fromHome) {
      this.fromHome = false;
      this.returnFromHome?.();
    } else {
      byId('inflight').hidden = false;
    }
    this.canvas.style.touchAction = '';
    this.redraw();
  }
}
