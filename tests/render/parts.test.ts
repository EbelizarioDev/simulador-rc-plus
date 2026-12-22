/** The tail wheel conversion and the flap kit as drawn (S7 of `odd/tasks/selector-y-piezas.md`). */
import { Box3, Color, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { stripState } from '../../src/app/flight';
import { paints, repaint } from '../../src/app/traffic';
import { NEUTRAL_CONTROLS as neutral } from '../../src/core/forces';
import { restingPitchRad } from '../../src/core/ground';
import { initialState } from '../../src/core/simulation';
import { RANGER_1800_ID, RANGER_850_ID, RANGER_ID } from '../../src/data/aircraft/registry';
import { CONFIGURATION_ENTRIES } from '../../src/data/config';
import { composeAircraft } from '../../src/data/config/parts';
import { disposeAirframe, type AirframeModel } from '../../src/render/airframe';
import { buildFlightModel } from '../../src/render/ranger';
import { undersideAt } from '../../src/render/tail-wheel';

function box(mesh: Mesh): Box3 {
  mesh.updateWorldMatrix(true, false);
  const out = new Box3(), point = new Vector3(), p = mesh.geometry.getAttribute('position');
  for (let i = 0; i < p.count; i += 1) out.expandByPoint(point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld));
  return out;
}
const named = (model: AirframeModel, name: string) => model.group.getObjectByName(name) as Mesh;

it('draws every one of the eight configurations', () => {
  for (const { aircraft, configuration } of CONFIGURATION_ENTRIES) {
    const model = buildFlightModel(aircraft);
    expect(model.thirdWheelId, configuration.id).toBe(configuration.selection.gear === 'tricycle' ? 'nose' : 'tail');
    disposeAirframe(model);
  }
});

describe.each([RANGER_850_ID, RANGER_ID, RANGER_1800_ID])('%s on a tail wheel', (id) => {
  const { aircraft } = composeAircraft(id, { gear: 'conventional' });

  it('has no nose leg, its main wheels ahead of the CG and a tail wheel under the stern', () => {
    const model = buildFlightModel(aircraft);
    for (const name of ['noseLeg', 'fork-hardware', 'nose-spring', 'torque-link', 'wheel-nose']) {
      expect(named(model, name), name).toBeUndefined();
    }
    expect(box(model.wheels.mainLeft).getCenter(new Vector3()).x).toBeCloseTo(aircraft.gear.mainWheelArmAheadOfCg, 6);
    const wheel = box(model.thirdWheel), at = wheel.getCenter(new Vector3());
    expect(at.x).toBeCloseTo(-aircraft.gear.tailWheelArmBehindCg, 6);
    // Outside the hull, and held by a fork whose spring reaches it.
    expect(wheel.max.y).toBeLessThan(undersideAt(model.parts.fuselage.geometry, at.x) - 0.002);
    const spring = box(named(model, 'tail-spring')), hull = undersideAt(model.parts.fuselage.geometry, spring.max.x);
    expect(spring.min.x).toBeLessThan(at.x + 0.002);
    expect(spring.max.y).toBeGreaterThan(hull - 0.004);
    let owner = named(model, 'tailLeg').parent;
    while (owner && owner !== model.steer) owner = owner.parent;
    expect(owner).toBe(model.steer);
    // The main legs reach the wheels where they are now.
    const legs = box(model.parts.mainGear);
    expect(legs.max.z).toBeGreaterThan(model.dimensions.gear.halfTrack - 0.001);
    expect(legs.min.y).toBeLessThan(model.dimensions.gear.axleY + 0.001);
    disposeAirframe(model);
  });

  it('stands nose-up with all three tyres on the strip, and steers the tail wheel', () => {
    const model = buildFlightModel(aircraft);
    model.update(stripState(aircraft), 0, neutral);
    // The core meets the strip straight below the axle in the airframe's axes, so a tyre on a tilted
    // airframe reaches that much lower: under a millimetre on the largest.
    const tilt = 1 - Math.cos(restingPitchRad(aircraft));
    const { wheelRadius, thirdWheelRadius } = model.dimensions.gear;
    for (const [tyre, radius] of [[model.wheels.mainLeft, wheelRadius], [model.wheels.mainRight, wheelRadius],
      [model.thirdWheel, thirdWheelRadius]] as const) {
      expect(radius * tilt).toBeLessThan(0.001);
      expect(box(tyre).min.y).toBeCloseTo(-radius * tilt, 4);
    }
    expect(box(model.parts.fuselage).min.y).toBeGreaterThan(0.01);
    model.update(stripState(aircraft), 0, { ...neutral, rudder: 1 });
    expect(Math.abs(model.steer.rotation.y)).toBeCloseTo(aircraft.gear.steeringLimitRad, 6);
    disposeAirframe(model);
  });
});

describe.each([RANGER_850_ID, RANGER_ID])('%s with the flap kit', (id) => {
  const { aircraft } = composeAircraft(id, { flaps: 'kit' });

  it('cuts two panels out of the trailing edge, between the fuselage and the ailerons', () => {
    const model = buildFlightModel(aircraft), stock = buildFlightModel(composeAircraft(id).aircraft);
    const { wing, fuselageWidth } = model.dimensions;
    const whole = box(stock.parts.wing), cut = box(model.parts.wing), flap = box(model.flaps!.right);
    expect(stock.flaps).toBeUndefined();
    expect(cut.min.distanceTo(whole.min)).toBeLessThan(1e-6);
    expect(cut.max.distanceTo(whole.max)).toBeLessThan(1e-6);
    expect(flap.min.z).toBeGreaterThan(fuselageWidth / 2);
    expect(flap.max.z).toBeLessThan(box(model.parts.aileronRight).min.z);
    // In, it lies inside the section it was cut from.
    expect(flap.min.x).toBeCloseTo(wing.leadingEdgeX - wing.rootChord, 2);
    expect(flap.max.y - flap.min.y).toBeLessThan(whole.max.y - whole.min.y);
    // Looking down through the bay finds the flap and no fixed skin.
    model.group.updateMatrixWorld(true);
    const x = model.dimensions.flaps!.hingeX - aircraft.control.flaps!.controlSurfaceChordM / 2;
    const down = new Raycaster(new Vector3(x, 1, (flap.min.z + flap.max.z) / 2), new Vector3(0, -1, 0));
    expect(down.intersectObject(model.parts.wing)).toHaveLength(0);
    expect(down.intersectObject(model.flaps!.right).length).toBeGreaterThan(0);
    for (const one of [model, stock]) disposeAirframe(one);
  });

  it('wears the wing’s own paint and follows the colour picker', () => {
    const model = buildFlightModel(aircraft);
    repaint(model, 5);
    for (const mesh of [model.flaps!.left, model.flaps!.right]) {
      expect(mesh.material).toBe(model.parts.wing.material);
      expect(((mesh.material as MeshStandardMaterial).userData.rangerPaint as Color).getHexString()).toBe(paints[5][1].slice(1));
      expect(mesh.geometry.getAttribute('paintPoint').count).toBe(mesh.geometry.getAttribute('position').count);
    }
    disposeAirframe(model);
  });

  it('shows hinges and horns, and the pushrod stays on both arms all the way out', () => {
    const model = buildFlightModel(aircraft);
    for (const name of ['flap-hinges', 'flap-horn', 'flap-servo-arm', 'flap-pushrod', 'flap-servo-covers']) {
      expect(named(model, name), name).toBeInstanceOf(Mesh);
    }
    const right = model.flaps!.right;
    const horn = right.getObjectByName('flap-horn') as Mesh, rod = named(model, 'flap-pushrod');
    const hingeX = model.dimensions.flaps!.hingeX, y = model.dimensions.wing.midPlaneY;
    for (const flap of [0, 0.5, 1]) {
      model.update(initialState(), 0, { ...neutral, flap });
      expect(right.rotation.z).toBeGreaterThanOrEqual(0);
      const low = box(horn), run = box(rod);
      // The rod's rear end is the horn's pin.
      const pin = new Vector3(run.min.x, 0, 0);
      const radius = Math.hypot(pin.x - hingeX, (low.min.y + 0.0014) - y);
      expect(run.min.x).toBeGreaterThan(hingeX - 0.03);
      expect(Math.abs((run.min.y + run.max.y) / 2 - low.min.y)).toBeLessThan(0.004);
      expect(radius).toBeLessThan(0.04);
    }
    // Trailing edge down, and no part of the wing in the way.
    expect(box(right).min.y).toBeLessThan(y - 0.6 * aircraft.control.flaps!.settingsMm.landing / 1000);
    disposeAirframe(model);
  });
});
