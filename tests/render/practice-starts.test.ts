import { describe, expect, it } from 'vitest';
import { AppFlight } from '../../src/app/flight';
import { aircraftById, PA18_ID } from '../../src/data/aircraft/registry';
import { CONFIGURATION_ENTRIES } from '../../src/data/config';
import { LandingRun } from '../../src/sim/landing-run';
import approach from '../../src/lessons/definitions/approach-and-landing.json' with { type: 'json' };
import cruise from '../../src/lessons/definitions/straight-and-level.json' with { type: 'json' };

const cub = aircraftById(PA18_ID).aircraft;
const extra = aircraftById('extra-300-2000').aircraft;

describe('free practice placements', () => {
  it('uses each aircraft’s trim in calm cruise, including all eight Ranger configurations', () => {
    for (const aircraft of [cub, extra, aircraftById('f16-64').aircraft, aircraftById('t28-1400').aircraft, aircraftById('j3-1300').aircraft, aircraftById('p51d-1450').aircraft, aircraftById('p51d-800').aircraft, ...CONFIGURATION_ENTRIES.map(e => e.aircraft)]) {
      const flight = new AppFlight(false, aircraft);
      flight.startPractice('cruise', cruise.start);
      const speed = flight.readings().airspeed;
      for (let i = 0; i < 2500; i++) flight.stepOnce();
      if (aircraft.powerplant?.kind === 'nitro') {
        // Ten seconds of fuel make it lighter, so it leaves the trim upwards by centimetres.
        expect(flight.state.position.z).toBeLessThan(-40);
        expect(flight.state.position.z).toBeGreaterThan(-40.1);
        expect(flight.readings().airspeed).toBeCloseTo(speed, 1);
        continue;
      }
      expect(flight.state.position.z).toBeCloseTo(-40, 3);
      expect(flight.readings().airspeed).toBeCloseTo(speed, 3);
    }
  });

  it('starts the jet above stall with the fan already turning on final', () => {
    const flight = new AppFlight(false, aircraftById('f16-64').aircraft);
    flight.startPractice('final', approach.start);
    expect(flight.readings().airspeed).toBeCloseTo(14);
    expect(flight.state.thrust).toBeGreaterThan(0);
  });

  it('puts the Cub on a powered final and keeps the Ranger lesson placement intact', () => {
    const flight = new AppFlight(false, cub);
    flight.startPractice('final', approach.start);
    expect(flight.controls.throttle).toBe(.15);
    const run = new LandingRun(flight.state);
    for (let i = 0; i < 2500 && !run.touchdown; i++) {
      flight.stepOnce();
      run.observe(flight.state, !flight.readings().airborne);
    }
    expect(run.hits).toBe(4);
    expect(run.touchdown?.x).toBeGreaterThan(10);
    expect(run.touchdown?.x).toBeLessThan(22);
    expect(flight.crashed).toBe(false);
    const ranger = new AppFlight();
    ranger.startPractice('final', approach.start);
    expect(ranger.controls.throttle).toBe(0);
    expect(ranger.readings().airspeed).toBe(approach.start.airspeedMs);
  });
});
