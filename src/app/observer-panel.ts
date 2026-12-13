import { ObserverScope, scopeBounds } from '../render/observer';
import type { Viewer } from '../render/viewer';
import type { FlightState } from '../core/simulation';

export function approachLabel(state: FlightState, north: number, east: number): string {
  const { position, velocity } = state;
  const dx = position.x - north, dy = position.y - east;
  const speed = Math.hypot(velocity.x, velocity.y);
  if (speed < .7) return 'En reposo';
  const angle = (dx * velocity.x + dy * velocity.y) / (Math.hypot(dx, dy) * speed);
  if (angle > .4) return 'Se aleja';
  if (angle < -.4) return 'Se acerca';
  return 'De través';
}

export class ObserverPanel {
  enabled = true;
  private readonly scope: ObserverScope;
  private readonly frame = document.getElementById('observer')!;
  private readonly label = document.getElementById('observer-label')!;
  private width = 0;
  private height = 0;

  constructor(private viewer: Viewer) {
    this.scope = new ObserverScope(viewer.scene);
  }

  draw(state: FlightState, allowed: boolean): void {
    const { renderer, cameras, airframe, inspecting, preview } = this.viewer;
    const { camera, mode } = cameras;
    const { clientWidth, clientHeight } = renderer.domElement;
    const visible = allowed && this.enabled && !inspecting && !preview
      && (mode === 'pilot-station' || mode === 'side');
    const rect = visible && scopeBounds(clientWidth, clientHeight);
    const distance = camera.position.distanceTo(airframe.group.position);
    const show = !!rect && distance >= (this.frame.hidden ? 26 : 21);
    if (this.frame.hidden === show) this.frame.hidden = !show;
    if (!show || !rect) return;
    if (clientWidth !== this.width || clientHeight !== this.height) {
      this.width = clientWidth;
      this.height = clientHeight;
      for (const [name, n] of Object.entries(rect)) this.frame.style.setProperty(name, n + 'px');
    }
    const caption = approachLabel(state, camera.position.x, camera.position.z) + ' · ' + Math.round(distance) + ' m';
    if (this.label.textContent !== caption) this.label.textContent = caption;
    this.scope.draw(renderer, camera, airframe, rect);
  }
}
