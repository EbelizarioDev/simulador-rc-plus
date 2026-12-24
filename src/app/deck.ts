import { hasFlaps } from '../core/aircraft';
import type { Fields } from '../render/fields';
import { pitch } from '../render/guamuchil-layout';
import { STRIP_NEAR_X, STRIP_LENGTH_M, STRIP_WIDTH_M } from '../render/world';
import type { AppFlight } from './flight';
import type { Readings } from './readings';
import type { Pilot } from './input';
import type { Checkpoint, FlightHistory } from './history';
import { appliedThrottle, faultLabel } from './emergencies';
import { EngineAlert, engineGauge, engineStatus, motorReading } from './engine-status';
import { brakeReading, flapReading, forgottenGear, gearReading } from './surface-readings';
import { hasRetracts } from '../core/gear';
import { crashText, returnLabel, reviewLabel, StrandedWatch } from './stranded';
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
  private school: boolean | undefined;
  private notice: { readonly text: string; readonly until: number } | undefined;
  private readonly engineAlert = new EngineAlert();
  private readonly watch = new StrandedWatch();
  /** Lying on the ground, unable to go on, but not destroyed. */
  stranded = false;

  constructor(pilot: () => Pilot, private fields: Fields) {
    this.sticks = new TouchSticks(element('sticks'), pilot);
    const strip = document.getElementById('strip')!;
    strip.setAttribute('x', String(-STRIP_WIDTH_M / 2));
    strip.setAttribute('y', String(-STRIP_NEAR_X - STRIP_LENGTH_M));
    strip.setAttribute('width', String(STRIP_WIDTH_M));
    strip.setAttribute('height', String(STRIP_LENGTH_M));
    // The SVG shares its dimensions with the 3D pitch, in metres.
    const shape = (id: string, values: Record<string,number>) => {
      for (const [key, value] of Object.entries(values)) element(id).setAttribute(key, String(value));
    };
    const radius = pitch.radius + pitch.trackWidth/2;
    element('map-school').setAttribute('transform', 'translate(' + pitch.z + ' ' + -pitch.x + ')');
    shape('map-oval', { x: -radius, y: -pitch.straight/2-radius, width: 2*radius,
      height: pitch.straight+2*radius, rx: radius });
    shape('map-pitch', { x: -pitch.width/2, y: -pitch.length/2, width: pitch.width, height: pitch.length });
    shape('map-half', { x1: -pitch.width/2, x2: pitch.width/2 });
    shape('map-centre', { r: pitch.circle });
    this.bind('practice-toggle', () => this.practice(element('starts').hidden));
    this.bind('touch-toggle', () => {
      this.touch = !this.touch;
      this.practice(false);
    });
  }

  /** Say something in the banner for a moment. `now` is the page's clock. */
  notify(text: string, now: number): void { this.notice = { text, until: now + 2200 }; }

  bind(id: string, action: () => void): void {
    const target = button(id);
    target.addEventListener('click', () => { target.blur(); action(); });
  }

  /**
   * A button the pilot may need with a thumb still down on a stick. A browser makes no click out of a second
   * finger, so a touch answers when it lifts from the button, and the click that may follow is ignored.
   */
  bindTouch(id: string, action: () => void): void {
    const target = button(id);
    let touched = -Infinity;
    target.addEventListener('pointerup', event => {
      if (event.pointerType !== 'touch') return;
      const { left, right, top, bottom } = target.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) return;
      touched = event.timeStamp;
      action();
    });
    target.addEventListener('click', event => {
      target.blur();
      if (event.timeStamp - touched > 700) action();
    });
  }

  practice(open: boolean): void {
    element('starts').hidden = !open;
    if (!open && element('starts').contains(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
    }
    button('practice-toggle').setAttribute('aria-expanded', String(open));
  }

  private map(flight: AppFlight, r: Readings, history: FlightHistory): void {
    if (element('radar').hidden) return;
    const { x, y } = flight.state.position;
    const school = this.fields.current === 'guamuchil';
    if (school !== this.school) {
      this.school = school;
      element('strip').setAttribute('display', school ? 'none' : 'inline');
      element('map-school').setAttribute('display', school ? 'inline' : 'none');
    }
    const centre = school ? pitch.x : STRIP_NEAR_X + STRIP_LENGTH_M / 2;
    const offset = school ? pitch.z : 0;
    const scale = 78 / Math.max(105, Math.hypot(x - centre, y - offset));
    const { north, east } = this.fields.pilotSpot;
    element('map-world').setAttribute('transform', 'scale(' + scale + ') translate(' + -offset + ' ' + centre + ')');
    element('map-pilot').setAttribute('transform',
      'translate(' + (east - offset) * scale + ' ' + (centre - north) * scale + ')');
    element('plane').setAttribute('transform',
      'translate(' + (y - offset) * scale + ' ' + (centre - x) * scale + ') rotate(' + r.heading * degrees + ')');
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
    write('range', Math.round(Math.hypot(x - north, y - east)) + ' m · piloto');
  }

  /** Optional energy reading; the warning remains independent. */
  private engine(flight: AppFlight, r: Readings): string {
    const status = engineStatus(flight);
    const gauge = engineGauge(status);
    write('energy', gauge?.detail ?? '');
    return this.engineAlert.text(status, r.time, r.airborne);
  }

  update(flight: AppFlight, r: Readings, pilot: Pilot, history: FlightHistory,
    paused: boolean, slow: boolean, lesson: boolean, now: number): void {
    if (this.notice && now >= this.notice.until) this.notice = undefined;
    if (lesson) write('attempt-time', Math.floor(r.time) + ' s');
    write('speed', (r.airspeed * 3.6).toFixed(0));
    write('height', Math.max(0, r.altitude).toFixed(1));
    write('climb', (Math.round(r.verticalSpeed * 10) / 10).toFixed(1));
    write('heading', String(Math.round(r.heading * degrees) % 360).padStart(3, '0') + '°');
    // The lever can be preset during a pause, before the next physics tick.
    const fault = flight.emergency;
    const power = Math.round(motorReading(flight, paused ? appliedThrottle(fault,pilot.throttle) : r.controls.throttle) * 100);
    const showFault = fault !== 'normal' && !lesson && !flight.crashed;
    element('emergency-alert').hidden = !showFault;
    if (showFault) {
      write('fault-label', faultLabel(fault,r.time));
      write('fault-detail', fault === 'ailerons' ? 'Timón y elevador activos'
        : 'Palanca de gas al ' + Math.round(pilot.throttle*100) + ' %');
    }
    for (const mode of ['cut','limited','ailerons','left','right'] as const) {
      if (mode === 'left' || mode === 'right') button('fault-'+mode).hidden = !flight.aircraft.twin;
      pressed('fault-'+mode, fault === mode);
      button('fault-'+mode).disabled = lesson || flight.crashed;
    }
    write('power', String(power));
    write('reading-flaps', flapReading(flight.aircraft, r.flap, paused ? pilot.flap : r.controls.flap ?? 0));
    write('reading-brakes', brakeReading(r.brakes));
    element('reading-flaps').classList.toggle('on', r.flap > 0);
    element('reading-brakes').classList.toggle('on', r.brakes > 0.001);
    element('power-bar').style.setProperty('--gas', power + '%');
    element('sky').style.transform = 'rotate(' + -r.bank + 'rad) translateY(' + r.pitch * 24 + '%)';
    element('radar').style.display = lesson ? 'none' : '';
    if (!lesson) this.map(flight, r, history);
    const warning = this.engine(flight, r);
    const stranded = lesson ? undefined : this.watch.text(flight);
    this.stranded = stranded !== undefined;
    const banner = flight.obstacle && !stranded ? 'Impacto · '+flight.obstacle
      : flight.collision ? 'Colisión entre aviones' : flight.crashed ? crashText(this.touch)
      : this.notice?.text ?? stranded ?? (paused ? 'En pausa' : warning || (forgottenGear(r) ? 'Tren arriba · Bájalo con la coma o el botón' : ''));
    element('banner').hidden = !banner;
    write('state-text', banner);
    button('respawn').hidden = lesson || !(flight.crashed || stranded);
    write('respawn', returnLabel(this.touch));
    write('review', reviewLabel(this.touch));
    // The engine's warnings are only words: the pilot is still flying.
    button('review').hidden = lesson || !history.available(flight) || (!paused && !flight.crashed);
    button('pause').disabled = flight.crashed;
    write('coach', showFault && fault === 'cut' && !r.airborne
      ? 'Motor apagado. Quita el fallo para volver a acelerar.'
      : this.touch && !pilot.gamepadActive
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
    button('gear').hidden = !hasRetracts(flight.aircraft) || flight.crashed;
    if (!button('gear').hidden) {
      write('gear-state', gearReading(r.gear, pilot.gearUp));
      pressed('gear', pilot.gearUp);
    }
    button('touch-toggle').disabled = pilot.gamepadActive;
    this.sticks.draw(pilot.throttle, this.touch && !pilot.gamepadActive && !flight.crashed);
    for (const id of ['camera','slow','precision','wind','ground-effect','cruise','final','guided-final','runway']) {
      button(id).disabled = lesson;
    }
    button('rewind').disabled = lesson || !history.available(flight);
    button('precision').disabled = lesson || pilot.gamepadActive || this.touch;
  }
}
