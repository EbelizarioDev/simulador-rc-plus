import { describe, expect, it } from 'vitest';
import { Line, Mesh } from 'three';
import { initialState } from '../../src/core/simulation';
import { vec3 } from '../../src/core/frames';
import { LandingRun, gates, targetX } from '../../src/sim/landing-run';
import { LandingGuide } from '../../src/render/landing-guide';
import { AppFlight } from '../../src/app/flight';
import approach from '../../src/lessons/definitions/approach-and-landing.json' with { type: 'json' };

const at = (x: number, altitude: number, y = 0, sink = 1) =>
  initialState({ position: vec3(x, y, -altitude), velocity: vec3(11, 0, sink) });

describe('free landing practice', () => {
  it('interpolates crossings, measures the last descent before contact and ignores bounces', () => {
    const run = new LandingRun(at(-80, 12));
    run.observe(at(10, 1.2, 0, .8), false);
    expect(run.hits).toBe(4);
    run.observe(at(targetX, .133, 1, 0), true);
    run.observe(at(23, .2), false);
    run.observe(at(26, .133), true);
    expect(run.touchdown).toEqual({ x: targetX, offset: 1, sink: .8, hits: 4 });
  });

  it('rejects high and wide crossings and never awards the same gate twice', () => {
    const run = new LandingRun(at(-80, 12));
    run.observe(at(-60, 12), false);
    run.observe(at(-40, 7.2, 4), false);
    run.observe(at(-80, 12), false);
    run.observe(at(-20, 4.8), false);
    expect([run.next, run.hits]).toEqual([3, 1]);
  });

  it('tracks a real unpowered approach to first wheel contact', () => {
    const flight = new AppFlight();
    flight.startAt(approach.start);
    const run = new LandingRun(flight.state);
    for (let i = 0; i < 7500 && !run.touchdown && !flight.crashed; i++) {
      flight.stepOnce();
      run.observe(flight.state, !flight.readings().airborne);
    }
    expect(run.touchdown?.sink).toBeGreaterThan(0);
    expect(run.touchdown?.x).toBeGreaterThan(approach.start.northM);
  });

  it('hides passed gates, maps the last path from NED and clears it on a fresh attempt', () => {
    const guide = new LandingGuide();
    expect(guide.group.visible).toBe(false);
    guide.show(1);
    const bars = guide.group.children.filter(o => o instanceof Mesh && o.visible && o.geometry.type === 'BoxGeometry');
    expect(bars.length).toBe((gates.length - 1) * 4);
    guide.previous([vec3(-80, 2, -12), vec3(20, 0, 0)]);
    const line = guide.group.children.find(o => o instanceof Line) as Line;
    expect(Array.from(line.geometry.attributes.position!.array).slice(0, 3)).toEqual([-80, 12, 2]);
    guide.previous([]);
    expect(line.visible).toBe(false);
    guide.show(undefined);
    expect(guide.group.visible).toBe(false);
  });
});
