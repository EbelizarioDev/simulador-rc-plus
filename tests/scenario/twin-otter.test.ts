import { rollRateDegPerSecond } from '../../src/app/garage-stats';
import { expect, it } from 'vitest';
import { ReplayTimeline } from '../../src/app/replay';
import { aircraftById, TWIN_OTTER_ID } from '../../src/data/aircraft/registry';
import { maxStaticThrust, stallSpeed, weight } from '../../src/core/aircraft';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { initialState } from '../../src/core/simulation';
import { minimumControlSpeed } from '../../src/core/twin';
import {
  airspeed, alphaOf, bankAngleOf, climbRateOf, controls, fly, groundedState, headingOf, lowestClearance, pitchOf, trimmedState, trimOf,
} from './harness';
import { buildFlightModel } from '../../src/render/ranger';
import { disposeAirframe } from '../../src/render/airframe';
import { createDamageState, shed } from '../../src/core/damage';

const { aircraft } = aircraftById(TWIN_OTTER_ID);
const vs = stallSpeed(aircraft);
const clamp = (v: number, low = -1, high = 1) => Math.min(high, Math.max(low, v));

it('trims hands off at half throttle, well over its stall', () => {
  const trim = trimOf(aircraft);
  expect(trim.speedMs).toBeGreaterThan(18);
  expect(trim.speedMs).toBeLessThan(21);
  const end = fly(aircraft, trimmedState(aircraft), () => controls({ throttle: trim.throttle }), 20);
  expect(end.position.z).toBeCloseTo(-400, 1);
  expect(bankAngleOf(end)).toBeCloseTo(0, 6);
});

it('leaves the ground sooner with the first flap', () => {
  const takeoff = (flap: number) => {
    let run = 0;
    const end = fly(aircraft, groundedState(aircraft), (_, s) => controls({ throttle: 1, flap,
      elevator: airspeed(s) > vs ? clamp(3 * (.17 - pitchOf(s)) - .3 * s.rates.y) : 0 }), 5, (_, s) => {
      if (run === 0 && lowestClearance(aircraft, s) > .02) run = s.position.x;
    });
    expect(Math.abs(bankAngleOf(end))).toBeLessThan(.01);
    expect(-end.position.z).toBeGreaterThan(5);
    return run;
  };
  expect(takeoff(.5)).toBeLessThan(takeoff(0) - 1);
  expect(takeoff(.5)).toBeGreaterThan(10);
  expect(takeoff(.5)).toBeLessThan(18);
});

it('mushes in the stall without dropping a wing and flies out hands off', () => {
  let highest = 0;
  const slow = fly(aircraft, trimmedState(aircraft), (_, s) => controls({ elevator: clamp(4 * (.3 - pitchOf(s))) }), 6,
    (_, s) => { highest = Math.max(highest, alphaOf(s)); });
  expect(vs).toBeGreaterThan(9);
  expect(vs).toBeLessThan(10.2);
  expect(highest).toBeGreaterThan(aircraft.lift.alphaStall);
  expect(Math.abs(bankAngleOf(slow))).toBeLessThan(.01);
  const out = fly(aircraft, slow, () => controls({ throttle: .5 }), 6);
  expect(airspeed(out)).toBeGreaterThan(1.5 * vs);
  expect(alphaOf(out)).toBeLessThan(.12);
});

it('pulls more than it weighs, as its maker claims', () => {
  expect(maxStaticThrust(aircraft) / weight(aircraft)).toBeGreaterThan(1.05);
  let up = 0;
  fly(aircraft, initialState({ position: vec3(0, 0, -100), velocity: vec3(0, 0, -16), thrust: maxStaticThrust(aircraft),
    attitude: quatFromAxisAngle(vec3(0, 1, 0), Math.PI / 2 - .001) }),
  (_, s) => controls({ throttle: 1, elevator: clamp(3 * (1.5 - pitchOf(s)) - .5 * s.rates.y) }), 6, (_, s) => { up = -s.velocity.z; });
  expect(up).toBeGreaterThan(3);
});

it('rolls like a transport: livelier than the small trainer, calmer than the aerobatic trainer', () => {
  const rate = rollRateDegPerSecond(aircraft);
  expect(rate).toBeGreaterThan(110);
  expect(rate).toBeLessThan(175);
});

it.each(['left', 'right'] as const)('holds level flight and heading with the %s engine out, on part of the rudder', (engineOut) => {
  let turned = 0, climbed = 0, rudder = 0;
  const end = fly(aircraft, trimmedState(aircraft), (_, s) => {
    turned += headingOf(s) / 250;
    climbed -= climbRateOf(s) / 250;
    rudder = clamp(-3 * headingOf(s) - 2 * turned - .5 * s.rates.z);
    return { ...controls({ throttle: .5, rudder, aileron: clamp(-2 * bankAngleOf(s) - .3 * s.rates.x),
      elevator: clamp(-.12 * climbRateOf(s) + .1 * climbed) }), engineOut };
  }, 30);
  expect(Math.abs(headingOf(end))).toBeLessThan(.02);
  expect(Math.abs(climbRateOf(end))).toBeLessThan(.1);
  expect(airspeed(end)).toBeGreaterThan(1.4 * vs);
  expect(engineOut === 'left' ? rudder : -rudder).toBeGreaterThan(.1);
  expect(Math.abs(rudder)).toBeLessThan(.6);
});

it('loses its heading below the minimum control speed and holds it above', () => {
  const vmc = minimumControlSpeed(aircraft);
  expect(vmc).toBeGreaterThan(1.1 * vs);
  expect(vmc).toBeLessThan(1.6 * vs);
  // Full rudder against one engine at full throttle, from both sides of that speed.
  const yaw = (speed: number) => fly(aircraft, initialState({ position: vec3(0, 0, -100), velocity: vec3(speed, 0, 0), thrust: 0,
    attitude: quatFromAxisAngle(vec3(0, 1, 0), .05) }), () => ({ ...controls({ throttle: 1, rudder: 1 }), engineOut: 'left' as const }), .3).rates.z;
  expect(yaw(.6 * vmc)).toBeLessThan(yaw(1.2 * vmc));
  expect(yaw(1.2 * vmc)).toBeGreaterThan(0);
});

it('lands on its main wheels with full flaps and stops straight', () => {
  const speed = 1.3 * vs, slope = .1;
  let sink = 0, nose = 0, touched = false;
  const start = initialState({ position: vec3(0, 0, -10), velocity: vec3(speed * Math.cos(slope), 0, speed * Math.sin(slope)), thrust: 3, flap: 1 });
  const end = fly(aircraft, start, (_, s) => {
    const height = lowestClearance(aircraft, s);
    return controls({ flap: 1, throttle: touched ? 0 : height < .6 ? .1 : clamp(.25 + .15 * (s.velocity.z - 1), 0, 1),
      elevator: touched ? 0 : clamp(4 * ((height < .8 ? .10 : 0) - pitchOf(s)) - .4 * s.rates.y) });
  }, 20, (_, s) => {
    if (!touched) { sink = -climbRateOf(s); nose = pitchOf(s); }
    if (lowestClearance(aircraft, s) < .002) touched = true;
  }, .3);
  expect(touched).toBe(true);
  expect(sink).toBeLessThan(1);
  expect(nose).toBeGreaterThan(.01);
  expect(airspeed(end)).toBeLessThan(.5);
  expect(Math.abs(bankAngleOf(end))).toBeLessThan(.01);
});

it('holds course on both engines and yaws towards the failed one', () => {
  const start = trimmedState(aircraft), throttle = trimOf(aircraft).throttle;
  const run = (engineOut?: 'left' | 'right') => fly(aircraft, start,
    () => controls({ throttle, ...(engineOut && { engineOut }) }), .2);
  expect(run().rates.z).toBeCloseTo(0, 6);
  expect(run('left').rates.z).toBeLessThan(0);
  expect(run('right').rates.z).toBeGreaterThan(0);
});

it('wears two paints, turns its propellers opposite ways and loses only the struck one', () => {
  const model = buildFlightModel(aircraft);
  expect(model.liveries).toHaveLength(2);
  model.setLivery!(1);
  expect(model.livery!()).toBe(model.liveries![1]);
  const right = model.group.getObjectByName('rightPropeller')!;
  model.update(trimmedState(aircraft), .004, controls({ throttle: .5 }));
  expect(right.rotation.x).toBeCloseTo(-model.propeller.rotation.x, 9);
  expect(right.rotation.x).not.toBe(0);
  const damage = shed(aircraft, createDamageState(), 'leftPropeller');
  expect(damage.propellers).toEqual([1, 0]);
  model.setDamage(damage);
  expect(model.propeller.visible).toBe(false);
  expect(right.visible).toBe(true);
  model.setDamage(shed(aircraft, createDamageState(), 'rightWing'));
  expect([model.propeller.visible, right.visible]).toEqual([true, false]);
  model.setDamage();
  expect([model.propeller.visible, right.visible]).toEqual([true, true]);
  disposeAirframe(model);
});

it('loses engine, propeller and cowl with a wing, all in the piece that falls', () => {
  const model = buildFlightModel(aircraft);
  const [piece] = model.pieces.fragments([], ['leftWing']);
  const names = piece!.body.children.map(({ name }) => name);
  expect(names).toEqual(expect.arrayContaining(['wing', 'nacelle', 'propellerBlades', 'spinner', 'exhausts']));
  expect(names.filter((name) => name === 'nacelle')).toHaveLength(1);
  disposeAirframe(model);
});

it('replays a stopped engine: its propeller stays still while the other turns', () => {
  const frame = (time: number, leftShare: number) => ({ state: { ...trimmedState(aircraft), time, leftShare }, damage: createDamageState(), controls: controls(), instruments: {} });
  const timeline = new ReplayTimeline([frame(0, 0), frame(1, 0)] as never);
  timeline.seek(.5);
  const pose = timeline.pose(), model = buildFlightModel(aircraft), right = model.group.getObjectByName('rightPropeller')!;
  expect(pose.leftShare).toBe(0);
  model.update(pose, .01, controls({ throttle: .5 }));
  expect(model.propeller.rotation.x).toBe(0);
  expect(right.rotation.x).not.toBe(0);
  disposeAirframe(model);
});
