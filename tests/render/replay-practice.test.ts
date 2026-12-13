import { describe, expect, it } from 'vitest';
import { AppFlight, windyAir } from '../../src/app/flight';
import { FlightHistory, snapshot } from '../../src/app/history';
import { ReplayTimeline, telemetryCsv } from '../../src/app/replay';
import { DOWN, quatFromAxisAngle, rotateBodyToWorld, FORWARD, vec3 } from '../../src/core/frames';
import { initialState } from '../../src/core/simulation';
import { observerZoom } from '../../src/render/viewer';
import { weatherAir, originalWeather } from '../../src/app/weather';
import cruise from '../../src/lessons/definitions/straight-and-level.json' with { type: 'json' };

describe('the independent replay cursor', () => {
  it('keeps scrubbing and single-step aligned with irregular event samples and a nonzero start', () => {
    const flight = new AppFlight();
    const frames = [91, 91.1, 91.10800000001, 91.2, 91.224].map(time => {
      flight.state = initialState({ time });
      return snapshot(flight, false);
    });
    const t = new ReplayTimeline(frames);
    expect(t.durationMs).toBe(224);
    t.seekMs(108);
    expect(t.current).toBe(frames[2]);
    t.seekMs(150);
    expect(t.pose().time).toBeCloseTo(91.15);
    t.step(-1);
    expect(t.elapsedMs).toBe(108);
    t.step(-1);
    expect(t.elapsedMs).toBe(100);
    t.seekMs(t.durationMs);
    expect(t.atEnd).toBe(true);
    t.seekMs(-36);
    expect(t.current).toBe(frames[0]);
    t.seekMs(NaN);
    expect(t.time).toBe(t.start);
  });

  it('plays between samples and can restore only an actual point of the current recording', () => {
    const flight = new AppFlight(true);
    flight.startAt(cruise.start);
    const history = new FlightHistory();
    for (let i = 0; i < 1510; i++) {
      history.observe(flight, false);
      flight.stepOnce();
    }
    const live = flight.state;
    const recorded = history.track.slice();
    const t = new ReplayTimeline(history.replay(flight, false));
    expect(t.end).toBe(live.time);
    expect(t.time).toBeCloseTo(1.04);
    expect(t.current).toBe(recorded[10]);
    expect(t.pose().time).toBe(t.time);
    t.rate = .5;
    t.toggle();
    t.advance(2);
    expect(t.time).toBeCloseTo(2.04);
    t.advance(20);
    expect(t.playing).toBe(false);
    expect(t.atEnd).toBe(true);
    expect(t.pose()).toBe(live);
    expect(history.rewind(flight, t.current)).toBeUndefined();
    t.toggle();
    expect(t.time).toBe(t.start);
    t.step(1);
    expect(t.playing).toBe(false);
    expect(flight.state).toBe(live);
    expect(history.track).toEqual(recorded);
    expect(history.rewind(flight, t.current)).toBe(recorded[1]);
    expect(history.track).toHaveLength(2);
    expect(history.rewind(flight, recorded[0])).toBe(recorded[0]);
  });

  it('crosses the heading discontinuity on the short arc and never blends discrete damage', () => {
    const flight = new AppFlight();
    const frames = [179, -179].map((deg, time) => {
      flight.state = initialState({ time, attitude: quatFromAxisAngle(DOWN, deg * Math.PI / 180) });
      return snapshot(flight, false);
    });
    const t = new ReplayTimeline(frames);
    t.seek(.5);
    expect(rotateBodyToWorld(t.pose().attitude, FORWARD).x).toBeCloseTo(-1);
    expect(t.current.damage).toBe(frames[0]!.damage);
    t.step(999);
    expect(t.atEnd).toBe(true);
    t.step(-999);
    expect(t.time).toBe(t.start);
  });

  it('retains a crash for inspection but never inserts it into the rewind buffer', () => {
    const f = new AppFlight();
    const h = new FlightHistory();
    f.state = initialState({ position: vec3(0, 0, -.53),
      attitude: quatFromAxisAngle(vec3(0, 1, 0), -Math.PI / 2), velocity: vec3(0, 0, 5), thrust: 2 });
    h.observe(f, false);
    f.stepOnce();
    h.observe(f, false);
    const t = new ReplayTimeline(h.replay(f, false));
    expect(t.marks).toEqual([{ index: 1, label: 'Impacto' }]);
    expect(h.track).toHaveLength(1);
    expect(h.rewind(f, t.frames[1])).toBeUndefined();
    expect(f.crashed).toBe(true);
  });

  it('marks liftoff and contact, exports a rectangular CSV and drops old branches', () => {
    const f = new AppFlight();
    const h = new FlightHistory();
    for (const [time, z] of [[0, -.133], [1, -2], [2, -.133]] as const) {
      f.state = initialState({ time, position: vec3(0, 0, z) });
      h.observe(f, false);
    }
    expect(new ReplayTimeline(h.track).marks.map(m => m.label)).toEqual(['Despegue','Toma']);
    h.rewind(f, h.track[1]);
    const lines = telemetryCsv(h.track, 'ranger', 'foam').trim().split('\r\n');
    expect(lines).toHaveLength(3);
    for (const line of lines.slice(1)) {
      expect(line.split(',')).toHaveLength(lines[0]!.split(',').length);
      expect(line).not.toMatch(/undefined|NaN|Infinity/);
    }
    expect(lines[2]!.split(',').slice(0, 6)).toEqual(['ranger','foam','1','0','0','2']);
    f.reset();
    expect(h.replay(f, false)).toHaveLength(0);
  });
});

it('retains the original gusts and restores a deliberately selected crosswind', () => {
  expect(windyAir().windAt(10)).toEqual(weatherAir(originalWeather, 7).windAt(10));
  const f = new AppFlight(true);
  f.startAt(cruise.start);
  const h = new FlightHistory();
  f.setWeather({ from: 90, speed: 2.5, gust: 0 });
  expect(f.readings().wind).toEqual(vec3(0, -2.5, 0));
  h.observe(f, false);
  f.stepOnce();
  const after = f.state;
  f.setWeather({ from: 0, speed: 3, gust: .4 });
  f.setWind(false);
  h.rewind(f);
  f.stepOnce();
  expect(f.state).toEqual(after);
});

it('frames distant planes, with a wider angle for portrait, and limits the zoom', () => {
  expect(observerZoom(1, 1.7, 1.22, 55)).toBe(1);
  expect(observerZoom(50, .6, 1.22, 55)).toBeLessThan(observerZoom(50, 1.7, 1.22, 55));
  expect(observerZoom(5000, 1.7, 1.22, 55)).toBe(16);
});
