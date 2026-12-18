import { describe, expect, it } from 'vitest';
import { Texture, Vector3, type WebGLRenderer } from 'three';
import { controlSteps, IntroLesson } from '../../src/app/intro-lesson';
import { Pilot } from '../../src/app/input';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { defaultAircraft, nextAircraft } from '../../src/data/aircraft/registry';
import { buildFlightModel } from '../../src/render/ranger';
import { disposeAirframe } from '../../src/render/airframe';
import { Studio } from '../../src/render/studio';

function tap(lesson: IntroLesson, code: string): void {
  lesson.press(code);
  lesson.release(code);
}

describe('four controls before the first flight', () => {
  it('uses the flight throttle ramp, latches on release and requires a full return to idle', () => {
    const lesson = new IntroLesson();
    const pilot = new Pilot();
    lesson.next();
    expect(lesson.number).toBe(1);
    expect(lesson.press('KeyB')).toBe(false);
    expect(lesson.press('ArrowDown')).toBe(false);
    lesson.press('KeyW');
    lesson.press('KeyW');
    pilot.press('KeyW');
    for (let i = 0; i < 25; i++) {
      lesson.tick(.02);
      pilot.tick(.02);
      expect(lesson.position).toBeCloseTo(pilot.throttle,8);
    }
    lesson.release('KeyW');
    lesson.tick(.1);
    expect(lesson.position).toBeCloseTo(.55);
    expect(lesson.completed).toBe(1);
    lesson.next();
    expect(lesson.number).toBe(1);
    lesson.press('KeyS');
    for (let i = 0; i < 7; i++) lesson.tick(.1);
    lesson.release('KeyS');
    expect(lesson.ready).toBe(true);
    tap(lesson,'KeyT');
    expect(lesson.ready).toBe(false);
    tap(lesson,'Digit0');
    expect(lesson.ready).toBe(true);
    expect(lesson.controls).toEqual(NEUTRAL_CONTROLS);
  });

  it('checks both directions in order, isolates each axis and releases keys between steps', () => {
    const lesson = new IntroLesson();
    tap(lesson,'KeyT');
    tap(lesson,'Numpad0');
    lesson.next();
    for (const [axis,first,last,sign] of [
      ['elevator','ArrowDown','ArrowUp',1],
      ['aileron','ArrowLeft','ArrowRight',-1],
      ['rudder','KeyA','KeyD',-1],
    ] as const) {
      expect(lesson.current?.axis).toBe(axis);
      expect(lesson.press('KeyT')).toBe(false);
      tap(lesson,last);
      expect(lesson.completed).toBe(0);
      lesson.press(first);
      expect(lesson.controls).toEqual({ ...NEUTRAL_CONTROLS,[axis]:sign });
      lesson.release(first);
      lesson.tick(.07);
      expect(Math.sign(lesson.pose)).toBe(sign);
      expect(lesson.controls).toEqual(NEUTRAL_CONTROLS);
      expect(lesson.completed).toBe(1);
      lesson.press(last);
      expect(lesson.position).toBe(-sign);
      expect(lesson.ready).toBe(true);
      lesson.next();
      expect(lesson.controls).toEqual(NEUTRAL_CONTROLS);
      expect(lesson.pose).toBe(0);
    }
    expect(lesson.current).toBeUndefined();
    expect(lesson.press('KeyW')).toBe(false);
    lesson.back();
    expect(lesson.current?.axis).toBe('rudder');
    expect(lesson.completed).toBe(0);
    lesson.restart();
    expect(lesson.number).toBe(1);
  });

  it('accepts Mode 2 stick gestures, with a latched throttle and sprung surfaces', () => {
    const lesson = new IntroLesson();
    lesson.drag('right',.8,-1);
    expect(lesson.position).toBe(0);
    lesson.drag('left',0,-.65);
    lesson.release();
    expect(lesson.position).toBeCloseTo(.825);
    lesson.drag('left',0,.98);
    expect(lesson.ready).toBe(true);
    lesson.next();
    for (const [hand,x,y] of [['right',0,1],['right',-1,0],['left',-1,0]] as const) {
      lesson.drag(hand,x,y);
      expect(lesson.completed).toBe(1);
      lesson.drag(hand,-x,-y);
      lesson.release();
      expect(lesson.position).toBe(0);
      expect(lesson.ready).toBe(true);
      lesson.next();
    }
    expect(lesson.current).toBeUndefined();
  });

  it('can use a calibrated device without applying its other channels', () => {
    const lesson = new IntroLesson();
    const raw = { throttle:.89, rudder:-1, elevator:1, aileron:-1 };
    for (const step of controlSteps) {
      lesson.sample(raw);
      expect(lesson.controls).toEqual({ ...NEUTRAL_CONTROLS,[step.axis]:raw[step.axis] });
      expect(lesson.completed).toBe(1);
      lesson.sample({ throttle:.002, rudder:1, elevator:-1, aileron:1 });
      expect(lesson.ready).toBe(true);
      lesson.next();
    }
    expect(lesson.current).toBeUndefined();
  });
});

for (const { id, aircraft } of [defaultAircraft(),nextAircraft(defaultAircraft())]) {
  it('shows the real hinges in the correct direction and returns to the hangar on '+id, () => {
    const model = buildFlightModel(aircraft);
    const studio = new Studio(new Texture());
    const area = { left:500, top:80, width:720, height:410 };
    const renderer = {
      domElement: { clientWidth:1280, clientHeight:720 }, toneMappingExposure:1,
      render() { studio.camera.updateMatrixWorld(); },
    } as unknown as WebGLRenderer;
    studio.mount(model,aircraft);
    for (const { axis } of controlSteps) {
      const input = { ...NEUTRAL_CONTROLS,[axis]:1 };
      studio.demonstrate(model,axis,input,1,.04,area);
      studio.draw(renderer);
      expect(studio.camera.view?.enabled).toBe(true);
      const centre = new Vector3().project(studio.camera);
      expect(centre.x).toBeGreaterThan(.15);
      expect(centre.y).toBeGreaterThan(0);
      const direction = new Vector3(1,0,0).applyQuaternion(model.group.quaternion);
      if (axis === 'elevator') {
        expect(model.surfaces.elevator.rotation.z).toBeLessThan(0);
        expect(direction.y).toBeGreaterThan(0);
      }
      if (axis === 'rudder') {
        expect(model.surfaces.rudder.rotation.y).toBeGreaterThan(0);
        expect(direction.z).toBeGreaterThan(0);
      }
      if (axis === 'aileron') {
        const starboard = new Vector3(0,0,1).applyQuaternion(model.group.quaternion);
        expect(model.surfaces.aileronRight.rotation.z).toBeLessThan(0);
        expect(model.surfaces.aileronLeft.rotation.z).toBeGreaterThan(0);
        expect(starboard.y).toBeLessThan(0);
      }
    }
    studio.mount(model,aircraft);
    studio.draw(renderer);
    expect(studio.camera.view?.enabled).toBe(false);
    expect(model.surfaces.rudder.rotation.y).toBe(0);
    disposeAirframe(model);
  });
}
