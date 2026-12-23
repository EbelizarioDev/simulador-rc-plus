/** The 850 and 1800 mm Rangers as drawn (S6 of `odd/tasks/selector-y-piezas.md`). */
import { Box3, Color, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { stripState } from '../../src/app/flight';
import { paints, repaint } from '../../src/app/traffic';
import { flapDeflectionRad, flownDeflectionRad, tailHardPoint } from '../../src/core/aircraft';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import {
  RANGER_1800_ID, RANGER_850_ID, RANGER_ID, aircraftById,
} from '../../src/data/aircraft/registry';
import { disposeAirframe, type AirframeModel } from '../../src/render/airframe';
import { CameraRig } from '../../src/render/cameras';
import { buildFlightModel } from '../../src/render/ranger';
import { initialState, step } from '../../src/core/simulation';
import { FLAP_TRAVEL_SECONDS } from '../../src/core/flaps';
import { PA18_ID, PA18_V2_ID, T28_ID } from '../../src/data/aircraft/registry';

const neutral = NEUTRAL_CONTROLS;
const sizes = [RANGER_850_ID, RANGER_1800_ID].map((id) => aircraftById(id));

function envelope(model: AirframeModel, only?: (mesh: Mesh) => boolean): Box3 {
  model.group.updateMatrixWorld(true);
  const box = new Box3();
  const point = new Vector3();
  model.group.traverseVisible((object) => {
    if (!(object instanceof Mesh) || (only && !only(object))) return;
    const positions = object.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i += 1) {
      box.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld));
    }
  });
  return box;
}

const reach = (mesh: Mesh): Box3 => {
  mesh.updateWorldMatrix(true, false);
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
};

describe.each(sizes)('$label', ({ aircraft, label }) => {
  it('fills the published span and length and stands on all three tyres', () => {
    const model = buildFlightModel(aircraft);
    expect(model.dimensions.profile.label).toBe(label);
    model.update(stripState(aircraft), 0, neutral);
    const box = envelope(model);
    const size = box.getSize(new Vector3());
    expect(size.z).toBeCloseTo(aircraft.geometry.wingspan, 3);
    expect(size.x).toBeCloseTo(aircraft.geometry.overallLength, 3);
    expect(box.min.y).toBeCloseTo(0, 5);
    for (const wheel of [model.wheels.mainLeft, model.wheels.mainRight, model.thirdWheel]) {
      expect(reach(wheel).min.y).toBeCloseTo(0, 5);
    }
    disposeAirframe(model);
  });

  it('is painted by the Ranger skin and follows the colour picker', () => {
    const model = buildFlightModel(aircraft);
    const { parts } = model;
    const painted = [parts.fuselage, parts.wing, parts.aileronLeft, parts.tailplane, parts.elevator,
      parts.fin, parts.rudder, ...(model.flaps ? [model.flaps.left, model.flaps.right] : [])];
    repaint(model, 5);
    for (const mesh of painted) {
      const material = mesh.material as MeshStandardMaterial;
      expect(material.name, mesh.name).toMatch(/^Ranger · /);
      expect(material.map).toBeNull();
      expect((material.userData.rangerPaint as Color).getHexString()).toBe(paints[5][1].slice(1));
    }
    for (const mesh of [parts.cabin, parts.canopy, parts.panelLines]) expect(mesh.visible).toBe(false);
    disposeAirframe(model);
  });

  it('keeps the skin, the wing and the tail hard point where the data puts them', () => {
    const model = buildFlightModel(aircraft);
    const { dimensions: d, parts } = model;
    const body = reach(parts.fuselage), wing = reach(parts.wing);
    // The cabin's crown meets the wing and the hull's stern is the point that can touch the strip.
    expect(body.max.y).toBeGreaterThan(wing.min.y);
    expect(body.max.y).toBeLessThanOrEqual(wing.max.y);
    expect(body.min.x).toBeCloseTo(tailHardPoint(aircraft)!.offset.x, 4);
    const stern = parts.fuselage.geometry.getAttribute('position');
    let low = 0;
    for (let i = 0; i < stern.count; i += 1) if (stern.getX(i) < body.min.x + 1e-4) low = Math.min(low, stern.getY(i));
    expect(low).toBeCloseTo(-tailHardPoint(aircraft)!.offset.z, 3);
    expect(wing.max.x).toBeCloseTo(aircraft.mass.cgFromLeadingEdge.nominal, 3);
    disposeAirframe(model);
  });

  it('moves every surface through the angle the core flies and seats the cockpit camera', () => {
    const model = buildFlightModel(aircraft);
    model.update(stripState(aircraft), 0, { ...neutral, aileron: 0.6, elevator: -0.4, rudder: 0.5 });
    const { surfaces } = model;
    expect(surfaces.aileronLeft.rotation.z).toBeCloseTo(0.6 * flownDeflectionRad(aircraft, 'aileron'), 10);
    expect(surfaces.aileronRight.rotation.z).toBeCloseTo(-0.6 * flownDeflectionRad(aircraft, 'aileron'), 10);
    expect(surfaces.elevator.rotation.z).toBeCloseTo(0.4 * flownDeflectionRad(aircraft, 'elevator'), 10);
    expect(surfaces.rudder.rotation.y).toBeCloseTo(0.5 * flownDeflectionRad(aircraft, 'rudder'), 10);
    const rig = new CameraRig(1, model.dimensions, model.cockpitSeat);
    rig.setMode('cockpit');
    rig.update(initialState(), 0);
    const { wing } = model.dimensions;
    expect(rig.camera.position.y).toBeLessThan(wing.midPlaneY - wing.thickness / 2);
    expect(rig.camera.position.y).toBeGreaterThan(0);
    disposeAirframe(model);
  });
});

describe('what sets the sizes apart', () => {
  const build = (id: string) => buildFlightModel(aircraftById(id).aircraft);

  it('gives the 1800 oversized main wheels, a smaller nose wheel and a sprung leg', () => {
    const [small, middle, large] = [RANGER_850_ID, RANGER_ID, RANGER_1800_ID].map(build);
    const relative = (m: AirframeModel) => m.dimensions.gear.wheelRadius / m.dimensions.wing.span;
    expect(relative(large!)).toBeGreaterThan(1.25 * relative(middle!));
    expect(relative(small!)).toBeLessThan(relative(large!));
    const { gear } = large!.dimensions;
    expect(gear.thirdWheelRadius).toBeLessThan(0.8 * gear.wheelRadius);
    // The 850's nose tyre is only a little smaller than its mains.
    const share = small!.dimensions.gear.thirdWheelRadius / small!.dimensions.gear.wheelRadius;
    expect(share).toBeGreaterThan(0.8);
    expect(share).toBeLessThan(1);
    // Both of the drawn sizes carry a lamp in the cowl.
    for (const model of [small, large]) expect(model!.group.getObjectByName('landing-light')).toBeDefined();
    expect(middle!.group.getObjectByName('landing-light')).toBeUndefined();
    for (const name of ['nose-spring', 'antenna', 'strobes']) {
      expect(large!.group.getObjectByName(name), name).toBeDefined();
      expect(small!.group.getObjectByName(name), name).toBeUndefined();
      // The 1220's nose leg is sprung too.
      if (name !== 'nose-spring') expect(middle!.group.getObjectByName(name), name).toBeUndefined();
    }
    // The spring turns with the wheel it carries.
    let owner = large!.group.getObjectByName('nose-spring')!.parent;
    while (owner && owner !== large!.steer) owner = owner.parent;
    expect(owner).toBe(large!.steer);
    for (const model of [small, middle, large]) disposeAirframe(model!);
  });

  it('draws flaps on the 1800 only, cut out of the wing beside the ailerons', () => {
    const small = build(RANGER_850_ID), large = build(RANGER_1800_ID);
    expect(small.flaps).toBeUndefined();
    const { dimensions: d, parts } = large;
    const flap = envelope(large, (mesh) => mesh === large.flaps!.right);
    const aileron = envelope(large, (mesh) => mesh === parts.aileronRight);
    expect(flap.min.z).toBeGreaterThan(0.03);
    expect(flap.max.z).toBeCloseTo(d.flaps!.outerZ, 2);
    expect(aileron.min.z).toBeGreaterThan(flap.max.z);
    // No fixed skin left behind over the moving panels.
    const wing = parts.wing.geometry.getAttribute('position');
    for (let i = 0; i < wing.count; i += 1) {
      const z = Math.abs(wing.getZ(i));
      if (z > flap.min.z + 0.002 && z < flap.max.z - 0.002) {
        expect(wing.getX(i)).toBeGreaterThan(d.flaps!.hingeX - 0.002);
      }
    }
    disposeAirframe(small);
    disposeAirframe(large);
  });

  it.each([RANGER_1800_ID, PA18_ID, PA18_V2_ID, T28_ID])('draws the flaps of %s where the flight has them', (id) => {
    const { aircraft } = aircraftById(id);
    const model = build(id);
    const flap = model.flaps!.left;
    const drawn = (state: Parameters<typeof model.update>[0], lever: number, dt = 1 / 60) => {
      model.update(state, dt, { ...neutral, flap: lever });
      return flap.rotation.z;
    };
    // The lever jumps, the flight does not, and the drawing follows the flight.
    let state = step(aircraft, stripState(aircraft), neutral);
    expect(drawn(state, 1)).toBe(0);
    const trailing = reach(flap).min.y;
    let last = 0;
    for (let i = 1; i <= 250 * FLAP_TRAVEL_SECONDS; i += 1) {
      state = step(aircraft, state, { ...neutral, flap: 1 });
      if (i % 50 !== 0) continue;
      const angle = drawn(state, 1);
      expect(angle).toBeCloseTo(flapDeflectionRad(aircraft, state.flap!), 10);
      expect(angle).toBeGreaterThan(last);
      last = angle;
      if (i === 200) expect(state.flap).toBeCloseTo(200 / 250 / FLAP_TRAVEL_SECONDS, 9);
    }
    expect(drawn(state, 1)).toBeCloseTo(flapDeflectionRad(aircraft, 1), 10);
    expect(model.flaps!.right.rotation.z).toBeCloseTo(last, 10);
    expect(reach(flap).min.y).toBeLessThan(trailing - 0.015);
    // A paused frame and a rewind show the recorded position, whatever the lever says.
    expect(drawn({ ...state, flap: 0.4 }, 0, 0)).toBeCloseTo(flapDeflectionRad(aircraft, 0.4), 10);
    // In the hangar nothing has flown: the lever is the position.
    expect(drawn(initialState(), 0.5, 0)).toBeCloseTo(flapDeflectionRad(aircraft, 0.5), 10);
    disposeAirframe(model);
  });
});
