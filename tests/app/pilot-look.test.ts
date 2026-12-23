/** Each pilot's own look: its number, its choices and its memory (S5 of `odd/tasks/orden-23-dic.md`). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { LOOK_FIELDS, isLook, packLook, unpackLook, type Look, type LookField } from '../../multiplayer/looks.mjs';
import { LOOK_PARTS, LookChoice, lookOf } from '../../src/app/pilot-look';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const fields = Object.keys(LOOK_FIELDS) as LookField[];
const store = (saved: Record<string, string> = {}) => ({
  getItem: (key: string) => saved[key] ?? null, setItem: (key: string, value: string) => { saved[key] = value; },
});

describe('the number that carries a look', () => {
  it('starts at zero, today’s figure, and gives back every choice it was packed from', () => {
    expect(packLook({})).toBe(0);
    expect(unpackLook(0)).toEqual({ sex: 0, skin: 0, hair: 0, hairColour: 0, outfit: 0 });
    const seen = new Set<number>();
    const visit = (look: Look, rest: LookField[]) => {
      const [field, ...others] = rest;
      if (field) return void Array.from({ length: LOOK_FIELDS[field].count }, (_, value) => visit({ ...look, [field]: value }, others));
      const code = packLook(look);
      expect(isLook(code)).toBe(true);
      expect(unpackLook(code)).toEqual(look);
      seen.add(code);
    };
    visit(unpackLook(0), fields);
    expect(seen.size).toBe(fields.reduce((all, field) => all * LOOK_FIELDS[field].count, 1));
  });

  it('rejects what no choice can produce, and the page draws those as the default', () => {
    const bad: unknown[] = [-1, .5, NaN, Infinity, '0', null, undefined, [], {}, 2 ** 31, 2 ** 40];
    for (const field of fields) {
      const { shift, bits, count } = LOOK_FIELDS[field];
      if (count < 2 ** bits) bad.push(count << shift);
    }
    bad.push(1 << Math.max(...fields.map((field) => LOOK_FIELDS[field].shift + LOOK_FIELDS[field].bits)));
    for (const value of bad) {
      expect(isLook(value), String(value)).toBe(false);
      expect(lookOf(value)).toBe(0);
    }
  });
});

describe('the choices', () => {
  it('name every value once, in Spanish, with a woman and a man, several of each and five or six outfits', () => {
    for (const { field, options } of LOOK_PARTS) {
      expect(options.map(({ value }) => value).sort((a, b) => a - b)).toEqual(Array.from({ length: LOOK_FIELDS[field].count }, (_, i) => i));
      expect(new Set(options.map(({ name }) => name)).size).toBe(options.length);
    }
    expect(LOOK_PARTS.map(({ field }) => field)).toEqual(fields);
    const names = (field: LookField) => LOOK_PARTS.find((part) => part.field === field)!.options.map(({ name }) => name);
    expect([...names('sex')].sort()).toEqual(['Hombre', 'Mujer']);
    for (const style of ['Corto', 'Largo', 'Recogido', 'Calvo']) expect(names('hair').join()).toContain(style);
    expect(names('skin').length).toBeGreaterThanOrEqual(5);
    expect(names('hairColour').length).toBeGreaterThanOrEqual(5);
    expect(names('outfit').length).toBeGreaterThanOrEqual(5);
    expect(names('outfit').length).toBeLessThanOrEqual(6);
  });

  it('are remembered by the browser, one part at a time', () => {
    const saved: Record<string, string> = {};
    const first = new LookChoice(store(saved));
    expect(first.look).toBe(0);
    first.choose('sex', 1);
    first.choose('outfit', 4);
    first.choose('outfit', 99);
    const again = new LookChoice(store(saved));
    expect(unpackLook(again.look)).toEqual({ sex: 1, skin: 0, hair: 0, hairColour: 0, outfit: 4 });
  });

  it('survive a store that is corrupt or blocked', () => {
    for (const text of ['{', 'null', '"5"', '-3', '1.5', '99999999', '{"sex":1}']) {
      expect(new LookChoice({ getItem: () => text, setItem() {} }).look, text).toBe(0);
    }
    const blocked = () => { throw new Error('blocked'); };
    const choice = new LookChoice({ getItem: blocked, setItem: blocked });
    choice.choose('skin', 3);
    expect(unpackLook(choice.look).skin).toBe(3);
  });
});

describe('the page', () => {
  const page = read('index.html'), main = read('src/app/main.ts'), rooms = read('src/app/multiplayer.ts');
  it('opens the editor from the start board and from the lobby, before a room', () => {
    expect(page).toMatch(/<button id="home-pilot"[^>]*>Piloto<\/button>/);
    const directory = page.slice(page.indexOf('<div id="directory">'), page.indexOf('id="options"'));
    expect(directory).toMatch(/<button id="lobby-pilot"/);
    expect(page).toMatch(/<section id="look-editor"[^>]* hidden/);
    expect(main).toMatch(/new PilotEditor\(/);
  });
  it('tells the room the look on entering and the scene about the others', () => {
    expect(rooms).toMatch(/look:this\.host\.look\(\)/);
    expect(rooms).toMatch(/viewer\.crew\.gather\(/);
  });
  it('sends the look in the Worker too, and explains it in the README', () => {
    expect(read('multiplayer/worker.mjs')).toContain('multiplayer/looks.mjs');
    expect(read('README.md')).toMatch(/\*\*Piloto\*\*/);
    expect(read('README.md')).toMatch(/gradas/);
  });
});
