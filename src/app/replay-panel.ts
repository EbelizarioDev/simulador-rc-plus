import { faultLabel } from './emergencies';
import { ReplayRoute } from '../render/replay-route';
import { RingGuide } from '../render/ring-guide';
import type { RingReview } from '../sim/rings';
import type { Demonstration } from './instructor';
import type { LandingReport } from './landing-practice';
import { showLandingReport } from './landing-panel';
import { CameraRig, type CameraMode } from '../render/cameras';
import type { Viewer } from '../render/viewer';
import type { Checkpoint } from './history';
import { ReplayTimeline, telemetryCsv } from './replay';

const byId = (id: string) => document.getElementById(id)!;
const button = (id: string) => byId(id) as HTMLButtonElement;
const svg = (tag: string) => document.createElementNS('http://www.w3.org/2000/svg', tag);
type View = CameraMode | 'overview';
const views: readonly View[] = ['chase', 'pilot-station', 'side', 'cockpit', 'free', 'overview'];

/** A separate camera and cursor for review. The active flight stays paused and unchanged. */
export class ReplayPanel {
  private readonly route = new ReplayRoute();
  private rings: RingReview | undefined;
  private ringGuide: RingGuide | undefined;
  private demo: Demonstration | undefined;
  private drawTrace = false;
  private readonly root = byId('replay');
  private readonly seek = byId('seek') as HTMLInputElement;
  private readonly camera = byId('replay-camera') as HTMLSelectElement;
  private readonly rate = byId('replay-rate') as HTMLSelectElement;
  private readonly play = button('replay-play');
  private readonly restore = button('restore');
  private liveCamera?: CameraRig;
  private liveZoom = false;
  private timeline: ReplayTimeline | undefined;
  private lastUrl = '';
  private aircraft = '';
  private configuration = '';
  private dirty = false;
  private lastReadout = -1;

  constructor(private viewer: Viewer, private date: () => string,
    private returnToFlight: (resume?: Checkpoint, demo?: Demonstration) => void) {
    viewer.scene.add(this.route.group);
    const bind = (id: string, fn: (timeline: ReplayTimeline) => void) => {
      button(id).addEventListener('click', () => {
        if (!this.timeline) return;
        button(id).blur();
        fn(this.timeline);
        this.dirty = true;
      });
    };
    bind('replay-close', () => this.close());
    bind('replay-play', t => t.toggle());
    bind('replay-back', t => t.step(-1));
    bind('replay-forward', t => t.step(1));
    bind('replay-csv', t => this.download(t));
    bind('replay-trace', () => {
      this.drawTrace = !this.drawTrace;
      this.traceButton();
    });
    bind('restore', t => { if (!t.atEnd) this.close(t.current); });
    this.seek.addEventListener('input', () => {
      const t = this.timeline;
      if (!t) return;
      t.seekMs(Number(this.seek.value));
      this.dirty = true;
    });
    this.seek.addEventListener('keydown', event => {
      if (event.code !== 'ArrowLeft' && event.code !== 'ArrowRight') return;
      event.preventDefault();
      this.timeline?.step(event.code === 'ArrowRight' ? 1 : -1);
      this.dirty = true;
    });
    this.seek.addEventListener('pointerup', () => this.seek.blur());
    this.rate.addEventListener('change', () => {
      if (this.timeline) this.timeline.rate = Number(this.rate.value);
      this.rate.blur();
    });
    this.camera.addEventListener('change', () => {
      if (this.timeline) this.choose(this.camera.value as View);
      this.camera.blur();
    });
  }

  get active(): boolean { return !!this.timeline; }

  private traceButton(): void {
    const b = button('replay-trace');
    b.disabled = this.camera.value === 'overview';
    b.setAttribute('aria-pressed', String(this.drawTrace || b.disabled));
  }

  private choose(mode: View): void {
    this.camera.value = mode;
    this.viewer.cameras.setMode(mode === 'overview' ? 'chase' : mode);
    this.traceButton();
    this.dirty = true;
  }

  open(frames: readonly Checkpoint[], aircraft: string, configuration: string, options: {
    demo?: Demonstration; report?: LandingReport | undefined; atContact?: boolean;
    rings?: RingReview | undefined;
  } = {}): void {
    if (this.active || frames.length < 2) return;
    const { demo, report, atContact } = options;
    this.rings = demo?.rings ?? options.rings;
    if (this.rings && !this.ringGuide) {
      this.ringGuide = new RingGuide();
      this.viewer.scene.add(this.ringGuide.group);
    }
    this.aircraft = aircraft;
    this.configuration = configuration;
    this.demo = demo;
    this.drawTrace = false;
    byId('replay-mode').textContent = demo ? 'VUELO DE EJEMPLO' : 'REPETICIÓN';
    byId('replay-cue').hidden = !demo;
    this.restore.textContent = demo ? 'Tomar el mando' : 'Volver a este punto';
    this.restore.title = demo ? 'Empezar una práctica nueva desde esta muestra del Ranger'
      : 'Recuperar esta muestra y descartar el tramo posterior';
    const t = this.timeline = new ReplayTimeline(frames);
    t.rate = Number(this.rate.value);
    this.liveCamera = this.viewer.cameras;
    this.liveZoom = this.viewer.autoFrame;
    this.viewer.autoFrame = true;
    const model = this.viewer.airframe;
    this.viewer.cameras = new CameraRig(this.liveCamera.camera.aspect, model.dimensions, model.cockpitSeat);
    this.route.set(frames.map(f => f.state), model.dimensions.wing.span, this.liveCamera.camera.aspect);
    if (demo) {
      t.seek(t.start);
      this.choose(demo.kind === 'loop' ? 'overview' : 'chase');
      t.toggle();
    } else if (atContact && report) {
      t.seek(report.current.time);
      this.choose('side');
    } else if (this.rings) {
      t.seek(t.start);
      this.choose('chase');
    } else this.choose(this.liveCamera.mode === 'free' ? 'chase' : this.liveCamera.mode);
    showLandingReport(report, t.start, time => {
      t.seek(time);
      this.dirty = true;
    });
    this.lastReadout = -1;
    byId('replay-name').textContent = demo?.title ?? model.dimensions.profile.label;
    this.seek.max = String(t.durationMs);
    const duration = t.end - t.start;
    const x = (f: Checkpoint) => 600 * (f.state.time - t.start) / duration;
    for (const [id, field] of [['trace-alt','heightM'], ['trace-vel','speedKmh']] as const) {
      const max = Math.max(1, ...frames.map(f => f[field]));
      byId(id).setAttribute('points', frames.map(f =>
        x(f).toFixed(2) + ',' + (47 - 44 * f[field] / max).toFixed(2)).join(' '));
    }
    const lines = byId('replay-lines');
    const marks = byId('replay-marks');
    marks.replaceChildren();
    lines.replaceChildren();
    const ringMarks = (this.rings?.passes ?? []).map(pass => ({
      index: frames.findIndex(f => f.state.time === pass.time),
      label: 'Aro ' + (pass.index + 1) + (pass.points ? ' · ' + pass.points + ' pts' : ' · Fuera'),
    })).filter(mark => mark.index >= 0);
    const events = [...t.marks, ...ringMarks].sort((a, b) => a.index - b.index);
    for (const mark of events) {
      const frame = t.frames[mark.index]!;
      const line = svg('path');
      line.setAttribute('d', 'M' + x(frame).toFixed(2) + ' 0v50');
      lines.append(line);
      const jump = document.createElement('button');
      jump.textContent = mark.label + ' · ' + (frame.state.time - t.start).toFixed(1) + ' s';
      jump.addEventListener('click', () => {
        t.seek(frame.state.time);
        jump.blur();
        this.dirty = true;
      });
      marks.append(jump);
    }
    marks.hidden = !events.length;
    byId('replay-error').hidden = true;
    byId('inflight').hidden = true;
    this.root.hidden = false;
    this.root.focus({ preventScroll: true });
  }

  private close(resume?: Checkpoint): void {
    if (!this.timeline || !this.liveCamera) return;
    this.liveCamera.setAspect(this.viewer.cameras.camera.aspect);
    this.viewer.cameras = this.liveCamera;
    this.viewer.autoFrame = this.liveZoom;
    this.timeline = undefined;
    this.root.hidden = true;
    byId('inflight').hidden = false;
    this.route.group.visible = false;
    this.ringGuide?.hide();
    this.rings = undefined;
    byId('replay-marks').replaceChildren();
    byId('landing-table').replaceChildren();
    this.returnToFlight(resume, this.demo);
    this.demo = undefined;
  }

  invalidate(): void { this.dirty = true; }

  pause(): void {
    if (this.timeline) this.timeline.playing = false;
    this.dirty = true;
  }

  key(event: KeyboardEvent): void {
    const t = this.timeline;
    if (!t || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.code === 'Escape') this.close();
    else if (event.target instanceof Element && event.target.closest('input, select, button')) return;
    else if (event.code === 'Space') t.toggle();
    else if (event.code === 'ArrowLeft') t.step(-1);
    else if (event.code === 'ArrowRight') t.step(1);
    else if (event.code === 'Home') t.seek(t.start);
    else if (event.code === 'End') t.seek(t.end);
    else if (event.code === 'KeyC') this.choose(views[(views.indexOf(this.camera.value as View) + 1) % views.length]!);
    else return;
    this.dirty = true;
    event.preventDefault();
  }

  draw(seconds: number): void {
    const t = this.timeline;
    if (!t || (!this.dirty && !t.playing && this.viewer.cameras.mode !== 'free')) return;
    const before = t.time;
    t.advance(seconds);
    const f = t.current;
    const state = t.pose();
    if (this.rings) {
      const crossed = this.rings.passes.filter(p => p.time < t.time).length;
      this.ringGuide?.show(this.rings.course, crossed);
    }
    const wide = this.camera.value === 'overview';
    if (this.drawTrace || wide) this.route.show(t.frameIndex, state, this.viewer.cameras.camera.aspect, wide);
    else this.route.group.visible = false;
    this.viewer.render(state, t.time - before, f.controls, f.damage, f.instruments.wind,
      wide ? this.route.camera : undefined);
    this.dirty = false;
    const playLabel = t.playing ? 'Ⅱ Pausa' : t.atEnd ? '↻ Repetir' : '▶ Reproducir';
    if (this.play.textContent !== playLabel) this.play.textContent = playLabel;
    const fraction = (t.time - t.start) / (t.end - t.start);
    byId('cursor').setAttribute('transform', 'translate(' + (fraction * 600) + ' 0)');
    this.seek.value = String(t.elapsedMs);
    const elapsed = (t.time - t.start).toFixed(1);
    const time = elapsed + ' / ' + (t.end - t.start).toFixed(1) + ' s';
    if (byId('trace-time').textContent !== time) {
      byId('trace-time').textContent = time;
      this.seek.setAttribute('aria-valuetext', elapsed + ' segundos');
    }
    button('replay-back').disabled = t.time <= t.start;
    if (this.lastReadout === t.frameIndex) return;
    this.lastReadout = t.frameIndex;
    if (this.demo) {
      const cue = this.demo.cues.filter(c => c.at <= t.time).at(-1);
      byId('replay-cue').textContent = cue?.message ?? '';
    } else {
      byId('replay-cue').hidden = f.emergency === 'normal';
      byId('replay-cue').textContent = faultLabel(f.emergency,f.state.time);
    }
    byId('trace-height').textContent = 'Altura ' + f.heightM.toFixed(1) + ' m';
    byId('trace-speed').textContent = 'Aire ' + f.speedKmh.toFixed(1) + ' km/h';
    byId('trace-climb').textContent = 'Vertical ' + (-f.state.velocity.z).toFixed(2) + ' m/s';
    byId('trace-bank').textContent = 'Alabeo ' + Math.round(f.instruments.bank * 180 / Math.PI) + '°';
    byId('trace-throttle').textContent = 'Motor ' + Math.round(100 * f.controls.throttle) + '%';
    this.restore.disabled = t.atEnd;
    button('replay-forward').disabled = t.atEnd;
    const sticks = f.commanded;
    for (const [id, x, y] of [
      ['trace-left', sticks.rudder, 1 - 2 * sticks.throttle],
      ['trace-right', sticks.aileron, sticks.elevator],
    ] as const) {
      byId(id).style.transform = 'translate(' + (x * 20) + 'px,' + (y * 20) + 'px)';
    }
  }

  private download(t: ReplayTimeline): void {
    try {
      if (this.lastUrl) URL.revokeObjectURL(this.lastUrl);
      const csv = telemetryCsv(t.frames, this.aircraft, this.configuration);
      this.lastUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = this.lastUrl;
      anchor.download = 'Vuelo-' + this.aircraft + '-' + this.date() + '.csv';
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      byId('replay-error').hidden = true;
    } catch {
      byId('replay-error').hidden = false;
    }
  }
}
