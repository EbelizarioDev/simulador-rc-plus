import { describe, expect, it } from 'vitest';
import { Color, PerspectiveCamera, Scene, Texture, Vector3, Vector4, type WebGLRenderer } from 'three';
import { approachLabel } from '../../src/app/observer-panel';
import { flapDeflectionRad, flownDeflectionRad } from '../../src/core/aircraft';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { vec3 } from '../../src/core/frames';
import { createDamageState } from '../../src/core/damage';
import { initialState } from '../../src/core/simulation';
import { defaultAircraft, nextAircraft } from '../../src/data/aircraft/registry';
import { disposeAirframe } from '../../src/render/airframe';
import { ContactShade } from '../../src/render/contact-shade';
import { ObserverScope, scopeBounds } from '../../src/render/observer';
import { planView } from '../../src/render/plan-view';
import { buildFlightModel } from '../../src/render/ranger';
import { Studio } from '../../src/render/studio';

for (const { aircraft, id } of [defaultAircraft(), nextAircraft(defaultAircraft())]) {
  describe('hangar and ground views of ' + id, () => {
    it('brings a cockpit-hidden model back for inspection and shows the flight throws with the motor stopped', () => {
      const model = buildFlightModel(aircraft);
      model.group.visible = false;
      const studio = new Studio(new Texture());
      studio.mount(model, aircraft);
      expect(model.group.visible).toBe(true);
      const pitch = model.group.rotation.z;
      const channels = { aileron: .67, elevator: -.19, rudder: 1, throttle: 1, flap: 1 };
      studio.controls(model, channels);
      expect(model.group.rotation.z).toEqual(pitch);
      expect(model.surfaces.aileronRight.rotation.z).toBeCloseTo(-.67 * flownDeflectionRad(aircraft,'aileron'));
      expect(model.surfaces.elevator.rotation.z).toBeCloseTo(.19 * flownDeflectionRad(aircraft,'elevator'));
      expect(model.surfaces.rudder.rotation.y).toBeCloseTo(flownDeflectionRad(aircraft,'rudder'));
      if (model.flaps) expect(model.flaps.left.rotation.z).toBeCloseTo(flapDeflectionRad(aircraft, 1));
      expect(model.steer.rotation.y).not.toBe(0);
      studio.controls(model, NEUTRAL_CONTROLS);
      expect(model.steer.rotation.y).toBeCloseTo(0);
      expect(model.surfaces.elevator.rotation.z).toBeCloseTo(0);
      disposeAirframe(model);
    });

    it('projects scale marks in model coordinates for three views at three aspect ratios', () => {
      const model = buildFlightModel(aircraft);
      const studio = new Studio(new Texture());
      studio.mount(model, aircraft);
      const d = model.dimensions;
      for (const view of ['side', 'front', 'top'] as const) {
        for (const [w, h] of [[1366,768],[390,844],[780,420]] as const) {
          const { camera, marks, cg } = planView(model, view, w, h);
          const projected = new Vector3().project(camera);
          expect(cg.x).toBeCloseTo((projected.x+1)*w/2,6);
          expect(cg.y).toBeCloseTo((1-projected.y)*h/2,6);
          expect(cg.aftMm).toBeCloseTo(d.wing.leadingEdgeX*1000,6);
          expect(cg.x).toBeGreaterThan(0);
          expect(cg.y).toBeGreaterThan(0);
          expect(cg.x).toBeLessThan(w);
          expect(cg.y).toBeLessThan(h);
          const screen = (point: Vector3) => point.applyQuaternion(model.group.quaternion).project(camera);
          const x = screen(new Vector3(d.noseX, 0, 0)).sub(screen(new Vector3(d.tailX, 0, 0)));
          const z = screen(new Vector3(0, 0, d.wing.span / 2)).sub(screen(new Vector3(0, 0, -d.wing.span / 2)));
          expect(marks[0]!.pixels).toBeCloseTo(Math.abs(view === 'side' ? x.x : z.x) * .5 * w, 5);
          if (view === 'top') expect(marks[1]!.pixels).toBeCloseTo(Math.abs(x.y) * .5 * h, 5);
          for (const m of marks) {
            expect(m.x).toBeGreaterThan(0);
            expect(m.y).toBeGreaterThan(0);
            expect(m.x).toBeLessThan(w);
            expect(m.y).toBeLessThan(h);
          }
        }
      }
      disposeAirframe(model);
    });

    it('fades the ground occlusion and completely restores the main renderer even if inset rendering fails', () => {
      const model = buildFlightModel(aircraft);
      const shade = new ContactShade();
      const scene = new Scene();
      scene.add(shade.mesh, model.group);
      const background = scene.background = new Color(0xababab);
      model.group.position.y = model.dimensions.restHeight;
      shade.place(model);
      expect(shade.mesh.visible).toBe(true);
      const patches = () => shade.mesh.material.uniforms.wheels!.value.map((wheel: Vector4) => wheel.w);
      expect(patches().every((strength: number) => strength > 0)).toBe(true);
      model.setDamage({ ...createDamageState(), lost: ['mainLeft'] });
      shade.place(model);
      expect(patches()[0]).toBe(0);
      expect(patches()[1]).toBeGreaterThan(0);
      model.setDamage(undefined);
      model.group.position.y = 20;
      shade.place(model);
      expect(shade.mesh.visible).toBe(false);
      const scope = new ObserverScope(scene);
      const full = new Vector4(0, 0, 1280, 720);
      const viewport = full.clone(), scissor = full.clone();
      let cropped = false;
      const renderer = {
        getScissorTest: () => cropped,
        setScissorTest: (flag: boolean) => { cropped = flag; },
        getViewport: (out: Vector4) => out.copy(viewport),
        setViewport: (frame: Vector4) => viewport.copy(frame),
        getScissor: (out: Vector4) => out.copy(scissor),
        setScissor: (frame: Vector4) => scissor.copy(frame),
        shadowMap: { autoUpdate: true },
        render: (_: Scene, c: PerspectiveCamera) => {
          expect(c.layers.test(model.group.layers)).toBe(true);
          expect(c.layers.test(shade.mesh.layers)).toBe(false);
          throw new Error('test render failure');
        },
      };
      expect(() => scope.draw(renderer as unknown as WebGLRenderer, new PerspectiveCamera(),
        model, scopeBounds(1280,720)!)).toThrow('test render failure');
      expect(scene.background).toBe(background);
      expect(cropped).toBe(false);
      expect(renderer.shadowMap.autoUpdate).toBe(true);
      expect(viewport).toEqual(full);
      expect(scissor).toEqual(full);
      disposeAirframe(model);
    });
  });
}

it('reports motion relative to the observer, never a stale compass direction', () => {
  const approach = (x: number, y: number) => approachLabel(initialState({
    position: vec3(30, -11, -3), velocity: vec3(x, y, 0),
  }), 10, -11);
  expect(approach(1, 0)).toBe('Se aleja');
  expect(approach(-1, 0)).toBe('Se acerca');
  expect(approach(0, 5)).toBe('De través');
  expect(approach(0, 0)).toBe('En reposo');
  expect(scopeBounds(380, 870)).toBeUndefined();
});
