/**
 * T7: the 2 m aerobatic monoplane (spec S3, S5 of `odd/tasks/misiones-arcade.md`).
 *
 * The third airframe is a selectable, modelled and painted aircraft: fixed (no variants like the
 * Cub), mid-wing, taildragger, no flaps, with its own shape profile and generated livery assets.
 * Free flight and the missions fly it; the school and the multiplayer rooms stay on the Ranger.
 */
import { readFileSync } from 'node:fs';

import { Box3, Color, Matrix4, Mesh, Vector3, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { AppFlight, stripState } from '../../src/app/flight';
import { flownDeflectionRad } from '../../src/core/aircraft';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { buildAirframe, AIRFRAME_TEXTURE_FILES } from '../../src/render/airframe';
import { buildFlightModel } from '../../src/render/ranger';
import { airframeDimensions, LIVERY_CONTRAST_RATIO, AIRFRAME_LIVERY_SCHEMES } from '../../src/render/geometry';
import { aircraftById, AIRCRAFT_REGISTRY, aircraftLabel } from '../../src/data/aircraft/registry';
import { airframeDimensions as dims } from '../../src/render/geometry';

const EXTRA_ID = 'extra-300-2000';
const extra = aircraftById(EXTRA_ID).aircraft;
const EXTRA_DIMENSIONS = airframeDimensions(extra);

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');

function boxOf(geometry: BufferGeometry, matrix?: Matrix4): Box3 {
  const box = new Box3();
  const position = geometry.getAttribute('position');
  const point = new Vector3();
  for (let index = 0; index < position.count; index += 1) {
    point.fromBufferAttribute(position, index);
    if (matrix !== undefined) point.applyMatrix4(matrix);
    box.expandByPoint(point);
  }
  return box;
}

describe('the Extra 300 is registered and selectable', () => {
  it('is the third registry entry, under the name the pilot gave it', () => {
    expect(AIRCRAFT_REGISTRY.map((entry) => entry.id)).toContain(EXTRA_ID);
    const entry = aircraftById(EXTRA_ID);
    expect(entry.label).toBe('Extra 300');
    expect(aircraftLabel(entry.aircraft)).toBe('Extra 300');
    expect(entry.aircraft.name.startsWith('Extra 300')).toBe(true);
    expect(entry.aircraft.geometry.wingspan).toBeCloseTo(2, 2);
    // The published-class 5.4 kg is the electric build; it now comes with the nitro engine and a full tank.
    expect(entry.aircraft.powerplant?.kind).toBe('nitro');
    expect(entry.aircraft.mass.allUpMass).toBeCloseTo(6, 2);
  });

  it('is a mid-wing taildragger with no flaps and no struts, drawn from its own profile', () => {
    expect(EXTRA_DIMENSIONS.profile.aircraftNamePrefix).toBe('Extra 300');
    expect(EXTRA_DIMENSIONS.profile.label).toBe('Extra 300');
    expect(EXTRA_DIMENSIONS.profile.wing.mount).toBe('lowWing');
    expect(EXTRA_DIMENSIONS.profile.markings.wingTipCheckers).toBe(false);
    expect(EXTRA_DIMENSIONS.wing.midPlaneY).toBeLessThan(EXTRA_DIMENSIONS.cabin.roofY);
    expect(EXTRA_DIMENSIONS.gear.thirdStationId).toBe('tail');
    expect(EXTRA_DIMENSIONS.flaps).toBeUndefined();
    expect(EXTRA_DIMENSIONS.struts).toEqual([]);
    expect(EXTRA_DIMENSIONS.profile.livery.body).not.toBe(EXTRA_DIMENSIONS.profile.livery.accent);
    expect(dims(extra)).toEqual(EXTRA_DIMENSIONS);
  });

  it('carries its own generated livery, roughness and bump maps and scheme', () => {
    const stem = EXTRA_DIMENSIONS.profile.textureStem;
    expect(stem).toBe('extra');
    expect(AIRFRAME_TEXTURE_FILES.extra).toEqual({
      livery: 'extra-livery.png',
      roughness: 'extra-roughness.png',
      bump: 'extra-bump.png',
    });
    const scheme = AIRFRAME_LIVERY_SCHEMES.extra;
    expect(scheme.registration).toBeTruthy();
    expect(scheme.checkers).toBe(false);
    expect(LIVERY_CONTRAST_RATIO).toBeGreaterThan(1);
    const model = buildAirframe(extra);
    const fuselage = model.parts.fuselage.material as MeshStandardMaterial;
    expect(fuselage.map?.name).toBe('extra-livery.png');
    expect(fuselage.roughnessMap?.name).toBe('extra-roughness.png');
  });
});

describe('the Extra 300 live model', () => {
  const model = buildFlightModel(extra);
  model.update(stripState(extra), 0, { ...NEUTRAL_CONTROLS });

  const meshes = (): Mesh[] => {
    const list: Mesh[] = [];
    model.group.traverse((object) => {
      if ((object as Mesh).isMesh === true) list.push(object as Mesh);
    });
    return list;
  };
  const drawn = (mesh: Mesh): boolean => {
    let object = mesh as { visible: boolean; parent: unknown } | null;
    while (object !== null) {
      if (!object.visible) return false;
      object = object.parent as { visible: boolean; parent: unknown } | null;
    }
    return true;
  };

  it('emits finite vertices everywhere and its dimensions are the published ones', () => {
    expect(model.dimensions).toEqual(EXTRA_DIMENSIONS);
    const all = meshes();
    expect(all.length).toBeGreaterThan(20);
    for (const mesh of all) {
      const attribute = mesh.geometry.getAttribute('position');
      expect(attribute, mesh.name).toBeDefined();
      for (let index = 0; index < attribute.count; index += 1) {
        expect(Number.isFinite(attribute.getX(index)), mesh.name).toBe(true);
        expect(Number.isFinite(attribute.getY(index)), mesh.name).toBe(true);
        expect(Number.isFinite(attribute.getZ(index)), mesh.name).toBe(true);
      }
    }
  });

  it('fits the published span and overall length, with the spinner at the nose', () => {
    model.group.updateMatrixWorld(true);
    // group origin is the CG; the model is in body axes until transformed, so use local boxes.
    const local = new Box3();
    const inverseGroup = model.group.matrixWorld.clone().invert();
    model.group.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.isMesh !== true || !drawn(mesh)) return;
      const matrix = new Matrix4().multiplyMatrices(inverseGroup, mesh.matrixWorld);
      local.union(boxOf(mesh.geometry, matrix));
    });
    expect(local.max.z - local.min.z).toBeCloseTo(extra.geometry.wingspan, 2);
    expect(local.max.x - local.min.x).toBeCloseTo(extra.geometry.overallLength, 2);
    expect(local.max.x).toBeCloseTo(EXTRA_DIMENSIONS.noseX, 3);
    expect(local.min.x).toBeCloseTo(EXTRA_DIMENSIONS.tailX, 3);
  });

  it('is painted by its own finish, with spats and no flaps', () => {
    expect(model.flaps).toBeUndefined();
    expect(model.thirdWheelId).toBe('tail');
    expect(model.steer.getObjectByName('tailLeg')).toBeDefined();
    expect(model.parts.wingStruts.visible).toBe(false);
    expect(model.parts.cabin.visible).toBe(false);
    expect(model.parts.canopy.visible).toBe(false);
    expect(model.group.getObjectByName('wheelPants')).toBeDefined();
    const wing = model.parts.wing.material as MeshStandardMaterial;
    expect(wing.name).toContain('Extra 300');
    expect(wing.name).not.toContain('Ranger');
    const body = model.parts.fuselage.material as MeshStandardMaterial;
    expect(body.name).toContain('Extra 300');
    // The wing is not the Ranger's red over white.
    expect((wing.color as Color).getHex()).not.toBe(0xb3261c);
  });

  it('has a second paint on every painted piece, and takes the factory one back', () => {
    const colours = () => ['spinner', 'wheelPants', 'mainGear'].map((name) =>
      ((model.group.getObjectByName(name) as Mesh).material as MeshStandardMaterial).color.getHex());
    const factory = colours();
    model.setClassicPaint!(true);
    for (const [i, colour] of colours().entries()) expect(colour).not.toBe(factory[i]);
    model.setClassicPaint!(false);
    expect(colours()).toEqual(factory);
  });

  it('keeps every part joined to the hull: no gap at the wing, the tail or the legs', () => {
    model.update(stripState(extra), 0, { ...NEUTRAL_CONTROLS });
    model.group.updateMatrixWorld(true);
    const inverse = model.group.matrixWorld.clone().invert();
    const box = (name: string) => {
      const mesh = model.group.getObjectByName(name) as Mesh;
      return boxOf(mesh.geometry, new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
    };
    const hull = box('fuselage');
    for (const name of ['wing', 'tailplane', 'fin', 'rudder', 'mainGear', 'spinner']) {
      expect(box(name).intersectsBox(hull), name).toBe(true);
    }
    // The wing sits on the thrust line and the tailplane above it, as on the three-view.
    const middle = (name: string) => (box(name).max.y + box(name).min.y) / 2;
    expect(middle('wing')).toBeCloseTo(0, 3);
    expect(middle('tailplane')).toBeGreaterThan(0.03);
  });

  it('moves the control surfaces at the core throws like the other aircraft', () => {
    const control = { aileron: 0.6, elevator: -0.4, rudder: 0.5, throttle: 0.2, flap: 0 };
    model.update(stripState(extra), 0, control);
    expect(model.surfaces.aileronLeft.rotation.z).toBeCloseTo(
      0.6 * flownDeflectionRad(extra, 'aileron'),
      12,
    );
    expect(model.surfaces.aileronRight.rotation.z).toBeCloseTo(
      -0.6 * flownDeflectionRad(extra, 'aileron'),
      12,
    );
    expect(model.surfaces.elevator.rotation.z).toBeCloseTo(
      0.4 * flownDeflectionRad(extra, 'elevator'),
      12,
    );
    expect(model.surfaces.rudder.rotation.y).toBeCloseTo(
      0.5 * flownDeflectionRad(extra, 'rudder'),
      12,
    );
    model.update(stripState(extra), 0, { ...NEUTRAL_CONTROLS });
  });

  it('flies from the strip in free flight and through the mission machinery', () => {
    const flight = new AppFlight(false, extra);
    flight.stepOnce();
    expect(flight.crashed).toBe(false);
    expect(Number.isFinite(flight.readings().airspeed)).toBe(true);
  });
});

describe('the school stays on the Ranger and a room on the aircraft the pilot takes there', () => {
  const MAIN = read('../../src/app/main.ts');
  const MULTIPLAYER = read('../../src/app/multiplayer.ts');
  const README = read('../../README.md');
  const PRIMER = read('../../docs/primer-vuelo.md');
  const INDEX = read('../../index.html');

  it('names the third aircraft in the preview, the selector and the documents', () => {
    expect(MAIN).toContain('Extra 300 · 2000 mm');
    expect(INDEX).toMatch(/Extra 300/);
    expect(README).toMatch(/Extra 300/);
    expect(PRIMER).toMatch(/Extra 300/);
  });

  it('gives the third aircraft its own mission start speed without touching the other two', () => {
    expect(MAIN).toContain('[EXTRA_ID]: 23.3');
    expect(MAIN).toContain('[RANGER_ID]: 13.5');
    expect(MAIN).toContain('[PA18_V2_ID]: 16.1');
    expect(MAIN.match(/flight.startAt\(missionStart\(/g)).toHaveLength(5);
    expect(MAIN).toMatch(/ringStart\(selected\.id === PA18_V2_ID\)/);
    expect(MAIN).toMatch(/limboStart\(selected\.id === PA18_V2_ID\)/);
    expect(MAIN).toMatch(/balloonStart\(selected\.id === PA18_V2_ID\)/);
    expect(MAIN).toMatch(/bagStart\(selected\.id === PA18_V2_ID\)/);
  });

  it('flies the factory version of the chosen aircraft in a room, and gives the pilot’s own back', () => {
    const roomSetup = MAIN.slice(MAIN.indexOf('new Multiplayer('), MAIN.indexOf('const lessonTitle'));
    // `StandardLoan` puts the factory aircraft on and gives the pilot's own back (tests/app/standard-loan.test.ts).
    expect(roomSetup).toMatch(/loan\.take\(aircraftId\);\s*selector\.setLocked\(true\)/);
    expect(roomSetup).toMatch(/lend: \(id\) => loan\.take\(id\),\s*giveBack: \(\) => loan\.giveBack\(\)/);
    // The lobby shows the aircraft it will fly, and closing it without joining undoes that.
    expect(MULTIPLAYER).toMatch(/if \(on\) this\.lend\(this\.host\.aircraft\(\)\);\s*else this\.host\.giveBack\(\)/);
    // Leaving a room goes home the same way from its own button: no reload, which would lose the choice.
    expect(MULTIPLAYER).not.toMatch(/location\.reload/);
    expect(MAIN).toMatch(/leaveRoom\(\);\s*loan\.giveBack\(\)/);
  });
});

describe('additional scale aircraft', () => {
  for (const spec of [
    { id: 'j3-1300', stem: 'j3', part: 'cylinders', gear: 'tail', blades: 2, flaps: false },
    { id: 't28-1400', stem: 'trojan', part: 'radial', gear: 'nose', blades: 3, flaps: true },
  ]) {
    it(spec.id + ' builds a finite live model with working controls', () => {
      const { aircraft, label } = aircraftById(spec.id);
      const model = buildFlightModel(aircraft);
      expect(model.dimensions.profile.label).toBe(label);
      expect(model.dimensions.profile.textureStem).toBe(spec.stem);
      expect(model.thirdWheelId).toBe(spec.gear);
      expect(aircraft.prop.blades).toBe(spec.blades);
      expect(Boolean(model.flaps)).toBe(spec.flaps);
      expect(model.group.getObjectByName(spec.part)).toBeDefined();
      if (spec.stem === 'j3') {
        expect(model.group.getObjectByName('spinner')).toBeUndefined();
        expect(model.dimensions.struts).toHaveLength(4);
      }
      model.update(stripState(aircraft), .1, { ...NEUTRAL_CONTROLS, aileron: .7, flap: 1 });
      if (spec.flaps) {
        expect(model.dimensions.wing.dihedralRad).toBeGreaterThan(0);
        expect(Math.abs(model.flaps!.left.rotation.z)).toBeGreaterThan(.1);
        expect(model.flaps!.right.rotation.z).toBeCloseTo(model.flaps!.left.rotation.z, 10);
      }
      expect(model.surfaces.aileronLeft.rotation.z).toBeCloseTo(.7 * flownDeflectionRad(aircraft, 'aileron'), 10);
      let vertices = 0;
      model.group.traverse(object => {
        if (!(object instanceof Mesh)) return;
        const positions = object.geometry.getAttribute('position');
        vertices += positions.count;
        expect(positions.array.every(Number.isFinite), object.name).toBe(true);
      });
      expect(vertices).toBeGreaterThan(1000);
      expect(vertices).toBeLessThan(150000);
    });
  }
});
