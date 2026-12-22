import { expect, it } from 'vitest';
import { HudChoices } from '../../src/app/hud-choices';

it('starts empty and remembers only the readings the pilot left checked', () => {
  const data = new Map<string,string>();
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
  const first = new HudChoices(store);
  expect(first.has('radar')).toBe(false);
  first.set('radar', true);
  first.set('energy', true);
  first.set('radar', false);
  const next = new HudChoices(store);
  expect(next.has('energy')).toBe(true);
  expect(next.has('radar')).toBe(false);
});

it('keeps the choice for this flight when the portable file cannot use storage', () => {
  const blocked = (): never => { throw new Error('disabled'); };
  const choices = new HudChoices({ getItem: blocked, setItem: blocked });
  choices.set('heading', true);
  expect(choices.has('heading')).toBe(true);
});
