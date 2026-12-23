/** The decoration picker as the pilot goes from one aircraft to another (S9 of `odd/tasks/modelos-y-presa.md`). */
import { Scene } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { Multiplayer } from '../../src/app/multiplayer';
import { MUSTANG_1450_ID, RANGER_ID, TWIN_OTTER_ID, aircraftById } from '../../src/data/aircraft/registry';
import { buildFlightModel } from '../../src/render/ranger';

/** The little of a page the picker touches. */
class Element {
  children: Element[] = []; dataset: Record<string, string> = {}; attributes: Record<string, string> = {};
  id = ''; title = ''; textContent = ''; hidden = false; className = ''; onclick?: () => void;
  readonly style = { setProperty() {} };
  constructor(readonly tag = 'div') {}
  append(...more: Element[]) { this.children.push(...more); }
  replaceChildren(...more: Element[]) { this.children = more; }
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  blur() {}
  querySelectorAll(tag: string): Element[] { return this.children.flatMap((c) => [...c.tag === tag ? [c] : [], ...c.querySelectorAll(tag)]); }
  querySelector(tag: string) { return this.querySelectorAll(tag)[0] ?? null; }
}
const boxes = ['menu-paint', 'solo-paint', 'ranger-paint'].map((id) => Object.assign(new Element(), { id }));
beforeEach(() => {
  const others = new Map<string, Element>();
  vi.stubGlobal('document', {
    querySelector: () => null,
    querySelectorAll: (query: string) => query === '.paint' ? boxes : [],
    createElement: (tag: string) => new Element(tag),
    getElementById: (id: string) => boxes.find((box) => box.id === id) ?? others.get(id) ?? others.set(id, new Element()).get(id),
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

it('offers each aircraft its own decorations, there and back, in the garage and in the lobby', () => {
  const model = (id: string) => buildFlightModel(aircraftById(id).aircraft);
  const viewer = { airframe: model(MUSTANG_1450_ID), scene: new Scene(), fields: { invalidateObstacles() {} } };
  const page = new Multiplayer(viewer as never, {} as never, () => {}, {} as never);
  let now = 0;
  const fly = (id: string) => { viewer.airframe = model(id); page.tick(now += 16, false); };
  const names = () => boxes.map((box) => box.querySelectorAll('button').map(({ title }) => title));
  const pressed = () => boxes.map((box) => box.querySelectorAll('button').filter(({ attributes }) => attributes['aria-pressed'] === 'true').map(({ title }) => title));
  const own = () => viewer.airframe.liveries!.map(({ name }) => name);
  const mustang = own();
  expect(names()).toEqual([mustang, mustang, mustang]);

  fly(TWIN_OTTER_ID);
  expect(own()).toHaveLength(2);
  expect(names()).toEqual([own(), own(), own()]);
  boxes[2]!.querySelectorAll('button')[1]!.onclick!();
  expect(viewer.airframe.livery!().name).toBe(own()[1]);
  expect(pressed()).toEqual([[own()[1]], [own()[1]], [own()[1]]]);

  fly(MUSTANG_1450_ID);
  expect(names()).toEqual([mustang, mustang, mustang]);
  expect(pressed()).toEqual([[mustang[0]], [mustang[0]], [mustang[0]]]);
  // The second paint of one aircraft says nothing about the colour of another.
  fly(RANGER_ID);
  expect(page.paint).toBeUndefined();
  fly(TWIN_OTTER_ID);
  expect(names()).toEqual([own(), own(), own()]);
  expect(viewer.airframe.livery!().name).toBe(own()[1]);
});
