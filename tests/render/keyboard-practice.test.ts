import { describe, it, expect } from 'vitest';
import { NEUTRAL_CONTROLS, type ControlInputs } from '../../src/core/forces';
import { FIXED_STEP_SECONDS } from '../../src/core/simulation';
import { KeyboardPractice } from '../../src/app/keyboard-practice';
import { Pilot } from '../../src/app/input';

const step = (keys: KeyboardPractice, controls: ControlInputs, seconds: number) => {
  keys.advance(controls, seconds);
  return keys.output(controls);
};

describe('keyboard fine control for practice', () => {
  it('defaults to identity and reaches the same stops with trim or progressive travel', () => {
    const keys = new KeyboardPractice();
    const pilot = new Pilot();
    pilot.press('ArrowDown');
    pilot.press('ArrowLeft');
    pilot.press('KeyD');
    pilot.press('KeyT');
    const digital = pilot.controls();
    expect(step(keys, digital, FIXED_STEP_SECONDS)).toBe(digital);
    keys.setTrim(18);
    keys.release();
    keys.progressive = true;
    const first = step(keys, digital, FIXED_STEP_SECONDS);
    expect(first.throttle).toBe(1);
    expect(first.elevator).toBeGreaterThan(.18);
    expect(first.elevator).toBeLessThan(.2);
    expect(first.aileron).toBeCloseTo(-FIXED_STEP_SECONDS / .26);
    for (let i = 0; i < 65; i++) step(keys, digital, FIXED_STEP_SECONDS);
    expect(step(keys, digital, FIXED_STEP_SECONDS)).toEqual(digital);
    const release = step(keys, NEUTRAL_CONTROLS, FIXED_STEP_SECONDS);
    expect(release.elevator).toBeLessThan(1);
    keys.release();
    expect(step(keys, NEUTRAL_CONTROLS, FIXED_STEP_SECONDS)).toEqual({ ...NEUTRAL_CONTROLS, elevator: .18 });
  });
  it('takes at most 135 ms to centre and does not ramp throttle or flaps', () => {
    const keys = new KeyboardPractice();
    keys.progressive = true;
    const input = { ...NEUTRAL_CONTROLS, rudder: 1, throttle: .7, flap: .5 };
    const held = step(keys, input, .26);
    expect(held).toEqual(input);
    const spring = step(keys, { ...input, rudder: 0 }, .135);
    expect(spring).toEqual({ ...input, rudder: 0 });
  });
  it('limits each trim change, recentres and leaves all unrelated commands to the pilot', () => {
    const keys = new KeyboardPractice();
    let value = 1;
    const shortcut = (code: string) => keys.shortcut(code, n => { value = n; });
    expect(shortcut('KeyT')).toBe(false);
    expect(shortcut('NumpadEnter')).toBe(false);
    for (let i = 0; i < 10; i++) {
      expect(shortcut('Digit' + i)).toBe(true);
      expect(value).toBe(i / 10);
      shortcut('Numpad' + (9 - i));
      expect(value).toBe((9 - i) / 10);
    }
    for (let i = 0; i < 30; i++) shortcut('PageDown');
    expect(keys.trim).toBe(-20);
    shortcut('Home');
    expect(keys.trim).toBe(0);
    shortcut('PageUp');
    keys.setTrim(NaN);
    expect(keys.trim).toBe(1);
  });
});
