import { describe, expect, it } from 'vitest';
import { AppFlight } from '../../src/app/flight';
import { FlightHistory } from '../../src/app/history';
import { BalloonPractice, balloonStart } from '../../src/app/balloon-practice';
import { vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';
import { BALLOONS } from '../../src/sim/balloons';

const REACH = .6;
const at = (north: number, east: number, height: number, time: number): FlightState =>
  initialState({ position: vec3(north, east, -height), time });

function setup() {
  const flight = new AppFlight();
  const history = new FlightHistory();
  const practice = new BalloonPractice(flight, history);
  return { flight, history, practice };
}

function begin(flight: AppFlight, practice: BalloonPractice): void {
  flight.startAt(balloonStart(false));
  practice.start(REACH);
}

/** Sweep through one balloon in a single physics sample, both ends outside it. */
function cross(flight: AppFlight, practice: BalloonPractice, index: number, time: number): boolean {
  const balloon = BALLOONS[index]!;
  flight.state = at(balloon.x - 8, balloon.east, balloon.height, time - .5);
  practice.observe();
  flight.state = at(balloon.x + 8, balloon.east, balloon.height, time);
  return practice.observe();
}

function popAll(flight: AppFlight, practice: BalloonPractice, factor: number): void {
  for (let i = 0; i < BALLOONS.length; i++) {
    expect(cross(flight, practice, i, (i + 1) * factor)).toBe(true);
  }
}

function crash(flight: AppFlight, practice: BalloonPractice): void {
  const { x, y, z } = flight.state.position;
  flight.collide([x, y, z, 0, 0, 0, 1, 0, 0, 0, 0, 0, flight.generation]);
  practice.observe();
}

describe('balloon practice records', () => {
  it('keeps the session best by most popped and, on a full set, by least time', () => {
    const { flight, practice } = setup();
    begin(flight, practice);
    expect(practice.run?.done).toBe(false);
    expect(cross(flight, practice, 0, 2)).toBe(true);
    expect(cross(flight, practice, 1, 4)).toBe(true);
    expect(practice.run?.popped).toBe(2);
    crash(flight, practice);
    expect(practice.improved).toBe(true);
    expect(practice.best).toEqual({ popped: 2, elapsed: 4, done: false });

    // Fewer popped does not replace a record with more.
    begin(flight, practice);
    expect(cross(flight, practice, 0, 2)).toBe(true);
    crash(flight, practice);
    expect(practice.improved).toBe(false);
    expect(practice.best?.popped).toBe(2);

    // A full set beats any partial run, however long it took.
    begin(flight, practice);
    popAll(flight, practice, 2);
    expect(practice.run?.done).toBe(true);
    expect(practice.improved).toBe(true);
    expect(practice.best).toEqual({ popped: 12, elapsed: 24, done: true });

    // Slower full set does not replace it; a faster one does.
    begin(flight, practice);
    popAll(flight, practice, 3);
    expect(practice.improved).toBe(false);
    expect(practice.best?.elapsed).toBe(24);
    begin(flight, practice);
    popAll(flight, practice, 1);
    expect(practice.improved).toBe(true);
    expect(practice.best).toEqual({ popped: 12, elapsed: 12, done: true });
  });

  it('marks rewind as assisted, drops the record and restores the balloons', () => {
    const { flight, practice } = setup();
    begin(flight, practice);
    expect(cross(flight, practice, 0, 2)).toBe(true);
    expect(cross(flight, practice, 1, 4)).toBe(true);
    expect(practice.run?.popped).toBe(2);

    const second = BALLOONS[1]!;
    flight.state = at(second.x - 8, second.east, second.height, 3);
    practice.rewind();
    expect(practice.assisted).toBe(true);
    expect(practice.run?.popped).toBe(1);

    for (let i = 1; i < BALLOONS.length; i++) {
      expect(cross(flight, practice, i, 5 + i * 2)).toBe(true);
    }
    expect(practice.run?.done).toBe(true);
    expect(practice.improved).toBe(false);
    expect(practice.best).toBeUndefined();
  });

  it('stops observing once the flight or the practice is replaced', () => {
    const { flight, practice } = setup();
    begin(flight, practice);
    expect(practice.active).toBe(true);
    flight.reset();
    expect(practice.active).toBe(false);
    expect(practice.observe()).toBe(false);
    practice.close();
    expect(practice.run).toBeUndefined();
  });
});
