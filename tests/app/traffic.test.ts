/** The other pilots' aircraft, as each one flies it (S2, S3 of `odd/tasks/orden-23-dic.md`). */
import { Mesh, Scene, SpotLight, type MeshStandardMaterial, type Object3D, type Points } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { lostMask } from '../../src/app/room-aircraft';
import { Traffic, type PilotInfo } from '../../src/app/traffic';
import type { LostPart } from '../../src/core/damage';
import { AIRCRAFT_REGISTRY, EXTRA_ID, PA18_ID, RANGER_1800_ID, RANGER_ID, aircraftById } from '../../src/data/aircraft/registry';
import { disposeAirframe } from '../../src/render/airframe';
import { buildFlightModel } from '../../src/render/ranger';
import type { Viewer } from '../../src/render/viewer';

const element = () => ({ append() {}, remove() {}, setAttribute() {}, hidden: false, style: { setProperty() {} } });
beforeEach(() => { vi.stubGlobal('document', { getElementById: element, createElement: element, createElementNS: element }); });
afterEach(() => { vi.unstubAllGlobals(); });

let seen = 0;
const pilot = (aircraft: string, lost: LostPart[] = [], more: Partial<PilotInfo> & { crash?: 0 | 1; epoch?: number } = {}): PilotInfo => ({
  seat: 2, name: 'Ana', color: 5, radio: null, aircraft, lost: lostMask(lost), seen: ++seen * 100,
  pose: [4, -2, -9, 0, 0, 0, 1, .5, 12, 0, 0, more.crash ?? 0, more.epoch ?? 1], ...more,
});
const room = () => {
  const scene = new Scene();
  const peer = new Traffic({ scene } as unknown as Viewer, RANGER_ID);
  peer.show(true);
  let now = 0;
  return {
    scene, peer,
    see(info: PilotInfo) { peer.accept(info, now); peer.show(true); now += 20; peer.draw(now, .02); },
    debris: () => scene.getObjectByName('debris')?.children ?? [],
    model: () => scene.children.find((child) => child.getObjectByName('fuselage'))!,
  };
};
const width = (root: Object3D) => {
  let most = 0;
  root.updateMatrixWorld(true);
  const wing = root.getObjectByName('wing') as Mesh;
  const p = wing.geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) most = Math.max(most, Math.abs(p.getZ(i)));
  return 2 * most;
};

describe('another pilot in the room', () => {
  it.each(AIRCRAFT_REGISTRY)('is drawn in the $id he flies, breaks up whole and comes back', ({ id, aircraft }) => {
    const { scene, peer, see, model } = room();
    see(pilot(id));
    expect(width(model())).toBeCloseTo(aircraft.geometry.wingspan, 1);
    expect(model().position.toArray()).toEqual([4, 9, -2]);
    const before = scene.children.length;
    see(pilot(id, ['leftTip'], { crash: 1 }));
    peer.show(true);
    expect(scene.children.length).toBe(before + 1);
    expect(scene.children.at(-1)!.children.length).toBeGreaterThan(10);
    expect(model().visible).toBe(false);
    see(pilot(id, [], { epoch: 2 }));
    expect(scene.children.length).toBe(before);
    expect(model().visible).toBe(true);
    peer.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('gets a new model when the seat goes to another aircraft, and the old one is freed', () => {
    const { scene, peer, see, model } = room();
    see(pilot(RANGER_ID));
    const old = model(), freed = vi.fn();
    (old.getObjectByName('wing') as Mesh).geometry.addEventListener('dispose', freed);
    see(pilot(RANGER_ID));
    expect(model()).toBe(old);
    see(pilot(EXTRA_ID));
    expect(old.parent).toBeNull();
    expect(freed).toHaveBeenCalledOnce();
    expect(width(model())).toBeCloseTo(2, 1);
    peer.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('wears the room’s colour only on a model the palette paints', () => {
    const colours = (root: Object3D) => {
      const found: string[] = [];
      root.traverse((piece) => {
        if (!(piece instanceof Mesh)) return;
        found.push((piece.material.userData.rangerPaint ?? piece.material.color)?.getHexString?.() ?? '');
      });
      return found;
    };
    const { peer, see, model } = room();
    see(pilot(RANGER_ID));
    expect(colours(model())).toContain('2783ff');
    see(pilot(PA18_ID));
    const factory = buildFlightModel(aircraftById(PA18_ID).aircraft);
    expect(colours(model())).toEqual(colours(factory.group));
    disposeAirframe(factory);
    peer.dispose();
  });
});

describe.each(AIRCRAFT_REGISTRY)('the pieces lost by $id', ({ id, aircraft }) => {
  it('are missing without debris for a pilot who arrives later', () => {
    const { peer, see, debris, model } = room();
    see(pilot(id, ['leftWing', 'rightWing']));
    see(pilot(id, ['leftWing', 'rightWing']));
    expect(width(model())).toBeLessThan(.4 * aircraft.geometry.wingspan);
    expect(debris()).toHaveLength(0);
    peer.dispose();
  });

  it('fall where they come off, stay down, and are whole again after a reset', () => {
    const { peer, see, debris, model } = room();
    see(pilot(id));
    see(pilot(id, ['leftTip']));
    expect(debris().map(({ name }) => name)).toEqual(['debris-leftTip']);
    expect(debris()[0]!.position.distanceTo(model().position)).toBeLessThan(aircraft.geometry.wingspan / 2 + .3);
    see(pilot(id, ['leftTip', 'rightWing']));
    expect(debris().map(({ name }) => name)).toEqual(['debris-leftTip', 'debris-rightWing']);
    for (let i = 0; i < 400; i++) peer.draw(1000 + i * 25, .025);
    for (const { position } of debris()) expect(position.y).toBeLessThan(.5);
    see(pilot(id, [], { epoch: 2 }));
    expect(debris()).toHaveLength(0);
    expect(width(model())).toBeCloseTo(aircraft.geometry.wingspan, 1);
    peer.dispose();
  });
});

describe('debris of another pilot', () => {
  it('still falls when the last blow destroys the aircraft', () => {
    const { peer, see, debris } = room();
    see(pilot(RANGER_ID));
    see(pilot(RANGER_ID, ['rightTip'], { crash: 1 }));
    expect(debris()).toHaveLength(1);
    const { y } = debris()[0]!.position;
    peer.draw(5000, .05);
    expect(debris()[0]!.position.y).not.toBe(y);
    peer.dispose();
  });

  it('is not doubled by a loss that arrives after the wreck, which already has every piece', () => {
    const { peer, see, debris } = room();
    see(pilot(RANGER_ID));
    see(pilot(RANGER_ID, [], { crash: 1 }));
    see(pilot(RANGER_ID, ['rightTip'], { crash: 1 }));
    expect(debris()).toHaveLength(0);
    see(pilot(RANGER_ID, [], { epoch: 2 }));
    see(pilot(RANGER_ID, ['rightTip'], { epoch: 2 }));
    expect(debris()).toHaveLength(1);
    peer.dispose();
  });

  it('is not made of what came off while the pilot was not looking, and hides with the peer', () => {
    const { scene, peer, see, debris } = room();
    see(pilot(RANGER_ID));
    peer.show(false);
    peer.accept(pilot(RANGER_ID, ['leftTip']), 100);
    peer.show(false);
    see(pilot(RANGER_ID, ['leftTip']));
    expect(debris()).toHaveLength(0);
    see(pilot(RANGER_ID, ['leftTip', 'rightTip']));
    expect(debris()).toHaveLength(1);
    peer.show(false);
    expect(scene.getObjectByName('debris')!.visible).toBe(false);
    peer.show(true);
    expect(scene.getObjectByName('debris')!.visible).toBe(true);
    peer.dispose();
  });

  it('is hidden with the struts’ linkages of the Super Cub', () => {
    const { peer, see, model } = room();
    see(pilot(PA18_ID));
    const bars = () => Array.from((model().getObjectByName('cub-control-linkages') as Mesh & { instanceMatrix: { array: ArrayLike<number> } }).instanceMatrix.array);
    const whole = bars();
    see(pilot(PA18_ID, ['leftWing']));
    expect(bars()).not.toEqual(whole);
    peer.dispose();
  });
});

describe('the lights of another pilot', () => {
  const night = (peerLights: string) => {
    const scene = new Scene(), viewer = { scene, peerLights };
    const peer = new Traffic(viewer as unknown as Viewer, RANGER_1800_ID);
    let now = 0;
    const see = (info: PilotInfo) => { peer.accept(info, now); peer.show(true); now += 20; peer.draw(now, .5); };
    const model = () => scene.children.find((child) => child.getObjectByName('fuselage'))!;
    const glow = () => {
      const points = model().getObjectByName('aircraftGlow') as Points;
      const level = points.geometry.getAttribute('level'), at = points.geometry.getAttribute('position');
      return points.visible ? Array.from({ length: level.count }, (_, i) => i).filter((i) => level.getX(i) > 0).map((i) => at.getZ(i)) : [];
    };
    const lens = () => ((model().getObjectByName('landing-light') as Mesh).material as MeshStandardMaterial).emissiveIntensity;
    return { scene, viewer, peer, see, glow, lens };
  };

  it('glow at night without a real light, go with a lost wing and out with the wreck', () => {
    const { scene, peer, see, glow, lens } = night('lit');
    see(pilot(RANGER_1800_ID));
    expect(glow()).toHaveLength(4);
    see(pilot(RANGER_1800_ID, ['leftWing']));
    expect(glow().filter((z) => z < -.05)).toEqual([]);
    expect(glow()).toHaveLength(3);
    scene.traverse((object) => { expect(object).not.toBeInstanceOf(SpotLight); });
    see(pilot(RANGER_1800_ID, ['leftWing'], { crash: 1 }));
    expect([glow(), lens()]).toEqual([[], 0]);
    peer.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('are as painted by day, also after a night', () => {
    const { viewer, peer, see, glow, lens } = night('drawn');
    see(pilot(RANGER_1800_ID));
    expect([glow(), lens()]).toEqual([[], 1.5]);
    viewer.peerLights = 'lit';
    see(pilot(RANGER_1800_ID));
    expect(lens()).toBeGreaterThan(1.5);
    viewer.peerLights = 'drawn';
    see(pilot(RANGER_1800_ID));
    expect([glow(), lens()]).toEqual([[], 1.5]);
    peer.dispose();
  });
});
