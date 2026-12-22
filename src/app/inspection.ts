import { flapDeflectionRad, flownDeflectionRad, type Aircraft } from '../core/aircraft';
import { advanceFlaps } from '../core/flaps';
import type { Viewer } from '../render/viewer';
import { planView } from '../render/plan-view';
import type { Viewpoint } from '../render/studio';
import { flapStops } from './input';

const byId = (id: string) => document.getElementById(id)!;
const axis = (channel: string) => byId('test-' + channel) as HTMLInputElement;
const channels = ['aileron', 'elevator', 'rudder', 'flap'] as const;

/** The bench talks to the hangar's model only. Its sliders never send flight inputs. */
export class Inspection {
  private aircraft?: Aircraft;
  private readonly drawing = byId('measurements');
  private readonly servos = byId('servos');
  private readonly projection = byId('projection');
  private readonly test = byId('test-controls');
  private view: Viewpoint = 'three';
  private plan = false;
  /** Where the panels are. They run to the slider's setting at the pace they have in flight. */
  private flap = 0;

  constructor(private viewer: Viewer, private choose: (view: Viewpoint) => void, private redraw: () => void) {
    for (const channel of channels) axis(channel).addEventListener('input', () => this.adjust());
    byId('test-reset').addEventListener('click', () => this.reset());
    this.test.addEventListener('click', () => {
      const open = this.servos.hidden;
      this.servos.hidden = !open;
      this.test.setAttribute('aria-pressed', String(open));
      if (open) {
        this.exitPlan();
        this.choose('rear');
      } else this.reset();
    });
    this.projection.addEventListener('click', () => {
      this.plan = !this.plan;
      if (this.plan && !this.servos.hidden) {
        this.servos.hidden = true;
        this.test.setAttribute('aria-pressed', 'false');
        this.reset();
      }
      this.choose(this.view === 'front' || this.view === 'top' ? this.view : 'side');
    });
    window.addEventListener('resize', () => {
      if (this.viewer.inspecting && this.plan) this.setView(this.view);
    });
  }

  open(aircraft: Aircraft): void {
    this.aircraft = aircraft;
    this.servos.hidden = true;
    this.test.setAttribute('aria-pressed', 'false');
    this.plan = false;
    this.view = 'three';
    byId('flap-test-row').hidden = !aircraft.control.flaps;
    this.flap = 0;
    this.reset();
  }

  setView(view: Viewpoint): void {
    this.view = view;
    this.drawing.replaceChildren();
    const studio = this.viewer.studio;
    if (!studio) return;
    if (this.plan && (view === 'side' || view === 'front' || view === 'top')) {
      const { clientWidth, clientHeight } = this.viewer.renderer.domElement;
      const { camera, marks, cg } = planView(this.viewer.airframe, view, clientWidth, clientHeight);
      studio.projection = camera;
      this.drawing.hidden = false;
      this.projection.setAttribute('aria-pressed', 'true');
      for (const mark of marks) {
        const ruler = document.createElement('div');
        ruler.style.left = mark.x + 'px';
        ruler.style.top = mark.y + 'px';
        ruler.style.width = mark.pixels + 'px';
        if (mark.vertical) ruler.className = 'vertical';
        const text = document.createElement('span');
        text.textContent = (mark.pixels > 150 ? mark.label + ' · ' : '') + mark.millimetres + ' mm';
        ruler.append(text);
        this.drawing.append(ruler);
      }
      const dot = document.createElement('i');
      dot.className = 'cg-marker';
      dot.style.left = cg.x + 'px';
      dot.style.top = cg.y + 'px';
      dot.textContent = 'CG · ' + Number(cg.aftMm.toFixed(1)) + ' mm';
      dot.title = 'Centro de gravedad del modelo, medido desde el borde de ataque';
      this.drawing.append(dot);
    } else this.exitPlan();
  }

  exitPlan(): void {
    this.plan = false;
    this.drawing.hidden = true;
    this.projection.setAttribute('aria-pressed', 'false');
    if (this.viewer.studio) this.viewer.studio.projection = undefined;
  }

  private reset(): void {
    for (const channel of channels) axis(channel).value = '0';
    this.adjust();
  }

  private get lever(): number {
    return this.aircraft ? flapStops(this.aircraft)[Number(axis('flap').value)] ?? 0 : 0;
  }

  /** Let the flaps travel for a frame's time. Nothing is drawn once they have arrived. */
  advance(seconds: number): void {
    if (!this.aircraft || this.flap === this.lever) return;
    this.flap = advanceFlaps(this.aircraft, this.flap, this.lever, seconds);
    this.adjust();
  }

  private adjust(): void {
    const aircraft = this.aircraft;
    if (!aircraft || !this.viewer.inspecting) return;
    const controls = {
      aileron: Number(axis('aileron').value) / 100, elevator: Number(axis('elevator').value) / 100,
      rudder: Number(axis('rudder').value) / 100, throttle: 0,
      flap: this.flap,
    };
    for (const channel of channels) {
      const angle = channel === 'flap' ? flapDeflectionRad(aircraft, controls.flap)
        : controls[channel] * flownDeflectionRad(aircraft, channel);
      const amount = channel === 'flap' ? ['Arriba', 'Despegue', 'Aterrizaje'][Number(axis(channel).value)]
        : Math.round(controls[channel] * 100) + '%';
      const chord = channel === 'flap' ? aircraft.control.flaps?.controlSurfaceChordM ?? 0
        : aircraft.control.controlSurfaceChordM[channel];
      const mm = 1000 * chord * Math.sin(angle);
      byId('out-' + channel).textContent = amount + ' · ' + Number(mm.toFixed(1)) + ' mm · '
        + (angle * 180 / Math.PI).toFixed(1) + '°';
    }
    this.viewer.studio?.controls(this.viewer.airframe, controls);
    this.redraw();
  }
}
