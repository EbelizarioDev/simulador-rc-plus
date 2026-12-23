import { Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createDamageState } from '../../src/core/damage';
import { aircraftById, F16_ID } from '../../src/data/aircraft/registry';
import { buildFlightModel } from '../../src/render/ranger';
import { disposeAirframe } from '../../src/render/airframe';

const aircraft = aircraftById(F16_ID).aircraft;

it('keeps the fan inside the tailpipe and changes the load with the paint, not the physics', () => {
  const model = buildFlightModel(aircraft);
  const stores = model.group.getObjectByName('stores')!;
  expect(stores.visible).toBe(true);
  expect(model.propeller.position.x).toBeCloseTo(-.149);
  expect(model.cockpitSeat!.y).toBeGreaterThan(.05);
  model.setDamage({ ...createDamageState(), lost: ['leftWing'], propeller: 1 });
  for (const display of [true, false]) {
    model.setClassicPaint!(display);
    expect(stores.visible).toBe(!display);
    expect(model.propeller.visible).toBe(false);
    expect(model.parts.aileronLeft.visible).toBe(false);
    expect(model.parts.aileronRight.visible).toBe(true);
    model.group.updateMatrixWorld();
    stores.traverseVisible(mesh => {
      if (!(mesh instanceof Mesh)) return;
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingBox!.min.z, mesh.name).toBeGreaterThan(0);
    });
  }
  model.setDamage();
  expect(model.propeller.visible).toBe(true);
  expect(model.parts.aileronLeft.visible).toBe(true);
  disposeAirframe(model);
});

it('leaves nothing past the left rail break, including the load and lights', () => {
  const model = buildFlightModel(aircraft);
  model.setDamage({ ...createDamageState(), lost: ['leftTip'] });
  model.group.updateMatrixWorld();
  const over = new Set<string>();
  model.group.traverseVisible(mesh => {
    if (!(mesh instanceof Mesh)) return;
    const points = mesh.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      if (new Vector3().fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld).z < -.297) over.add(mesh.name);
    }
  });
  expect([...over]).toEqual([]);
  disposeAirframe(model);
});
