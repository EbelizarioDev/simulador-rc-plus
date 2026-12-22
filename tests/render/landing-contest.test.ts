import { describe, expect, it } from 'vitest';
import { AppFlight } from '../../src/app/flight';
import { LandingContestPractice } from '../../src/app/landing-practice';
import { RIGHT, quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { restHeight, restingPitchRad } from '../../src/core/ground';
import { initialState } from '../../src/core/simulation';
import { RANGER_850_ID, RANGER_ID, aircraftById } from '../../src/data/aircraft/registry';
import { composeAircraft } from '../../src/data/config/parts';
import { CONTEST_ATTEMPTS, CONTEST_CLIMB_AWAY_M, CONTEST_GO_AROUND_WINDOW_S } from '../../src/sim/landing-contest';
import approach from '../../src/lessons/definitions/approach-and-landing.json' with { type: 'json' };

const start = (flight: AppFlight, contest: LandingContestPractice, first: boolean): void => {
  if (first) {
    flight.startPractice('final', approach.start);
    contest.begin();
  } else {
    contest.applyConditions();
    flight.startPractice('final', approach.start);
    contest.beginAttempt();
  }
};

const pose = (flight: AppFlight, time: number, x: number, height: number, speed: number, east = 0) =>
  initialState({
    time, position: vec3(x, east, -height), velocity: vec3(speed, 0, 0),
    attitude: quatFromAxisAngle(RIGHT, restingPitchRad(flight.aircraft)),
  });

const put = (flight: AppFlight, contest: LandingContestPractice,
  time: number, x: number, height: number, speed: number, east = 0) => {
  flight.state = pose(flight, time, x, height, speed, east);
  return contest.observe();
};

const rest = (flight: AppFlight) => restHeight(flight.aircraft);

describe('precision landing contest attempts', () => {
  it('scores a clean stop at the target and keeps the first contact distance', () => {
    const flight = new AppFlight();
    const contest = new LandingContestPractice(flight);
    start(flight, contest, true);
    put(flight, contest, 1, 20, rest(flight), 8);
    expect(contest.run).toBeDefined();
    put(flight, contest, 2, 20, rest(flight), .4);
    expect(contest.last).toMatchObject({
      attempt: 1, outcome: 'touchdown', distance: 0, base: 100, bouncePenalty: 0, total: 100,
    });
    expect(contest.bounced).toBe(false);
  });

  it('penalizes a bounce after first contact and uses the first contact for distance', () => {
    const flight = new AppFlight();
    const contest = new LandingContestPractice(flight);
    start(flight, contest, true);
    put(flight, contest, 1, 16, rest(flight), 8, 3);
    put(flight, contest, 1.4, 16, rest(flight) + .2, 7, 3);
    put(flight, contest, 2, 16, rest(flight), .4, 3);
    expect(contest.last).toMatchObject({
      outcome: 'touchdown', bounced: true, base: 75, bouncePenalty: 25, total: 50,
    });
    expect(contest.last?.distance).toBeCloseTo(5, 10);
  });

  it('flags a go-around when the aircraft climbs away or never touches down in time', () => {
    const climbed = new AppFlight();
    const climbedContest = new LandingContestPractice(climbed);
    start(climbed, climbedContest, true);
    const startHeight = -climbed.state.position.z;
    put(climbed, climbedContest, 2, -60, startHeight + CONTEST_CLIMB_AWAY_M + 1, 11);
    expect(climbedContest.last).toMatchObject({
      outcome: 'go-around', distance: null, goAroundPenalty: 50, total: -50,
    });

    const timeout = new AppFlight();
    const timeoutContest = new LandingContestPractice(timeout);
    start(timeout, timeoutContest, true);
    put(timeout, timeoutContest, CONTEST_GO_AROUND_WINDOW_S + 1, -60, 12, 11);
    expect(timeoutContest.last?.outcome).toBe('go-around');
  });

  it('invalidates the attempt when rewinding, marking it assisted with no score', () => {
    const flight = new AppFlight();
    const contest = new LandingContestPractice(flight);
    start(flight, contest, true);
    put(flight, contest, 1, 20, 8, 9);
    contest.rewind();
    expect(contest.assisted).toBe(true);
    put(flight, contest, 2, 20, rest(flight), 8);
    put(flight, contest, 3, 20, rest(flight), .4);
    expect(contest.last).toMatchObject({ invalid: true, total: 0, base: 0, bouncePenalty: 0 });
  });
});

describe('precision landing contest conditions and classification', () => {
  it('reapplies the frozen weather and identical start on every attempt', () => {
    const flight = new AppFlight();
    const profile = { from: 270, speed: 2, gust: .3 };
    flight.setWeather(profile);
    flight.setWind(true);
    const contest = new LandingContestPractice(flight);
    start(flight, contest, true);
    const firstState = flight.state;
    const firstWind = flight.atmosphere.windAt(2.5);
    expect(flight.state.time).toBe(0);
    put(flight, contest, 1, 20, rest(flight), 8);
    put(flight, contest, 2, 20, rest(flight), .4);
    expect(contest.completed).toBe(false);

    // A change between attempts is undone by the frozen conditions and fresh start.
    flight.setWeather({ from: 90, speed: 4, gust: 1 });
    flight.setWind(false);
    start(flight, contest, false);
    expect(flight.weather).toBe(profile);
    expect(flight.windOn).toBe(true);
    expect(flight.state.time).toBe(0);
    expect(flight.state.position).toEqual(firstState.position);
    expect(flight.atmosphere.windAt(2.5)).toEqual(firstWind);
  });

  it('plays five attempts, ranks them and keeps the session best total', () => {
    const flight = new AppFlight();
    const contest = new LandingContestPractice(flight);
    for (let i = 0; i < CONTEST_ATTEMPTS; i++) {
      start(flight, contest, i === 0);
      put(flight, contest, 1, 20, rest(flight), 8);
      put(flight, contest, 2, 20, rest(flight), .4);
    }
    expect(contest.completed).toBe(true);
    expect(contest.attempts).toHaveLength(CONTEST_ATTEMPTS);
    expect(contest.total).toBe(500);
    expect(contest.best).toBe(500);
    expect(contest.attempts.map(a => a.attempt)).toEqual([1, 2, 3, 4, 5]);

    // A worse contest does not replace the session best.
    for (let i = 0; i < CONTEST_ATTEMPTS; i++) {
      start(flight, contest, i === 0);
      put(flight, contest, 1, 40, rest(flight), 8);
      put(flight, contest, 2, 40, rest(flight), .4);
    }
    expect(contest.completed).toBe(true);
    expect(contest.total).toBe(0);
    expect(contest.best).toBe(500);
  });
});

describe('the best contest belongs to the aircraft that flew it', () => {
  it('never compares two aircraft, nor one with other parts', () => {
    const flight = new AppFlight();
    const contest = new LandingContestPractice(flight);
    const fly = (x: number) => {
      for (let i = 0; i < CONTEST_ATTEMPTS; i += 1) {
        start(flight, contest, i === 0);
        put(flight, contest, 1, x, rest(flight), 8);
        put(flight, contest, 2, x, rest(flight), .4);
      }
      return contest.best;
    };
    const factory = flight.aircraft;
    expect(fly(20)).toBe(500);
    for (const other of [aircraftById(RANGER_850_ID).aircraft, composeAircraft(RANGER_ID, { structure: 'balsa' }).aircraft]) {
      flight.selectAircraft(other);
      contest.close();
      expect(contest.best).toBeUndefined();
      expect(fly(25)).toBeLessThan(500);
    }
    // The way back to the factory Ranger finds its own mark, by the same object.
    flight.selectAircraft(composeAircraft(RANGER_ID).aircraft);
    expect(flight.aircraft).toBe(factory);
    expect(contest.best).toBe(500);
  });
});
