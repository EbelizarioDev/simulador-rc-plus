import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { stripState } from '../../src/app/flight';
import { maxStaticThrust, stallSpeed, validateAircraft, weight } from '../../src/core/aircraft';
import { airspeed, controls, fly, lowestClearance, pitchOf, trimmedState, trimOf } from './harness';

const cases = [
  { id: 'extra-300-2000', span: 2, stall: [9, 11], cruise: [19, 25], ratio: 1.8 },
  { id: 'j3-1300', span: 1.3, stall: [6, 8], cruise: [10, 15], ratio: 0.6 },
  { id: 'pa18-super-cub-v2-1700', span: 1.7, stall: [7, 8.2], cruise: [14.5, 17.5], ratio: 0.9 },
  { id: 't28-1400', span: 1.4, stall: [9, 11], cruise: [16, 23], ratio: 0.95 },
  { id: 'p51d-1450', span: 1.45, stall: [9, 11], cruise: [18, 23], ratio: 1.05 },
  { id: 'p51d-800', span: .8, stall: [7, 8.5], cruise: [12, 17], ratio: 0.85 },
];

for (const { id, span, stall, cruise, ratio } of cases) {
  it(id + ' trims, rotates, touches down and rolls out upright', () => {
    const file = new URL('../../src/data/aircraft/' + id + '.json', import.meta.url);
    const plane = validateAircraft(JSON.parse(readFileSync(file, 'utf8')));
    expect(plane.geometry.wingspan).toBe(span);
    expect(maxStaticThrust(plane) / weight(plane)).toBeCloseTo(ratio, 2);
    const vs = stallSpeed(plane);
    expect(vs).toBeGreaterThan(stall[0]!);
    expect(vs).toBeLessThan(stall[1]!);
    const trim = trimOf(plane);
    expect(trim.speedMs).toBeGreaterThan(cruise[0]!);
    expect(trim.speedMs).toBeLessThan(cruise[1]!);
    const level = fly(plane, trimmedState(plane), () => controls({ throttle: trim.throttle }), 5);
    expect(level.position.z).toBeCloseTo(-400, 1);
    const up = fly(plane, stripState(plane), (_, s) => controls({
      throttle: 1, elevator: airspeed(s) > vs ? (id === 'extra-300-2000' ? 0.18 : 0.43) - pitchOf(s) : 0,
    }), id === 'j3-1300' ? 6 : 4);
    expect(lowestClearance(plane, up)).toBeGreaterThan(1);
    expect(Math.abs(pitchOf(up))).toBeLessThan(0.6);
    const approach = trimmedState(plane);
    const touchdown = { ...approach, position: { x: 0, y: 0, z: -0.65 },
      velocity: { x: 1.2 * vs, y: 0, z: 0.55 }, thrust: 0 };
    const end = fly(plane, touchdown, () => controls(), 7, (_, s) => {
      if (Math.abs(pitchOf(s)) > 0.45) throw new Error('Unstable rollout');
    }, 0.25);
    expect(Math.abs(lowestClearance(plane, end))).toBeLessThan(0.003);
    expect(airspeed(end)).toBeLessThan(vs * 0.75);
  });
}
