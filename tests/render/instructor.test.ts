import { describe, it, expect } from 'vitest';
import { flyExample } from '../../src/app/instructor';
import { ReplayTimeline } from '../../src/app/replay';
import { AppFlight } from '../../src/app/flight';
import { ReplayRoute } from '../../src/render/replay-route';
import { nedToThree } from '../../src/render/frame';
import { LandingRun, targetX } from '../../src/sim/landing-run';
import { DOWN, FORWARD, rotateBodyToWorld } from '../../src/core/frames';
import { hasCriticalDamage } from '../../src/core/damage';

describe('recorded instruction on the stock Ranger', () => {
  it('passes every gate, touches down at the target and brakes to a stop', () => {
    const { frames } = flyExample('landing');
    const run = new LandingRun(frames[0]!.state);
    for (const f of frames) run.observe(f.state, !f.instruments.airborne);
    const contact = run.touchdown!;
    expect(contact.hits).toBe(4);
    expect(Math.abs(contact.x - targetX)).toBeLessThan(.2);
    expect(Math.abs(contact.offset)).toBeLessThan(.1);
    expect(contact.sink).toBeLessThan(.4);
    const end = frames.at(-1)!;
    expect(end.speedKmh).toBeLessThan(.1);
    expect(end.brakesOn).toBe(true);
    expect(end.state.position.x).toBeLessThan(60);
    const timeline = new ReplayTimeline(frames);
    const touch = timeline.marks.find(m => m.label === 'Toma');
    expect(frames[touch!.index]!.state.position.x).toBe(contact.x);
  });

  it.each(['roll', 'loop', 'landing'] as const)('can hand over a real %s sample without changing the path', kind => {
    const { frames, cues } = flyExample(kind);
    expect(frames.every((f, i) => !hasCriticalDamage(f.damage) && !f.windOn
      && (i === 0 || f.state.time > frames[i - 1]!.state.time))).toBe(true);
    const end = frames.at(-1)!;
    expect(cues.at(-1)!.at).toBeLessThan(end.state.time);
    const flight = new AppFlight(true);
    flight.restore(frames[32]!);
    for (let i = 0; i < 10; i++) flight.stepOnce();
    expect(flight.state).toEqual(frames[33]!.state);
    if (kind === 'landing') return;
    const upsideDown = frames.find(f => rotateBodyToWorld(f.state.attitude, DOWN).z < -.95)!;
    const direction = rotateBodyToWorld(upsideDown.state.attitude, FORWARD);
    expect(kind === 'loop' ? direction.x < -.9 : direction.x > .9).toBe(true);
    expect(Math.abs(end.state.velocity.z)).toBeLessThan(.2);
    expect(Math.abs(end.instruments.pitch)).toBeLessThan(.05);
    expect(Math.abs(end.instruments.bank)).toBeLessThan(.015);
    expect(Math.abs(end.heightM - frames[0]!.heightM)).toBeLessThan(.5);
    expect(Math.abs(end.speedKmh - frames[0]!.speedKmh)).toBeLessThan(1);
  });

  it('frames the entire recorded pass, including after a rotation of the device', () => {
    const route = new ReplayRoute();
    for (const kind of ['roll', 'landing', 'loop'] as const) {
      const states = flyExample(kind).frames.map(f => f.state);
      route.set(states, 1.22, 16 / 9);
      for (const aspect of [16 / 9, .45, 1.2]) {
        route.show(0, states[0]!, aspect, true);
        route.camera.updateMatrixWorld(true);
        const points = states.map(s => nedToThree(s.position).project(route.camera));
        expect(points.every(p => Math.abs(p.x) < .9 && p.y > -.45 && p.y < .76
          && p.z > -1 && p.z < 1)).toBe(true);
      }
    }
  });
});
