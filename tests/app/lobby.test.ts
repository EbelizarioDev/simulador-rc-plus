/** The words and controls of the lobby and the room (S2 of `odd/tasks/orden-23-dic.md`). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const INDEX = read('index.html'), README = read('README.md'), MULTIPLAYER = read('src/app/multiplayer.ts'), SELECTOR = read('src/app/selector.ts');

describe('the lobby', () => {
  it('asks for the aircraft with the pilot’s name, before the room is created or joined', () => {
    const directory = INDEX.slice(INDEX.indexOf('<div id="directory">'), INDEX.indexOf('id="options"'));
    expect(directory).toMatch(/<label for="room-aircraft">Avión<\/label>\s*<select id="room-aircraft"><\/select>/);
    expect(MULTIPLAYER).toMatch(/PLAYABLE_AIRCRAFT\.map/);
    expect(MULTIPLAYER).toMatch(/aircraft:this\.host\.aircraft\(\)/);
  });

  it('hides its colour picker for a model the palette does not paint', () => {
    expect(MULTIPLAYER).toMatch(/el\('ranger-paint'\)\.hidden = accent === undefined/);
  });

  it('no longer says that rooms or races are the Ranger’s', () => {
    expect(INDEX).not.toMatch(/Ranger · en sala/);
    expect(SELECTOR).not.toMatch(/En las salas y las lecciones se vuela el Ranger/);
    expect(README).not.toMatch(/Las salas se vuelan con el Ranger/);
    expect(README).toMatch(/Las salas aceptan todos los aviones/);
  });
});
