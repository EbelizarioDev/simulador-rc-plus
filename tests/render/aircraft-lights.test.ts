/** The lamps, navigation lights and strobes of the models that carry them (S4 of `odd/tasks/orden-23-dic.md`). */
import { Mesh, Points, Scene, SpotLight, Vector3, type MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { LIGHTS_KEY, KEY_ACTIONS } from '../../src/app/input';
import { lockedDuringAttempt } from '../../src/app/lesson-session';
import type { LostPart } from '../../src/core/damage';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { initialState } from '../../src/core/simulation';
import {
  AIRCRAFT_REGISTRY, EXTRA_ID, F16_ID, J3_ID, MUSTANG_1450_ID, MUSTANG_800_ID, TWIN_OTTER_ID, PA18_ID, PA18_V2_ID, RANGER_1800_ID, RANGER_850_ID, RANGER_ID, T28_ID, aircraftById,
} from '../../src/data/aircraft/registry';
import { disposeAirframe } from '../../src/render/airframe';
import { AircraftLights, LampPool } from '../../src/render/lamps';
import { buildFlightModel } from '../../src/render/ranger';
import { sceneBudget } from '../../src/render/world';

const rig = (id: string) => {
  const model = buildFlightModel(aircraftById(id).aircraft), scene = new Scene();
  scene.add(model.group);
  const lights = new AircraftLights(model), pool = new LampPool(scene);
  const show = (state: 'drawn' | 'dark' | 'lit', time = .5, lost: LostPart[] = []) => {
    model.update(initialState({ time }), 0, NEUTRAL_CONTROLS);
    lights.show(state, time, lost);
    pool.aim(lights);
  };
  const lens = (name: string) => {
    const found: number[] = [];
    model.group.traverse((mesh) => { if (mesh instanceof Mesh && mesh.name === name && mesh.visible) found.push((mesh.material as MeshStandardMaterial).emissiveIntensity); });
    return found;
  };
  const beams = () => pool.lights.filter((light) => light.intensity > 0);
  const glow = () => {
    const points = model.group.getObjectByName('aircraftGlow') as Points | undefined;
    if (!points?.visible) return [];
    const level = points.geometry.getAttribute('level'), at = points.geometry.getAttribute('position');
    return Array.from({ length: level.count }, (_, i) => ({ level: level.getX(i), z: at.getZ(i) })).filter((p) => p.level > 0);
  };
  return { model, scene, lights, pool, show, lens, beams, glow };
};

describe('the lights each model carries', () => {
  it.each([
    [RANGER_850_ID, 1, 2], [RANGER_ID, 0, 0], [RANGER_1800_ID, 1, 6], [PA18_ID, 2, 5], [PA18_V2_ID, 1, 4], [EXTRA_ID, 0, 3], [F16_ID, 1, 4], [T28_ID, 0, 3], [J3_ID, 0, 3],
    [TWIN_OTTER_ID, 2, 5],
  ])('%s: %i lamps that light the ground and %i lights in all', (id, lamps, all) => {
    const { model, lights, pool, show, beams, glow } = rig(id);
    show('lit', 0);
    expect(beams()).toHaveLength(lamps);
    expect(glow()).toHaveLength(all);
    expect(lights.any).toBe(all > 0);
    expect(pool.lights).toHaveLength(2);
    show('dark');
    expect(beams()).toHaveLength(0);
    expect(glow()).toHaveLength(0);
    lights.dispose();
    disposeAirframe(model);
  });

  it('covers every aircraft in the garage', () => {
    expect(AIRCRAFT_REGISTRY.map(({ id }) => id).sort()).toEqual([RANGER_850_ID, RANGER_ID, RANGER_1800_ID, PA18_ID, PA18_V2_ID, EXTRA_ID, F16_ID, T28_ID, J3_ID, MUSTANG_1450_ID, MUSTANG_800_ID, TWIN_OTTER_ID].sort());
  });

  it('keeps the model as it was drawn until the pilot or the night switches the lights', () => {
    const { show, lens, glow, beams } = rig(PA18_ID);
    const drawn = () => ['navLightLeft', 'navLightRight', 'navLightTail', 'landing-light'].map(lens);
    const before = drawn();
    expect(before).toEqual([[.9], [.9], [.9], [1.8, 1.8]]);
    show('drawn');
    expect(drawn()).toEqual(before);
    expect([glow(), beams()]).toEqual([[], []]);
    show('lit');
    for (const [i, some] of drawn().entries()) for (const level of some) expect(level).toBeGreaterThan(before[i]![0]!);
    show('dark');
    expect(drawn()).toEqual([[0], [0], [0], [0, 0]]);
    show('drawn');
    expect(drawn()).toEqual(before);
  });

  it('flashes the strobes twice every 1.2 s from the clock it is given, a replay’s too', () => {
    const { show, lens, glow } = rig(RANGER_1800_ID);
    for (const [time, on] of [[.02, true], [.1, false], [.17, true], [.6, false], [1.22, true], [.02, true]] as const) {
      show('lit', time);
      expect(glow()).toHaveLength(on ? 6 : 4);
      expect(lens('strobes')[0]! > 1).toBe(on);
    }
    // By day the double flash goes on as it always has.
    show('drawn', 1.22);
    expect(lens('strobes')).toEqual([5]);
    show('drawn', .6);
    expect(lens('strobes')).toEqual([.15]);
    show('dark', .02);
    expect(lens('strobes')).toEqual([0]);
  });

  it('adds no mesh to the airframe', () => {
    const model = buildFlightModel(aircraftById(RANGER_1800_ID).aircraft), scene = new Scene();
    scene.add(model.group);
    const before = sceneBudget(scene);
    new AircraftLights(model).show('lit', 0, []);
    expect(sceneBudget(scene)).toEqual(before);
  });
});

describe('the beams', () => {
  it('leave each lamp ahead and down in the attitude of the aircraft, without shadows', () => {
    const { model, lights, pool } = rig(PA18_ID);
    model.group.position.set(20, 9, -3);
    model.group.rotation.set(0, Math.PI / 2, 0);
    lights.show('lit', .5, []);
    pool.aim(lights);
    const lit = pool.lights.filter((light) => light.intensity > 0);
    expect(lit).toHaveLength(2);
    for (const light of lit) {
      expect(light).toBeInstanceOf(SpotLight);
      expect(light.castShadow).toBe(false);
      expect(light.position.distanceTo(new Vector3(20, 9, -3))).toBeLessThan(1);
      const way = light.target.position.clone().sub(light.position).normalize();
      // Nose along -Z after a quarter turn to the left.
      expect(way.z).toBeLessThan(-.9);
      expect(way.y).toBeLessThan(-.05);
    }
    expect(Math.abs(lit[0]!.position.x - lit[1]!.position.x)).toBeCloseTo(1.18, 2);
  });

  it('stay in the scene when they go out, and light with the airframe hidden, as from the cabin', () => {
    const { model, scene, lights, show, pool, beams } = rig(RANGER_1800_ID);
    const count = scene.children.length;
    show('lit');
    model.group.visible = false;
    pool.aim(lights);
    expect(beams()).toHaveLength(1);
    show('dark');
    pool.aim(undefined);
    expect(scene.children).toHaveLength(count);
    for (const light of pool.lights) {
      expect(light.parent).toBe(scene);
      expect(light.visible).toBe(true);
      expect(light.intensity).toBe(0);
    }
  });

  it('go out with the wing that carries them, tip lights included', () => {
    const { show, beams, glow, lens } = rig(PA18_ID);
    show('lit', .5, ['leftWing']);
    expect(beams()).toHaveLength(1);
    expect(beams()[0]!.position.z).toBeGreaterThan(0);
    expect(glow().filter(({ z }) => z < -.05)).toEqual([]);
    expect(glow().filter(({ z }) => z > .05)).toHaveLength(2);
    expect(lens('landing-light').sort()).toEqual([0, expect.any(Number)]);
    expect(lens('navLightLeft')).toEqual([0]);
    show('lit', .5, ['rightTip']);
    expect(beams()).toHaveLength(2);
    expect(glow().filter(({ z }) => z > .7)).toEqual([]);
    show('lit');
    expect(beams()).toHaveLength(2);
  });

  it('leave one strobe on a Ranger that lost a wing', () => {
    const { show, beams, glow } = rig(RANGER_1800_ID);
    show('lit', 0, ['leftWing']);
    expect(beams()).toHaveLength(1);
    expect(glow().every(({ z }) => z > -.05)).toBe(true);
    expect(glow()).toHaveLength(4);
  });

  it('are one real light in light graphics, as bright as the two', () => {
    const { model, show, beams, pool } = rig(PA18_ID);
    show('lit');
    const both = beams().reduce((sum, light) => sum + light.intensity, 0);
    pool.setEconomy(true);
    show('lit');
    expect(pool.lights.filter(({ visible }) => visible)).toHaveLength(1);
    expect(beams()).toHaveLength(1);
    expect(beams()[0]!.intensity).toBeCloseTo(both, 6);
    expect(beams()[0]!.position.z).toBeCloseTo(0, 6);
    // Ahead of the propeller, which it would light otherwise.
    expect(beams()[0]!.position.x).toBeGreaterThan(model.dimensions.noseX);
    pool.setEconomy(false);
    show('lit');
    expect(beams()).toHaveLength(2);
  });
});

describe('the switch', () => {
  it('is Q, a key no flight control uses, and an attempt holds it', () => {
    expect(LIGHTS_KEY).toBe('KeyQ');
    expect(KEY_ACTIONS[LIGHTS_KEY]).toBeUndefined();
    expect(lockedDuringAttempt(LIGHTS_KEY)).toBe(true);
  });
});
