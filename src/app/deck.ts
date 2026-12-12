import { hasFlaps } from '../core/aircraft';
import { STRIP_NEAR_X, STRIP_LENGTH_M, STRIP_WIDTH_M } from '../render/world';
import type { AppFlight } from './flight';
import type { Readings } from './readings';
import type { Pilot } from './input';
import type { Checkpoint, FlightHistory } from './history';
import { TouchSticks } from './touch';

const degrees = 180 / Math.PI;
const element = (id: string) => document.getElementById(id)!;
const button = (id: string) => element(id) as HTMLButtonElement;
function write(id: string, value: string): void {
  const target = element(id);
  if (target.textContent !== value) target.textContent = value;
}
function pressed(id: string, value: boolean): void {
  button(id).setAttribute('aria-pressed', String(value));
}

export function guidance(r: Readings, brakes: boolean, device: boolean): string {
  if (brakes && !r.airborne) return 'Suelta el freno con B antes de acelerar.';
  if (r.airborne && r.stalled) return 'Pérdida · Baja el morro para recuperar velocidad.';
  if (r.airborne) return 'Corrige con toques breves. ↑ baja el morro y ↓ lo sube.';
  if (r.controls.throttle < 0.1) return device
    ? 'Sube el acelerador para despegar.'
    : 'Pulsa T para despegar a máxima potencia.';
  if (r.airspeedVs < 1.3) return 'Mantén el rumbo con A y D mientras aceleras.';
  return 'Deja que se eleve o da un toque breve a ↓.';
}

export class FlightDeck {
  readonly sticks: TouchSticks;
  touch = matchMedia('(pointer: coarse)').matches;
  private lastPoint: Checkpoint | undefined;
  private reviewEnd: Checkpoint | undefined;
  private reviewTrack: readonly Checkpoint[] = [];
  private readonly seek = element('seek') as HTMLInputElement;

  get selected(): Checkpoint | undefined {
    return this.reviewTrack[this.seek.valueAsNumber];
  }

  private highlight(): void {
    const selected = this.selected;
    const end = this.reviewEnd;
    if (!selected || !end) return;
    const offset = (end.state.time - selected.state.time).toFixed(1);
    const height = selected.heightM.toFixed(1) + ' m';
    const speed = selected.speedKmh.toFixed(1) + ' km/h';
    write('trace-height', 'Altura ' + height);
    write('trace-speed', 'Aire ' + speed);
    write('trace-time', '−' + offset + ' s');
    this.seek.setAttribute('aria-valuetext', offset + ' s antes, ' + height + ', ' + speed);
    element('cursor').setAttribute('transform', 'translate(' + this.seek.valueAsNumber * 300 / Number(this.seek.max) + ' 0)');
    button('restore').disabled = selected === end;
  }

  private review(history: FlightHistory, visible: boolean): void {
    const panel = element('review') as HTMLDetailsElement;
    panel.hidden = !visible || history.track.length < 2;
    if (panel.hidden) {
      panel.open = false;
      this.reviewEnd = undefined;
      if (this.reviewTrack.length) this.reviewTrack = [];
      return;
    }
    if (history.track.at(-1) === this.reviewEnd) return;
    this.reviewTrack = history.track.slice();
    this.reviewEnd = this.reviewTrack.at(-1);
    const last = this.reviewTrack.length - 1;
    this.seek.max = String(last);
    this.seek.value = String(Math.max(0, last - 50));
    for (const [id, field] of [['trace-alt', 'heightM'], ['trace-vel', 'speedKmh']] as const) {
      const max = Math.max(1, ...this.reviewTrack.map(sample => sample[field]));
      element(id).setAttribute('points', this.reviewTrack.map((sample, i) =>
        (i * 300 / last).toFixed(1) + ',' + (62 - 60 * sample[field] / max).toFixed(1)).join(' '));
    }
    this.highlight();
  }

  constructor(pilot: () => Pilot) {
    this.seek.addEventListener('input', () => this.highlight());
    this.sticks = new TouchSticks(element('sticks'), pilot);
    const strip = document.getElementById('strip')!;
    strip.setAttribute('x', String(-STRIP_WIDTH_M / 2));
    strip.setAttribute('y', String(-STRIP_NEAR_X - STRIP_LENGTH_M));
    strip.setAttribute('width', String(STRIP_WIDTH_M));
    strip.setAttribute('height', String(STRIP_LENGTH_M));
    this.bind('map-toggle', () => {
      const map = element('radar');
      map.hidden = !map.hidden;
      pressed('map-toggle', !map.hidden);
    });
    this.bind('practice-toggle', () => this.practice(element('starts').hidden));
    this.bind('touch-toggle', () => {
      this.touch = !this.touch;
      this.practice(false);
    });
  }

  bind(id: string, action: () => void): void {
    const target = button(id);
    target.addEventListener('click', () => { target.blur(); action(); });
  }

  practice(open: boolean): void {
    element('starts').hidden = !open;
    button('practice-toggle').setAttribute('aria-expanded', String(open));
  }

  private map(flight: AppFlight, r: Readings, history: FlightHistory): void {
    if (element('radar').hidden) return;
    const { x, y } = flight.state.position;
    const centre = STRIP_NEAR_X + STRIP_LENGTH_M / 2;
    const scale = 78 / Math.max(110, Math.hypot(x - centre, y));
    element('map-world').setAttribute('transform', 'scale(' + scale + ') translate(0 ' + centre + ')');
    element('plane').setAttribute('transform',
      'translate(' + y * scale + ' ' + (centre - x) * scale + ') rotate(' + r.heading * degrees + ')');
    if (this.lastPoint !== history.track.at(-1)) {
      this.lastPoint = history.track.at(-1);
      element('trail').setAttribute('points', history.track.map(({ state }) =>
        state.position.y.toFixed(1) + ',' + (-state.position.x).toFixed(1)).join(' '));
    }
    element('wind-info').hidden = !flight.windOn;
    if (flight.windOn) {
      element('wind-arrow').style.transform = 'rotate(' + Math.atan2(r.wind.y, r.wind.x) + 'rad)';
      write('wind-speed', Math.hypot(r.wind.x, r.wind.y).toFixed(1) + ' m/s');
    }
    write('range', Math.round(Math.hypot(x, y)) + ' m · origen');
  }

  update(flight: AppFlight, r: Readings, pilot: Pilot, history: FlightHistory,
    paused: boolean, slow: boolean, lesson: boolean): void {
    if (lesson) write('attempt-time', Math.floor(r.time) + ' s');
    write('speed', (r.airspeed * 3.6).toFixed(0));
    write('height', Math.max(0, r.altitude).toFixed(1));
    write('climb', (Math.round(r.verticalSpeed * 10) / 10).toFixed(1));
    write('heading', String(Math.round(r.heading * degrees) % 360).padStart(3, '0') + '°');
    // The lever can be preset during a pause, before the next physics tick.
    const power = Math.round((paused ? pilot.throttle : r.controls.throttle) * 100);
    write('power', String(power));
    element('power-bar').style.setProperty('--gas', power + '%');
    element('sky').style.transform = 'rotate(' + -r.bank + 'rad) translateY(' + r.pitch * 24 + '%)';
    element('radar').style.display = lesson ? 'none' : '';
    if (!lesson) this.map(flight, r, history);
    const banner = flight.crashed ? 'Impacto · Z para retroceder o R para reiniciar'
      : paused ? 'En pausa' : '';
    element('banner').hidden = !banner;
    write('state-text', banner);
    this.review(history, !!banner && !lesson);
    button('pause').disabled = flight.crashed;
    write('coach', this.touch && !pilot.gamepadActive
      ? 'Izquierda: potencia y timón. Derecha: tira para subir, empuja para bajar.'
      : guidance(r, pilot.brakesOn, pilot.gamepadActive));
    write('wind', flight.windOn ? 'Viento · ' + r.windSpeed.toFixed(1) + ' m/s' : 'Viento · sin viento');
    write('pause', paused ? '▶ Continuar' : 'Ⅱ Pausa');
    pressed('pause', paused);
    pressed('slow', slow);
    pressed('precision', pilot.precision);
    pressed('wind', flight.windOn);
    pressed('ground-effect', flight.wingAboveCg !== undefined);
    pressed('touch-toggle', this.touch);
    pressed('brake', pilot.brakesOn);
    pressed('flap', pilot.flap > 0);
    button('flap').hidden = !hasFlaps(flight.aircraft);
    button('touch-toggle').disabled = pilot.gamepadActive;
    this.sticks.draw(pilot.throttle, this.touch && !pilot.gamepadActive && !flight.crashed);
    for (const id of ['camera','slow','precision','wind','ground-effect','cruise','final','runway','map-toggle']) {
      button(id).disabled = lesson;
    }
    button('rewind').disabled = lesson || !history.available(flight);
  }
}
