/**
 * An airframe spinning on its wheels travels sideways, and then the speed through the propeller
 * disc crosses zero with the motor turning. The wake over the tail must stay bounded there: unbounded,
 * its pitching moment threw the aircraft into the air or into NaN (odd/tasks/orden-23-dic.md, S1).
 */
import { describe, expect, it } from 'vitest';

import { quatFromAxisAngle, magnitude, vec3 } from '../../src/core/frames';
import { restHeight, restingPitchRad } from '../../src/core/ground';
import { initialState, step } from '../../src/core/simulation';
import { AIRCRAFT_REGISTRY } from '../../src/data/aircraft/registry';

describe('spinning on the ground', () => {
  it.each(AIRCRAFT_REGISTRY.map(({ id, aircraft }) => ({ id, aircraft })))(
    '$id stays on the strip whatever the throttle',
    ({ aircraft }) => {
      for (const throttle of [0, 0.3, 1]) {
        for (const speed of [0, 3, 6]) {
          for (const yawRate of [-6, 3, 6]) {
            let state = initialState({
              position: vec3(0, 0, -restHeight(aircraft)),
              velocity: vec3(speed, 0, 0),
              attitude: quatFromAxisAngle(vec3(0, 1, 0), restingPitchRad(aircraft)),
              rates: vec3(0, 0, yawRate),
            });
            let fastestTurn = 0;
            let highest = 0;
            for (let index = 0; index < 375; index += 1) {
              state = step(aircraft, state, { throttle, elevator: 0, aileron: 0, rudder: 0 });
              fastestTurn = Math.max(fastestTurn, magnitude(state.rates));
              highest = Math.max(highest, -state.position.z);
            }
            const label = `throttle ${throttle}, ${speed} m/s, ${yawRate} rad/s`;
            expect(magnitude(state.velocity), label).toBeLessThan(20);
            expect(fastestTurn, label).toBeLessThan(12);
            expect(highest, label).toBeLessThan(1);
          }
        }
      }
    },
    20_000,
  );
});
