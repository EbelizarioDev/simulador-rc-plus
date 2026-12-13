// Run with node --import ./tools/demo/hooks.mjs scripts/compare-ground-effect.mjs
import assert from 'node:assert/strict';
import { step } from '../src/core/simulation.ts';
import { groundEffectFactor } from '../src/core/ground-effect.ts';
import {
  STEPS_PER_SECOND, airspeed, controls, derivedStallSpeedMs, groundedState,
  loadAircraft, lowestClearance,
} from '../tests/scenario/harness.ts';

const ranger = loadAircraft();
// Rounded fixture from tests/unit/ground-effect.test.ts, independent of Three.js.
const wingOffset = 0.0972469;
const rotationSpeed = 1.15 * derivedStallSpeedMs(ranger);

function takeoff(rotation, offset) {
  let state = groundedState(ranger);
  for (let i = 1; i <= 30 * STEPS_PER_SECOND; i++) {
    const elevator = airspeed(state) >= rotationSpeed ? rotation : 0;
    state = step(ranger, state, controls({ throttle: 1, elevator }), undefined, 0, offset);
    if (lowestClearance(ranger, state) > 0.001) {
      return { distanceM: state.position.x, seconds: i / STEPS_PER_SECOND, speedMs: airspeed(state) };
    }
  }
  throw new Error('No hubo despegue en 30 s');
}

const start = groundedState(ranger);
assert.equal(groundEffectFactor(ranger, start), 1);
const factor = groundEffectFactor(ranger, start, wingOffset);
assert.ok(factor > 0 && factor < 1);
console.log('Factor inicial de resistencia inducida', factor);
for (const rotation of [0.5, 1]) {
  const base = takeoff(rotation, undefined);
  const near = takeoff(rotation, wingOffset);
  console.log({ rotation, base, near, deltaM: near.distanceM - base.distanceM });
}
