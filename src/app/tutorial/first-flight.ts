import type { AppFlight } from '../flight';
import type { ControlInputs } from '../../core/forces';
import { FORWARD, quatFromAxisAngle, quatMultiply } from '../../core/frames';
import type { CameraMode } from '../../render/cameras';
import { ORIGIN } from '../start-points';

/** What the tutorials may read and move of the page's flight. */
export interface Cockpit {
  readonly flight: AppFlight;
  controls(): ControlInputs;
  setThrottle(position: number): void;
  /** Put the aircraft somewhere with the sticks centred. The flight keeps its lever when none is given. */
  put(place: (flight: AppFlight) => void, throttle?: number): void;
  paused: boolean;
  /** Gentle keyboard and sticks. */
  soft: boolean;
  wind: boolean;
  camera: CameraMode;
  /** Keep «Volver a la pista» in sight. */
  offerReturn: boolean;
  /** Broken or on its back, unable to go on. */
  readonly stranded: boolean;
  pilotSpot(): { readonly north: number; readonly east: number };
}

export type Outcome = 'wait' | 'done' | 'again';

const HALF_TURN = 170 * Math.PI / 180;
/** From here the runway has run out, metres. */
const RUNWAY_END = 165;
const RUNWAY_SIDE = 45;
/** Farther than this the aircraft is hard to see, metres. */
const FAR = 280;
const ON_THE_GROUND = ['sticks', 'throttle', 'steer', 'lift'];
const LEVEL_SECONDS = 3;

/**
 * The first flight's eight steps: where each one starts and what completes it. Everything it borrows from
 * the pilot (wind, softness, camera) is given back by `end`.
 */
export class FirstFlight {
  private readonly own: { wind: boolean; soft: boolean; camera: CameraMode };
  private step = 'sticks';
  private generation = 0;
  private since: number | undefined;
  private heading = 0;
  private turned = 0;
  private used = false;
  private stopped = false;
  private broken = 0;

  constructor(private readonly cockpit: Cockpit) {
    this.own = { wind: cockpit.wind, soft: cockpit.soft, camera: cockpit.camera };
    cockpit.wind = false;
    cockpit.soft = true;
    cockpit.camera = 'chase';
    this.place();
  }

  enter(step: string): void {
    this.step = step;
    this.since = undefined;
    this.turned = 0;
    this.heading = this.cockpit.flight.readings().heading;
    this.used = this.stopped = false;
    this.broken = 0;
    this.cockpit.offerReturn = step === 'rescue';
    // The reversal is only seen from where the pilot stands.
    const camera = step === 'towards' ? 'pilot-station' : 'chase';
    if (this.cockpit.camera !== camera && (step === 'towards' || step === 'rescue')) this.cockpit.camera = camera;
    if (step === 'towards') this.place();
  }

  /** This step from its start: on the runway, or in the air once the pilot has flown. */
  again(): void {
    this.enter(this.step);
    if (this.step !== 'towards') this.place();
  }

  private place(): void {
    const { cockpit, step } = this;
    if (ON_THE_GROUND.includes(step)) {
      // The lever is where the earlier steps left it.
      cockpit.put(flight => flight.restAt(ORIGIN), step === 'steer' || step === 'lift' ? 1 : 0);
    } else {
      const spot = cockpit.pilotSpot();
      cockpit.put(flight => {
        const towards = step === 'towards';
        const away = Math.min(190, Math.max(95, 8 * flight.readings().stallSpeedMs * 1.6));
        flight.startPractice('cruise', {
          northM: towards ? spot.north + away : -40, eastM: spot.east + 22, heightM: 34,
          headingDeg: towards ? 180 : 0, airspeedMs: 13, tolerance: { positionM: 1, heightM: 1, headingDeg: 1, airspeedMs: 1 },
        });
        // One wing down, on the side that takes it away from the pilot.
        if (towards) flight.state = { ...flight.state, attitude: quatMultiply(flight.state.attitude, quatFromAxisAngle(FORWARD, -.28)) };
      });
    }
    this.generation = cockpit.flight.generation;
    this.heading = cockpit.flight.readings().heading;
  }

  private lasting(good: boolean, seconds: number): boolean {
    const { time } = this.cockpit.flight.state;
    if (!good || this.since === undefined || time < this.since) this.since = good ? time : undefined;
    return this.since !== undefined && time - this.since >= seconds;
  }

  /** Once per frame, with the wall seconds since the last one. Not called while the pilot reads. */
  advance(dt: number): Outcome {
    const { cockpit, step } = this;
    const { flight } = cockpit;
    if (step === 'bravo') return 'wait';
    // R or a rewind: the same step, from its start.
    if (flight.generation !== this.generation) {
      this.again();
      return 'wait';
    }
    if (flight.crashed || cockpit.stranded) {
      // Let him see what happened first.
      this.broken += dt;
      return this.broken > 1.3 ? 'again' : 'wait';
    }
    const r = flight.readings();
    const { position: p, velocity: v } = flight.state;
    if (ON_THE_GROUND.includes(step)) {
      if (r.altitude < 1 && (p.x > RUNWAY_END || p.x < -40 || Math.abs(p.y) > RUNWAY_SIDE)) return 'again';
    } else {
      const { north, east } = cockpit.pilotSpot();
      if (Math.hypot(p.x - north, p.y - east) > FAR) return 'again';
      if (r.altitude < .05) {
        this.broken += dt;
        if (this.broken > 2) return 'again';
      } else this.broken = 0;
    }
    return this.complete(r, p, v) ? 'done' : 'wait';
  }

  private complete(r: ReturnType<AppFlight['readings']>, p: { x: number; y: number }, v: { x: number; y: number }): boolean {
    const { cockpit } = this;
    const lever = cockpit.controls();
    switch (this.step) {
      case 'throttle': return lever.throttle > .8;
      case 'steer': return r.airspeedVs > 1.15 || r.altitude > 1;
      case 'lift': return r.altitude >= 10;
      case 'level':
        return this.lasting(lever.throttle < .72 && Math.abs(r.bank) < .3
          && Math.abs(r.verticalSpeed) < Math.max(1.5, .12 * r.airspeed), LEVEL_SECONDS);
      case 'turn': {
        const change = Math.atan2(Math.sin(r.heading - this.heading), Math.cos(r.heading - this.heading));
        this.heading = r.heading;
        // Upside down the compass jumps half a turn: that was no turn.
        if (Math.abs(change) < 1) this.turned += change;
        return Math.abs(this.turned) >= HALF_TURN && Math.abs(r.bank) < 1.4;
      }
      case 'towards': {
        if (Math.abs(lever.aileron) > .1) this.used = true;
        const { north, east } = cockpit.pilotSpot();
        const dx = north - p.x, dy = east - p.y;
        const closing = (dx * v.x + dy * v.y) / (Math.hypot(dx, dy) * Math.hypot(v.x, v.y) || 1);
        if (closing < 0) {
          // It has gone by. Bring it back for another try.
          this.again();
          return false;
        }
        return this.lasting(this.used && Math.abs(r.bank) < .14, .8);
      }
      case 'rescue':
        if (cockpit.paused) this.stopped = true;
        return this.stopped && !cockpit.paused && r.airborne;
      default: return false;
    }
  }

  /** Give back what was borrowed. `here`: the pilot is still in this flight. */
  end(here: boolean): void {
    const { cockpit, own } = this;
    cockpit.wind = own.wind;
    cockpit.soft = own.soft;
    cockpit.offerReturn = false;
    if (here && cockpit.camera !== own.camera) cockpit.camera = own.camera;
  }
}

