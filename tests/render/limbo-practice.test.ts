import { describe, expect, it } from 'vitest';
import { AppFlight } from '../../src/app/flight';
import { FlightHistory } from '../../src/app/history';
import { LimboPractice, limboStart } from '../../src/app/limbo-practice';
import { vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';

const HALF = .2;
const at = (north: number, east: number, height: number, time: number): FlightState =>
  initialState({ position: vec3(north, east, -height), time });

function setup() {
  const flight = new AppFlight();
  const history = new FlightHistory();
  const practice = new LimboPractice(flight, history);
  return { flight, history, practice };
}

function begin(flight: AppFlight, practice: LimboPractice): void {
  flight.startAt(limboStart(false));
  practice.start(HALF);
}

/** Jump to x = 30 first so the gate interpolation is at the chosen height. */
function cross(flight: AppFlight, practice: LimboPractice, height: number, time: number, east = 0) {
  flight.state = at(30, east, height, time - 1);
  practice.observe();
  flight.state = at(50, east, height, time);
  return practice.observe();
}

function reposition(flight: AppFlight, practice: LimboPractice): void {
  flight.startAt(limboStart(false));
  practice.reposition();
}

describe('limbo practice records', () => {
  it('levels up from clearance, keeps the session best and breaks ties by the last clearance', () => {
    const { flight, practice } = setup();
    begin(flight, practice);

    // Two levels cleared, then a miss: clearance .8 then 1.05 on the last level.
    expect(cross(flight, practice, 5, 2)).toBe(true);
    expect(practice.awaitingNext).toBe(true);
    expect(practice.run?.level).toBe(1);
    reposition(flight, practice);
    expect(practice.awaitingNext).toBe(false);
    expect(cross(flight, practice, 4, 2)).toBe(true);
    reposition(flight, practice);
    expect(cross(flight, practice, 10, 2)).toBe(true);
    expect(practice.run?.done).toBe(true);
    expect(practice.improved).toBe(true);
    expect(practice.best).toEqual({ cleared: 2, lastClearance: 5.25 - 4.2 });

    // Two levels with a larger last clearance do not replace the record.
    begin(flight, practice);
    expect(cross(flight, practice, 4, 2)).toBe(true);
    reposition(flight, practice);
    expect(cross(flight, practice, 3, 2)).toBe(true);
    reposition(flight, practice);
    expect(cross(flight, practice, 10, 2)).toBe(true);
    expect(practice.improved).toBe(false);
    expect(practice.best).toEqual({ cleared: 2, lastClearance: 5.25 - 4.2 });

    // Same levels, smaller clearance on the last level wins the tie-break.
    begin(flight, practice);
    expect(cross(flight, practice, 5, 2)).toBe(true);
    reposition(flight, practice);
    expect(cross(flight, practice, 5, 2)).toBe(true);
    reposition(flight, practice);
    expect(cross(flight, practice, 10, 2)).toBe(true);
    expect(practice.improved).toBe(true);
    expect(practice.best).toEqual({ cleared: 2, lastClearance: 5.25 - 5.2 });

    // More levels always beat a better clearance.
    begin(flight, practice);
    expect(cross(flight, practice, 5, 2)).toBe(true);
    reposition(flight, practice);
    expect(cross(flight, practice, 5, 2)).toBe(true);
    reposition(flight, practice);
    expect(cross(flight, practice, 4, 2)).toBe(true);
    reposition(flight, practice);
    expect(cross(flight, practice, 10, 2)).toBe(true);
    expect(practice.improved).toBe(true);
    expect(practice.best?.cleared).toBe(3);
  });

  it('marks the run assisted on rewind and stops observing once inactive or closed', () => {
    const { flight, practice } = setup();
    begin(flight, practice);
    expect(cross(flight, practice, 5, 5)).toBe(true);
    expect(practice.run?.level).toBe(1);

    flight.state = at(30, 0, 5, 4);
    practice.rewind();
    expect(practice.assisted).toBe(true);
    expect(practice.run?.level).toBe(0);
    expect(practice.awaitingNext).toBe(false);

    expect(cross(flight, practice, 5, 7)).toBe(true);
    reposition(flight, practice);
    expect(cross(flight, practice, 5, 7)).toBe(true);
    reposition(flight, practice);
    expect(cross(flight, practice, 10, 7)).toBe(true);
    expect(practice.improved).toBe(false);
    expect(practice.best).toBeUndefined();

    flight.reset();
    expect(practice.active).toBe(false);
    expect(practice.observe()).toBe(false);
    practice.close();
    expect(practice.run).toBeUndefined();
  });

  it('counts cleared levels for the session best when a bar hit crashes the aircraft', () => {
    const { flight, practice } = setup();
    begin(flight, practice);
    expect(cross(flight, practice, 5, 2)).toBe(true);
    reposition(flight, practice);
    const { x, y, z } = flight.state.position;
    flight.collide([x, y, z, 0, 0, 0, 1, 0, 0, 0, 0, 0, flight.generation]);
    expect(flight.crashed).toBe(true);
    practice.observe();
    expect(practice.best?.cleared).toBe(1);
    expect(practice.improved).toBe(true);
  });
});
