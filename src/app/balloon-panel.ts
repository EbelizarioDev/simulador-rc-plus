import { BALLOON_COUNT, type BalloonAim, type BalloonResult } from '../sim/balloons';
import { BalloonFieldView } from '../render/balloons';
import { BalloonPractice } from './balloon-practice';
import type { AppFlight } from './flight';
import type { FlightHistory } from './history';

const el = (id: string) => document.getElementById(id)!;
function write(id: string, value: string): void {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}

function recordLabel(record: BalloonResult | undefined): string {
  if (!record || record.popped === 0) return 'Mejor sesión · Sin marca';
  if (record.done) return 'Mejor sesión · ' + BALLOON_COUNT + ' / ' + BALLOON_COUNT
    + ' en ' + record.elapsed.toFixed(1) + ' s';
  return 'Mejor sesión · ' + record.popped + ' / ' + BALLOON_COUNT;
}

function direction(aim: BalloonAim): string {
  const parts: string[] = [];
  if (Math.hypot(aim.north, aim.east) >= 1) {
    if (Math.abs(aim.north) >= Math.abs(aim.east)) parts.push(aim.north > 0 ? 'al norte' : 'al sur');
    else parts.push(aim.east > 0 ? 'al este' : 'al oeste');
  }
  if (Math.abs(aim.height) >= 1) {
    parts.push(Math.abs(aim.height).toFixed(0) + ' m ' + (aim.height > 0 ? 'arriba' : 'abajo'));
  }
  return parts.join(' · ') || 'Justo ahí';
}

/** Flight overlay and the balloons in the scene share the mission's lifetime. */
export class BalloonPanel {
  readonly practice: BalloonPractice;
  readonly view = new BalloonFieldView();

  constructor(private flight: AppFlight, history: FlightHistory,
    private readonly reach: () => number = () => 0) {
    this.practice = new BalloonPractice(flight, history);
  }

  start(): void {
    this.practice.start(this.reach());
    const run = this.practice.run;
    if (!run) return;
    this.view.show(run.balloons);
    this.update();
  }

  /** Called after each physics step. Returns true when a balloon popped. */
  observe(now: number): boolean {
    const run = this.practice.run;
    const before = run ? run.pops.length : 0;
    const changed = this.practice.observe();
    if (changed && run) {
      for (let i = before; i < run.pops.length; i++) this.view.pop(run.pops[i]!.id, now);
    }
    return changed;
  }

  /** Advance the burst effects with the host's wall clock, milliseconds. */
  animate(now: number): void { this.view.animate(now); }

  rewind(): void {
    this.practice.rewind();
    const run = this.practice.run;
    if (!run) return;
    this.view.restore(run.pops.map(pop => pop.id));
    this.update();
  }

  close(): void {
    this.practice.close();
    this.view.hide();
    el('balloon-card').hidden = true;
  }

  update(): void {
    const run = this.practice.run;
    if (!run) return;
    const crashed = this.flight.crashed;
    const { popped, elapsed, done } = run.result(this.flight.state.time);
    el('balloon-card').hidden = false;
    write('balloon-title', crashed ? 'Impacto' : done ? '¡Misión cumplida!' : 'Revienta globos');
    write('balloon-live', popped + ' / ' + BALLOON_COUNT);
    write('balloon-detail', elapsed.toFixed(1) + ' s');
    write('balloon-extra', recordLabel(this.practice.best)
      + (this.practice.improved ? ' · ¡Mejor marca!' : '')
      + (this.practice.assisted ? ' · Sin récord' : ''));
    if (crashed) {
      write('balloon-target', 'Impacto · ' + popped + ' / ' + BALLOON_COUNT
        + (popped === 0 ? ' · Sin globos' : ' · Vuelve a intentarlo'));
      return;
    }
    if (done) {
      write('balloon-target', 'Misión cumplida · ' + popped + ' / ' + BALLOON_COUNT
        + ' en ' + elapsed.toFixed(1) + ' s');
      return;
    }
    const aim = run.nearest(this.flight.state);
    write('balloon-target', aim
      ? Math.round(aim.distance) + ' m · ' + direction(aim)
      : 'Busca el globo más cercano.');
  }
}
