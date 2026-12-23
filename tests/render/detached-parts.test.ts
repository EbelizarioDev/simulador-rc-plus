/** Pieces that come off the aircraft and what is left of them (odd/tasks/dano-por-piezas.md, S2-S4, S7, S9f-g). */
import { Box3, InstancedMesh, Matrix4, Mesh, Object3D, Scene, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { stripState } from '../../src/app/flight';
import { createDamageState, TIP_BREAK_FRACTION, type DamageState, type LostPart } from '../../src/core/damage';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';
import { AIRCRAFT_REGISTRY, PA18_ID, RANGER_ID, T28_ID, aircraftById } from '../../src/data/aircraft/registry';
import { composeAircraft } from '../../src/data/config/parts';
import { disposeAirframe, type AirframeModel } from '../../src/render/airframe';
import { Breakup, Debris } from '../../src/render/breakup';
import { buildFlightModel } from '../../src/render/ranger';

const every = AIRCRAFT_REGISTRY.map(({ id, aircraft }) => ({ id, aircraft }));
const damaged = (...lost: LostPart[]): DamageState => ({ ...createDamageState(), lost });
const wheelsOf = (model: AirframeModel): LostPart[] => ['mainLeft', 'mainRight', model.thirdWheelId];
const partsOf = (model: AirframeModel): LostPart[] => ['leftTip', 'rightTip', 'leftWing', 'rightWing',
  'leftStabilizer', 'rightStabilizer', ...wheelsOf(model)];

const isCap = (mesh: Mesh) => mesh.name === 'cut-face';

/** The visible triangles under an object, in the airframe's own axes. */
function triangles(root: Object3D, model: AirframeModel, wanted: (mesh: Mesh) => boolean = (mesh) => !isCap(mesh)): Triangle[] {
  model.group.updateMatrixWorld(true);
  root.updateMatrixWorld(true);
  const back = model.group.matrixWorld.clone().invert(), out: Triangle[] = [];
  root.traverseVisible((object) => {
    if (!(object instanceof Mesh) || object instanceof InstancedMesh || !wanted(object)) return;
    const to = new Matrix4().multiplyMatrices(back, object.matrixWorld);
    const { index } = object.geometry, p = object.geometry.getAttribute('position');
    const at = (i: number) => new Vector3().fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(to);
    for (let i = 0; i < (index?.count ?? p.count); i += 3) out.push(new Triangle(at(i), at(i + 1), at(i + 2)));
  });
  return out;
}
const area = (list: readonly Triangle[]) => list.reduce((sum, one) => sum + one.getArea(), 0);
const extent = (list: readonly Triangle[]) =>
  list.reduce((box, { a, b, c }) => box.expandByPoint(a).expandByPoint(b).expandByPoint(c), new Box3());
const panels = (model: AirframeModel) => (mesh: Mesh) => !isCap(mesh) && [model.parts.wing, model.parts.aileronLeft,
  model.parts.aileronRight, model.flaps?.left, model.flaps?.right].includes(mesh);

/** Every drawn mesh with its geometry, to tell whether a model is exactly the one it was. */
function look(model: AirframeModel) {
  const list: unknown[] = [];
  model.group.traverse((object) => {
    if (object instanceof Mesh) list.push([object, object.geometry, object.material, object.visible, object.children.length,
      ...(object instanceof InstancedMesh ? [Array.from(object.instanceMatrix.array)] : [])]);
  });
  return list;
}

const aloft = (time: number, height = 3): FlightState => ({
  ...initialState({ position: vec3(4, -2, -height), velocity: vec3(9, 1, 0), attitude: quatFromAxisAngle(vec3(1, 0, 0), 0.3) }), time,
});

/** Fly a model through a loss, one frame before and one after. */
function shed(model: AirframeModel, debris: Debris, lost: readonly LostPart[], before: readonly LostPart[] = [], time = 1): void {
  for (const [parts, at] of [[before, time], [lost, time + 0.02]] as const) {
    const state = aloft(at);
    model.setDamage(damaged(...parts));
    model.update(state, 0.02, NEUTRAL_CONTROLS);
    debris.draw(model, state, parts, 0, 'live');
  }
}

describe.each(every)('$id', ({ aircraft }) => {
  const build = () => {
    const model = buildFlightModel(aircraft);
    model.update(stripState(aircraft), 0, NEUTRAL_CONTROLS);
    return model;
  };

  it('draws no damage markers, and nothing changes until a piece comes off', () => {
    const model = build(), before = look(model);
    model.setDamage({ wing: 1, gear: 0.5, propeller: 0.2, motorMount: 1, tail: 1 });
    model.group.traverse((object) => expect(object.name).not.toMatch(/^damage-/));
    expect(look(model)).toEqual(before);
    disposeAirframe(model);
  });

  it.each([-1, 1])('ends the wing at the break on side %i and leaves the other alone', (side) => {
    const model = build();
    const [tip, whole] = side < 0 ? ['leftTip', 'leftWing'] as const : ['rightTip', 'rightWing'] as const;
    const semi = model.dimensions.wing.span / 2;
    const intact = triangles(model.group, model, panels(model));
    // The jet's stabilizers reach beyond 45% of its half-span. Those exact triangles must stay.
    const tail = triangles(model.group, model, mesh => mesh === model.parts.tailplane || mesh === model.parts.elevator);
    const wideTail = tail.filter(({ a }) => a.z * side > .45 * semi + .001);
    const far = (list: Triangle[]) => list.filter(({ a, b, c }) => Math.min(a.z * -side, b.z * -side, c.z * -side) > -1e-6);
    const outer = (list: Triangle[]) => { const { min, max } = extent(list); return side < 0 ? -min.z : max.z; };
    for (const [part, end] of [[tip, TIP_BREAK_FRACTION * semi], [whole, undefined]] as const) {
      model.setDamage(damaged(part));
      const left = triangles(model.group, model, panels(model));
      if (end !== undefined) expect(outer(left)).toBeCloseTo(end, 5);
      else {
        // Beside the fuselage, not inside it and not out on the panel.
        const hull = extent(triangles(model.parts.fuselage, model));
        expect(outer(left)).toBeGreaterThan(0.6 * hull.max.z);
        expect(outer(left)).toBeLessThan(hull.max.z + 0.01);
      }
      const kept = far(left), was = far(intact);
      expect(area(kept)).toBeCloseTo(area(was), 6);
      expect(extent(kept).min.distanceTo(extent(was).min) + extent(kept).max.distanceTo(extent(was).max)).toBeLessThan(1e-7);
      const aileron = side < 0 ? model.parts.aileronLeft : model.parts.aileronRight;
      const other = side < 0 ? model.parts.aileronRight : model.parts.aileronLeft;
      expect(aileron.visible).toBe(false);
      expect(other.visible).toBe(true);
      model.update(stripState(aircraft), 0, { ...NEUTRAL_CONTROLS, aileron: 1 });
      expect(Math.abs(other.rotation.z)).toBeGreaterThan(0.05);
      // Nothing at all is left hanging out past the cut.
      const wings = triangles(model.group, model).filter(({ a }) => a.z * side > (end ?? 0.45 * semi) + 0.001);
      if (end === undefined && wideTail.length) expect(wings).toEqual(wideTail);
      else expect(wings).toHaveLength(0);
      model.update(stripState(aircraft), 0, NEUTRAL_CONTROLS);
    }
    disposeAirframe(model);
  });

  it('splits every piece without losing or repeating any skin', () => {
    const model = build();
    const whole = area(triangles(model.group, model));
    const cases: (readonly LostPart[])[] = [...partsOf(model).map((part) => [part]), ['leftTip', 'leftWing'], ['rightTip', 'rightWing'],
      ['leftStabilizer', 'rightStabilizer'], partsOf(model)];
    for (const lost of cases) {
      const debris = new Debris(new Scene());
      // One after another, as they would come off in flight.
      for (let i = 0; i < lost.length; i += 1) shed(model, debris, lost.slice(0, i + 1), lost.slice(0, i), 1 + i);
      const off = triangles(debris.root, model), left = triangles(model.group, model);
      expect(debris.root.children.length, lost.join()).toBeGreaterThan(0);
      expect(off.length, lost.join()).toBeGreaterThan(0);
      expect((area(off) + area(left)) / whole, lost.join()).toBeCloseTo(1, 5);
      for (const root of [model.group, debris.root]) root.traverseVisible((object) => {
        if (!(object instanceof Mesh)) return;
        for (const [name, attribute] of Object.entries((object as Mesh).geometry.attributes)) {
          expect(Array.from(attribute.array).every(Number.isFinite), `${object.name} ${name}`).toBe(true);
        }
      });
      debris.clear();
      model.setDamage();
    }
    disposeAirframe(model);
  });

  it('closes every cut on both the aircraft and the piece', () => {
    const model = build();
    for (const [part, mesh] of [['leftTip', model.parts.wing], ['rightTip', model.parts.wing], ['leftWing', model.parts.wing],
      ['rightWing', model.parts.wing], ['leftStabilizer', model.parts.tailplane], ['rightStabilizer', model.parts.tailplane]] as const) {
      model.setDamage();
      const flux = (list: Triangle[]) => list.reduce((sum, { a, b, c }) =>
        sum.add(b.clone().sub(a).cross(c.clone().sub(a)).multiplyScalar(0.5)), new Vector3());
      const open = flux(triangles(mesh, model));
      model.setDamage(damaged(part));
      const gap = flux(triangles(mesh, model)).sub(open);
      const caps = area(triangles(mesh, model, isCap));
      expect(caps, part).toBeGreaterThan(1e-5);
      // A closed skin has no net area, so what is missing is the size of the hole. The T-28's own
      // stabiliser has a hairline seam of 0.7 % of it at each tip.
      expect(Math.abs(caps / Math.abs(gap.z) - 1), part).toBeLessThan(0.01);
      const debris = new Debris(new Scene());
      shed(model, debris, [part]);
      expect(area(triangles(debris.root, model, isCap)), part).toBeGreaterThanOrEqual(caps * 0.999);
      debris.clear();
    }
    disposeAirframe(model);
  });

  it('keeps half the elevator working when half the tail goes', () => {
    const model = build();
    const elevator = model.surfaces.elevator, semi = model.dimensions.tailplane.span / 2;
    const intact = extent(triangles(elevator, model));
    model.setDamage(damaged('leftStabilizer'));
    for (const mesh of [elevator, model.parts.tailplane]) {
      const { min, max } = extent(triangles(mesh, model));
      expect(min.z).toBeGreaterThan(-0.05 * semi);
      expect(max.z).toBeGreaterThan(0.8 * semi);
    }
    expect(extent(triangles(elevator, model)).max.z).toBeCloseTo(intact.max.z, 9);
    model.update(stripState(aircraft), 0, { ...NEUTRAL_CONTROLS, elevator: 1 });
    expect(Math.abs(elevator.rotation.z)).toBeGreaterThan(0.05);
    expect(extent(triangles(elevator, model)).max.y).toBeGreaterThan(intact.max.y + 0.003);
    expect(model.parts.fin.visible && model.parts.rudder.visible).toBe(true);
    // None of that side's wires or horns is left out there.
    const { min: { x: rear }, max: { x: front } } = extent(triangles(model.parts.tailplane, model));
    const hull = [model.parts.fuselage, model.parts.fin, model.parts.rudder];
    for (const { a } of triangles(model.group, model, (mesh) => !isCap(mesh) && !hull.includes(mesh))) {
      if (a.x < front && a.x > rear) expect(a.z).toBeGreaterThan(-0.18 * semi);
    }
    disposeAirframe(model);
  });

  it('takes a wheel off with its hub and leaves its leg', () => {
    const model = build();
    const mains = { mainLeft: model.wheels.mainLeft, mainRight: model.wheels.mainRight } as const;
    for (const part of wheelsOf(model)) {
      const tyre = part in mains ? mains[part as keyof typeof mains] : model.thirdWheel;
      const leg = triangles(model.parts.mainGear, model).length, steer = triangles(model.steer, model).length;
      model.setDamage(damaged(part));
      expect(triangles(tyre, model)).toHaveLength(0);
      for (const other of [model.wheels.mainLeft, model.wheels.mainRight, model.thirdWheel]) {
        if (other !== tyre) expect(triangles(other, model).length).toBeGreaterThan(0);
      }
      expect(triangles(model.parts.mainGear, model).length).toBe(leg);
      if (tyre !== model.thirdWheel) expect(triangles(model.steer, model).length).toBe(steer);
      else expect(triangles(model.steer, model).length).toBeGreaterThan(0);
      model.setDamage();
    }
    disposeAirframe(model);
  });

  it('comes back exactly as it was, whatever was missing', () => {
    const model = build(), before = look(model);
    for (const lost of [['leftTip'], ['leftTip', 'leftWing'], partsOf(model)] as LostPart[][]) {
      model.setDamage(damaged(...lost));
      expect(look(model)).not.toEqual(before);
      model.setDamage(lost.length > 1 ? createDamageState() : undefined);
      expect(look(model)).toEqual(before);
    }
    disposeAirframe(model);
  });

  it('starts a piece where it was and lays it down on the ground', () => {
    const model = build(), scene = new Scene(), debris = new Debris(scene);
    const parts = partsOf(model).filter((part) => !part.endsWith('Tip'));
    for (const part of ['leftTip', 'rightTip', ...parts] as LostPart[]) {
      const start = triangles(model.group, model);
      shed(model, debris, [part]);
      expect(debris.root.children, part).toHaveLength(1);
      // The piece and what is left fill the box the aircraft filled.
      const now = extent([...triangles(debris.root, model), ...triangles(model.group, model)]), was = extent(start);
      expect(now.min.distanceTo(was.min), part).toBeLessThan(1e-4);
      expect(now.max.distanceTo(was.max), part).toBeLessThan(1e-4);
      const piece = debris.root.children[0]!, from = piece.position.clone();
      for (let i = 1; i <= 900; i += 1) debris.draw(model, aloft(1.02 + i / 60), [part], 1 / 60, 'live');
      expect(debris.moving, part).toBe(false);
      expect(piece.position.x - from.x, part).toBeGreaterThan(1);
      const box = new Box3().setFromObject(piece, true);
      // The Cub's thin linkages are measured by their loose instance box.
      expect(box.min.y, part).toBeGreaterThan(-0.004);
      expect(box.min.y, part).toBeLessThan(0.01);
      // Down flat and not balanced on an edge.
      const size = box.getSize(new Vector3());
      expect(size.y, part).toBeLessThan(0.75 * Math.max(size.x, size.z));
      // It never expires.
      const rest = piece.position.clone();
      debris.draw(model, aloft(400), [part], 60, 'live');
      expect(debris.root.children[0]).toBe(piece);
      expect(piece.position.equals(rest)).toBe(true);
      model.setDamage();
      debris.draw(model, aloft(0), [], 0.02, 'live');
      expect(debris.root.children).toHaveLength(0);
    }
    disposeAirframe(model);
  });
});

describe('what hangs from a piece', () => {
  it('goes with it: struts with the wing, not with the tip', () => {
    for (const { id, aircraft } of every) {
      const model = buildFlightModel(aircraft);
      const braces = [model.parts.wingStruts, model.group.getObjectByName('liftStruts')].find((mesh) => mesh?.visible);
      if (!braces) { disposeAirframe(model); continue; }
      const reach = () => Math.max(...triangles(braces, model).map(({ a }) => -a.z));
      const out = reach();
      model.setDamage(damaged('leftTip'));
      expect(reach(), id).toBeCloseTo(out, 9);
      model.setDamage(damaged('leftWing'));
      expect(reach(), id).toBeLessThan(0.1 * model.dimensions.wing.span);
      expect(Math.max(...triangles(braces, model).map(({ a }) => a.z)), id).toBeCloseTo(out, 9);
      disposeAirframe(model);
    }
  });

  it('takes the Cub’s linkages with the surface they move and brings them back', () => {
    const { aircraft } = aircraftById(PA18_ID);
    const model = buildFlightModel(aircraft);
    const rods = model.group.getObjectByName('cub-control-linkages') as InstancedMesh;
    const drawn = () => Array.from({ length: rods.count }, (_, i) => {
      const m = new Matrix4();
      rods.getMatrixAt(i, m);
      return Math.abs(m.determinant()) > 0;
    }).filter(Boolean).length;
    const whole = drawn();
    for (const [part, gone] of [['leftTip', 9], ['leftWing', 18], ['rightStabilizer', 9], ['leftStabilizer', 0]] as const) {
      model.setDamage(damaged(part));
      // They stay gone while the controls move.
      model.update(stripState(aircraft), 0, { ...NEUTRAL_CONTROLS, aileron: 0.7, elevator: 0.6, flap: 1 });
      expect(drawn(), part).toBe(whole - gone);
      model.setDamage();
      model.update(stripState(aircraft), 0, NEUTRAL_CONTROLS);
      expect(drawn(), part).toBe(whole);
    }
    disposeAirframe(model);
  });

  it('leaves no fitted flap part behind on a Ranger with the kit', () => {
    const { aircraft } = composeAircraft(RANGER_ID, { flaps: 'kit', gear: 'conventional', power: 'nitro' });
    const model = buildFlightModel(aircraft);
    model.setDamage(damaged('leftWing'));
    const { group, dimensions: { wing } } = model;
    group.updateMatrixWorld(true);
    group.traverseVisible((object) => {
      if (!(object instanceof Mesh) || !/^flap-/.test(object.name)) return;
      expect(extent(triangles(object, model)).min.z, object.name).toBeGreaterThan(-0.15 * wing.span / 2);
    });
    expect(group.getObjectByName('nitroMuffler')?.visible).toBe(true);
    expect(triangles(group.getObjectByName('nitroMuffler')!, model).length).toBeGreaterThan(0);
    disposeAirframe(model);
  });

  it('takes the T-28’s wheel along, whose leg is on the wing', () => {
    const model = buildFlightModel(aircraftById(T28_ID).aircraft);
    model.setDamage(damaged('leftWing'));
    expect(triangles(model.wheels.mainLeft, model)).toHaveLength(0);
    expect(triangles(model.wheels.mainRight, model).length).toBeGreaterThan(0);
    expect(extent(triangles(model.parts.mainGear, model)).min.z).toBeGreaterThan(0);
    disposeAirframe(model);
  });
});

describe('debris', () => {
  const { aircraft } = aircraftById(RANGER_ID);
  const setup = () => ({ model: buildFlightModel(aircraft), debris: new Debris(new Scene()) });

  it('drops the tip and later the rest of the wing as two pieces', () => {
    const { model, debris } = setup();
    shed(model, debris, ['leftTip'], [], 1);
    const tip = area(triangles(debris.root, model));
    shed(model, debris, ['leftWing'], ['leftTip'], 2);
    expect(debris.root.children).toHaveLength(2);
    expect(area(triangles(debris.root.children[0]!, model))).toBeCloseTo(tip, 9);
    // Straight off an intact aircraft the whole wing is one piece.
    debris.clear();
    shed(model, debris, ['leftTip', 'leftWing'], [], 3);
    expect(debris.root.children).toHaveLength(1);
    disposeAirframe(model);
  });

  it('gives a piece back when the flight goes back before the break', () => {
    const { model, debris } = setup();
    shed(model, debris, ['leftTip'], [], 5);
    shed(model, debris, ['leftTip', 'mainRight'], ['leftTip'], 8);
    expect(debris.root.children).toHaveLength(2);
    // Z to between the two: only the wheel comes back, and the tip does not fall again.
    const tip = debris.root.children[0]!;
    debris.draw(model, aloft(6), ['leftTip'], 0.02, 'live');
    expect(debris.root.children).toEqual([tip]);
    debris.draw(model, aloft(1), [], 0.02, 'live');
    expect(debris.root.children).toHaveLength(0);
    disposeAirframe(model);
  });

  it('never makes a piece out of a jump, a replay or another view', () => {
    const { model, debris } = setup();
    model.setDamage(damaged('leftWing'));
    debris.draw(model, aloft(9), ['leftWing'], 0.02, 'live');
    expect(debris.root.children, 'first frame').toHaveLength(0);
    debris.draw(model, aloft(9.02), [], 0.02, 'live');
    debris.draw(model, aloft(4), ['leftWing'], 0.02, 'live');
    expect(debris.root.children, 'back in time').toHaveLength(0);
    debris.draw(model, aloft(4.02), [], 0.02, 'live');
    debris.draw(model, aloft(4.04), ['leftWing'], 0.02, 'still');
    expect(debris.root.children, 'another view').toHaveLength(0);
    debris.clear();
    shed(model, debris, ['leftTip'], [], 20);
    const tip = debris.root.children[0];
    // The replay shows the aircraft of each instant and none of today's debris.
    for (const [time, lost] of [[15, []], [15.02, ['rightTip']], [20, ['leftTip']]] as const) {
      debris.draw(model, aloft(time), lost, 0.02, 'recorded');
      expect(debris.root.visible).toBe(false);
    }
    debris.draw(model, aloft(20.04), ['leftTip'], 0.02, 'live');
    expect(debris.root.visible).toBe(true);
    expect(debris.root.children).toEqual([tip]);
    disposeAirframe(model);
  });

  it('is not repeated by a later destruction, which breaks up what was left', () => {
    const { model, debris } = setup();
    const whole = area(triangles(model.group, model));
    shed(model, debris, ['leftWing', 'mainLeft']);
    const tips = debris.root.children.length;
    const scene = new Scene();
    const wreck = new Breakup(scene, model, new Vector3(5, 0, 0), 2);
    expect((area(triangles(debris.root, model)) + area(triangles(wreck.root, model))) / whole).toBeCloseTo(1, 5);
    // A cut face falls with its panel, not on its own.
    for (const pivot of wreck.root.children) expect(pivot.children.some((mesh) => !isCap(mesh as Mesh))).toBe(true);
    expect(area(triangles(wreck.root, model, isCap))).toBeGreaterThan(0);
    expect(debris.root.children).toHaveLength(tips);
    wreck.dispose();
    disposeAirframe(model);
  });

  it('frees what it made and nothing it borrowed', () => {
    const { model, debris } = setup();
    const own = new Set<unknown>(), freed: unknown[] = [];
    const watch = () => model.group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      for (const thing of [object.geometry, object.material]) {
        if (own.has(thing)) continue;
        own.add(thing);
        thing.addEventListener('dispose', () => freed.push(thing));
      }
    });
    watch();
    shed(model, debris, ['leftTip', 'rightStabilizer']);
    watch();
    debris.root.traverse((object) => {
      if (object instanceof Mesh && !own.has(object.geometry)) {
        own.add(object.geometry);
        object.geometry.addEventListener('dispose', () => freed.push(object.geometry));
      }
    });
    debris.clear();
    model.setDamage();
    expect(freed).toEqual([]);
    model.setDamage(damaged('leftTip'));
    disposeAirframe(model);
    expect(freed).toHaveLength(own.size);
    expect(new Set(freed)).toEqual(own);
  });
});
