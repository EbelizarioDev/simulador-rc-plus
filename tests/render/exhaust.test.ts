import { Points, Scene, ShaderLib, type PointsMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { EXHAUST_PUFFS, Smoke, createExhaust } from '../../src/render/exhaust';
import { stripState } from '../../src/app/flight';
import { quatFromAxisAngle, DOWN, vec3 } from '../../src/core/frames';
import type { FlightState } from '../../src/core/simulation';
import { attitudeToThree, nedToThree } from '../../src/render/frame';
import { aircraftForConfiguration } from '../../src/data/config';
import { defaultAircraft } from '../../src/data/aircraft/registry';

const nitro = aircraftForConfiguration('foam-nitro-tricycle');
const DT = 1 / 60;

/** Fly north at 15 m/s, 20 m up. */
const at = (time: number): FlightState => ({
  ...stripState(nitro), time, position: vec3(15 * time, 0, -20), velocity: vec3(15, 0, 0),
  attitude: { w: 1, x: 0, y: 0, z: 0 },
});
function trail(density: number, seconds: number, from = 0, exhaust = createExhaust(nitro)) {
  let time = from;
  for (let i = 0; i < seconds / DT; i++) exhaust.update(at(time += DT), density, DT);
  return { exhaust, time };
}
const alphas = (points: Points) => Array.from(points.geometry.getAttribute('color').array).filter((_, i) => i % 4 === 3);
const alive = (points: Points) => alphas(points).filter((a) => a > 0).length;

describe('the exhaust trail', () => {
  it('is thicker with the throttle and never passes its fixed number of puffs', () => {
    const thin = trail(0.2, 3).exhaust;
    const thick = trail(1, 3).exhaust;
    expect(alive(thin.object)).toBeGreaterThan(3);
    expect(alive(thick.object)).toBeGreaterThan(alive(thin.object) * 1.5);
    trail(1, 20, 3, thick);
    expect(alive(thick.object)).toBeLessThanOrEqual(EXHAUST_PUFFS);
    expect(thick.object.geometry.getAttribute('position').count).toBe(EXHAUST_PUFFS);
  });

  it('leaves the engine’s outlet and stays behind in the air', () => {
    const { exhaust, time } = trail(1, 2);
    const now = nedToThree(at(time).position);
    const positions = exhaust.object.geometry.getAttribute('position');
    const alpha = alphas(exhaust.object);
    let nearest = Infinity;
    for (let i = 0; i < EXHAUST_PUFFS; i++) {
      if (!alpha[i]) continue;
      expect(positions.getX(i)).toBeLessThan(now.x + 0.6);
      nearest = Math.min(nearest, Math.hypot(positions.getX(i) - now.x, positions.getY(i) - now.y, positions.getZ(i) - now.z));
    }
    expect(nearest).toBeLessThan(0.8);
  });

  it('is as wide in metres through any lens and zoom', () => {
    const material = createExhaust(nitro).object.material as PointsMaterial;
    const shader = { vertexShader: ShaderLib.points.vertexShader };
    material.onBeforeCompile(shader as never, undefined as never);
    expect(shader.vertexShader).toContain('gl_PointSize = size * puff * projectionMatrix[1][1];');
    expect(shader.vertexShader).toContain('attribute float puff;');
  });

  it('turns the outlet with the aircraft', () => {
    const exhaust = createExhaust(nitro);
    const turned = { ...at(1), velocity: vec3(0, 0, 0), attitude: quatFromAxisAngle(DOWN, Math.PI / 2) };
    exhaust.update(turned, 1, 0.1);
    const positions = exhaust.object.geometry.getAttribute('position');
    const i = alphas(exhaust.object).findIndex((a) => a > 0);
    const local = nedToThree(turned.position);
    const offset = { x: positions.getX(i) - local.x, z: positions.getZ(i) - local.z };
    // The nose points east, which is +z here, and the outlet is ahead of the CG.
    expect(offset.z).toBeGreaterThan(0.03);
    expect(attitudeToThree(turned.attitude).w).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it('dies out once the engine stops, and draws nothing with none alive', () => {
    const { exhaust, time } = trail(1, 2);
    expect(exhaust.object.visible).toBe(true);
    trail(0, 3, time, exhaust);
    expect(alive(exhaust.object)).toBe(0);
    expect(exhaust.object.visible).toBe(false);
  });

  it('clears on a reset, and by itself when the clock jumps back or ahead', () => {
    const { exhaust, time } = trail(1, 2);
    exhaust.reset();
    expect(alive(exhaust.object)).toBe(0);
    for (const jump of [0.2, time + 30]) {
      trail(1, 2, 5, exhaust);
      exhaust.update(at(jump), 0, DT);
      expect(alive(exhaust.object)).toBe(0);
    }
  });

  it('holds still while the simulation is paused', () => {
    const { exhaust, time } = trail(1, 2);
    const before = alphas(exhaust.object);
    exhaust.update(at(time), 1, 0);
    expect(alphas(exhaust.object)).toEqual(before);
  });

  it('keeps its buffers from frame to frame and frees them once', () => {
    const { exhaust, time } = trail(1, 1);
    const { geometry } = exhaust.object;
    const arrays = ['position', 'color', 'puff'].map((name) => geometry.getAttribute(name).array);
    trail(1, 1, time, exhaust);
    expect(['position', 'color', 'puff'].map((name) => geometry.getAttribute(name).array)).toEqual(arrays);
    ['position', 'color', 'puff'].forEach((name, i) => expect(geometry.getAttribute(name).array).toBe(arrays[i]));
    const scene = new Scene().add(exhaust.object);
    const freed = vi.spyOn(geometry, 'dispose');
    exhaust.dispose();
    expect(freed).toHaveBeenCalledOnce();
    expect(scene.children).toHaveLength(0);
  });
});

describe('the smoke in the scene', () => {
  const drawn = (scene: Scene) => scene.children.filter((child) => child.name === 'exhaust') as Points[];
  function flying(scene = new Scene()) {
    const smoke = new Smoke(scene);
    smoke.fit(nitro);
    let time = 0;
    const run = (seconds: number, dt = DT, options: Partial<Parameters<Smoke['update']>[2]> = {}) => {
      for (let i = 0; i < seconds / DT; i++) smoke.update(at(time += dt), 1, { dt, ...options });
    };
    return { scene, smoke, run };
  }

  it('comes with a nitro aircraft and leaves with it', () => {
    const { scene, smoke } = flying();
    expect(drawn(scene)).toHaveLength(1);
    const freed = vi.spyOn(drawn(scene)[0]!.geometry, 'dispose');
    smoke.fit(aircraftForConfiguration('balsa-nitro-tricycle'));
    expect(drawn(scene)).toHaveLength(1);
    expect(freed).toHaveBeenCalledOnce();
    smoke.fit(defaultAircraft().aircraft);
    expect(drawn(scene)).toHaveLength(0);
    expect(() => smoke.update(at(1), 1, { dt: DT })).not.toThrow();
  });

  it('leaves a trail, holds it in a pause and clears it on a reset', () => {
    const { scene, smoke, run } = flying();
    run(1);
    expect(drawn(scene)[0]!.visible).toBe(true);
    const before = alphas(drawn(scene)[0]!);
    run(1, 0);
    expect(alphas(drawn(scene)[0]!)).toEqual(before);
    smoke.reset();
    expect(drawn(scene)[0]!.visible).toBe(false);
  });

  it('draws nothing in economy mode, and starts clean after it', () => {
    const { scene, smoke, run } = flying();
    run(1);
    smoke.enabled = false;
    expect(drawn(scene)[0]!.visible).toBe(false);
    run(1);
    expect(alive(drawn(scene)[0]!)).toBe(0);
    smoke.enabled = true;
    expect(drawn(scene)[0]!.visible).toBe(false);
    run(0.5);
    expect(drawn(scene)[0]!.visible).toBe(true);
  });

  it('stays out of the pilot’s eyes inside the cockpit, without losing the trail', () => {
    const { scene, run } = flying();
    run(1, DT, { hidden: true });
    expect(drawn(scene)[0]!.visible).toBe(false);
    run(0.1);
    expect(alive(drawn(scene)[0]!)).toBeGreaterThan(20);
    expect(drawn(scene)[0]!.visible).toBe(true);
  });
});
