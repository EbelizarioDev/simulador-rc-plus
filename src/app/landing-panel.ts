import { gates, targetX } from '../sim/landing-run';
import type { AppFlight } from './flight';
import { LandingPractice, type LandingResult, type LandingReport } from './landing-practice';
import type { FlightHistory } from './history';
import { LandingGuide } from '../render/landing-guide';
import { windLabel } from './weather';

const el = (id: string) => document.getElementById(id)!;
const fixed = (n: number) => n.toFixed(1);
function write(id: string, value: string): void {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}

function offset(value: number, negative: string, positive: string): string {
  if (Math.abs(value) < .05) return 'En el centro';
  return fixed(Math.abs(value)) + ' m ' + (value < 0 ? negative : positive);
}

function summary(result: LandingResult): string {
  return result.score.total + ' pts · ' + fixed(result.score.distance) + ' m al centro · ' +
    result.contact.sink.toFixed(2) + ' m/s';
}

/** Flight overlay and persistent 3D objects have the same lifetime. */
export class LandingPanel {
  readonly practice: LandingPractice;
  readonly guide = new LandingGuide();

  constructor(private flight: AppFlight, history: FlightHistory) {
    this.practice = new LandingPractice(flight, history);
  }

  start(): void {
    this.practice.start();
    this.trace();
    this.update();
  }

  rewind(): void {
    this.practice.rewind();
    this.trace();
    this.update();
  }

  private trace(): void {
    this.guide.previous(this.practice.previous?.path ?? []);
  }

  close(): void {
    this.practice.close();
    el('landing-card').hidden = true;
    this.guide.show(undefined);
  }

  update(): void {
    const { practice, flight } = this;
    const { run, report, previous } = practice;
    if (!run) return;
    const gate = gates[run.next];
    const done = !!report || flight.crashed;
    this.guide.show(done ? undefined : run.next);
    el('landing-card').hidden = false;
    el('landing-again').hidden = !done;
    el('landing-review').hidden = !practice.reviewable;
    write('landing-title', report ? 'Toma · ' + report.current.score.total + '/100'
      : flight.crashed ? 'Impacto' : gate ? 'Puerta ' + (run.next + 1) : 'Busca el centro');
    write('landing-live', run.hits + '/' + gates.length + ' puertas');
    write('landing-last', previous ? 'Anterior · ' + summary(previous) : '');
    if (report) {
      const r = report.current;
      const x = offset(r.contact.x - targetX, 'antes', 'después');
      const lateral = offset(r.contact.offset, 'izq.', 'der.');
      write('landing-detail', x + ' · ' + (lateral === 'En el centro' ? 'Sobre el eje' : lateral));
      write('landing-extra', 'Descenso ' + r.contact.sink.toFixed(2) + ' m/s · Suelo ' + fixed(r.speedKmh) + ' km/h');
    } else {
      const { x, y } = flight.state.position;
      write('landing-detail', flight.crashed ? 'Sin toma registrada'
        : gate ? 'A ' + Math.max(0, Math.ceil(gate.x - x)) + ' m · Centro a ' + fixed(gate.height) + ' m de altura'
        : 'Distancia al centro · ' + fixed(Math.hypot(targetX - x, y)) + ' m');
      write('landing-extra', '');
    }
  }
}

type Measurement = [label: string, format: (result: LandingResult) => string];

const metrics: Measurement[] = [
  ['Puntos', r => r.score.total + ' / 100'],
  ['Distancia', r => fixed(r.score.distance) + ' m'],
  ['Longitudinal', r => offset(r.contact.x - targetX, 'antes', 'después')],
  ['Lateral', r => offset(r.contact.offset, 'izq.', 'der.')],
  ['Descenso', r => r.contact.sink.toFixed(2) + ' m/s'],
  ['Suelo', r => fixed(r.speedKmh) + ' km/h'],
  ['Alabeo', r => fixed(r.bankDeg) + '°'],
  ['Viento', r => r.conditions.wind ? windLabel(r.conditions.wind) + ' · ±' +
    fixed(r.conditions.wind.gust) : 'Calma'],
  ['Efecto suelo', r => r.conditions.groundEffect ? 'Sí' : 'No'],
];

function cell(row: HTMLTableRowElement, name: 'td' | 'th', text: string): HTMLElement {
  const node = document.createElement(name);
  node.textContent = text;
  row.append(node);
  return node;
}

/** Compare at the same points along the strip even when the two speeds differ. */
export function showLandingReport(report: LandingReport | undefined, start: number,
  jump: (time: number) => void): void {
  const analysis = el('landing-analysis') as HTMLDetailsElement;
  const table = el('landing-table');
  table.replaceChildren();
  analysis.hidden = !report;
  if (!report) return;
  const { current, previous, best } = report;
  const { precision, alignment, softness } = current.score;
  analysis.open = !matchMedia('(max-width: 940px), (max-height: 660px)').matches;
  write('landing-score', 'Diana ' + precision + '/50 · Descenso ' + softness + '/30 · Puertas ' + alignment + '/20');
  write('landing-best', 'Mejor toma de la sesión con este avión · ' + best + '/100');
  const heading = document.createElement('tr');
  cell(heading, 'th', 'Primera toma');
  cell(heading, 'th', 'Actual');
  if (previous) cell(heading, 'th', 'Anterior');
  table.append(heading);
  const addRow = ([label, format]: Measurement, time?: number) => {
    const row = document.createElement('tr');
    const title = cell(row, 'th', label);
    if (time !== undefined && time >= start) {
      const go = document.createElement('button');
      go.textContent = '↗ ' + label;
      go.title = 'Ver este instante en la repetición';
      go.addEventListener('click', () => { jump(time); go.blur(); });
      title.replaceChildren(go);
    }
    cell(row, 'td', format(current));
    if (previous) cell(row, 'td', format(previous));
    table.append(row);
  };
  metrics.forEach((m, i) => addRow(m, i === 0 ? current.time : undefined));
  gates.forEach((gate, i) => {
    addRow(['P' + (i + 1) + ' · ' + fixed(gate.height) + ' m', r => {
      const cross = r.crossings[i];
      return cross ? (cross.hit ? '✓ ' : '× ') + fixed(cross.height) + ' m · ' +
        Math.round(cross.speedKmh) + ' km/h' : '—';
    }], current.crossings[i]?.time);
  });
  if (!previous) write('landing-best', 'Repite la práctica para comparar dos tomas con este avión.');
}
