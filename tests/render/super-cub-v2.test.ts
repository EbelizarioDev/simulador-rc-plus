/** The Super Cub V2 (S8 of odd/tasks/modelos-y-presa.md): the kit's own proportions, beside the first one. */
import { createHash } from 'node:crypto';
import { Mesh, Raycaster, Vector3, type Object3D } from 'three';
import { afterAll, describe, expect, it } from 'vitest';

import { AIRCRAFT_SHAPES } from '../../multiplayer/collisions.mjs';
import { AppFlight, stripState } from '../../src/app/flight';
import { damageScale } from '../../src/app/impact-damage';
import { aircraftName } from '../../src/app/room-aircraft';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { stallSpeed, type Aircraft } from '../../src/core/aircraft';
import { trimPoint } from '../../src/core/trim';
import { AIRCRAFT_REGISTRY, aircraftById } from '../../src/data/aircraft/registry';
import { disposeAirframe, type AirframeModel } from '../../src/render/airframe';
import { buildFlightModel } from '../../src/render/ranger';
import { airspeed, controls, fly, lowestClearance, pitchOf, trimmedState } from '../scenario/harness';

const V1 = 'pa18-super-cub-1700', V2 = 'pa18-super-cub-v2-1700';
const plane = (id: string): Aircraft => aircraftById(id).aircraft;
const built = (id: string): AirframeModel => {
  const model = buildFlightModel(plane(id));
  model.group.updateMatrixWorld(true);
  return model;
};
const models = new Map<string, AirframeModel>();
const model = (id: string) => models.get(id) ?? (models.set(id, built(id)), models.get(id)!);
afterAll(() => models.forEach(disposeAirframe));

/** Where a line across the aircraft meets the fuselage: the skin's extent at a station, in metres. */
function slice(id: string, x: number): { width: number; top: number; bottom: number } {
  const { parts: { fuselage } } = model(id), ray = new Raycaster();
  const first = (from: Vector3, way: Vector3) => { ray.set(from, way); return ray.intersectObject(fuselage, false)[0]!.point; };
  let width = 0;
  for (let y = -0.06; y <= 0.08; y += 0.01) {
    ray.set(new Vector3(x, y, 1), new Vector3(0, 0, -1));
    const hit = ray.intersectObject(fuselage, false)[0];
    if (hit) width = Math.max(width, 2 * hit.point.z);
  }
  // Beside the exhaust duct that hangs under the middle of the cowl.
  return { width, top: first(new Vector3(x, 1, 0.0005), new Vector3(0, -1, 0)).y, bottom: first(new Vector3(x, -1, 0.013), new Vector3(0, 1, 0)).y };
}
/** A station of the kit: metres behind the wing's leading edge. */
const behind = (id: string, metres: number) => model(id).dimensions.wing.leadingEdgeX - metres;

describe('Super Cub V2', () => {
  it('is a second aircraft next to the first, with its own name in the garage and in a room', () => {
    const ids = AIRCRAFT_REGISTRY.map(({ id }) => id);
    expect(ids.indexOf(V2)).toBe(ids.indexOf(V1) + 1);
    expect(aircraftById(V2).label).toBe('Super Cub V2');
    expect(aircraftName(aircraftById(V2))).toBe('Super Cub V2 1700');
    expect(aircraftById(V1).label).toBe('PA-18 Super Cub 1700');
    expect(AIRCRAFT_SHAPES[V2]).toMatchObject({ span: 1.7 });
    expect(damageScale(plane(V2))).toBe(damageScale(plane(V1)));
  });

  it('leaves the first one exactly as it was', () => {
    const hash = createHash('sha256');
    model(V1).group.traverse((object: Object3D) => {
      if (!(object instanceof Mesh)) return;
      hash.update(object.name + object.matrixWorld.elements.map((v) => v.toFixed(6)).join());
      hash.update(Array.from(object.geometry.getAttribute('position').array as Float32Array, (v) => v.toFixed(6)).join());
    });
    // Every vertex and place of the model in the commit before the V2 existed.
    expect(hash.digest('hex').slice(0, 24)).toBe('7e37b7016f9ab9e1d9700c34');
  });

  it('carries the published figures', () => {
    const { geometry, mass, control, gear } = plane(V2);
    expect(geometry).toMatchObject({ wingspan: 1.7, wingArea: 0.42, overallLength: 1.136 });
    expect(mass.allUpMass).toBe(2.1);
    expect(mass.cgFromLeadingEdge).toEqual({ min: 0.08, max: 0.085, nominal: 0.0825 });
    expect(control.maxDeflectionMm).toEqual({
      aileron: { low: 12, high: 16 }, elevator: { low: 14, high: 18 }, rudder: { low: 20, high: 28 },
    });
    expect(2 * gear.wheelRadius).toBeCloseTo(0.159, 3);
    expect(gear.layout).toBe('taildragger');
  });

  // Metres behind the leading edge, then the kit's width, top and bottom in millimetres.
  it.each([
    ['cowl', -0.2, 137, 37, -55],
    ['firewall', -0.115, 137, 40, -74],
    ['behind the wing', 0.27, 88, 100, -65],
    ['mid tail', 0.51, 65, 81, -32],
  ])('has the kit’s section at the %s', (_name, station, width, top, bottom) => {
    const cut = slice(V2, behind(V2, station));
    expect(1000 * cut.width).toBeGreaterThan(width - 4);
    expect(1000 * cut.width).toBeLessThan(width + 4);
    expect(Math.abs(1000 * cut.top - top)).toBeLessThan(4);
    expect(Math.abs(1000 * cut.bottom - bottom)).toBeLessThan(4);
  });

  it('is more slender than the first: a narrow cabin under the wing and a longer nose', () => {
    const cabin = (id: string) => slice(id, behind(id, 0.08));
    expect(cabin(V2).width).toBeLessThan(0.76 * cabin(V1).width);
    expect(cabin(V2).width).toBeCloseTo(0.103, 2);
    const nose = (id: string) => {
      const spinner = model(id).propeller.getObjectByName('spinner') as Mesh;
      spinner.geometry.computeBoundingBox();
      return model(id).propeller.position.x + spinner.geometry.boundingBox!.max.x - model(id).dimensions.wing.leadingEdgeX;
    };
    expect(nose(V2)).toBeCloseTo(0.296, 2);
    expect(nose(V2)).toBeGreaterThan(nose(V1) + 0.025);
    // The sides are flat: within a millimetre over the height between the sill and the belly's corner.
    const { parts: { fuselage } } = model(V2), ray = new Raycaster();
    const wide = [-0.06, -0.03, 0].map((y) => {
      ray.set(new Vector3(behind(V2, 0.08), y, 1), new Vector3(0, 0, -1));
      return ray.intersectObject(fuselage, false)[0]!.point.z;
    });
    expect(Math.max(...wide) - Math.min(...wide)).toBeLessThan(0.001);
  });

  it('has real holes for intakes, one at each side of the spinner', () => {
    const { group, parts, dimensions } = model(V2), ducts = group.getObjectByName('cowl-ducts') as Mesh, ray = new Raycaster();
    for (const side of [-1, 1]) {
      ray.set(new Vector3(1, 0.003, side * 0.0425), new Vector3(-1, 0, 0));
      const floor = ray.intersectObject(ducts, false)[0]!.point.x, skin = ray.intersectObject(parts.fuselage, false)[0]!.point.x;
      expect(floor).toBeLessThan(dimensions.noseX - 0.015);
      expect(skin).toBeLessThan(floor);
    }
  });

  it('stands on its wheels where the flight has them, with the tyre of the photographs', () => {
    const { wheels, thirdWheel, dimensions: { gear } } = model(V2), data = plane(V2).gear;
    expect(gear.wheelWidth).toBeCloseTo(0.048, 3);
    expect(wheels.mainLeft.position.toArray()).toEqual([data.mainWheelArmAheadOfCg, -data.axleHeightBelowCg, -data.halfTrack]);
    thirdWheel.geometry.computeBoundingBox();
    expect(thirdWheel.geometry.boundingBox!.max.y).toBeCloseTo(data.tailWheelRadius, 4);
  });

  it('moves every surface, takes both paints and loses its pieces', () => {
    const own = built(V2);
    own.update(stripState(plane(V2)), 0.1, { ...NEUTRAL_CONTROLS, aileron: 0.6, elevator: 0.5, rudder: 0.4, throttle: 0.3 });
    for (const surface of Object.values(own.surfaces)) expect(Math.abs(surface.rotation.z) + Math.abs(surface.rotation.y)).toBeGreaterThan(0.03);
    own.setClassicPaint!(true);
    own.setClassicPaint!(false);
    own.setDamage({ lost: ['leftWing', 'rightStabilizer', 'mainRight'] } as never);
    expect(own.surfaces.aileronLeft.visible).toBe(false);
    expect(own.wheels.mainRight.visible).toBe(false);
    own.setDamage(undefined);
    expect(own.surfaces.aileronLeft.visible).toBe(true);
    own.group.traverse((object) => {
      if (object instanceof Mesh) expect((object.geometry.getAttribute('position').array as Float32Array).every(Number.isFinite), object.name).toBe(true);
    });
    disposeAirframe(own);
  });

  it('flies like the first: same stall and cruise, a short take-off, and a landing it survives', () => {
    const [a, b] = [plane(V1), plane(V2)];
    expect(stallSpeed(b)).toBeCloseTo(stallSpeed(a), 6);
    expect(trimPoint(b).speedMs).toBeCloseTo(trimPoint(a).speedMs, 1);
    const run = (aircraft: Aircraft) => {
      let state = stripState(aircraft);
      const start = state.position.x, vs = stallSpeed(aircraft);
      for (let i = 0; i < 80; i++) {
        state = fly(aircraft, state, (_, s) => controls({ throttle: 1, flap: 0.5, elevator: airspeed(s) > vs ? 0.3 - pitchOf(s) : 0 }), 0.05);
        if (lowestClearance(aircraft, state) > 0.05) return state.position.x - start;
      }
      return Infinity;
    };
    expect(run(b)).toBeLessThan(run(a) * 1.15);
    const flight = new AppFlight(false, b), vs = stallSpeed(b);
    flight.selectAircraft(b);
    const end = fly(b, { ...trimmedState(b), position: { x: 0, y: 0, z: -0.65 }, velocity: { x: 1.2 * vs, y: 0, z: 0.55 }, thrust: 0 },
      () => controls({ flap: 1 }), 7, (_, s) => expect(Math.abs(pitchOf(s))).toBeLessThan(0.45), 0.25);
    expect(Math.abs(lowestClearance(b, end))).toBeLessThan(0.003);
    expect(airspeed(end)).toBeLessThan(0.75 * vs);
  });
});
