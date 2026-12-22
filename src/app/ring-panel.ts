import { courses, rankPasses, type Circuit, type RingPass, type RingReview } from '../sim/rings';
import { trialResult } from '../sim/time-trial';
import { RingGuide } from '../render/ring-guide';
import { RingPractice } from './ring-practice';
import type { AppFlight } from './flight';
import type { FlightHistory } from './history';

const el = (id: string) => document.getElementById(id)!;
function write(id: string, value: string): void {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}

function lastPass(pass: RingPass): string {
  const vertical = Math.abs(pass.heightError) >= Math.abs(pass.eastError);
  const miss = vertical ? pass.heightError > 0 ? 'alto' : 'bajo'
    : pass.eastError > 0 ? 'a la derecha' : 'a la izquierda';
  const tag = pass.points ? '+' + pass.points + ' pts' : 'Fuera · ' + miss;
  return tag + ' · ' + pass.distance.toFixed(1) + ' m del centro';
}

function direction(distance: number, more: string, less: string): string {
  return (distance > 0 ? more : less) + ' ' + Math.abs(distance).toFixed(1) + ' m';
}

export class RingPanel {
  readonly practice: RingPractice;
  readonly guide = new RingGuide();
  private readonly row = el('ring-progress');
  private tracing = true;
  countdown: string | undefined;

  constructor(private flight: AppFlight, history: FlightHistory) {
    this.practice = new RingPractice(flight, history);
    el('ring-trace').addEventListener('click', () => {
      this.tracing = !this.tracing;
      this.trace();
      el('ring-trace').blur();
    });
  }

  start(course: Circuit, instructor?: RingReview): void {
    this.countdown = undefined;
    this.practice.start(course, instructor);
    this.row.replaceChildren(...courses[course].rings.map(() => document.createElement('i')));
    this.trace();
    this.update();
  }

  close(): void {
    el('ring-card').hidden = true;
    this.guide.hide();
    this.practice.close();
  }

  rewind(): void {
    this.practice.rewind(this.flight.state);
    this.trace();
    this.update();
  }

  private trace(): void {
    const last = this.practice.previous;
    el('ring-trace').hidden = !last;
    el('ring-trace').setAttribute('aria-pressed', String(this.tracing));
    this.guide.trace(last && this.tracing ? last.trace : []);
  }

  update(): void {
    const { run, previous, improved, assisted } = this.practice;
    if (!run) return;
    const next = run.next;
    const done = !next || this.flight.crashed;
    const { hits, points, time } = rankPasses(run.passes);
    const record = previous && rankPasses(previous.passes);
    const trial = run.course === 'sprint' ? trialResult(run.passes, this.practice.startTime) : undefined;
    const recordTrial = trial && previous ? trialResult(previous.passes, previous.start) : undefined;
    el('ring-card').hidden = false;
    el('ring-review').hidden = !done;
    el('ring-aim').hidden = done;
    write('ring-title', this.countdown ?? (run.done ? 'Meta · ' + hits + '/' + run.rings.length
      : this.flight.crashed ? 'Impacto' : 'Aro ' + (run.passes.length + 1) + ' / ' + run.rings.length));
    if (trial) {
      const running = Math.max(0, this.flight.state.time - this.practice.startTime);
      write('ring-score', (done ? trial.total : running).toFixed(1) + ' s');
    } else {
      write('ring-score', points + ' pts');
    }
    for (let i = 0; i < this.row.children.length; i++) {
      const pass = run.passes[i];
      const mark = pass ? pass.points ? 'hit' : 'miss' : i === run.passes.length ? 'next' : '';
      const item = this.row.children[i]!;
      if (item.className !== mark) item.className = mark;
    }
    if (next && !done) {
      this.guide.show(run.course, run.passes.length);
      const p = this.flight.state.position;
      const dx = next.x - p.x, dy = next.east - p.y, dh = next.height + p.z;
      const scale = Math.max(next.radius, Math.hypot(dy, dh));
      el('ring-dot').setAttribute('transform', 'translate(' + (-dy * 20 / scale) + ' ' + (dh * 20 / scale) + ')');
      const aim = this.flight.state.velocity.x < 0 ? 'Vuelve al norte' :
        [Math.abs(dy) >= .36 ? direction(dy, 'Der.', 'Izq.') : '',
          Math.abs(dh) >= .36 ? direction(dh, 'Sube', 'Baja') : ''].filter(Boolean).join(' · ');
      write('ring-target', Math.ceil(dx) + ' m · ' + (aim || 'Centrado'));
      const pass = run.passes.at(-1);
      if (trial) {
        const split = trial.splits.at(-1);
        const misses = trial.misses === 1 ? '1 fallo' : trial.misses + ' fallos';
        write('ring-info', pass && split !== undefined
          ? 'Parcial ' + split.toFixed(1) + ' s · ' + misses
            + (trial.penalty > 0 ? ' (+' + trial.penalty + ' s)' : '')
          : 'Cruza el primer aro para el primer parcial.');
      } else write('ring-info', pass ? lastPass(pass)
        : run.course === 'level' ? 'Varía la altura con toques suaves.' : 'Anticipa el viraje hacia el aro siguiente.');
    } else {
      this.guide.hide();
      write('ring-target', courses[run.course].name + (next ? '' : ' · ' + time.toFixed(2) + ' s'));
      if (trial && !next) {
        const breakdown = trial.penalty > 0
          ? 'Total ' + trial.total.toFixed(1) + ' s (' + trial.elapsed.toFixed(1)
            + ' + ' + trial.penalty + ' s)'
          : 'Total ' + trial.total.toFixed(1) + ' s';
        write('ring-info', assisted ? breakdown + ' · Pasada asistida · Sin récord'
          : improved ? breakdown + ' · Mejor marca de la sesión'
          : recordTrial ? breakdown + ' · Récord ' + recordTrial.total.toFixed(1) + ' s'
          : breakdown + ' · Sin récord');
      } else write('ring-info', next ? 'Retrocede con Z o inicia otra pasada.' : assisted
        ? 'Pasada asistida · Sin récord' : improved ? 'Mejor pasada de la sesión'
        : record ? 'Récord · ' + record.hits + '/8 · ' + record.points + ' pts' : 'Busca el aro ámbar.');
    }
  }
}
