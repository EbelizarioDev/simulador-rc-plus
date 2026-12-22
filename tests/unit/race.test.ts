import { describe, expect, it } from 'vitest';
import { vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';
import {
  RACE_LAPS,
  RACE_LINE_HALF_WIDTH,
  RACE_NORTH_PYLON_X,
  RACE_REWIND,
  RACE_SOUTH_PYLON_X,
  RACE_START_NORTH_M,
  RACE_START_X,
  RaceRun,
  lapProgress,
  raceCountdownLabel,
  raceProgress,
} from '../../src/sim/race';

const at = (north: number, east: number, time: number, northVelocity = 0): FlightState =>
  initialState({ position: vec3(north, east, -20), velocity: vec3(northVelocity, 0, 0), time });

describe('race course constants', () => {
  it('pins three laps, the start line across the runway and both turn pylons', () => {
    expect(RACE_LAPS).toBe(3);
    expect(RACE_START_X).toBe(0);
    expect(RACE_LINE_HALF_WIDTH).toBe(25);
    expect(RACE_NORTH_PYLON_X).toBe(170);
    expect(RACE_SOUTH_PYLON_X).toBe(-50);
    expect(RACE_START_NORTH_M).toBe(-12);
    expect(RACE_REWIND).toBe('disabled');
  });
});

describe('race countdown', () => {
  it('shows 5-4-3-2-1-¡Ya! for the synchronized five second start', () => {
    expect(raceCountdownLabel(5001)).toBeUndefined();
    expect(raceCountdownLabel(5000)).toBe('5');
    expect(raceCountdownLabel(4001)).toBe('5');
    expect(raceCountdownLabel(4000)).toBe('4');
    expect(raceCountdownLabel(3000)).toBe('3');
    expect(raceCountdownLabel(2000)).toBe('2');
    expect(raceCountdownLabel(1000)).toBe('1');
    expect(raceCountdownLabel(1)).toBe('1');
    expect(raceCountdownLabel(0)).toBe('¡Ya!');
    expect(raceCountdownLabel(-999)).toBe('¡Ya!');
    expect(raceCountdownLabel(-1000)).toBeUndefined();
  });
});

describe('race laps', () => {
  it('counts a lap only after rounding the north pylon, then the south pylon, and crossing the line northbound', () => {
    const run = new RaceRun(at(-12, 0, 0));
    // The opening takeoff crosses the line but has not reached either pylon.
    expect(run.observe(at(20, 0, 1))).toBeUndefined();
    // North pylon, then south pylon, in order.
    expect(run.observe(at(175, 0, 2))).toBeUndefined();
    expect(run.observe(at(-55, 0, 3))).toBeUndefined();
    // Interpolated crossing: x from -5 to +5 in one second crosses at t = 0.5.
    expect(run.observe(at(-5, 8, 10))).toBeUndefined();
    const lap = run.observe(at(5, 8, 11));
    expect(lap?.lap).toBe(1);
    expect(lap?.time).toBeCloseTo(10.5, 10);
    expect(run.completed).toBe(1);
    expect(run.done).toBe(false);
  });

  it('does not count cutting the course, wrong-way crossings or crossings outside the line', () => {
    // Turn back after takeoff without reaching the north pylon.
    const short = new RaceRun(at(-12, 0, 0));
    short.observe(at(20, 0, 1));
    short.observe(at(-10, 0, 2));
    expect(short.observe(at(5, 0, 3))).toBeUndefined();
    expect(short.completed).toBe(0);

    // Reach the north pylon but skip the south pylon.
    const noSouth = new RaceRun(at(-12, 0, 0));
    noSouth.observe(at(175, 0, 1));
    noSouth.observe(at(-40, 0, 2));
    expect(noSouth.observe(at(5, 0, 3))).toBeUndefined();
    expect(noSouth.completed).toBe(0);

    // Reach the south pylon first: no north pylon in this lap.
    const noNorth = new RaceRun(at(-12, 0, 0));
    noNorth.observe(at(-55, 0, 1));
    noNorth.observe(at(5, 0, 2));
    expect(noNorth.completed).toBe(0);

    // Southbound crossing of the start line never counts.
    const southbound = new RaceRun(at(-12, 0, 0));
    southbound.observe(at(175, 0, 1));
    southbound.observe(at(-55, 0, 2));
    expect(southbound.observe(at(-5, 0, 3))).toBeUndefined();
    expect(southbound.completed).toBe(0);

    // A northbound crossing outside the 50 m wide line does not count and
    // requires the whole loop to be flown again.
    const wide = new RaceRun(at(-12, 0, 0));
    wide.observe(at(175, 0, 1));
    wide.observe(at(-55, 0, 2));
    expect(wide.observe(at(5, 30, 3))).toBeUndefined();
    expect(wide.completed).toBe(0);
    wide.observe(at(-5, 0, 4));
    expect(wide.observe(at(5, 0, 5))).toBeUndefined();
    wide.observe(at(175, 0, 6));
    wide.observe(at(-55, 0, 7));
    wide.observe(at(-5, 0, 8));
    expect(wide.observe(at(5, 0, 9))?.lap).toBe(1);
  });

  it('closes the race after three laps and ignores later crossings', () => {
    const run = new RaceRun(at(-12, 0, 0));
    let time = 0;
    for (let lap = 1; lap <= RACE_LAPS; lap++) {
      run.observe(at(175, 0, ++time));
      run.observe(at(-55, 0, ++time));
      run.observe(at(-5, 0, ++time));
      expect(run.observe(at(5, 0, ++time))?.lap).toBe(lap);
    }
    expect(run.completed).toBe(3);
    expect(run.done).toBe(true);
    run.observe(at(175, 0, ++time));
    run.observe(at(-55, 0, ++time));
    run.observe(at(5, 0, ++time));
    expect(run.completed).toBe(3);
  });

  it('estimates progress around one lap from the shared pose, adding completed laps', () => {
    const outbound = lapProgress(60, 0, 16);
    const north = lapProgress(175, 0, 10);
    const returning = lapProgress(120, 0, -16);
    const south = lapProgress(-55, 0, -10);
    const finishing = lapProgress(-10, 0, 16);
    expect(outbound).toBeGreaterThan(0);
    expect(outbound).toBeLessThan(north);
    expect(north).toBeLessThanOrEqual(returning);
    expect(returning).toBeLessThan(south);
    expect(south).toBeLessThan(finishing);
    expect(finishing).toBeLessThan(1);

    const pose = [60, 0, -20, 0, 0, 0, 1, 0, 16, 0, 0, 0, 1];
    expect(raceProgress(2, pose)).toBeCloseTo(2 + outbound, 10);
    expect(raceProgress(1, null)).toBe(1);
  });
});
