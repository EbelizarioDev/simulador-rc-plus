import { describe, expect, it } from 'vitest';
import { Box3, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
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
import { cubBays } from '../../src/render/cub-wing';
import { cubMarkings, cubSheet } from '../../src/render/cub-markings';
import { groundEffectFactor } from '../../src/core/ground-effect';

const neutral = NEUTRAL_CONTROLS;
const ranger = AIRCRAFT;
const cub = aircraftById(PA18_ID).aircraft;

describe('the flyable airframes', () => {
  it('leaves real hinge bays behind the Cub wing and stabilizer', () => {
    const m = buildFlightModel(cub);
    for (const panel of [m.parts.wing, m.parts.tailplane]) {
      const p = panel.geometry.getAttribute('cubRest');
      for (let i=0;i<p.count;i++) {
        const z = Math.abs(p.getZ(i));
        if (panel === m.parts.wing && (z < .068 || z > .74)) continue;
        const hinge = panel === m.parts.tailplane ? m.dimensions.elevator.hingeX
          : z <= cubBays.split ? m.dimensions.flaps!.hingeX : m.dimensions.aileron.hingeX;
        if (panel === m.parts.wing && Math.abs(z-cubBays.split) < .001) continue;
        expect(p.getX(i)).toBeGreaterThanOrEqual(hinge-.00002);
      }
    }
    const flap = m.flaps!.left;
    const local = new Box3().setFromObject(flap);
    expect(local.max.z).toBeLessThan(-.065);
    const outer = new Box3().setFromObject(m.parts.aileronLeft);
    expect(local.min.z).toBeCloseTo(-.331, 2);
    expect(outer.max.z).toBeCloseTo(-.331, 2);
    expect(local.min.z - outer.max.z).toBeCloseTo(.00104, 6);
    expect(local.containsPoint(new Vector3(-.11,.135,-cubBays.flapServo))).toBe(true);
    expect(outer.containsPoint(new Vector3(-.11,.135,-cubBays.aileronServo))).toBe(true);
    disposeAirframe(m);
  });

  it('keeps every Cub strut and fitting under the wing skin', () => {
    const m = buildFlightModel(cub);
    m.group.updateMatrixWorld(true);
    const { wing } = m.dimensions;
    const points = (mesh: Mesh) => {
      const p = mesh.geometry.getAttribute('position');
      return Array.from({ length: p.count }, (_, i) =>
        new Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld));
    };
    const crown = Math.max(...points(m.parts.wing).map(p => p.y));
    for (const part of [m.parts.wingStruts, m.parts.externalHardware, m.parts.mainGear]) {
      const over = points(part).filter(p => p.x < wing.leadingEdgeX && p.x > wing.leadingEdgeX - wing.rootChord);
      // The skin is lowest over the rear spar, so a fitting there has less room than the crown.
      for (const p of over) expect(p.y).toBeLessThan(p.x < -.1 ? wing.midPlaneY + .006 : crown - .006);
    }
    disposeAirframe(m);
  });

  it('leaves the Cub drawings apart on their sheet, with clear margins', () => {
    const { data, width, height } = cubMarkings().image as { data: Uint8Array; width: number; height: number };
    expect([width, height]).toEqual([2 * cubSheet.width, 2 * cubSheet.height]);
    const inked = (x0: number, y0: number, x1: number, y1: number) => {
      let n = 0;
      for (let y = 2*y0; y < 2*y1; y++) for (let x = 2*x0; x < 2*x1; x++) n += data[4*(y*width+x)+3]! > 0 ? 1 : 0;
      return n;
    };
    // Side drawing above, registration bottom left, fin head bottom right.
    expect(inked(0, 0, 1024, 146)).toBeGreaterThan(0);
    expect(inked(10, 158, 420, 252)).toBeGreaterThan(0);
    expect(inked(825, 148, 1010, 253)).toBeGreaterThan(0);
    expect(inked(0, 146, 1024, 148)).toBe(0);
    expect(inked(420, 148, 825, 256)).toBe(0);
    expect(inked(0, 253, 1024, 256)).toBe(0);
    expect(inked(0, 0, 8, 256) + inked(1014, 0, 1024, 256)).toBe(0);
  });

  it('translates all six Cub pushrods with constant length and disposes their GPU buffers', () => {
    const model = buildFlightModel(cub);
    const rods = model.group.getObjectByName('cub-control-linkages') as InstancedMesh;
    expect(rods.count).toBe(6*9);
    const initial = rods.instanceMatrix.array.slice();
    const transform = (index: number) => {
      const m = new Matrix4();
      rods.getMatrixAt(index*9+4, m);
      return m;
    };
    const neutralTransforms = Array.from({ length:6 }, (_,i)=>transform(i));
    model.update(stripState(cub),0,{...neutral, aileron:.9, elevator:-1, rudder:.7, flap:1});
    for (const [i,base] of neutralTransforms.entries()) {
      const moved = transform(i);
      expect(moved.elements.every(Number.isFinite)).toBe(true);
      expect(new Vector3().setFromMatrixPosition(moved).distanceTo(new Vector3().setFromMatrixPosition(base)))
        .toBeGreaterThan(.001);
      expect(new Vector3().setFromMatrixScale(moved).y).toBeCloseTo(new Vector3().setFromMatrixScale(base).y,6);
    }
    model.setClassicPaint!(true);
    model.update(stripState(cub),0,neutral);
    expect(rods.instanceMatrix.array).toEqual(initial);
    let released = 0;
    rods.addEventListener('dispose', () => released++);
    disposeAirframe(model);
    expect(released).toBe(1);
  });

  it('assembles the Cub on its own stations and keeps the painted flap skins on their hinges', () => {
    const m = buildFlightModel(cub);
    m.group.updateMatrixWorld(true);
    const extent = () => {
      const bounds = new Box3();
      m.group.traverseVisible(obj => {
        if (!(obj instanceof Mesh)) return;
        const points = obj.geometry.getAttribute('position');
        const point = new Vector3();
        for (let i = 0; i < points.count; i++) {
          bounds.expandByPoint(point.fromBufferAttribute(points,i).applyMatrix4(obj.matrixWorld));
        }
      });
      return bounds;
    };
    const size = extent().getSize(new Vector3());
    expect(size.x).toBeCloseTo(1.136, 5);
    expect(size.z).toBeCloseTo(1.7, 5);
    expect(m.thirdWheelId).toBe('tail');
    for (const nav of [m.parts.navLightLeft, m.parts.navLightRight]) {
      expect(nav.position.x).toBeLessThan(-.029);
      expect(nav.position.x).toBeGreaterThan(-.054);
    }
    const flap = m.flaps!.left;
    const rest = flap.geometry.getAttribute('cubRest');
    const point = new Vector3().fromBufferAttribute(flap.geometry.getAttribute('position'), 2);
    expect(point.applyMatrix4(flap.matrixWorld).distanceTo(new Vector3().fromBufferAttribute(rest, 2)))
      .toBeLessThan(1e-6);
    m.update(stripState(cub), .1, { ...neutral, flap: 1, rudder: .4 });
    expect(flap.rotation.z).toBeGreaterThan(0);
    expect(m.flaps!.right.rotation.z).toBeCloseTo(flap.rotation.z, 8);
    expect(m.steer.rotation.y).not.toBe(0);
    expect(flap.geometry.getAttribute('cubRest')).toBe(rest);
    m.group.updateMatrixWorld(true);
    // The core places tyre contact in body axes. A round tyre at rest on
    // the taildragger's pitched axle extends 1.3 mm below the datum.
    expect(Math.abs(extent().min.y)).toBeLessThan(.002);
    disposeAirframe(m);
  });

  it.each([ranger, cub])('uses procedural paint on the live model without hidden atlas downloads', aircraft => {
    const m = buildFlightModel(aircraft);
    m.group.traverse(obj => {
      if (!(obj instanceof Mesh) || !(obj.material instanceof MeshStandardMaterial)) return;
      expect(obj.material.map).toBeNull();
      expect(obj.material.roughnessMap).toBeNull();
    });
    disposeAirframe(m);
  });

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

  it('exposes the legs under the keel and starts the windshield where the manual draws it', () => {
    const model = buildFlightModel(ranger);
    const body = model.parts.fuselage.geometry.getAttribute('position');
    const points = Array.from({ length: body.count }, (_, i) => new Vector3().fromBufferAttribute(body, i));
    const keel = Math.min(...points.map(p => p.y));
    const { gear, wing } = model.dimensions;
    // At least a tyre and a half of leg between the belly and the strip.
    expect(keel - (gear.axleY - gear.wheelRadius)).toBeGreaterThan(.08);
    // The glass leaves the cowl 49 mm ahead of the wing and climbs to it.
    const top = (x: number) => Math.max(...points.filter(p => Math.abs(p.x - x) < .004).map(p => p.y));
    expect(top(wing.leadingEdgeX) - top(wing.leadingEdgeX + .053)).toBeGreaterThan(.04);
    expect(top(wing.leadingEdgeX + .053) - top(wing.leadingEdgeX + .09)).toBeLessThan(.005);
    disposeAirframe(model);
  });

  it('attaches the livery to the neutral-position vertices of each moving panel', () => {
    const model = buildFlightModel(ranger);
    model.group.updateMatrixWorld(true);
    // Shares of the half span on the wing and the tailplane, metres across the rudder.
    for (const [surface, half] of [[model.surfaces.aileronLeft,.61],[model.surfaces.aileronRight,.61],
      [model.surfaces.elevator,.21],[model.surfaces.rudder,1]] as const) {
      const painted = surface.geometry.getAttribute('paintPoint');
      const points = surface.geometry.getAttribute('position');
      expect(painted.count).toBe(points.count);
      const p = new Vector3();
      for (let i=0;i<points.count;i+=7) {
        p.fromBufferAttribute(points,i).applyMatrix4(surface.matrixWorld);
        expect(painted.getZ(i)*half).toBeCloseTo(p.z,6);
      }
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
