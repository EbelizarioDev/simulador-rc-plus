import type { ControlInputs } from '../../core/forces';
import { trimPoint } from '../../core/trim';
import type { AppFlight } from '../flight';

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** The gentle circle's bank, radians. The fast ones lean more, to stay clear of the mesas round the desert field. */
const bankFor = (speed: number) => speed > 21 ? .62 : .46;
/** How low it may be flown, metres: over the trees and the hangars. */
const SAFE_HEIGHT = 32;
const CEILING = 70;
/** The middle of the runway. */
const CENTRE = { north: 60, east: 0 };
const GRAVITY = 9.81;

/**
 * Holds the aircraft level, high and circling the field while the pilot reads. It is no part of the flight
 * model: it moves the same sticks the pilot does, and only while the guide asks.
 */
export class Assist {
  private readonly height: number;
  private readonly turn: 1 | -1;
  private trim = 0;
  private time: number;

  constructor(private readonly flight: AppFlight) {
    const { bank, altitude } = flight.readings();
    this.height = Math.max(SAFE_HEIGHT, Math.min(CEILING, altitude));
    this.time = flight.state.time;
    // Keep turning the way it already does; from level, the way round that needs the least.
    const { position: p, velocity: v } = flight.state;
    const cross = (p.x - CENTRE.north) * v.y - (p.y - CENTRE.east) * v.x;
    this.turn = Math.abs(bank) > .2 ? (bank > 0 ? 1 : -1) : cross >= 0 ? 1 : -1;
  }

  /** Whether an aircraft in this state can be held. One that cannot is stopped instead. */
  static canHold(flight: AppFlight): boolean {
    const { airborne, bank, pitch, airspeedVs, altitude, verticalSpeed } = flight.readings();
    return airborne && !flight.crashed && !flight.propellerLost && !flight.damage.lost?.length
      && flight.emergency === 'normal' && Math.abs(bank) < 1.1 && Math.abs(pitch) < .8 && airspeedVs > 1.08
      && altitude + 1.5 * Math.min(0, verticalSpeed) > 3;
  }

  steer(controls: ControlInputs): ControlInputs {
    const { flight } = this;
    const { state, aircraft } = flight;
    const r = flight.readings();
    const dt = Math.max(0, Math.min(.05, state.time - this.time));
    this.time = state.time;
    const cruise = trimPoint(aircraft);
    const target = cruise.speedMs * 1.08;

    // Round the field: along the circle on it, bending in when wide and out when inside.
    const radius = Math.max(42, target * target / (GRAVITY * Math.tan(bankFor(target))) * 1.08);
    const north = state.position.x - CENTRE.north, east = state.position.y - CENTRE.east;
    const distance = Math.hypot(north, east);
    const course = Math.atan2(state.velocity.y, state.velocity.x);
    const wanted = Math.atan2(east, north) + this.turn * (Math.PI / 2 + Math.atan(1.6 * (distance - radius) / radius));
    const lean = this.turn * Math.atan(target * target / (GRAVITY * radius)) * Math.min(1, distance / radius);
    // Climb with the wings nearly level first.
    const steepest = r.altitude < 9 ? .25 : bankFor(target) + .1;
    const bank = clamp(lean + 1.1 * wrap(wanted - course), steepest);
    const aileron = clamp(.9 * (bank - r.bank) - .12 * state.rates.x, .6);

    const climb = clamp(.35 * (this.height - r.altitude), .1 * target);
    const slip = climb - r.verticalSpeed;
    this.trim = clamp(this.trim + .06 * slip / target * dt * 10, .25);
    const pitch = cruise.alphaRad + .9 * climb / target + .7 * slip / target + this.trim + .22 * r.bank * r.bank;
    const elevator = clamp(2.4 * (clamp(pitch, .35) - r.pitch) - .22 * state.rates.y, .7);
    const throttle = Math.max(.15, Math.min(1, cruise.throttle + .09 * (target - r.airspeed) + .5 * climb / target));
    return { ...controls, aileron, elevator, rudder: 0, throttle };
  }
}
