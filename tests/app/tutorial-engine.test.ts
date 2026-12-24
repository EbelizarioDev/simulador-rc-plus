import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { Tour, type Balloon } from '../../src/app/tutorial/balloon';
import { Hands } from '../../src/app/tutorial/hands';
import { TutorialMemory } from '../../src/app/tutorial/memory';
import { arrowBetween, overlap, placeBalloon, type Box } from '../../src/app/tutorial/placement';
import { fakeGuide } from './tutorial-fakes';

const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, width, height });

function memoryStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return { getItem: (name: string) => values.get(name) ?? null, setItem: (name: string, value: string) => { values.set(name, value); } };
}

describe('what the browser remembers of the tutorials', () => {
  it('keeps each one apart and across visits', () => {
    const store = memoryStore();
    const first = new TutorialMemory(store);
    expect(first.offered('first-flight')).toBe(false);
    first.remember('first-flight');
    const next = new TutorialMemory(store);
    expect(next.offered('first-flight')).toBe(true);
    expect(next.offered('garage')).toBe(false);
    expect(next.offered('activities')).toBe(false);
  });

  it('holds for the visit when storage is blocked, and ignores a broken record', () => {
    const blocked = new TutorialMemory({
      getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); },
    });
    expect(blocked.offered('garage')).toBe(false);
    blocked.remember('garage');
    expect(blocked.offered('garage')).toBe(true);
    for (const broken of ['{', '3', 'null', '{"garage":true}']) {
      expect(new TutorialMemory(memoryStore({ 'simulador-rc-plus:tutorials-v1': broken })).offered('garage')).toBe(false);
    }
  });
});

describe('a tour of balloons', () => {
  const balloon = (id: string): Balloon => ({ id, title: id, text: id });

  it('counts only the balloons that apply and walks them in order', () => {
    const tour = new Tour([balloon('a'), balloon('b'), balloon('c')], ({ id }) => id !== 'b');
    expect([tour.balloon?.id, tour.number, tour.total]).toEqual(['a', 1, 2]);
    tour.next();
    expect([tour.balloon?.id, tour.number, tour.total]).toEqual(['c', 2, 2]);
    tour.next();
    expect(tour.balloon).toBeUndefined();
  });

  it('leaves the closing balloon out of the count', () => {
    const tour = new Tour([balloon('a'), { ...balloon('end'), closing: true }], () => true);
    expect(tour.total).toBe(1);
    tour.next();
    expect([tour.balloon?.id, tour.number]).toEqual(['end', undefined]);
  });
});

describe('where a balloon goes', () => {
  const sizes = [[1280, 720, 340, 190], [390, 844, 340, 200], [844, 390, 420, 118]] as const;

  it('stays inside the screen and off its target, wherever the target is', () => {
    for (const [width, height, w, h] of sizes) {
      for (let x = 0; x <= width - 44; x += 40) for (let y = 0; y <= height - 44; y += 40) {
        const target = box(x, y, 44, 44);
        const at = placeBalloon([target], { width: w, height: h }, { width, height }, []);
        expect(at.left).toBeGreaterThanOrEqual(8);
        expect(at.top).toBeGreaterThanOrEqual(8);
        expect(at.left + w).toBeLessThanOrEqual(width - 8);
        expect(at.top + h).toBeLessThanOrEqual(height - 8);
        expect(overlap(box(at.left, at.top, w, h), target), `${width}x${height} ${x},${y}`).toBe(0);
      }
    }
  });

  it('leaves the aircraft, the sticks and the bar free on a phone, both ways round', () => {
    const upright = { plane: box(80, 405, 230, 145), left: box(22, 713, 105, 105), right: box(263, 713, 105, 105), bar: box(120, 5, 262, 44) };
    const lying = { plane: box(312, 185, 210, 115), left: box(22, 239, 125, 125), right: box(697, 239, 125, 125), bar: box(577, 6, 259, 44) };
    for (const [screen, parts, size] of [
      [{ width: 390, height: 844 }, upright, { width: 340, height: 200 }],
      [{ width: 844, height: 390 }, lying, { width: 420, height: 118 }],
    ] as const) for (const targets of [[], [parts.left], [parts.right], [parts.left, parts.right], [parts.bar]]) {
      const at = placeBalloon(targets, size, screen, Object.values(parts));
      const balloon = { ...at, ...size };
      for (const part of Object.values(parts)) expect(overlap(balloon, part)).toBe(0);
    }
  });

  it('draws the arrow from the edge of the balloon to the edge of the target', () => {
    const arrow = arrowBetween(box(100, 100, 200, 100), box(180, 400, 40, 40))!;
    expect(arrow.from).toEqual({ x: 200, y: 200 });
    expect(arrow.to.y).toBeLessThanOrEqual(400);
    expect(arrow.to.y).toBeGreaterThan(380);
    expect(arrowBetween(box(0, 0, 100, 100), box(50, 50, 20, 20))).toBeUndefined();
  });
});

describe('noticing the pilot take the sticks', () => {
  const at = (elevator: number, aileron = 0, throttle = .5) => ({ elevator, aileron, rudder: 0, throttle });

  it('answers a stick or the lever, and never a control that is only being let go', () => {
    const hands = new Hands(at(1));
    expect(hands.moved(at(1))).toBe(false);
    expect(hands.moved(at(0))).toBe(false);
    expect(hands.moved(at(1))).toBe(true);
    expect(new Hands(at(0)).moved(at(0, -.4))).toBe(true);
    expect(new Hands(at(0)).moved(at(0, .05))).toBe(false);
    expect(new Hands(at(0)).moved(at(0, 0, .6))).toBe(true);
  });

  it('follows a lever the help moves itself', () => {
    const hands = new Hands(at(0));
    hands.lever(.7);
    expect(hands.moved(at(0, 0, .7))).toBe(false);
  });
});

describe('the offer', () => {
  it('asks once, and «Ahora no» is remembered', () => {
    const { guide, view, memory, page } = fakeGuide();
    page.place = 'garage';
    guide.frame(0);
    expect(view.shown?.text).toContain('¿Te muestro cómo funciona?');
    expect(view.shown?.buttons.map(({ label }) => label)).toEqual(['Sí, vamos', 'Ahora no']);
    expect(memory.offered('garage')).toBe(false);
    view.press('Ahora no');
    expect(view.shown).toBeUndefined();
    expect(memory.offered('garage')).toBe(true);
    page.place = 'home'; guide.frame(1);
    page.place = 'garage'; guide.frame(2);
    expect(view.shown).toBeUndefined();
  });

  it('reads Escape as «Ahora no» and leaves other keys to the page', () => {
    const { guide, view, memory, page } = fakeGuide();
    page.place = 'garage';
    expect(guide.handleKey('Escape')).toBe(false);
    guide.frame(0);
    expect(guide.handleKey('ArrowLeft')).toBe(false);
    expect(guide.handleKey('Escape')).toBe(true);
    expect(view.shown).toBeUndefined();
    expect(memory.offered('garage')).toBe(true);
  });

  it('never asks a pilot with saved progress, who can still start it from the menu', () => {
    const { guide, view, page } = fakeGuide({ firstTimer: false });
    page.place = 'garage';
    guide.frame(0);
    expect(view.shown).toBeUndefined();
    guide.start('garage');
    guide.frame(1);
    expect(view.shown?.title).toBe('Las flechas');
  });

  it('puts the question away, unanswered, when the pilot goes elsewhere', () => {
    const { guide, view, memory, page } = fakeGuide();
    page.place = 'garage';
    guide.frame(0);
    page.place = 'home';
    guide.frame(1);
    expect(view.shown).toBeUndefined();
    expect(memory.offered('garage')).toBe(false);
  });
});

describe('the list of tutorials', () => {
  it('sits in Práctica with every tutorial and the guided landing', () => {
    const index = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const starts = index.slice(index.indexOf('id="starts"'), index.indexOf('id="sticks"'));
    expect(starts).toContain('data-practice="tutorials"');
    const pane = starts.slice(starts.indexOf('data-practice-pane="tutorials"'), starts.indexOf('data-practice-pane="missions"'));
    expect([...pane.matchAll(/data-tutorial="([\w-]+)"/g)].map(([, id]) => id))
      .toEqual(['first-flight', 'menus', 'landing', 'garage', 'activities']);
  });
});
