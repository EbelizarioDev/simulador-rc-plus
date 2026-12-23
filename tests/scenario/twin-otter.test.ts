import { expect, it } from 'vitest';
import { aircraftById, TWIN_OTTER_ID } from '../../src/data/aircraft/registry';
import { controls, fly, trimmedState, trimOf } from './harness';
import { buildFlightModel } from '../../src/render/ranger';
import { disposeAirframe } from '../../src/render/airframe';
import { createDamageState, shed } from '../../src/core/damage';

const { aircraft } = aircraftById(TWIN_OTTER_ID);

it('holds course on both engines and yaws towards the failed one', () => {
  const start = trimmedState(aircraft), throttle = trimOf(aircraft).throttle;
  const run = (engineOut?: 'left' | 'right') => fly(aircraft, start,
    () => controls({ throttle, ...(engineOut && { engineOut }) }), .2);
  expect(run().rates.z).toBeCloseTo(0, 6);
  expect(run('left').rates.z).toBeLessThan(0);
  expect(run('right').rates.z).toBeGreaterThan(0);
});

it('wears two paints and loses only the struck propeller', () => {
  const model = buildFlightModel(aircraft);
  expect(model.liveries).toHaveLength(2);
  model.setLivery!(1);
  expect(model.livery!()).toBe(model.liveries![1]);
  const damage = shed(aircraft, createDamageState(), 'leftPropeller');
  expect(damage.propellers).toEqual([1, 0]);
  model.setDamage(damage);
  expect(model.propeller.visible).toBe(false);
  expect(model.group.getObjectByName('rightPropeller')?.visible).toBe(true);
  disposeAirframe(model);
});
