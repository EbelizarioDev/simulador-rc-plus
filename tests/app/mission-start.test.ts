import { describe, expect, it } from 'vitest';

import { AppFlight } from '../../src/app/flight';
import { missionPlacement } from '../../src/app/mission-start';
import { trimPoint } from '../../src/core/trim';
import { PA18_ID, RANGER_1800_ID, RANGER_850_ID, RANGER_ID, aircraftById } from '../../src/data/aircraft/registry';
import { composeAircraft } from '../../src/data/config/parts';
import approach from '../../src/lessons/definitions/approach-and-landing.json' with { type: 'json' };

const START = { northM: -92, airspeedMs: 13.5, throttle: 0.5 };

describe('where a mission starts an aircraft', () => {
  it('uses the table for a factory aircraft and keeps the rest of the start', () => {
    expect(missionPlacement(START, aircraftById(RANGER_850_ID).aircraft, 12.4)).toEqual({ ...START, airspeedMs: 12.4 });
    expect(missionPlacement(START, aircraftById(RANGER_ID).aircraft, undefined)).toEqual(START);
  });

  it('starts one with other parts at its own level flight, not at the factory speed', () => {
    for (const parts of [{ power: 'nitro' }, { structure: 'balsa' }] as const) {
      const { aircraft } = composeAircraft(RANGER_ID, parts);
      const { speedMs, throttle } = trimPoint(aircraft);
      expect(missionPlacement(START, aircraft, 13.5)).toEqual({ ...START, airspeedMs: speedMs, throttle });
    }
  });
});

describe('the guided final', () => {
  const touchdown = (aircraft: AppFlight['aircraft']) => {
    const flight = new AppFlight(false, aircraft);
    flight.startPractice('final', approach.start);
    const start = { speed: flight.state.velocity.x, throttle: flight.commanded.throttle };
    while (flight.state.time < 40 && !flight.crashed && flight.readings().airborne) flight.stepOnce();
    return { ...start, north: flight.state.position.x };
  };

  it('is unchanged for the factory Ranger and the factory Cub', () => {
    expect(touchdown(aircraftById(RANGER_ID).aircraft)).toMatchObject({ speed: 11, throttle: 0 });
    expect(touchdown(aircraftById(PA18_ID).aircraft)).toMatchObject({ speed: 14, throttle: 0.15 });
  });

  it('lets the heavier versions and the nitro ones reach the strip with the stick alone', () => {
    // The strip begins 30 m south of the origin.
    for (const aircraft of [
      aircraftById(RANGER_1800_ID).aircraft,
      composeAircraft(RANGER_ID, { power: 'nitro' }).aircraft,
      composeAircraft(PA18_ID, { power: 'nitro' }).aircraft,
      composeAircraft(RANGER_1800_ID, { power: 'nitro' }).aircraft,
    ]) expect(touchdown(aircraft).north).toBeGreaterThan(-15);
  });
});
