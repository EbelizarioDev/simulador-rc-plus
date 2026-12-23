import type { Scene } from 'three';
import { RaceRun, RACE_LAPS, raceCountdownLabel, raceProgress, type RaceStage } from '../sim/race';
import { RaceCourseView } from '../render/race-course';
import type { AppFlight } from './flight';
import type { Place } from './start-points';

export type RaceStatus = 'idle' | 'countdown' | 'racing' | 'finished';

export interface RaceResult {
  readonly seat: number;
  readonly name: string;
  readonly color: number;
  readonly laps: number;
  readonly timeMs: number | null;
  readonly status: 'racing' | 'finished' | 'dnf';
  readonly reason?: string;
}

export interface RaceState {
  readonly status: RaceStatus;
  readonly startAt: number;
  readonly laps: number;
  readonly results: readonly RaceResult[];
}

export interface RacePilot {
  readonly seat: number;
  readonly name: string;
  readonly color: number;
  readonly pose: number[] | null;
}

export interface RaceRoom {
  readonly seat: number;
  /** This pilot's place on the grid. */
  readonly place: Place;
  readonly pilots: readonly RacePilot[];
}

export interface RaceReport {
  readonly kind: 'lap' | 'finish' | 'dnf';
  readonly laps: number;
  readonly timeMs?: number;
  readonly reason?: string;
}

export interface RaceHooks {
  place(at: Place): void;
  hold(): void;
  release(): void;
  report(report: RaceReport): Promise<void>;
}

const el = (id: string) => document.getElementById(id)!;
function write(id: string, value: string): void {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}
const formatMs = (ms: number): string => (ms / 1000).toFixed(1) + ' s';

function stageHint(stage: RaceStage | undefined): string {
  if (stage === 'south') return 'Rodea el pilón sur';
  if (stage === 'finish') return 'Cruza la meta hacia el norte';
  return 'Rodea el pilón norte';
}

/** The room's race: renders the course, holds the grid during the synchronized
 * countdown, observes the physics samples and reports laps, finish and DNF to
 * the server through the room's existing session. */
export class RaceClient {
  private readonly view: RaceCourseView;
  private race: RaceState | undefined;
  private room: RaceRoom | undefined;
  private run: RaceRun | undefined;
  private trackedStartAt = 0;
  private session = false;
  private prepared = false;
  private released = false;
  private localFinished = false;
  private localDnf = false;
  private totalLaps = RACE_LAPS;
  private startAt = 0;
  private lapStartedAt = 0;
  private finishTimeMs: number | undefined;
  private pending: RaceReport[] = [];
  private sending = false;
  private lastAttempt = Number.NEGATIVE_INFINITY;
  private lastServerNow = 0;
  private now = 0;
  private resultsKey = '';

  constructor(scene: Scene, private readonly flight: AppFlight,
    private readonly hooks: RaceHooks, obstaclesChanged: () => void) {
    this.view = new RaceCourseView(scene, obstaclesChanged);
  }

  /** True while this pilot is still flying the active race. */
  get active(): boolean {
    return this.session && this.prepared && !this.localFinished && !this.localDnf;
  }

  /** Z is disabled while this pilot's race is under way. */
  get blocksRewind(): boolean {
    if (!this.session || !this.race || !this.prepared || this.localFinished || this.localDnf) return false;
    return this.race.status === 'countdown' || this.race.status === 'racing';
  }

  /** True while the synchronized countdown is holding the grid. */
  get countdown(): boolean {
    if (!this.session || !this.race) return false;
    return this.race.status === 'countdown' && this.lastServerNow < this.startAt;
  }

  receive(race: RaceState | undefined, room: RaceRoom, serverNow: number): void {
    this.room = room;
    this.lastServerNow = serverNow;
    if (!race || race.status === 'idle') {
      this.race = race;
      this.resetSession();
      return;
    }
    this.race = race;
    if (race.startAt !== this.trackedStartAt) {
      this.resetSession();
      this.trackedStartAt = race.startAt;
      this.startAt = race.startAt;
      this.totalLaps = race.laps;
      this.session = race.status === 'countdown' || race.status === 'racing';
    }
    const own = race.results.find(result => result.seat === room.seat);
    if (own && this.pending.length) {
      this.pending = this.pending.filter(report => {
        if (own.status === 'finished' && report.kind !== 'dnf') return false;
        if (own.status === 'dnf' && report.kind === 'dnf') return false;
        return !(report.kind === 'lap' && report.laps <= own.laps);
      });
    }
    if (race.status === 'finished' && this.prepared && !this.localFinished && !this.localDnf) {
      this.localDnf = true;
    }
  }

  private resetSession(): void {
    this.view.hide();
    this.session = false;
    this.prepared = false;
    this.released = false;
    this.localFinished = false;
    this.localDnf = false;
    this.run = undefined;
    this.pending = [];
    this.finishTimeMs = undefined;
    this.trackedStartAt = 0;
    this.resultsKey = '';
    const card = document.getElementById('race-card');
    const table = document.getElementById('race-results');
    if (card) card.hidden = true;
    if (table) {
      table.hidden = true;
      table.replaceChildren();
    }
  }

  tick(now: number, serverNow: number): void {
    this.now = now;
    this.lastServerNow = serverNow;
    const race = this.race;
    if (!race || race.status === 'idle') return;
    const active = race.status === 'countdown' || race.status === 'racing';
    if (this.session && active && !this.prepared) this.prepare();
    if (this.prepared && !this.released) {
      if (race.status === 'countdown' && serverNow < this.startAt) {
        this.hooks.hold();
      } else if (race.status === 'racing' || serverNow >= this.startAt) {
        this.release();
      }
    }
    if (active && this.prepared) {
      this.view.show();
      if (this.released && !this.localFinished && !this.localDnf && this.flight.crashed) {
        this.reportDnf('impacto');
      }
    } else {
      this.view.hide();
      if (race.status === 'finished' && this.prepared && !this.localFinished && !this.localDnf) {
        this.localDnf = true;
      }
    }
    this.flush();
    this.render(race, serverNow);
  }

  private prepare(): void {
    if (!this.room) return;
    this.prepared = true;
    this.released = false;
    this.localFinished = false;
    this.localDnf = false;
    this.finishTimeMs = undefined;
    this.lapStartedAt = this.startAt;
    this.hooks.place(this.room.place);
    this.run = new RaceRun(this.flight.state, this.totalLaps);
    this.view.show();
    this.hooks.hold();
  }

  private release(): void {
    if (this.released) return;
    this.released = true;
    this.lapStartedAt = this.startAt;
    this.hooks.release();
  }

  /** Called after each fixed physics step. */
  observe(): void {
    if (!this.prepared || !this.released || this.localFinished || this.localDnf || !this.run) return;
    const race = this.race;
    if (!race || (race.status !== 'countdown' && race.status !== 'racing')) return;
    if (this.lastServerNow < this.startAt) return;
    const flight = this.flight;
    if (flight.crashed) {
      this.reportDnf('impacto');
      return;
    }
    const lap = this.run.observe(flight.state);
    if (!lap) return;
    const elapsedMs = Math.max(0, Math.round(
      this.lastServerNow - this.startAt - (flight.state.time - lap.time) * 1000,
    ));
    this.lapStartedAt = this.startAt + elapsedMs;
    if (this.run.done) {
      this.localFinished = true;
      this.finishTimeMs = elapsedMs;
      this.queue({ kind: 'finish', laps: this.run.completed, timeMs: elapsedMs });
    } else {
      this.queue({ kind: 'lap', laps: lap.lap, timeMs: elapsedMs });
    }
  }

  private reportDnf(reason: string): void {
    if (!this.prepared || this.localDnf || this.localFinished) return;
    this.localDnf = true;
    this.queue({ kind: 'dnf', laps: this.run?.completed ?? 0, reason });
  }

  private queue(report: RaceReport): void {
    if (this.pending.some(item => item.kind === report.kind && item.laps === report.laps)) return;
    this.pending.push(report);
  }

  private flush(): void {
    if (this.sending || !this.pending.length) return;
    if (this.now - this.lastAttempt < 400) return;
    const report = this.pending[0]!;
    this.sending = true;
    this.lastAttempt = this.now;
    void this.hooks.report(report).then(() => {
      const index = this.pending.indexOf(report);
      if (index >= 0) this.pending.splice(index, 1);
    }).catch(() => {}).finally(() => { this.sending = false; });
  }

  private positionText(race: RaceState, total: number): string {
    const room = this.room;
    if (!room) return '';
    const standings = room.pilots.map(pilot => {
      if (pilot.seat === room.seat) {
        const state = this.flight.state;
        const pose = [
          state.position.x, state.position.y, state.position.z,
          0, 0, 0, 1, 0,
          state.velocity.x, state.velocity.y, state.velocity.z, 0, 0,
        ];
        return { seat: pilot.seat, progress: raceProgress(this.run?.completed ?? 0, pose) };
      }
      const result = race.results.find(item => item.seat === pilot.seat);
      return {
        seat: pilot.seat,
        progress: result?.status === 'dnf' ? -1 : raceProgress(result?.laps ?? 0, pilot.pose),
      };
    });
    standings.sort((a, b) => b.progress - a.progress || a.seat - b.seat);
    const index = standings.findIndex(item => item.seat === room.seat);
    return index < 0 ? '' : 'Posición estimada · ' + (index + 1) + '/' + standings.length;
  }

  private render(race: RaceState, serverNow: number): void {
    const card = el('race-card');
    if (race.status === 'idle') {
      card.hidden = true;
      return;
    }
    const showCard = this.prepared || this.session || race.status === 'finished';
    if (!showCard) {
      card.hidden = true;
      return;
    }
    card.hidden = false;
    const total = race.laps || this.totalLaps;
    const countdown = race.status === 'countdown' && serverNow < this.startAt;
    const racing = race.status === 'racing' || (race.status === 'countdown' && serverNow >= this.startAt);
    let title = 'Carrera';
    let live = '';
    let detail = '';
    let extra = '';
    if (countdown) {
      title = raceCountdownLabel(this.startAt - serverNow) ?? '5';
      live = 'Salida sincronizada';
      detail = 'Motores cerrados · espera la salida';
      extra = 'En parrilla';
    } else if (this.localDnf) {
      title = 'Impacto · Fuera de carrera';
      live = 'DNF';
      detail = 'Puedes volver a la pista, pero quedas fuera';
      extra = '';
    } else if (this.localFinished) {
      title = '¡Meta!';
      live = this.finishTimeMs === undefined ? '' : formatMs(this.finishTimeMs);
      detail = race.status === 'finished' ? 'Resultados' : 'Esperando al resto de pilotos';
      extra = race.status === 'finished' ? '' : this.positionText(race, total);
    } else if (race.status === 'finished') {
      title = 'Resultados';
      live = '';
      detail = 'Carrera terminada';
      extra = '';
    } else if (racing) {
      const completed = this.run?.completed ?? 0;
      title = 'Vuelta ' + Math.min(completed + 1, total) + '/' + total;
      live = (Math.max(0, serverNow - this.lapStartedAt) / 1000).toFixed(1) + ' s';
      detail = this.run ? stageHint(this.run.nextStage) : 'Carrera en marcha';
      extra = this.positionText(race, total);
    }
    write('race-title', title);
    write('race-live', live);
    write('race-detail', detail);
    write('race-extra', extra);
    this.renderResults(race, total, race.status === 'finished');
  }

  private renderResults(race: RaceState, total: number, show: boolean): void {
    const table = el('race-results');
    if (!show) {
      if (!table.hidden) {
        table.hidden = true;
        table.replaceChildren();
        this.resultsKey = '';
      }
      return;
    }
    const key = JSON.stringify(race.results);
    table.hidden = false;
    if (key === this.resultsKey) return;
    this.resultsKey = key;
    table.replaceChildren();
    const head = document.createElement('thead');
    const headRow = document.createElement('tr');
    for (const label of ['Piloto', 'Tiempo']) {
      const th = document.createElement('th');
      th.textContent = label;
      headRow.append(th);
    }
    head.append(headRow);
    table.append(head);
    const body = document.createElement('tbody');
    for (const result of race.results) {
      const row = document.createElement('tr');
      const name = document.createElement('td');
      name.textContent = result.name;
      const time = document.createElement('td');
      time.textContent = result.status === 'finished' && result.timeMs !== null
        ? formatMs(result.timeMs)
        : result.status === 'dnf' ? 'DNF' : result.laps + '/' + total;
      row.append(name, time);
      body.append(row);
    }
    table.append(body);
  }
}
