import type { LimboRecord } from '../sim/limbo';
import { LimboBar } from '../render/limbo-bar';
import { LimboPractice } from './limbo-practice';
import type { AppFlight } from './flight';
import type { FlightHistory } from './history';

const el = (id: string) => document.getElementById(id)!;
function write(id: string, value: string): void {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}

function recordLabel(record: LimboRecord | undefined): string {
  if (!record || record.cleared === 0) return 'Mejor sesión · Sin marca';
  const levels = record.cleared === 1 ? '1 nivel' : record.cleared + ' niveles';
  const clearance = record.lastClearance === undefined ? '' : ' · ' + record.lastClearance.toFixed(1) + ' m';
  return 'Mejor sesión · ' + levels + clearance;
}

/** Flight overlay and the physical gate share the limbo mission's lifetime. */
export class LimboPanel {
  readonly practice: LimboPractice;
  readonly bar: LimboBar;

  constructor(private flight: AppFlight, history: FlightHistory,
    obstaclesChanged: () => void = () => {},
    private readonly halfHeight: () => number = () => 0) {
    this.practice = new LimboPractice(flight, history);
    this.bar = new LimboBar(obstaclesChanged);
  }

  start(): void {
    this.practice.start(this.halfHeight());
    this.bar.show(this.practice.run!.barHeight);
    this.update();
  }

  /** Place the next, lower level after the aircraft has been repositioned. */
  nextLevel(): void {
    if (!this.practice.run) return;
    this.practice.reposition();
    this.bar.show(this.practice.run.barHeight);
    this.update();
  }

  rewind(): void {
    this.practice.rewind();
    if (this.practice.run) this.bar.show(this.practice.run.barHeight);
    this.update();
  }

  close(): void {
    this.practice.close();
    this.bar.hide();
    el('limbo-card').hidden = true;
  }

  update(): void {
    const run = this.practice.run;
    if (!run) return;
    const crashed = this.flight.crashed;
    const failed = run.done;
    const awaiting = this.practice.awaitingNext;
    el('limbo-card').hidden = false;
    write('limbo-title', crashed ? 'Impacto' : failed ? 'Fallo'
      : awaiting ? 'Nivel superado' : 'Nivel ' + (run.level + 1));
    write('limbo-live', 'Barra ' + run.barHeight.toFixed(1) + ' m');
    write('limbo-detail', run.lastClearance === undefined ? 'Sin paso todavía'
      : 'Último margen · ' + run.lastClearance.toFixed(1) + ' m');
    write('limbo-extra', recordLabel(this.practice.best)
      + (this.practice.improved ? ' · ¡Mejor marca!' : '')
      + (this.practice.assisted ? ' · Sin récord' : ''));
    let hint: string;
    if (crashed) hint = 'Tocaste la barra · El avión se rompió';
    else if (failed) hint = run.last?.reason === 'outside'
      ? 'Pasaste fuera de los postes' : 'Pasaste por encima de la barra';
    else if (awaiting) hint = 'Preparando la barra de ' + run.barHeight.toFixed(1) + ' m...';
    else hint = 'Pasa entre los postes y por debajo de la barra.';
    write('limbo-last', hint);
  }
}
