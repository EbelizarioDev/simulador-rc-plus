import { Box3, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';

import { stripState } from '../../src/app/flight';
import { AIRCRAFT_REGISTRY, T28_ID } from '../../src/data/aircraft/registry';
import { composeAircraft, partOptions } from '../../src/data/config/parts';
import { disposeAirframe } from '../../src/render/airframe';
import { createExhaust } from '../../src/render/exhaust';
import { buildFlightModel } from '../../src/render/ranger';

for (const { id } of AIRCRAFT_REGISTRY) {
  for (const power of partOptions(id).power.options) {
    it(`${id} / ${power}: mounts an external silencer only for nitro, with smoke at its aft outlet`, () => {
      const { aircraft } = composeAircraft(id, { power });
      const model = buildFlightModel(aircraft);
      const { group, dimensions: d } = model;
      const can = group.getObjectByName('nitroMuffler');
      if (power !== 'nitro' || id === T28_ID) {
        expect(can).toBeUndefined();
        disposeAirframe(model);
        return;
      }
      expect(can).toBeInstanceOf(Mesh);
      const material = (can as Mesh).material as MeshStandardMaterial;
      expect(material).toBeInstanceOf(MeshStandardMaterial);
      expect(material.metalness).toBeGreaterThan(0);
      expect(material.color.r).toBeCloseTo(material.color.b, 1);
      expect(can!.visible).toBe(true);
      const box = new Box3().setFromObject(can!, true);
      const size = box.getSize(new Vector3());
      expect(size.x).toBeGreaterThan(3 * size.y);
      expect(size.x / d.length).toBeGreaterThan(0.1);
      expect(box.min.x).toBeGreaterThan(0);
      expect(box.max.x).toBeLessThan(d.propeller.stationX);
      // The garage opens on the port side: the fuselage, whose side is measured below, must not hide the canister.
      expect(box.max.z).toBeLessThan(0);

      // The manifold comes out of the cowl's side: there is cowl beside all of it, close by, and none of it by the propeller.
      group.updateMatrixWorld(true);
      const pipe = new Box3().setFromObject(group.getObjectByName('mufflerManifold')!, true);
      const cowl = [pipe.min.x, pipe.max.x].map((x) => new Raycaster(
        new Vector3(x, (pipe.min.y + pipe.max.y) / 2, -1), new Vector3(0, 0, 1),
      ).intersectObject(model.parts.fuselage, false)[0]?.point.z ?? NaN);
      for (const side of cowl) {
        expect(side).toBeLessThan(pipe.max.z);
        expect(side - box.max.z).toBeLessThan(0.03 * d.length);
        expect(side - box.max.z).toBeGreaterThan(0);
      }

      const tip = new Box3().setFromObject(group.getObjectByName('mufflerOutlet')!, true);
      const smoke = createExhaust(aircraft);
      const zero = { x: 0, y: 0, z: 0 };
      smoke.update({ ...stripState(aircraft), position: zero, velocity: zero, attitude: { ...zero, w: 1 } }, 1, 1 / 60);
      const puff = new Vector3().fromBufferAttribute(smoke.object.geometry.getAttribute('position'), 0);
      expect(puff.x).toBeCloseTo(tip.min.x, 5);
      expect(puff.x).toBeLessThan(box.min.x);
      expect(puff.y).toBeCloseTo(tip.getCenter(new Vector3()).y, 5);
      expect(puff.z).toBeCloseTo(tip.getCenter(new Vector3()).z, 5);
      smoke.dispose();
      disposeAirframe(model);
    });
  }
}
