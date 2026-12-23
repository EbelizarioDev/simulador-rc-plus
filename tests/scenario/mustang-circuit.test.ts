/** A whole flight of the Mustang (S2 of `odd/tasks/modelos-y-presa.md`): off the strip, wheels up, round, wheels down and back on it. */
import { describe, expect, it } from 'vitest';

import { AppFlight } from '../../src/app/flight';
import { stallSpeed } from '../../src/core/aircraft';
import { hasLostPropeller } from '../../src/core/damage';
import { MUSTANG_1450_ID, MUSTANG_800_ID, aircraftById } from '../../src/data/aircraft/registry';

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** A steady hand on the sticks: it flies to points at a height and a speed, and only ever moves the controls. */
function circuit(id: string, wheels: boolean) {
  const { aircraft } = aircraftById(id), vs = stallSpeed(aircraft), flight = new AppFlight(false, aircraft);
  const legs = [[260, 0, 26], [300, 90, 26], [-60, 110, 26], [-330, 60, 20], [-250, 0, 15]] as const;
  let leg = 0, throttle = 1, touched = 0, highest = 0, fastest = 0, up = false, sum = 0;
  const seen: number[] = [];
  for (let i = 0; i < 250 * 120; i++) {
    const r = flight.readings(), { x, y } = flight.state.position;
    highest = Math.max(highest, r.altitude);
    fastest = Math.max(fastest, r.airspeed);
    const homing = leg >= legs.length;
    const [north, east, height] = homing ? [Math.max(60, x + 60), 0, Math.max(0, Math.min(15, (-15 - x) * .062))] as const : legs[leg]!;
    if (!homing && Math.hypot(north - x, east - y) < 45) leg++;
    let elevator = 0, aileron = 0, rudder = 0, flap = 0;
    if (!r.airborne && leg === 0) {
      // Straight down the strip, then ease it off.
      rudder = clamp(-2.5 * wrap(r.heading) - .1 * y, 1);
      elevator = r.airspeed > 1.15 * vs ? .35 : 0;
    } else if (!r.airborne || touched) {
      touched ||= i;
      throttle = 0;
      elevator = r.airspeed > .8 * vs ? .1 : .35;
      rudder = clamp(-2 * wrap(r.heading) - 1 * flight.state.rates.z - .05 * y, .7);
      if (r.airspeed < .15 && !r.airborne) break;
    } else {
      const speed = (homing ? 1.35 : 1.9) * vs, gap = height - r.altitude;
      throttle = Math.max(0, Math.min(1, .42 + .12 * (speed - r.airspeed) + .03 * gap));
      const flare = homing && r.altitude < 1.4;
      if (flare) throttle = 0;
      const climb = flare ? -.25 - .25 * r.altitude : clamp(.5 * gap, homing ? 1.6 : 3);
      sum = clamp(sum + .0015 * (climb - r.verticalSpeed), .5);
      elevator = clamp(.10 * (climb - r.verticalSpeed) - .16 * flight.state.rates.y + sum, .8);
      const bearing = homing ? clamp(-.03 * y, .5) : Math.atan2(east - y, north - x);
      const bank = clamp(1.4 * wrap(bearing - r.heading), .75);
      aileron = clamp(1.3 * (bank - r.bank) - .22 * flight.state.rates.x, .8);
      flap = homing && aircraft.control.flaps ? .5 : 0;
    }
    up = wheels ? leg > 0 && leg < 4 : leg > 0;
    if (leg === 2) seen.push(r.gear);
    flight.controls = { throttle, elevator, aileron, rudder, flap, ...(up ? { gearUp: true } : {}) };
    flight.brakes = touched && r.airspeed < .6 * vs ? .3 : 0;
    flight.stepOnce();
    if (flight.crashed) break;
  }
  return { flight, touched, highest, fastest, seen, readings: flight.readings(), vs };
}

describe('a circuit', () => {
  it.each([MUSTANG_1450_ID, MUSTANG_800_ID])('%s takes off, goes round and stops on its wheels without a scratch', (id) => {
    const { flight, touched, highest, fastest, seen, readings, vs } = circuit(id, true);
    expect(flight.crashed).toBe(false);
    expect(touched).toBeGreaterThan(0);
    expect(highest).toBeGreaterThan(18);
    expect(fastest).toBeGreaterThan(1.7 * vs);
    // Folded on the downwind leg, on the one that folds.
    expect(Math.min(...seen)).toBe(id === MUSTANG_1450_ID ? 0 : 1);
    expect(readings.gear).toBe(1);
    expect(readings.groundSpeed).toBeLessThan(.5);
    expect(flight.damage.gear).toBe(0);
    expect(flight.damage.lost).toBeUndefined();
    expect(hasLostPropeller(flight.damage)).toBe(false);
    // Upright and near the middle of the strip.
    expect(Math.abs(readings.bank)).toBeLessThan(.1);
    expect(Math.abs(flight.state.position.y)).toBeLessThan(8);
  });

  it('ends on the belly when the pilot forgets the wheels: no propeller, and the rest whole', () => {
    const { flight, readings } = circuit(MUSTANG_1450_ID, false);
    expect(readings.gear).toBe(0);
    expect(flight.crashed).toBe(false);
    expect(hasLostPropeller(flight.damage)).toBe(true);
    expect(flight.damage.lost).toBeUndefined();
    expect(readings.groundSpeed).toBeLessThan(.5);
  });
});
