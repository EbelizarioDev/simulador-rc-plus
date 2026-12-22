import { describe, expect, it } from 'vitest';

import { FloodingOption } from '../../src/app/flooding-option';

function store(initial?: string) {
  const kept = new Map<string, string>(initial === undefined ? [] : [['simulador-rc-plus:nitro-ahogo', initial]]);
  return {
    kept,
    storage: () => ({
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => { kept.set(key, value); },
    }),
  };
}

describe('«El nitro se puede ahogar»', () => {
  it('is off until the pilot turns it on, and the browser remembers it', () => {
    const { storage, kept } = store();
    const option = new FloodingOption(storage);
    expect(option.on).toBe(false);
    option.toggle();
    expect(option.on).toBe(true);
    expect(kept.size).toBe(1);
    expect(new FloodingOption(storage).on).toBe(true);
    option.toggle();
    expect(new FloodingOption(storage).on).toBe(false);
  });

  it('stays off with anything else stored, and still works with no storage', () => {
    expect(new FloodingOption(store('banana').storage).on).toBe(false);
    const blocked = new FloodingOption(() => { throw new Error('SecurityError'); });
    expect(blocked.on).toBe(false);
    blocked.toggle();
    expect(blocked.on).toBe(true);
  });
});
