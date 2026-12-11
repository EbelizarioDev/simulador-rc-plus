import { describe, expect, it } from 'vitest';
import { AppFlight } from '../../src/app/flight';
import { guidance } from '../../src/app/deck';
import { FlightHistory } from '../../src/app/history';
import { Pilot } from '../../src/app/input';
import { stickAxis } from '../../src/app/touch';
import { initialState } from '../../src/core/simulation';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { defaultAircraft, nextAircraft } from '../../src/data/aircraft/registry';
import cruise from '../../src/lessons/definitions/straight-and-level.json' with { type: 'json' };

describe('practice history', () => {
  it('flies the same five seconds again, preserving the actual wind and throttle', () => {
    const f = new AppFlight(true);
    const history = new FlightHistory();
    f.startAt(cruise.start);
    for (let i = 0; i < 1500; i++) {
      history.observe(f, false);
      f.stepOnce();
    }
    const end = f.state;
    const recording = f.telemetry;
    f.setWind(false);
    const sample = history.rewind(f)!;
    expect(f.state.time).toBeCloseTo(1);
    expect(f.windOn).toBe(true);
    expect(history.track.at(-1)).toBe(sample);
    expect(f.telemetry).not.toBe(recording);
    expect(f.telemetry.size()).toBe(1);
    const pilot = new Pilot();
    pilot.press('ArrowUp');
    pilot.restore(sample);
    expect(pilot.windOn).toBe(true);
    expect(pilot.controls()).toEqual(f.controls);
    for (let i = 0; i < 1250; i++) f.stepOnce();
    expect(f.state).toEqual(end);
  });

  it('recovers from a terminal impact and cannot re-enter the discarded future', () => {
    const f = new AppFlight();
    const history = new FlightHistory();
    history.observe(f, false);
    const start = f.state;
    f.state = initialState({
      position: vec3(0, 0, -0.53),
      attitude: quatFromAxisAngle(vec3(0, 1, 0), -Math.PI / 2),
      velocity: vec3(0, 0, 5),
      thrust: 2,
    });
    f.stepOnce();
    expect(f.crashed).toBe(true);
    history.observe(f, false);
    expect(history.rewind(f)?.state).toBe(start);
    expect(f.crashed).toBe(false);
    expect(f.impacts).toEqual([]);
    expect(history.rewind(f)).toBeUndefined();
    f.stepOnce();
    expect(f.state.time).toBeGreaterThan(0);
  });

  it('bounds memory and clears on reset, a preset or an airframe change', () => {
    const f = new AppFlight();
    const history = new FlightHistory();
    for (let i = 0; i < 400; i++) {
      f.state = initialState({ time: i / 10 });
      history.observe(f, false);
    }
    expect(history.track.length).toBe(301);
    expect(history.track[0]?.state.time).toBeCloseTo(9.9);
    for (const begin of [() => f.reset(), () => f.startAt(cruise.start),
      () => f.selectAircraft(nextAircraft(defaultAircraft()).aircraft)]) {
      begin();
      expect(history.rewind(f)).toBeUndefined();
      history.observe(f, false);
      expect(history.track).toHaveLength(1);
      f.stepOnce();
      expect(history.available(f)).toBe(true);
    }
  });

  it('restores the brake target separately from pedal travel and keeps the flap stop', () => {
    const cub = nextAircraft(defaultAircraft()).aircraft;
    const f = new AppFlight(false, cub);
    const pilot = new Pilot(cub);
    const history = new FlightHistory();
    pilot.press('KeyF');
    pilot.press('KeyB');
    pilot.tick(0.1);
    f.controls = pilot.controls();
    f.brakes = pilot.brakes;
    history.observe(f, pilot.brakesOn);
    f.stepOnce();
    pilot.restore(history.rewind(f)!);
    expect(pilot.flap).toBeGreaterThan(0);
    expect(pilot.brakesOn).toBe(true);
    expect(pilot.brakes).toBe(f.brakes);
    pilot.tick(0.1);
    expect(pilot.brakes).toBeGreaterThan(f.brakes);
  });
});

it('keeps full travel and softens small movements on a touch screen', () => {
  expect(stickAxis(-2)).toBe(-1);
  expect(stickAxis(2)).toBe(1);
  expect(stickAxis(0)).toBe(0);
  expect(stickAxis(0.5)).toBeLessThan(0.5);
  expect(stickAxis(-0.5)).toBe(-stickAxis(0.5));
});

it('checks the first-flight hint against the real Ranger and its keyboard pilot', () => {
  const f = new AppFlight();
  const pilot = new Pilot();
  expect(guidance(f.readings(), false, false)).toContain('Pulsa T');
  expect(guidance(f.readings(), true, false)).toContain('freno');
  pilot.press('KeyT');
  pilot.release('KeyT');
  for (let i = 0; i < 1500; i++) {
    pilot.tick(1 / 250);
    f.controls = pilot.controls();
    f.stepOnce();
  }
  expect(f.readings().airborne).toBe(true);
  expect(f.readings().altitude).toBeGreaterThan(1);
  expect(guidance(f.readings(), false, false)).toContain('toques');
});

it('restores only a point on the current branch, including non-terminal damage', () => {
  const f = new AppFlight();
  const history = new FlightHistory();
  f.state = initialState({
    position: vec3(0, 0, -0.55),
    attitude: quatFromAxisAngle(vec3(1, 0, 0), 0.75),
    velocity: vec3(13, 0, 6),
  });
  while (!f.propellerLost && f.state.time < 1 && !f.crashed) f.stepOnce();
  expect(f.propellerLost).toBe(true);
  history.observe(f, false);
  const damaged = history.track[0]!;
  f.state = initialState({ time: 2, position: vec3(0, 0, -10) });
  history.observe(f, false);
  const later = history.track[1]!;
  expect(history.rewind(f, damaged)).toBe(damaged);
  expect(f.damage).toEqual(damaged.damage);
  expect(f.propellerLost).toBe(true);
  f.stepOnce();
  expect(history.rewind(f, later)).toBeUndefined();
});

it('reduces only held keyboard sticks, including a change while a key is down', () => {
  const pilot = new Pilot();
  pilot.setStick('aileron', -0.7);
  pilot.press('ArrowRight');
  pilot.press('KeyT');
  pilot.setPrecision(true);
  expect(pilot.controls().aileron).toBe(0.4);
  expect(pilot.controls().throttle).toBe(1);
  pilot.release('ArrowRight');
  expect(pilot.controls().aileron).toBe(-0.7);
  pilot.press('KeyA');
  expect(pilot.controls().rudder).toBe(-0.4);
  pilot.setPrecision(false);
  expect(pilot.controls().rudder).toBe(-1);
});
