import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AppFlight } from '../../src/app/flight';
import { FlightHistory } from '../../src/app/history';
import { BagPractice, BAG_KEY, bagStart } from '../../src/app/bag-practice';
import { KEY_ACTIONS, Pilot } from '../../src/app/input';
import { vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';
import { BAG_COUNT, BAG_TARGET } from '../../src/sim/bag-drop';

const STEP = 1 / 250;
const MAIN = readFileSync(new URL('../../src/app/main.ts', import.meta.url), 'utf8');
const INDEX = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const README = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
const PRIMER = readFileSync(new URL('../../docs/primer-vuelo.md', import.meta.url), 'utf8');

const at = (north: number, east: number, height: number, time: number): FlightState =>
  initialState({ position: vec3(north, east, -height), time });

function setup() {
  const flight = new AppFlight();
  const history = new FlightHistory();
  const practice = new BagPractice(flight, history);
  return { flight, history, practice };
}

function begin(flight: AppFlight, practice: BagPractice): void {
  flight.startAt(bagStart(false));
  practice.start();
}

/** Release at `releaseTime` and observe every step until the bag lands. */
function drop(flight: AppFlight, practice: BagPractice, releaseTime: number,
  north: number = BAG_TARGET.x, east: number = BAG_TARGET.east, height = 20): number {
  flight.state = at(north, east, height, releaseTime);
  expect(practice.release()).toBe(true);
  for (let i = 1; i <= 250 * 10; i++) {
    flight.state = at(north, east, height, releaseTime + i * STEP);
    if (practice.observe()) return releaseTime + i * STEP;
  }
  throw new Error('the bag did not land');
}

function crash(flight: AppFlight): void {
  const { x, y, z } = flight.state.position;
  flight.collide([x, y, z, 0, 0, 0, 1, 0, 0, 0, 0, 0, flight.generation]);
}

describe('saquito practice records', () => {
  it('counts five drops, keeps the session best total and keeps the earlier record on a tie', () => {
    const { flight, practice } = setup();
    begin(flight, practice);
    expect(practice.active).toBe(true);
    expect(practice.run?.remaining).toBe(BAG_COUNT);
    let time = 1;
    for (let i = 0; i < BAG_COUNT; i++) time = drop(flight, practice, time) + STEP;
    expect(practice.run?.done).toBe(true);
    expect(practice.run?.score).toBe(500);
    expect(practice.improved).toBe(true);
    expect(practice.best).toEqual({ score: 500, dropped: 5, done: true });

    // A worse run does not replace the record.
    begin(flight, practice);
    time = 1;
    for (let i = 0; i < BAG_COUNT; i++) {
      time = drop(flight, practice, time, 0, 0, 20) + STEP; // far from the diana: 0 points
    }
    expect(practice.run?.done).toBe(true);
    expect(practice.run?.score).toBe(0);
    expect(practice.improved).toBe(false);
    expect(practice.best?.score).toBe(500);

    // A crash ends the run and scores the bags already landed.
    begin(flight, practice);
    drop(flight, practice, 1);
    drop(flight, practice, 10);
    crash(flight);
    expect(practice.observe()).toBe(false);
    expect(practice.improved).toBe(false);
    expect(practice.best?.score).toBe(500);
    expect(practice.release()).toBe(false);
  });

  it('keeps a higher partial total and refuses a tie from another run', () => {
    const { flight, practice } = setup();
    begin(flight, practice);
    drop(flight, practice, 1);
    drop(flight, practice, 10);
    crash(flight);
    expect(practice.observe()).toBe(false);
    expect(practice.improved).toBe(true);
    expect(practice.best).toEqual({ score: 200, dropped: 2, done: false });

    begin(flight, practice);
    drop(flight, practice, 1);
    drop(flight, practice, 10);
    crash(flight);
    expect(practice.observe()).toBe(false);
    expect(practice.improved).toBe(false);
    expect(practice.best).toEqual({ score: 200, dropped: 2, done: false });

    begin(flight, practice);
    for (let i = 0; i < 3; i++) drop(flight, practice, 1 + i * 10);
    crash(flight);
    expect(practice.observe()).toBe(false);
    expect(practice.improved).toBe(true);
    expect(practice.best?.score).toBe(300);
  });

  it('marks rewind as assisted, restores the bag count and drops the record', () => {
    const { flight, practice } = setup();
    begin(flight, practice);
    const landed = drop(flight, practice, 1);
    const second = landed + STEP;
    drop(flight, practice, second);
    expect(practice.run?.score).toBe(200);
    expect(practice.run?.remaining).toBe(3);

    // Rewind to between the two releases: the second bag returns to the rack.
    flight.state = at(BAG_TARGET.x, BAG_TARGET.east, 20, second - STEP);
    practice.rewind();
    expect(practice.assisted).toBe(true);
    expect(practice.improved).toBe(false);
    expect(practice.run?.score).toBe(100);
    expect(practice.run?.remaining).toBe(4);
    expect(practice.run?.drops).toHaveLength(1);

    // The record stays unset even after finishing the assisted run.
    let time = second;
    for (let i = 0; i < BAG_COUNT - 1; i++) time = drop(flight, practice, time) + STEP;
    expect(practice.run?.done).toBe(true);
    expect(practice.improved).toBe(false);
    expect(practice.best).toBeUndefined();
  });

  it('only releases while the mission is live and closes cleanly', () => {
    const { flight, practice } = setup();
    // Never started: the key does nothing.
    expect(practice.release()).toBe(false);
    begin(flight, practice);
    expect(practice.release()).toBe(true);
    // A replaced flight no longer counts as the mission.
    flight.reset();
    expect(practice.active).toBe(false);
    expect(practice.release()).toBe(false);
    expect(practice.observe()).toBe(false);
    practice.close();
    expect(practice.run).toBeUndefined();
    expect(practice.active).toBe(false);
    expect(practice.release()).toBe(false);
  });
});

describe('saquito key and touch control', () => {
  it('picks a key the keyboard layer does not already bind', () => {
    expect(['KeyB', 'KeyG']).toContain('KeyB'); // B (brakes) and G (wind) were taken
    expect(BAG_KEY).not.toBe('KeyB');
    expect(BAG_KEY).not.toBe('KeyG');
    expect(KEY_ACTIONS[BAG_KEY]).toBeUndefined();
    // Outside the mission it changes nothing on the pilot.
    const pilot = new Pilot();
    pilot.press(BAG_KEY);
    expect(pilot.controls()).toEqual({ throttle: 0, elevator: 0, aileron: 0, rudder: 0, flap: 0 });
    expect(pilot.brakesOn).toBe(false);
    expect(pilot.windOn).toBe(false);
    expect(pilot.takeReset()).toBe(false);
    pilot.release(BAG_KEY);
    expect(pilot.controls()).toEqual({ throttle: 0, elevator: 0, aileron: 0, rudder: 0, flap: 0 });
  });

  it('wires the mission, its key, its touch button and its documentation', () => {
    const keyboard = MAIN.slice(
      MAIN.indexOf("window.addEventListener('keydown'"),
      MAIN.indexOf("addEventListener('keyup'"),
    );
    expect(keyboard).toMatch(/event\.code === BAG_KEY[\s\S]{0,80}bag\.release\(\)/);
    expect(MAIN).toMatch(/deck\.bind\('bag-release',[\s\S]{0,80}bag\.release\(\)/);
    expect(MAIN).toMatch(/deck\.bind\('mission-bag', beginBag\)/);
    expect(INDEX).toMatch(/id="bag-release"[^>]*>Soltar<\/button>/);
    expect(INDEX).toMatch(
      /<button class="mission" id="mission-bag" data-free><strong>Bombardeo de saquito<\/strong><span>5 saquitos · Suéltalos sobre la diana<\/span><\/button>/,
    );
    expect(INDEX).toMatch(/id="bag-card"[\s\S]*id="bag-title"[\s\S]*id="bag-live"[\s\S]*id="bag-again">Repetir<\/button>/);
    expect(README).toMatch(new RegExp('`' + BAG_KEY.at(-1) + '`'));
    expect(README).toMatch(/saquito/i);
    expect(PRIMER).toMatch(/Bombardeo de saquito/);
  });
});
