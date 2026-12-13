import { describe, expect, it } from 'vitest';
import { vec3 } from '../../src/core/frames';
import { initialState } from '../../src/core/simulation';
import { defaultAircraft, nextAircraft } from '../../src/data/aircraft/registry';
import { AppFlight } from '../../src/app/flight';
import { FlightHistory } from '../../src/app/history';
import { flyExample } from '../../src/app/instructor';
import { RingPractice, ringStart } from '../../src/app/ring-practice';
import { RingGuide } from '../../src/render/ring-guide';
import { beats, courses, rankPasses, RingRun } from '../../src/sim/rings';

const point = (x: number, east: number, height: number, time: number) =>
  initialState({ position: vec3(x, east, -height), time });

describe('ring courses', () => {
  it('measures in the plane of the ring and scores each only once, forward', () => {
    const a = point(-92, -3, 18, 0);
    const run = new RingRun('level', a);
    expect(run.observe(point(-50, 1.5, 18, .1))).toBe(true);
    expect(run.passes[0]).toMatchObject({ distance: 0, points: 100 });
    expect(run.observe(a)).toBe(false);
    const ring = run.next!;
    const edge = point(ring.x, ring.radius, ring.height, .2);
    run.observe(edge);
    expect(run.passes[1]!.points).toBe(50);
    run.observe(point(-7, 0, 30, .4));
    expect(run.passes[2]!.points).toBe(0);
    expect(run.passes[2]!.heightError).toBeGreaterThan(0);
    run.rewind(edge);
    expect(run.passes).toHaveLength(2);
    expect(run.next).toBe(courses.level.rings[2]);
    run.observe(point(138, 0, 22, .6));
    expect(run.done).toBe(true);
    expect(run.passes).toHaveLength(8);
  });

  it('orders personal records by hits, then precision, then elapsed time', () => {
    const run = new RingRun('level', point(-92,0,18,0));
    for (const ring of run.rings) run.observe(point(ring.x,ring.east,ring.height,ring.x + 92));
    const perfect = run.passes;
    expect(rankPasses(perfect)).toEqual({ hits: 8, points: 800, time: 224 });
    expect(beats(perfect, perfect)).toBe(false);
    const fast = perfect.map(pass => ({ ...pass, time: pass.time - 1 }));
    expect(beats(fast, perfect)).toBe(true);
    const marginal = fast.map(pass => ({ ...pass, points: 50 }));
    expect(beats(perfect, marginal)).toBe(true);
    expect(beats(marginal, perfect.slice(1))).toBe(true);
  });

  it('flies the example through all eight openings and hands over the correct remaining rings', () => {
    const demo = flyExample('slalom');
    const review = demo.rings!;
    const rank = rankPasses(review.passes);
    expect(rank.hits).toBe(8);
    expect(rank.points).toBeGreaterThan(700);
    expect(demo.frames.every(frame => frame.controls.throttle === .5 && frame.heightM > 15)).toBe(true);
    for (const p of review.passes) expect(demo.frames.some(frame => frame.state.time === p.time)).toBe(true);
    const f = new AppFlight();
    const history = new FlightHistory();
    const round = new RingPractice(f, history);
    const sample = demo.frames.find(frame => frame.state.time === review.passes[4]!.time)!;
    f.restore(sample);
    round.start('slalom', review);
    expect(round.run!.next).toBe(courses.slalom.rings[5]);
    expect(round.assisted).toBe(true);
    expect(round.improved).toBe(false);
  });

  it.each([false, true])('starts near level and forks a real practice without losing the record (Cub %s)', cub => {
    const f = new AppFlight(false, (cub ? nextAircraft(defaultAircraft()) : defaultAircraft()).aircraft);
    const history = new FlightHistory();
    const round = new RingPractice(f, history);
    const start = () => {
      f.startAt(ringStart(cub));
      history.observe(f, false);
      round.start('level');
    };
    const fly = () => {
      for (let i = 0; i < 5000 && !round.run!.done; i++) {
        f.stepOnce();
        history.observe(f, false, round.observe());
      }
    };
    start(); fly();
    expect(round.run?.done).toBe(true);
    expect(round.improved).toBe(true);
    const passes = round.run!.passes;
    expect(passes[0]!.distance).toBeLessThan(.3);
    expect(rankPasses(passes).hits).toBeGreaterThanOrEqual(5);
    for (const p of passes) expect(history.track.some(frame => frame.state.time === p.time)).toBe(true);
    const fifth = history.track.find(frame => frame.state.time === passes[4]!.time)!;
    expect(history.rewind(f, fifth)).toBe(fifth);
    round.rewind(f.state);
    expect(round.run!.passes).toHaveLength(5);
    expect(round.previous?.passes).toHaveLength(8);
    fly();
    expect(round.assisted).toBe(true);
    expect(round.improved).toBe(false);
    start();
    expect(round.previous!.trace.length).toBeGreaterThan(100);
    f.setWind(true);
    f.stepOnce();
    round.observe();
    expect(round.assisted).toBe(true);
    f.reset();
    expect(round.active).toBe(false);
    round.close();
    expect(round.run).toBeUndefined();
  });

  it('moves the amber ring into NED position without allocating more objects or showing stale gates', () => {
    const guide = new RingGuide();
    const target = guide.group.getObjectByName('targetRing')!;
    for (const kind of ['level', 'slalom', 'level'] as const) {
      for (const [index, ring] of courses[kind].rings.entries()) {
        guide.show(kind, index);
        expect(target.position.toArray()).toEqual([ring.x, ring.height, ring.east]);
        expect(target.scale.x).toBe(ring.radius);
        expect(guide.group.children).toHaveLength(5);
      }
      guide.show(kind, 8);
      expect(guide.group.visible).toBe(false);
    }
  });
});
