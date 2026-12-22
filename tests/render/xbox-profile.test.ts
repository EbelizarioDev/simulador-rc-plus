import { describe, expect, it } from 'vitest';
import { DeviceProfiles } from '../../src/app/device-profiles';
import { AutoProfile, XBOX_DEADZONE, withDeadzone, xboxRegistration } from '../../src/app/xbox-profile';
import { GamepadAdapter, type GamepadRegistration } from '../../src/io/gamepad';
import radio from '../fixtures/hid/radio.json';

const xbox = {
  id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
  index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
};

function shelf() {
  const values = new Map<string, string>();
  return new DeviceProfiles(() => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, data: string) => { values.set(key, data); },
    removeItem: (key: string) => { values.delete(key); },
  }));
}

describe('built-in Xbox profile, Mode 2', () => {
  it('maps the standard layout: left stick throttle and rudder, right stick aileron and elevator', () => {
    const registration = xboxRegistration(xbox.id);
    expect(registration.kind).toBe('console');
    expect(registration.padId).toBe(xbox.id);
    const axes = registration.profile.axes;
    expect(axes.rudder).toEqual({ index: 0, invert: false, low: -1, center: 0, high: 1 });
    // Pushing the left stick up reads -1: inverted so up raises the motor.
    expect(axes.throttleStick).toEqual({ index: 1, invert: true, low: -1, center: 0, high: 1 });
    expect(axes.aileron).toEqual({ index: 2, invert: false, low: -1, center: 0, high: 1 });
    // Pulling the right stick back reads +1, the same sense as the touch stick.
    expect(axes.elevator).toEqual({ index: 3, invert: false, low: -1, center: 0, high: 1 });
    expect(() => new GamepadAdapter([registration])).not.toThrow();
  });

  it('adopts the Xbox profile for a standard pad with no saved calibration', () => {
    const auto = new AutoProfile(shelf());
    expect(auto.choose([null, xbox], undefined)).toEqual(xboxRegistration(xbox.id));
  });

  it('prefers the saved calibration of that pad over the built-in profile', () => {
    const profiles = shelf();
    const saved: GamepadRegistration = { kind: 'radio', padId: xbox.id, profile: radio.profile };
    const pad = { ...xbox, axes: [0.5, 0.1, 0.55, 0.48] };
    expect(profiles.save(pad, saved)).toBe(true);
    expect(new AutoProfile(profiles).choose([pad], undefined)).toEqual(saved);
  });

  it('leaves non-standard, disconnected and short pads to manual calibration', () => {
    const auto = new AutoProfile(shelf());
    expect(auto.choose([{ ...xbox, mapping: '' }], undefined)).toBeUndefined();
    expect(auto.choose([{ ...xbox, connected: false }], undefined)).toBeUndefined();
    expect(auto.choose([{ ...xbox, axes: [0, 0, 0] }], undefined)).toBeUndefined();
    expect(auto.choose([], undefined)).toBeUndefined();
  });

  it('never replaces an active device and stays off once the pilot picks the keyboard', () => {
    const auto = new AutoProfile(shelf());
    const active = xboxRegistration('Other pad');
    expect(auto.choose([xbox], active)).toBeUndefined();
    auto.decline();
    expect(auto.choose([xbox], undefined)).toBeUndefined();
  });

  it('only reconsiders when the set of connected pads changes', () => {
    const auto = new AutoProfile(shelf());
    expect(auto.choose([{ ...xbox, mapping: '' }], undefined)).toBeUndefined();
    // Same pad set: no new storage lookup or adoption on every frame.
    expect(auto.choose([{ ...xbox, mapping: '' }], undefined)).toBeUndefined();
    expect(auto.choose([{ ...xbox, index: 1 }], undefined)).toEqual(xboxRegistration(xbox.id));
  });
});

describe('Xbox dead zone', () => {
  it('zeroes resting drift and rescales the rest of the travel on the built-in pad only', () => {
    const drifting = { ...xbox, axes: [0.05, -0.1, XBOX_DEADZONE, -1] };
    const other = { ...xbox, id: 'Radio', index: 1, axes: [0.05, 0.5, 0.5, 0.5] };
    const [pad, untouched] = withDeadzone([drifting, other], xbox.id);
    expect(pad!.axes.slice(0, 3)).toEqual([0, 0, 0]);
    expect(pad!.axes[3]).toBe(-1);
    expect(untouched).toBe(other);
    const half = withDeadzone([{ ...xbox, axes: [0.56, 0, 0, 0] }], xbox.id)[0]!;
    expect(half.axes[0]).toBeCloseTo(0.5, 10);
  });

  it('reads a browser Gamepad whose fields are prototype getters', () => {
    class BrowserGamepad {
      get index() { return 2; }
      get id() { return xbox.id; }
      get connected() { return true; }
      get axes() { return [0.03, -1, 0.5, 0]; }
    }
    const [pad] = withDeadzone([new BrowserGamepad()], xbox.id);
    expect(pad).toMatchObject({ index: 2, id: xbox.id, connected: true });
    expect(pad!.axes[0]).toBe(0);
    expect(pad!.axes[1]).toBe(-1);
  });

  it('passes pads through unchanged when no built-in profile is active', () => {
    const pads = [xbox];
    expect(withDeadzone(pads, undefined)).toBe(pads);
  });
});
