import { describe, expect, it } from 'vitest';

import { AppFlight } from '../../src/app/flight';
import { Assist } from '../../src/app/tutorial/assist';
import { FORWARD, quatFromAxisAngle, quatMultiply } from '../../src/core/frames';
import { FIXED_STEP_SECONDS } from '../../src/core/simulation';
import { PART_IDS, composeAircraft, factoryParts, partOptions } from '../../src/data/config/parts';
import { FieldSurface } from '../../src/render/surface';
import { Fields } from '../../src/render/fields';
import { Sky } from '../../src/render/sky';
import { airframeDimensions } from '../../src/render/geometry';
import { buildWorld } from '../../src/render/world';
import { AIRCRAFT_REGISTRY } from '../../src/data/aircraft/registry';

const start = { northM: 30, eastM: 20, heightM: 14, headingDeg: 0, airspeedMs: 13,
  tolerance: { positionM: 1, heightM: 1, headingDeg: 1, airspeedMs: 1 } };

/** Every aircraft of the garage, with each of its parts put on once. */
const fleet = AIRCRAFT_REGISTRY.flatMap(({ id, label, aircraft }) => {
  const factory = factoryParts(id);
  const options = partOptions(id);
  const changed = PART_IDS.flatMap(part => options[part].options.map(option => composeAircraft(id, { ...factory, [part]: option }).aircraft));
  return [...new Set([aircraft, ...changed])].map((each, i) => ({ label: `${label} ${i}`, aircraft: each }));
});

type Field = Parameters<Fields['select']>[0];
let fields: Fields | undefined;

function hold(aircraft: typeof fleet[number]['aircraft'], bank: number, heading: number, windy = false, field?: Field, seconds = 45) {
  const flight = new AppFlight(windy, aircraft);
  flight.startPractice('cruise', { ...start, headingDeg: heading });
  flight.state = { ...flight.state, attitude: quatMultiply(flight.state.attitude, quatFromAxisAngle(FORWARD, bank)) };
  if (field) {
    const world = fields ? undefined : buildWorld();
    if (world) fields = new Fields(world.scene, new Sky(world), new FieldSurface(world.scene));
    const { obstacles } = (fields!.select(field), fields!);
    const dimensions = airframeDimensions(aircraft);
    flight.obstacleTest = (before, after) => obstacles.contacts(before, after, dimensions, flight.damage.lost);
  }
  expect(Assist.canHold(flight)).toBe(true);
  const assist = new Assist(flight);
  let lowest = Infinity, highest = 0, farthest = 0, steepest = 0, slowest = Infinity;
  for (let i = 0; i < seconds / FIXED_STEP_SECONDS; i++) {
    flight.controls = assist.steer(flight.controls);
    flight.stepOnce();
    if (i % 25) continue;
    const r = flight.readings();
    lowest = Math.min(lowest, r.altitude);
    farthest = Math.max(farthest, Math.hypot(flight.state.position.x - 60, flight.state.position.y));
    if (i * FIXED_STEP_SECONDS > 20) {
      highest = Math.max(highest, r.altitude);
      steepest = Math.max(steepest, Math.abs(r.bank));
      slowest = Math.min(slowest, r.airspeedVs);
    }
  }
  return { crashed: flight.crashed, lowest, highest, farthest, steepest, slowest, end: flight.readings().altitude };
}

describe('the help that flies while the pilot reads', () => {
  it.each(fleet)('holds $label high, level and round the field', ({ aircraft }) => {
    for (const [bank, heading] of [[0, 0], [.7, 90], [-.7, 200]] as const) {
      const held = hold(aircraft, bank, heading);
      expect(held.crashed).toBe(false);
      expect(held.lowest).toBeGreaterThan(8);
      expect(held.end).toBeGreaterThan(27);
      expect(held.highest).toBeLessThan(45);
      expect(held.farthest).toBeLessThan(200);
      expect(held.steepest).toBeLessThan(.75);
      expect(held.slowest).toBeGreaterThan(1.15);
    }
  }, 60_000);

  it.each(AIRCRAFT_REGISTRY)('holds $label in the usual wind', ({ aircraft }) => {
    const held = hold(aircraft, 0, 0, true);
    expect(held.crashed).toBe(false);
    expect(held.lowest).toBeGreaterThan(6);
    expect(held.farthest).toBeLessThan(250);
  }, 60_000);

  it.each(['club', 'guamuchil', 'mesa'] as const)('clears everything that stands at %s', field => {
    for (const { aircraft } of AIRCRAFT_REGISTRY) for (const heading of [0, 180]) {
      expect(hold(aircraft, 0, heading, false, field, 30).crashed).toBe(false);
    }
  }, 120_000);

  it('knows when an aircraft cannot be held', () => {
    const flight = new AppFlight();
    expect(Assist.canHold(flight)).toBe(false);
    flight.startPractice('cruise', start);
    expect(Assist.canHold(flight)).toBe(true);
    const level = flight.state;
    flight.state = { ...level, attitude: quatMultiply(level.attitude, quatFromAxisAngle(FORWARD, 2)) };
    expect(Assist.canHold(flight)).toBe(false);
    flight.state = level;
    flight.setEmergency('cut');
    expect(Assist.canHold(flight)).toBe(false);
  });
});
