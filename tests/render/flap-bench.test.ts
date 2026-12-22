/** «Mandos» in the garage: the flaps of the bench run to their setting as they do in flight (S7). */
import { afterEach, expect, it, vi } from 'vitest';

import { Inspection } from '../../src/app/inspection';
import { FLAP_TRAVEL_SECONDS } from '../../src/core/flaps';
import { RANGER_ID } from '../../src/data/aircraft/registry';
import { composeAircraft } from '../../src/data/config/parts';

class Fake {
  value = '0'; hidden = false; textContent = '';
  listeners: Record<string, () => void> = {};
  addEventListener(name: string, listener: () => void) { this.listeners[name] = listener; }
  setAttribute() {}
  replaceChildren() {}
}
afterEach(() => vi.unstubAllGlobals());

it('moves the flaps gradually, asks for frames only while they move, and reads the real angle', () => {
  const page = new Map<string, Fake>();
  const byId = (id: string) => page.get(id) ?? page.set(id, new Fake()).get(id)!;
  vi.stubGlobal('document', { getElementById: byId });
  vi.stubGlobal('window', { addEventListener() {} });
  const drawn: number[] = [];
  const redraw = vi.fn();
  const viewer = {
    inspecting: true, airframe: {},
    studio: { controls: (_: unknown, channels: { flap: number }) => { drawn.push(channels.flap); } },
  };
  const bench = new Inspection(viewer as never, () => {}, redraw);
  bench.open(composeAircraft(RANGER_ID, { flaps: 'kit' }).aircraft);
  expect(byId('flap-test-row').hidden).toBe(false);

  byId('test-flap').value = '2';
  byId('test-flap').listeners.input!();
  expect(drawn.at(-1)).toBe(0);
  bench.advance(FLAP_TRAVEL_SECONDS / 2);
  expect(drawn.at(-1)).toBeCloseTo(0.5, 6);
  const half = byId('out-flap').textContent;
  expect(half).toMatch(/^Aterrizaje/);
  bench.advance(FLAP_TRAVEL_SECONDS);
  expect(drawn.at(-1)).toBe(1);
  expect(byId('out-flap').textContent).not.toBe(half);

  const frames = drawn.length;
  redraw.mockClear();
  bench.advance(0.1);
  expect(drawn).toHaveLength(frames);
  expect(redraw).not.toHaveBeenCalled();

  // «Centrar mandos» runs them back in; opening another aircraft starts with them in.
  byId('test-reset').listeners.click!();
  bench.advance(FLAP_TRAVEL_SECONDS / 4);
  expect(drawn.at(-1)).toBeCloseTo(0.75, 6);
  bench.open(composeAircraft(RANGER_ID, { flaps: 'kit' }).aircraft);
  expect(drawn.at(-1)).toBe(0);
});
