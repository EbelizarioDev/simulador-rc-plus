/**
 * What the flaps do to an aeroplane (S7, S8 of `odd/tasks/selector-y-piezas.md`): the nose comes up,
 * the aeroplane climbs a little and slows down, and only then does the nose drop. Shared by every
 * airframe that has them, from the factory or from the kit.
 */
import { describe, expect, it } from 'vitest';

import { stallSpeed, type Aircraft } from '../../src/core/aircraft';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';
import {
  STEPS_PER_SECOND, airspeed, alphaOf, ceilingAlpha, climbRateOf, controls, fly, pitchOf, trimOf, trimmedState,
} from './harness';

const DEG = Math.PI / 180;

interface Sample { readonly t: number; readonly pitch: number; readonly speed: number; readonly height: number; readonly q: number; readonly alpha: number }

function record(plane: Aircraft, from: FlightState, stick: Parameters<typeof controls>[0], seconds: number): Sample[] {
  const track: Sample[] = [];
  fly(plane, from, () => controls(stick), seconds, (i, s) => track.push({
    t: i / STEPS_PER_SECOND, pitch: pitchOf(s), speed: airspeed(s), height: from.position.z - s.position.z,
    q: s.rates.y, alpha: alphaOf(s),
  }));
  return track;
}
const at = (track: readonly Sample[], t: number): Sample => track[Math.round(t * STEPS_PER_SECOND) - 1]!;
/** Trimmed cruise that has already flown a step, so the flaps start from where they are. */
const cruise = (plane: Aircraft): FlightState => fly(plane, trimmedState(plane), () => controls({ throttle: 0.5 }), 0.1);

/** Level flight with the flaps already out, found by a pilot who holds height at fixed throttle. */
function heldLevel(plane: Aircraft, flap: number, throttle = 0.5): { state: FlightState; elevator: number; worst: number } {
  let elevator = 0, worst = 0;
  const target = trimOf(plane).alphaRad;
  let held = 0;
  const state = fly(plane, cruise(plane), (_, s) => {
    held = Math.max(-0.6, Math.min(0.6, held - 0.0008 * climbRateOf(s)));
    elevator = Math.max(-1, Math.min(1, held - 0.12 * climbRateOf(s) - 0.5 * (pitchOf(s) - target) - 0.15 * s.rates.y));
    return controls({ throttle, flap, elevator });
  }, 30, () => { worst = Math.max(worst, Math.abs(elevator)); });
  return { state, elevator, worst };
}

export function describeFlaps(name: string, plane: Aircraft): void {
  describe(`flaps on ${name}`, () => {
    const trim = trimOf(plane);
    const vs = stallSpeed(plane);

    it.each([0.5, 1])('raises the nose, balloons and slows at lever %d, hands off', (flap) => {
      const start = cruise(plane);
      const track = record(plane, start, { throttle: 0.5, flap }, 25);
      // Nose up from the first instant, never down first.
      expect(at(track, 0.1).q).toBeGreaterThan(0);
      expect(at(track, 0.3).q).toBeGreaterThan(1 * DEG);
      const peak = track.reduce((a, b) => (b.pitch > a.pitch ? b : a));
      expect(peak.t).toBeGreaterThan(1);
      expect(peak.t).toBeLessThan(3.5);
      expect(peak.pitch - trim.alphaRad).toBeGreaterThan(4 * DEG);
      expect(Math.min(...track.filter((s) => s.t <= peak.t).map((s) => s.pitch))).toBeGreaterThan(trim.alphaRad - 0.05 * DEG);
      // A small climb, and by then the speed is going.
      expect(at(track, 2).height).toBeGreaterThan(0.8);
      expect(at(track, 3).speed).toBeLessThan(0.9 * trim.speedMs);
      expect(at(track, 25).speed).toBeLessThan(0.9 * trim.speedMs);
      // The nose comes down after the speed does.
      const nose = track.find((s) => s.t > peak.t && s.pitch < trim.alphaRad)!;
      expect(nose.speed).toBeLessThan(0.85 * trim.speedMs);
      // Bounded: no loop and no stall.
      expect(peak.pitch).toBeLessThan(25 * DEG);
      expect(Math.min(...track.map((s) => s.pitch))).toBeGreaterThan(-25 * DEG);
      expect(Math.max(...track.map((s) => s.alpha))).toBeLessThan(ceilingAlpha(plane));
      expect(Math.min(...track.map((s) => s.speed))).toBeGreaterThan(vs);
      // And settled by the end.
      expect(Math.abs(at(track, 25).pitch - at(track, 22).pitch)).toBeLessThan(2 * DEG);
    });

    it('does the opposite when they come in', () => {
      // Settled with them out, hands off, against the same flight with them left out.
      const out = fly(plane, cruise(plane), () => controls({ throttle: 0.5, flap: 1 }), 40);
      const track = record(plane, out, { throttle: 0.5, flap: 0 }, 8);
      const kept = record(plane, out, { throttle: 0.5, flap: 1 }, 8);
      expect(at(track, 0.1).q - at(kept, 0.1).q).toBeLessThan(0);
      expect(at(track, 0.3).q - at(kept, 0.3).q).toBeLessThan(-0.5 * DEG);
      const low = Math.min(...track.filter((s) => s.t < 2).map((s) => s.pitch));
      expect(low).toBeLessThan(pitchOf(out) - 0.5 * DEG);
      expect(low).toBeGreaterThan(pitchOf(out) - 20 * DEG);
      // It sinks under the other one, picks up speed, and the speed brings the nose back up.
      expect(at(track, 1).height).toBeLessThan(at(kept, 1).height);
      expect(at(track, 3).speed).toBeGreaterThan(at(kept, 3).speed + 1);
      expect(Math.max(...track.map((s) => s.pitch))).toBeGreaterThan(pitchOf(out) + 3 * DEG);
      expect(Math.max(...track.map((s) => s.alpha))).toBeLessThan(ceilingAlpha(plane));
    });

    it('can be held level with the elevator while they run out and afterwards', () => {
      for (const flap of [0.5, 1]) {
        const { state, elevator, worst } = heldLevel(plane, flap);
        expect(Math.abs(climbRateOf(state))).toBeLessThan(0.1);
        expect(Math.abs(elevator)).toBeLessThan(0.5);
        expect(worst).toBeLessThan(0.95);
        expect(airspeed(state)).toBeGreaterThan(1.1 * vs);
      }
    });

    it('flies a steady approach with full flaps, hands off', () => {
      for (const throttle of [0, 0.25]) {
        const track = record(plane, initialState({
          ...cruise(plane), velocity: vec3(1.35 * vs, 0, 1), attitude: quatFromAxisAngle(vec3(0, 1, 0), 0), flap: 1,
        }), { throttle, flap: 1 }, 25);
        const tail = track.slice(-3 * STEPS_PER_SECOND);
        const spread = (pick: (s: Sample) => number) => Math.max(...tail.map(pick)) - Math.min(...tail.map(pick));
        expect(spread((s) => s.speed)).toBeLessThan(1);
        expect(spread((s) => s.pitch)).toBeLessThan(3 * DEG);
        expect(tail.at(-1)!.speed).toBeGreaterThan(vs);
        expect(Math.max(...track.map((s) => s.alpha))).toBeLessThan(ceilingAlpha(plane));
      }
    });

    it('stays bounded at full throttle and from slow flight', () => {
      const slow = initialState({ ...cruise(plane), velocity: vec3(1.3 * vs, 0, 0), attitude: quatFromAxisAngle(vec3(0, 1, 0), 0.08) });
      for (const [from, throttle] of [[cruise(plane), 1], [slow, 0.5]] as const) {
        const track = record(plane, from, { throttle, flap: 1 }, 12);
        expect(Math.max(...track.map((s) => Math.abs(s.pitch)))).toBeLessThan(65 * DEG);
        expect(Math.max(...track.map((s) => s.alpha))).toBeLessThan(ceilingAlpha(plane));
      }
    });
  });
}
