import { quatNormalize, type Quat, type Vec3 } from '../core/frames';
import { hasCriticalDamage } from '../core/damage';
import type { FlightState } from '../core/simulation';
import { faultNames } from './emergencies';
import type { Checkpoint } from './history';

export type Mark = { index: number; label: 'Despegue' | 'Toma' | 'Impacto' | 'Pérdida' | typeof faultNames[keyof typeof faultNames] };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function vector(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) };
}

// q and −q have the same attitude. Stay on the short arc even across ±180°.
function attitude(a: Quat, b: Quat, t: number): Quat {
  const sign = a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z < 0 ? -1 : 1;
  return quatNormalize({ w: mix(a.w, sign * b.w, t), x: mix(a.x, sign * b.x, t),
    y: mix(a.y, sign * b.y, t), z: mix(a.z, sign * b.z, t) });
}

/** The playhead owns no integrator. Only original checkpoints can be handed to rewind. */
export class ReplayTimeline {
  readonly marks: Mark[] = [];
  readonly start: number;
  readonly end: number;
  time: number;
  rate = 1;
  playing = false;
  private index = 0;

  constructor(readonly frames: readonly Checkpoint[]) {
    if (frames.length < 2) throw new Error('Se necesitan dos muestras para revisar el vuelo.');
    this.start = frames[0]!.state.time;
    this.end = frames.at(-1)!.state.time;
    this.time = this.start;
    for (let index = 1; index < frames.length; index++) {
      const previous = frames[index - 1]!.instruments;
      const frame = frames[index]!;
      if (frame.emergency !== frames[index-1]!.emergency) {
        this.marks.push({ index, label:faultNames[frame.emergency] });
      }
      if (hasCriticalDamage(frame.damage)) this.marks.push({ index, label: 'Impacto' });
      else if (previous.airborne !== frame.instruments.airborne) {
        this.marks.push({ index, label: previous.airborne ? 'Toma' : 'Despegue' });
      } else if (!previous.stalled && frame.instruments.stalled && frame.instruments.airborne) {
        this.marks.push({ index, label: 'Pérdida' });
      }
    }
    this.seek(Math.max(this.start, this.end - 5));
  }

  get current(): Checkpoint { return this.frames[this.index]!; }
  get frameIndex(): number { return this.index; }
  get atEnd(): boolean { return this.index === this.frames.length - 1; }
  // Gate crossings and wheel contact add samples between two periodic ticks.
  // The scrubber and the plots use elapsed time, independent of sample density.
  get durationMs(): number { return Math.round((this.end - this.start) * 1000); }
  get elapsedMs(): number { return Math.round((this.time - this.start) * 1000); }

  seekMs(elapsed: number): void {
    if (!Number.isFinite(elapsed)) return;
    if (elapsed >= this.durationMs) return this.seek(this.end);
    this.seek(this.start + Math.max(0, elapsed) / 1000);
    // Ignore integration roundoff at a recorded millisecond boundary.
    const next = this.frames[this.index + 1]?.state.time;
    if (next !== undefined && next - this.time < 1e-8) this.seek(next);
  }

  private position(time: number): void {
    this.time = Math.max(this.start, Math.min(this.end, time));
    while (this.index && this.current.state.time > this.time) this.index--;
    while (!this.atEnd && this.frames[this.index + 1]!.state.time <= this.time) this.index++;
  }

  seek(time: number): void {
    this.playing = false;
    this.position(time);
  }

  step(by: number): void {
    const between = by < 0 && this.time > this.current.state.time;
    const index = Math.min(this.frames.length - 1, Math.max(0, this.index + by + Number(between)));
    this.seek(this.frames[index]!.state.time);
  }

  toggle(): void {
    if (this.atEnd) this.seek(this.start);
    this.playing = !this.playing;
  }

  advance(seconds: number): void {
    if (!this.playing || !(seconds > 0)) return;
    this.position(this.time + seconds * this.rate);
    if (this.atEnd) this.playing = false;
  }

  /** Interpolation affects the rendered pose only, never the state of the live flight. */
  pose(): FlightState {
    const a = this.current.state;
    if (this.atEnd || this.time === a.time) return a;
    const b = this.frames[this.index + 1]!.state;
    const t = (this.time - a.time) / (b.time - a.time);
    return { time: this.time, position: vector(a.position, b.position, t),
      velocity: vector(a.velocity, b.velocity, t), attitude: attitude(a.attitude, b.attitude, t),
      rates: vector(a.rates, b.rates, t), thrust: mix(a.thrust, b.thrust, t),
      ...(b.leftShare === undefined ? {} : { leftShare: mix(a.leftShare ?? .5, b.leftShare, t) }),
      ...(b.flap === undefined ? {} : { flap: mix(a.flap ?? b.flap, b.flap, t) }),
      ...(b.gear === undefined ? {} : { gear: mix(a.gear ?? 1, b.gear, t) }),
      ...(a.engine === undefined ? {} : { engine: a.engine }) };
  }
}

const degrees = 180 / Math.PI;

/** Stable identifiers from the aircraft registry, never a device name or arbitrary user text. */
export function telemetryCsv(frames: readonly Checkpoint[], aircraftId: string, configuration: string): string {
  const headings = [
    'avion','configuracion','tiempo_s','norte_m','este_m','altura_cg_m','altura_rueda_m',
    'aire_kmh','suelo_kmh','ascenso_ms','rumbo_deg','alabeo_deg','cabeceo_deg','ataque_deg',
    'motor','aleron','profundidad','timon','flaps','freno','viento_norte_ms','viento_este_ms',
    'viento_abajo_ms','efecto_suelo','en_vuelo','perdida','dano_ala','dano_tren','dano_helice',
    'dano_bancada','dano_cola','gas_solicitado','aleron_solicitado','emergencia',
  ];
  const lines = [headings.join(',')];
  for (const frame of frames) {
    const { state: s, controls: c, damage: d, instruments: i } = frame;
    const values = [s.time, s.position.x, s.position.y, -s.position.z, frame.heightM, frame.speedKmh,
      3.6 * Math.hypot(s.velocity.x, s.velocity.y), -s.velocity.z, i.heading * degrees,
      i.bank * degrees, i.pitch * degrees, i.angleOfAttack * degrees, c.throttle, c.aileron,
      c.elevator, c.rudder, s.flap ?? c.flap ?? 0, frame.brakes, i.wind.x, i.wind.y, i.wind.z,
      Number(frame.wingAboveCg !== undefined), Number(i.airborne), Number(i.stalled),
      d.wing, d.gear, d.propeller, d.motorMount, d.tail, frame.commanded.throttle, frame.commanded.aileron];
    lines.push([aircraftId, configuration, ...values.map(n => Number(n.toFixed(5))),frame.emergency].join(','));
  }
  return lines.join('\r\n') + '\r\n';
}
