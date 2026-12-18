import { describe, expect, it } from 'vitest';
import { vec3 } from '../../src/core/frames';
import { initialState } from '../../src/core/simulation';
import { LandingPractice } from '../../src/app/landing-practice';
import { AppFlight } from '../../src/app/flight';
import { FlightHistory } from '../../src/app/history';
import { ReplayTimeline } from '../../src/app/replay';
import { landingScore, targetX } from '../../src/sim/landing-run';
import { defaultAircraft, nextAircraft } from '../../src/data/aircraft/registry';
import approach from '../../src/lessons/definitions/approach-and-landing.json';

describe('the precision landing report', () => {
  it('awards up to 100 independent practice points with no negative component', () => {
    const good = { x: targetX, offset: 0, hits: 4, sink: .32 };
    expect(landingScore(good).total).toBe(100);
    expect(landingScore({ ...good, offset: 3, x: targetX - 4 })).toEqual({
      total: 75, precision: 25, softness: 30, alignment: 20, distance: 5,
    });
    expect(landingScore({ ...good, x: -80, hits: 0, sink: 2 }).total).toBe(0);
  });

  it('keeps the first contact and each gate at its own physics tick, with a new future on rewind', () => {
    const f = new AppFlight();
    const history = new FlightHistory();
    f.startAt(approach.start);
    history.observe(f, false);
    const practice = new LandingPractice(f, history);
    practice.start();
    const step = () => {
      f.stepOnce();
      history.observe(f, false, practice.observe());
    };
    for (let i = 0; i < 5000 && !practice.report; i++) step();
    const first = practice.report!.current;
    expect(first.crossings.length).toBeGreaterThan(1);
    expect(practice.reviewable).toBe(true);
    for (let i = 0; i < 120; i++) step();
    const t = new ReplayTimeline(history.replay(f, false));
    t.seek(first.time);
    expect(t.current.state.time).toBe(first.time);
    expect(t.marks).toContainEqual({ index: t.frameIndex, label: 'Toma' });
    for (const gate of first.crossings) {
      t.seek(gate.time);
      expect(t.current.state.time).toBe(gate.time);
      expect(t.current.instruments.airborne).toBe(true);
      expect(gate.speedKmh).toBeGreaterThan(0);
    }
    t.seek(first.crossings[0]!.time);
    expect(history.rewind(f, t.current)).toBeDefined();
    expect(practice.active).toBe(false);
    practice.rewind();
    expect(practice.previous).toBe(first);
    expect(practice.reviewable).toBe(false);
    expect(practice.run?.next).toBe(1);
    expect(practice.run?.touchdown).toBeUndefined();
    for (let i = 0; i < 5000 && !practice.report; i++) step();
    expect(practice.report?.current.contact).toEqual(first.contact);
    expect(practice.report?.previous).toBe(first);
    expect(practice.report?.current.crossings).toEqual(first.crossings);
    expect(practice.report?.best).toBe(first.score.total);
    f.selectAircraft(nextAircraft(defaultAircraft()).aircraft);
    expect(practice.active).toBe(false);
    practice.start();
    expect(practice.previous).toBeUndefined();
    practice.close();
    expect(practice.run).toBeUndefined();
  });

  it('captures a short bounce between samples and enforces a 30 second window', () => {
    const f = new AppFlight();
    const history = new FlightHistory();
    const put = (time: number, height: number) => {
      f.state = initialState({ time, position: vec3(0, 0, -height) });
      history.observe(f, false);
      history.observe(f, false);
    };
    put(0, .2);
    put(.012, .133);
    put(.020, .163);
    put(.048, .133);
    expect(history.track).toHaveLength(4);
    const t = new ReplayTimeline(history.track);
    expect(t.marks.map(m => m.label)).toEqual(['Toma', 'Despegue', 'Toma']);
    put(30.03, .133);
    expect(history.track[0]!.state.time).toBe(.048);
    expect(history.replay(f, false)).toHaveLength(2);
  });
});
