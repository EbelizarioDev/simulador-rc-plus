import { describe, expect, it } from 'vitest';
import { CalibrationScreen } from '../../src/app/calibration';
import { DeviceProfiles } from '../../src/app/device-profiles';
import type { GamepadLike, GamepadRegistration } from '../../src/io/gamepad';
import radio from '../fixtures/hid/radio.json';
import consoleReport from '../fixtures/hid/console.json';

const pad: GamepadLike = {
  id: 'Synthetic "A":1', index: 0, connected: true, axes: [0.5, 0.1, 0.55, 0.48],
};
const other = { ...pad, id: 'Synthetic B', index: 1 };
const tx: GamepadRegistration = { kind: 'radio', padId: pad.id, profile: radio.profile };
const controller: GamepadRegistration = { kind: 'console', padId: pad.id, profile: consoleReport.profile };

function shelf() {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, data: string) => { values.set(key, data); },
    removeItem: (key: string) => { values.delete(key); },
  };
  return { values, profiles: new DeviceProfiles(() => storage) };
}

function page(initial?: GamepadRegistration) {
  let active = initial;
  const screen = new CalibrationScreen({
    current: () => active,
    adopt: registration => { active = registration; },
  });
  return { screen, current: () => active };
}

describe('opt-in local calibration', () => {
  it('separates device identities and radio lever from console ratchet', () => {
    const { profiles } = shelf();
    expect(profiles.find(pad, 'radio').status).toBe('missing');
    expect(profiles.save(pad, tx)).toBe(true);
    expect(profiles.find(other, 'radio').status).toBe('missing');
    expect(profiles.save(other, tx)).toBe(false);
    expect(profiles.find(pad, 'console').status).toBe('missing');
    expect(profiles.save(pad, controller)).toBe(true);
    for (const registration of [tx, controller]) {
      expect(profiles.find(pad, registration.kind)).toEqual({ status: 'ready', registration });
    }
    expect(profiles.remove(pad, 'radio')).toBe(true);
    expect(profiles.find(pad, 'radio').status).toBe('missing');
    expect(profiles.find(pad, 'console').status).toBe('ready');
  });

  it('leaves the original copy alone when raw readings are absent, changed or non-finite', () => {
    const { profiles } = shelf();
    expect(profiles.save(pad, tx)).toBe(true);
    for (const broken of [{ ...pad, connected: false }, { ...pad, axes: [0, 1, 0] },
      { ...pad, axes: [0.5, 0.5, NaN, 0.5] }]) {
      expect(profiles.save(broken, tx)).toBe(false);
      expect(profiles.find(broken, 'radio').status).not.toBe('ready');
    }
    expect(profiles.find({ ...pad, axes: [...pad.axes, 0] }, 'radio').status).toBe('incompatible');
    expect(profiles.find(pad, 'radio').status).toBe('ready');
  });

  it('runs saved data through flight validation and refuses stale or corrupt entries', () => {
    const { profiles, values } = shelf();
    profiles.save(pad, tx);
    const [key, raw] = [...values.entries()][0]!;
    const valid = JSON.parse(raw);
    const tampered = JSON.parse(raw);
    tampered.registration.profile.axes.rudder.index = tx.profile.axes.aileron.index;
    for (const bad of ['{', 'null', '[]', ' '.repeat(17000), JSON.stringify({ ...valid, version: 2 }),
      JSON.stringify(tampered), JSON.stringify({ ...valid, registration: controller }),
      JSON.stringify({ ...valid, registration: { ...tx, padId: other.id } })]) {
      values.set(key, bad);
      expect(profiles.find(pad, 'radio').status).toBe('invalid');
      expect(values.get(key)).toBe(bad);
    }
  });

  it('handles disabled storage and full quota without losing the page calibration', () => {
    const blocked = () => { throw new Error('No storage'); };
    for (const profiles of [new DeviceProfiles(blocked), new DeviceProfiles(() => ({
      getItem: blocked, setItem: blocked, removeItem: blocked,
    }))]) {
      expect(profiles.find(pad, 'radio').status).toBe('unavailable');
      expect(profiles.save(pad, tx)).toBe(false);
      expect(profiles.remove(pad, 'radio')).toBe(false);
    }
  });

  it('separates preview, application, revision, disconnection and keyboard control', () => {
    const { screen, current } = page();
    expect(screen.reviewProfile(tx)).toBe(false);
    screen.open([pad]);
    expect(screen.reviewProfile(controller)).toBe(false);
    expect(screen.reviewProfile(tx)).toBe(true);
    expect(screen.currentStep).toBe('review');
    expect(current()).toBeUndefined();
    expect(screen.activeProfile()).toBeUndefined();
    screen.observe([]);
    expect(screen.apply()).toBe(false);
    screen.observe([pad]);
    expect(screen.apply()).toBe(true);
    expect(screen.activeProfile()).toBe(current());
    expect(current()?.profile.axes).toEqual(tx.profile.axes);
    screen.setInvert('aileron', !tx.profile.axes.aileron.invert);
    expect(screen.activeProfile()).toBeUndefined();
    screen.observe([]);
    expect(screen.apply()).toBe(false);
    expect(current()?.profile.axes).toEqual(tx.profile.axes);
    screen.cancel();
    expect(current()).toBeUndefined();
  });

  it('applies the selected device only after review and restores the previous one on cancel', () => {
    const { screen, current } = page(tx);
    screen.open([null, other, pad, pad]);
    expect(screen.deviceIds()).toEqual([other.id, pad.id]);
    expect(screen.view().padId).toBe(pad.id);
    expect(screen.chooseDevice('absent')).toBe(false);
    expect(screen.chooseDevice(other.id)).toBe(true);
    expect(screen.view().canApply).toBe(false);
    expect(screen.reviewProfile(tx)).toBe(false);
    screen.setKind('console');
    expect(screen.reviewProfile({ ...controller, padId: other.id })).toBe(true);
    expect(current()).toBe(tx);
    expect(screen.apply()).toBe(true);
    expect(current()?.padId).toBe(other.id);
    screen.useKeyboard();
    expect(current()).toBeUndefined();
    screen.cancel();
    expect(current()).toBe(tx);
    screen.open([]);
    screen.useKeyboard();
    screen.close();
    expect(current()).toBeUndefined();
  });
});
