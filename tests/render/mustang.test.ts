/** The Mustang's drawing, decorations, folding gear and tanks (S2 of `odd/tasks/modelos-y-presa.md`). */
import { Box3, BoxGeometry, Mesh, MeshStandardMaterial, Raycaster, Scene, Vector3, type Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { spheresOf } from '../../multiplayer/collisions.mjs';
import { Pilot } from '../../src/app/input';
import { ReplayTimeline } from '../../src/app/replay';
import { snapshot } from '../../src/app/history';
import { AppFlight, stripState } from '../../src/app/flight';
import { hudRows } from '../../src/app/hud';
import { fittings, fittingsOf } from '../../src/app/room-aircraft';
import { partGroups, withPart, withAircraft, aircraftFor } from '../../src/app/selector';
import { forgottenGear, gearReading } from '../../src/app/surface-readings';
import { PaintChoices, Traffic, factoryColour, type PilotInfo } from '../../src/app/traffic';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { vec3 } from '../../src/core/frames';
import { initialState } from '../../src/core/simulation';
import { canRetract } from '../../src/core/gear';
import { contactOffsets } from '../../src/core/ground';
import { trimPoint } from '../../src/core/trim';
import cruise from '../../src/lessons/definitions/straight-and-level.json' with { type: 'json' };
import type { LessonStartPlacement } from '../../src/lessons/lesson';
import { AIRCRAFT_REGISTRY, MUSTANG_1450_ID, MUSTANG_800_ID, RANGER_ID, aircraftById } from '../../src/data/aircraft/registry';
import { composeAircraft } from '../../src/data/config/parts';
import { disposeAirframe, type AirframeModel } from '../../src/render/airframe';
import { FieldObstacles } from '../../src/render/obstacles';
import { buildFlightModel } from '../../src/render/ranger';
import type { Viewer } from '../../src/render/viewer';

const START = cruise.start as LessonStartPlacement;
const large = aircraftById(MUSTANG_1450_ID).aircraft, small = aircraftById(MUSTANG_800_ID).aircraft;
const build = (id: string) => buildFlightModel(aircraftById(id).aircraft);
const boxOf = (object: Object3D) => { object.updateWorldMatrix(true, true); return new Box3().setFromObject(object, true); };

describe('both sizes', () => {
  it.each([MUSTANG_1450_ID, MUSTANG_800_ID])('%s is drawn at its published size, with its own lines', (id) => {
    const { aircraft } = aircraftById(id), model = buildFlightModel(aircraft);
    const wing = boxOf(model.parts.wing), size = wing.getSize(new Vector3());
    expect(size.z).toBeCloseTo(aircraft.geometry.wingspan, 2);
    const whole = boxOf(model.group);
    expect(whole.max.x - whole.min.x).toBeCloseTo(aircraft.geometry.overallLength, 2);
    for (const name of ['scoop', 'bubble', 'windshield', 'pilotBody', 'exhaustStacks', 'guns', 'mast']) expect(model.group.getObjectByName(name), name).toBeDefined();
    // The deepest thing under the fuselage is the radiator, behind the wheels.
    const scoop = boxOf(model.group.getObjectByName('scoop')!), hull = boxOf(model.parts.fuselage);
    expect(scoop.min.y).toBeLessThan(hull.min.y);
    let vertices = 0;
    model.group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const p = object.geometry.getAttribute('position');
      vertices += p.count;
      expect((p.array as Float32Array).every(Number.isFinite), object.name).toBe(true);
    });
    expect(vertices).toBeLessThan(150000);
    disposeAirframe(model);
  });

  it('meet the ground where the core stands them', () => {
    for (const [aircraft, model] of [[large, build(MUSTANG_1450_ID)], [small, build(MUSTANG_800_ID)]] as const) {
      const offsets = contactOffsets(aircraft);
      expect(boxOf(model.wheels.mainLeft).min.y).toBeCloseTo(-offsets.mainLeft.z, 3);
      expect(boxOf(model.thirdWheel).min.y).toBeCloseTo(-offsets.tail.z, 3);
      disposeAirframe(model);
    }
  });
});

describe('the decorations', () => {
  it('are the same five on both sizes, and one choice serves the two', () => {
    const [a, b] = [build(MUSTANG_1450_ID), build(MUSTANG_800_ID)], choices = new PaintChoices();
    const names = ['Duchess Arlene', 'Big Beautiful Doll', 'Petie 2nd', 'Old Crow', 'Kimberly Kaye'];
    for (const model of [a, b]) expect(model.liveries!.map(({ name }) => name)).toEqual(names);
    expect(choices.livery(a)).toBe(0);
    choices.choose(a, 3);
    expect(choices.livery(b)).toBe(3);
    choices.choose(b, undefined);
    expect(choices.livery(a)).toBe(0);
    for (const model of [a, b]) disposeAirframe(model);
  });

  it('change the whole paint and come back, without new materials', () => {
    const model = build(MUSTANG_1450_ID), skin = model.parts.fuselage.material as MeshStandardMaterial;
    const seen = model.liveries!.map(({ name }, i) => {
      model.setLivery!(i);
      expect(model.livery!().name).toBe(name);
      return skin.customProgramCacheKey();
    });
    expect(new Set(seen).size).toBe(5);
    expect(model.parts.fuselage.material).toBe(skin);
    // One nobody knows, from a newer page, is the factory's.
    model.setLivery!(14);
    expect(model.livery!().name).toBe('Duchess Arlene');
    disposeAirframe(model);
  });

  it('belong to the Mustang and Twin Otter: the others keep their picker and have nothing to fold', () => {
    for (const { id } of AIRCRAFT_REGISTRY) {
      const model = build(id), mustang = id === MUSTANG_1450_ID || id === MUSTANG_800_ID;
      expect(model.liveries !== undefined, id).toBe(mustang || id === 'twin-otter-1800');
      expect(model.setGear !== undefined, id).toBe(id === MUSTANG_1450_ID);
      if (mustang) expect(factoryColour(model)).toBeUndefined();
      disposeAirframe(model);
    }
  });
});

describe('the folding gear', () => {
  const pose = (model: AirframeModel, gear: number) => model.update({ ...stripState(large), gear }, 0, NEUTRAL_CONTROLS);
  // Measured in the airframe's own axes, whatever its attitude.
  const local = (model: AirframeModel, object: Object3D) => { model.group.position.set(0, 0, 0); model.group.quaternion.identity(); return boxOf(object); };

  it('swings the wheels inward until they lie inside the wing', () => {
    const model = build(MUSTANG_1450_ID), wing = local(model, model.parts.wing);
    pose(model, 1);
    const down = local(model, model.wheels.mainLeft);
    pose(model, 0);
    const up = local(model, model.wheels.mainLeft), right = local(model, model.wheels.mainRight);
    expect(up.getCenter(new Vector3()).z).toBeGreaterThan(down.getCenter(new Vector3()).z + .1);
    expect(up.min.y).toBeGreaterThan(down.min.y + .1);
    // Flat in the root: thin upright, and no lower than the belly.
    expect(up.max.y - up.min.y).toBeLessThan(.04);
    expect(up.min.y).toBeGreaterThan(-large.gear.retract!.bellyDropM);
    expect(up.max.z).toBeLessThan(0);
    expect(right.min.z).toBeGreaterThan(0);
    expect(up.max.x).toBeLessThan(wing.max.x);
    // Nothing of the leg comes out through the wing's upper skin.
    for (const [name, s] of [['legLeft', -1], ['legRight', 1]] as const) {
      const leg = model.group.getObjectByName(name)!, down = new Raycaster();
      model.group.updateMatrixWorld(true);
      leg.traverse((part) => {
        if (!(part instanceof Mesh)) return;
        const p = part.geometry.getAttribute('position'), point = new Vector3();
        for (let i = 0; i < p.count; i += 7) {
          point.fromBufferAttribute(p, i).applyMatrix4(part.matrixWorld);
          if (point.z * s < .07) continue;
          down.set(new Vector3(point.x, .2, point.z), new Vector3(0, -1, 0));
          const [skin] = down.intersectObject(model.parts.wing, false);
          if (skin) expect(point.y, `${name} ${part.name}`).toBeLessThan(skin.point.y);
        }
      });
    }
    disposeAirframe(model);
  });

  it('takes the tail wheel in, and moves the legs only a little at a time', () => {
    const model = build(MUSTANG_1450_ID), hull = model.parts.fuselage;
    pose(model, 0);
    const up = local(model, model.thirdWheel);
    expect(up.min.y).toBeGreaterThan(-.066);
    expect(up.max.y).toBeLessThan(local(model, hull).max.y);
    let last = local(model, model.wheels.mainRight).getCenter(new Vector3());
    for (let i = 1; i <= 40; i++) {
      pose(model, i / 40);
      const now = local(model, model.wheels.mainRight).getCenter(new Vector3());
      expect(now.distanceTo(last)).toBeLessThan(.013);
      last = now;
    }
    disposeAirframe(model);
  });

  it('keeps the inner doors shut at both ends and open between them', () => {
    const model = build(MUSTANG_1450_ID), door = model.group.getObjectByName('doorRight')!;
    for (const [gear, open] of [[0, false], [1, false], [.5, true]] as const) {
      pose(model, gear);
      expect(Math.abs(door.rotation.x) > 1, String(gear)).toBe(open);
    }
    disposeAirframe(model);
  });

  it('starts down without a state of its own', () => {
    const model = build(MUSTANG_1450_ID);
    model.update(stripState(large), 0, NEUTRAL_CONTROLS);
    expect(local(model, model.wheels.mainLeft).min.y).toBeCloseTo(-contactOffsets(large).mainLeft.z, 3);
    disposeAirframe(model);
  });
});

describe('the gear’s switch', () => {
  it('is the pilot’s, and a restart, a new aircraft or a restored flight leaves it as it should be', () => {
    const pilot = new Pilot(large);
    expect('gearUp' in pilot.controls()).toBe(false);
    pilot.gearUp = true;
    expect(pilot.controls().gearUp).toBe(true);
    pilot.centre();
    expect(pilot.gearUp).toBe(false);
    pilot.gearUp = true;
    pilot.useAircraft(large);
    expect(pilot.gearUp).toBe(false);
    const flight = new AppFlight(false, large);
    flight.controls = { ...NEUTRAL_CONTROLS, gearUp: true };
    pilot.restore(snapshot(flight, false));
    expect(pilot.gearUp).toBe(true);
  });

  it('works in the air and not on the strip, and a reset puts the legs down', () => {
    const flight = new AppFlight(false, large);
    expect(canRetract(large, flight.state)).toBe(false);
    const { speedMs, throttle } = trimPoint(large);
    flight.startAt({ northM: 0, eastM: 0, heightM: 40, headingDeg: 0, airspeedMs: speedMs, throttle, tolerance: START.tolerance });
    expect(canRetract(large, flight.state)).toBe(true);
    flight.controls = { ...NEUTRAL_CONTROLS, throttle, gearUp: true };
    for (let i = 0; i < 1100; i++) flight.stepOnce();
    expect(flight.readings().gear).toBe(0);
    flight.reset();
    expect(flight.readings().gear).toBe(1);
  });

  it('says where the legs are, and warns on a low approach without them', () => {
    expect([gearReading(1, false), gearReading(.4, true), gearReading(0, true), gearReading(.4, false)])
      .toEqual(['Tren abajo', 'Tren subiendo', 'Tren arriba', 'Tren bajando']);
    const low = { gear: 0, airborne: true, altitude: 5, verticalSpeed: -1, controls: { ...NEUTRAL_CONTROLS, throttle: .2, gearUp: true } };
    expect(forgottenGear(low)).toBe(true);
    expect(forgottenGear({ ...low, altitude: 20 })).toBe(false);
    expect(forgottenGear({ ...low, verticalSpeed: 1 })).toBe(false);
    expect(forgottenGear({ ...low, gear: 1 })).toBe(false);
    const row = (gear: number) => hudRows({ ...new AppFlight(false, large).readings(), gear }, 'chase', large).find(({ label }) => label === 'Retracts')!.value;
    expect([row(1), row(.5), row(0)]).toEqual(['down and locked', 'moving 50 %', 'up']);
    expect(hudRows(new AppFlight().readings(), 'chase').some(({ label }) => label === 'Retracts')).toBe(false);
  });

  it('is replayed: the legs are where they were between two samples', () => {
    const flight = new AppFlight(false, large);
    const at = (time: number, gear: number) => ({ ...snapshot(flight, false), state: { ...flight.state, time, gear } });
    const timeline = new ReplayTimeline([at(0, 1), at(1, 0)]);
    timeline.seek(.25);
    expect(timeline.pose().gear).toBeCloseTo(.75, 9);
  });

  it('leaves nothing to catch a wheel on once it is folded', () => {
    const model = build(MUSTANG_1450_ID), d = model.dimensions, scene = new Scene();
    // A block where the left wheel is with the legs down, clear of the wing and the propeller.
    const block = new Mesh(new BoxGeometry(.03, .03, .01), new MeshStandardMaterial());
    block.name = 'pitTables';
    block.position.set(d.gear.mainStationX, 5 + d.gear.axleY - .02, -d.gear.halfTrack);
    scene.add(block);
    const field = new FieldObstacles(scene), at = (gear: number) => initialState({ position: vec3(0, 0, -5), gear });
    expect(field.contacts(at(1), at(1), d).map(({ part }) => part)).toEqual(['mainLeft']);
    expect(field.contacts(at(0), at(0), d)).toEqual([]);
    disposeAirframe(model);
  });
});

describe('the drop tanks', () => {
  it('are an option of both, a little heavier and slower with the same motor', () => {
    for (const id of [MUSTANG_1450_ID, MUSTANG_800_ID]) {
      const clean = aircraftById(id).aircraft, fitted = composeAircraft(id, { tanks: 'tanks' }).aircraft;
      expect(composeAircraft(id).aircraft).toBe(clean);
      const added = fitted.mass.allUpMass - clean.mass.allUpMass;
      expect(added).toBeGreaterThan(0);
      expect(added / clean.mass.allUpMass).toBeLessThan(.04);
      expect(fitted.drag.cd0).toBeGreaterThan(clean.drag.cd0);
      expect(fitted.thrust.thrustToWeightRatio * fitted.mass.allUpMass).toBeCloseTo(clean.thrust.thrustToWeightRatio * clean.mass.allUpMass, 9);
      expect(trimPoint(fitted).speedMs).toBeLessThan(trimPoint(clean).speedMs);
      const [bare, hung] = [buildFlightModel(clean), buildFlightModel(fitted)];
      expect(bare.group.getObjectByName('dropTanks')).toBeUndefined();
      const tanks = boxOf(hung.group.getObjectByName('dropTanks')!);
      // They clear the strip and stay under the wing.
      expect(tanks.min.y).toBeGreaterThan(boxOf(hung.wheels.mainLeft).min.y + .02);
      expect(tanks.max.y).toBeLessThan(0);
      for (const model of [bare, hung]) disposeAirframe(model);
    }
  });

  it('are offered in the garage where they exist and nowhere else', () => {
    expect(partGroups(MUSTANG_1450_ID).find(({ id }) => id === 'tanks')?.options.map(({ id }) => id)).toEqual(['none', 'tanks']);
    expect(partGroups(RANGER_ID).some(({ id }) => id === 'tanks')).toBe(false);
    expect(aircraftFor(withPart(withAircraft(MUSTANG_1450_ID), 'tanks', 'tanks'))).toBe(composeAircraft(MUSTANG_1450_ID, { tanks: 'tanks' }).aircraft);
    expect(() => composeAircraft(RANGER_ID, { tanks: 'tanks' })).toThrow(/does not take tanks/);
  });
});

describe('in a room', () => {
  const element = () => ({ append() {}, remove() {}, setAttribute() {}, hidden: false, style: { setProperty() {} } });
  beforeEach(() => { vi.stubGlobal('document', { getElementById: element, createElement: element, createElementNS: element }); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('adds two numbers to the pose of models with selectable liveries', () => {
    for (const { id } of AIRCRAFT_REGISTRY) {
      const model = build(id), sent = fittings(model, { gear: .5 }, 2);
      expect(sent, id).toEqual(id.startsWith('p51d') || id === 'twin-otter-1800' ? [.5, 2] : []);
      disposeAirframe(model);
    }
    expect(fittingsOf([...Array(13).fill(0)])).toEqual({ gear: 1, livery: 0 });
    expect(fittingsOf([...Array(13).fill(0), .5, 2])).toEqual({ gear: .5, livery: 2 });
  });

  it('shows the others’ decoration and their legs on the way', () => {
    const scene = new Scene(), peer = new Traffic({ scene } as unknown as Viewer, MUSTANG_1450_ID);
    peer.show(true);
    const info = (seen: number, more: number[]): PilotInfo => ({ seat: 2, name: 'Ana', color: 5, radio: null, aircraft: MUSTANG_1450_ID, lost: 0, seen,
      pose: [0, 0, -20, 0, 0, 0, 1, .5, 15, 0, 0, 0, 1, ...more] });
    const group = () => scene.children.find((child) => child.getObjectByName('fuselage'))!;
    const height = () => { const root = group(); root.updateMatrixWorld(true); return boxOf(root.getObjectByName('wheel-mainLeft')!).min.y - root.position.y; };
    const paint = () => ((group().getObjectByName('fuselage') as Mesh).material as MeshStandardMaterial).customProgramCacheKey();
    peer.accept(info(100, [1, 1]), 0); peer.draw(0, .02);
    const down = height();
    expect(paint()).toMatch(/-1$/);
    peer.accept(info(300, [0, 1]), 200); peer.draw(300, .02);
    const between = height();
    peer.draw(500, .02);
    expect(between).toBeGreaterThan(down);
    expect(height()).toBeGreaterThan(between);
    peer.dispose();
  });

  it('is as wide for the server as for the page', () => {
    for (const [id, { geometry }] of [[MUSTANG_1450_ID, large], [MUSTANG_800_ID, small]] as const) {
      expect(Math.max(...spheresOf(id).map(({ at, radius }) => at[1] + radius))).toBeCloseTo(geometry.wingspan / 2, 2);
    }
  });
});
