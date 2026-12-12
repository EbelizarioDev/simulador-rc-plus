import { describe, expect, it } from 'vitest';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { AIRCRAFT, AppFlight, stripState } from '../../src/app/flight';
import { FlightHistory } from '../../src/app/history';
import { createDamageState } from '../../src/core/damage';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { initialState } from '../../src/core/simulation';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { aircraftById, PA18_ID } from '../../src/data/aircraft/registry';
import { disposeAirframe } from '../../src/render/airframe';
import { CameraRig } from '../../src/render/cameras';
import { buildFlightModel } from '../../src/render/ranger';
import { groundEffectFactor } from '../../src/core/ground-effect';

const neutral = NEUTRAL_CONTROLS;
const ranger = AIRCRAFT;
const cub = aircraftById(PA18_ID).aircraft;

describe('the flyable airframes', () => {
  it('keeps the Ranger envelope, wheel contact and all visible vertices finite', () => {
    const model = buildFlightModel(ranger);
    model.update(stripState(ranger),0,neutral);
    model.group.updateMatrixWorld(true);
    const bounds = new Box3();
    model.group.traverseVisible(obj => {
      if (!(obj instanceof Mesh)) return;
      const buffer = obj.geometry.getAttribute('position');
      const p = new Vector3();
      for (let i=0;i<buffer.count;i++) bounds.expandByPoint(p.fromBufferAttribute(buffer,i).applyMatrix4(obj.matrixWorld));
    });
    expect(bounds.min.y).toBeCloseTo(0,6);
    expect(bounds.max.z-bounds.min.z).toBeCloseTo(1.22,5);
    expect(bounds.max.x-bounds.min.x).toBeCloseTo(.947,5);
    expect(Number.isFinite(bounds.max.y)).toBe(true);
    const cameras = new CameraRig(1,model.dimensions,model.cockpitSeat);
    cameras.setMode('cockpit');
    cameras.update(initialState(),0);
    expect(cameras.camera.position.y).toBeLessThan(model.dimensions.wing.midPlaneY - model.dimensions.wing.thickness/2);
    expect(cameras.camera.position.y).toBeGreaterThan(model.dimensions.cabin.deckY);
    disposeAirframe(model);
  });

  it('attaches the livery to the neutral-position vertices of each moving panel', () => {
    const model = buildFlightModel(ranger);
    model.group.updateMatrixWorld(true);
    for (const surface of Object.values(model.surfaces)) {
      const painted = surface.geometry.getAttribute('paintPoint');
      const p = new Vector3().fromBufferAttribute(surface.geometry.getAttribute('position'),4);
      const atRest = new Vector3().fromBufferAttribute(painted,4);
      expect(p.applyMatrix4(surface.matrixWorld).distanceTo(atRest)).toBeLessThan(1e-6);
    }
    const rudder = model.surfaces.rudder;
    const original = rudder.geometry.getAttribute('paintPoint');
    model.update(initialState(),.01,{ ...neutral, rudder: 1 });
    expect(rudder.rotation.y).toBeGreaterThan(0);
    expect(rudder.geometry.getAttribute('paintPoint')).toBe(original);
    expect(rudder.parent!.rotation.z).toBeGreaterThan(0);
    disposeAirframe(model);
    const second = buildFlightModel(cub);
    expect(second.flaps).toBeDefined();
    expect(second.parts.fuselage.geometry.getAttribute('paintPoint')).toBeUndefined();
    disposeAirframe(second);
  });

  it('keeps a distinct spinner while the blades blend into a disc, then removes a lost prop', () => {
    const m = buildFlightModel(ranger);
    const blades = m.propeller.getObjectByName('propellerBlades') as Mesh;
    const disc = m.parts.propellerDisc.material as MeshStandardMaterial;
    const blade = blades.material as MeshStandardMaterial;
    const state = stripState(ranger);
    m.update(state,0,neutral);
    expect(disc.visible).toBe(false);
    expect(blade.opacity).toBe(1);
    m.update(state,.1,{ ...neutral, throttle: .12 });
    expect(blade.opacity).toBeGreaterThan(0);
    expect(blade.opacity).toBeLessThan(1);
    expect(disc.opacity).toBeGreaterThan(0);
    m.update(state,.1,{ ...neutral, throttle: 1 });
    expect(blade.visible).toBe(false);
    expect(blades.castShadow).toBe(false);
    expect(m.propeller.getObjectByName('spinner')?.visible).toBe(true);
    m.setDamage({ ...createDamageState(), propeller: 1 });
    expect(m.propeller.visible).toBe(false);
    expect(m.parts.propellerDisc.visible).toBe(false);
    m.setDamage();
    m.update(state,0,neutral);
    expect(blade.visible).toBe(true);
    expect(disc.opacity).toBe(0);
    disposeAirframe(m);
  });

  it('rolls backwards, ignores sideslip, steers and slows each airborne wheel independently', () => {
    const model = buildFlightModel(ranger);
    const {mainLeft:left, mainRight:right} = model.wheels;
    const s = stripState(ranger);
    const high = initialState({position:vec3(0,0,-2),velocity:vec3(50,0,0)});
    model.update(high,.1,neutral);
    expect(left.rotation.z).toBe(0);
    model.update({...s, velocity:vec3(-3,0,0)},.1,neutral);
    expect(left.rotation.z).toBeCloseTo(.3/ranger.gear.wheelRadius,10);
    const reversed = left.rotation.z;
    model.update({...s, velocity:vec3(0,5,0)},.1,{...neutral,rudder:1});
    expect(left.rotation.z).toBe(reversed);
    expect(model.thirdWheel.rotation.z).toBeLessThan(reversed);
    model.update({...s,rates:vec3(0,0,1)},.1,neutral);
    expect(left.rotation.z).toBeLessThan(right.rotation.z);
    model.update({...s, velocity:vec3(5,0,0)},.1,neutral);
    const start = left.rotation.z;
    model.update(high,.1,neutral);
    const first = left.rotation.z;
    model.update(high,.1,neutral);
    expect(first).toBeLessThan(start);
    expect(first-left.rotation.z).toBeLessThan(start-first);
    const before = left.rotation.z;
    model.update(high,0,neutral);
    expect(left.rotation.z).toBe(before);
    model.update({...high, time:2},.1,neutral);
    model.update(high,0,neutral);
    expect(left.rotation.z).toBe(0);
    model.update({...s, velocity:vec3(0,5,0),attitude:quatFromAxisAngle(vec3(0,0,1), Math.PI/2)},.1,neutral);
    expect(left.rotation.z).toBeCloseTo(-.5/ranger.gear.wheelRadius,10);
    disposeAirframe(model);
  });
});

describe('experimental practice setting', () => {
  it('preserves the selected physics through a rewind and resets on airframe change', () => {
    const f = new AppFlight();
    const m = buildFlightModel(f.aircraft);
    const history = new FlightHistory();
    f.wingAboveCg = m.dimensions.wing.midPlaneY;
    expect(groundEffectFactor(f.aircraft,f.state,f.wingAboveCg)).toBeCloseTo(.90117,5);
    f.controls = {...neutral,throttle:1};
    history.observe(f,false);
    for (let i=0;i<400;i++) f.stepOnce();
    const end = f.state;
    f.wingAboveCg = undefined;
    expect(history.rewind(f)).toBeDefined();
    for (let i=0;i<400;i++) f.stepOnce();
    expect(f.state).toEqual(end);
    f.selectAircraft(cub);
    expect(f.wingAboveCg).toBeUndefined();
    disposeAirframe(m);
  });
});
