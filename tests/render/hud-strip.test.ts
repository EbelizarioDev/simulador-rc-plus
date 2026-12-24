import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { HudStrip } from '../../src/app/hud';
import { onPress } from '../../src/app/touch';

const INDEX = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const CSS = readFileSync(new URL('../../src/app/plus.css', import.meta.url), 'utf8');

class Fake {
  hidden = false;
  textContent = '';
  className = '';
  attributes: Record<string, string> = {};
  classList = {
    values: new Set<string>(),
    toggle: (name: string, force?: boolean) => {
      if (force === undefined ? !this.classList.values.has(name) : force) this.classList.values.add(name);
      else this.classList.values.delete(name);
      return this.classList.values.has(name);
    },
    contains: (name: string) => this.classList.values.has(name),
  };
  listeners: Record<string, (event?: never) => void> = {};
  addEventListener(name: string, listener: (event?: never) => void): void {
    this.listeners[name] = listener;
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }
  blur(): void {}
}

function build() {
  const root = new Fake();
  const toggle = new Fake();
  const panel = new Fake();
  const strip = new HudStrip(
    root as unknown as HTMLElement,
    toggle as unknown as HTMLButtonElement,
    panel as unknown as HTMLElement,
  );
  return { strip, root, toggle, panel };
}

describe('the flight drawer', () => {
  it('starts collapsed with only the button that opens it', () => {
    const { strip, toggle, panel } = build();
    expect(strip.expanded).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
  });

  it('toggles the drawer independently from saved readings', () => {
    const { strip, toggle, panel } = build();
    toggle.listeners.click?.({ timeStamp: 100 } as never);
    expect(strip.expanded).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);

    toggle.listeners.click?.({ timeStamp: 100 } as never);
    expect(strip.expanded).toBe(false);
    expect(panel.hidden).toBe(true);

    // A fresh session starts collapsed again: nothing is stored anywhere.
    const fresh = build();
    expect(fresh.strip.expanded).toBe(false);
    expect(INDEX).not.toMatch(/(?:localStorage|sessionStorage)/);
  });
});

describe('a bar button with a thumb still on a stick', () => {
  it('answers the lifted finger once and ignores the click that may follow', () => {
    const button = new Fake() as Fake & { getBoundingClientRect?: () => object };
    button.getBoundingClientRect = () => ({ left: 0, right: 50, top: 0, bottom: 50 });
    let presses = 0;
    onPress(button as unknown as HTMLElement, () => { presses += 1; });
    const lift = (clientX: number, pointerType = 'touch') => button.listeners.pointerup?.(
      { pointerType, clientX, clientY: 10, timeStamp: 90 } as never);
    lift(20, 'mouse');
    lift(90);
    expect(presses).toBe(0);
    lift(20);
    button.listeners.click?.({ timeStamp: 100 } as never);
    expect(presses).toBe(1);
  });

  it('still answers a plain click', () => {
    const button = new Fake();
    let presses = 0;
    onPress(button as unknown as HTMLElement, () => { presses += 1; });
    button.listeners.click?.({ timeStamp: 100 } as never);
    expect(presses).toBe(1);
  });
});

describe('the flight markup follows the slim strip design', () => {
  it('offers twelve independent choices, leaving flight alerts outside the drawer', () => {
    const strip = INDEX.slice(INDEX.indexOf('id="hud-strip"'), INDEX.indexOf('id="hud-more-panel"'));
    expect(strip).toContain('title="Opciones de vuelo"');
    expect(strip).toContain('id="emergency-alert"');
    expect(strip).not.toContain('id="menu-open"');
    const panel = INDEX.slice(INDEX.indexOf('id="hud-more-panel"'), INDEX.indexOf('id="stack"'));
    expect(panel.match(/type="checkbox"/g)).toHaveLength(12);
    expect(panel).not.toMatch(/checked/);
    for (const id of ['speed', 'height', 'power', 'climb', 'heading', 'energy', 'attitude', 'reading-flaps', 'reading-brakes']) {
      expect(strip).toContain(`id="${id}"`);
    }
    for (const id of ['menu-open', 'practice-toggle', 'camera', 'slow', 'rewind', 'open-garage']) {
      expect(panel).toContain(`id="${id}"`);
    }
  });

  it('names the drawer and keeps one Pausa and the help beside it, always in sight', () => {
    const bar = INDEX.slice(INDEX.indexOf('id="flight-bar"'), INDEX.indexOf('id="hud-more-panel"'));
    expect(bar).toMatch(/id="flight-help"[^>]*aria-label="Ayuda: recorrido por los menús"[^>]*>\?</);
    expect(bar).toMatch(/id="pause"[^>]*title="Pausa \(Espacio\)"[^>]*>Ⅱ Pausa</);
    expect(bar).toMatch(/id="hud-more-toggle"[^>]*>☰ Opciones</);
    expect(bar).not.toMatch(/ hidden/);
    expect(INDEX.match(/id="pause"/g)).toHaveLength(1);
    expect(CSS).toMatch(/#flight-bar button[^}]*min-width:\s*44px/);
  });

  it('keeps touch targets around 44 px and the flight strip clear of the sticks', () => {
    expect(CSS).toMatch(/#hud-strip/);
    expect(CSS).toMatch(/#sticks button[^}]*min-height:\s*44px/);
    expect(CSS).toMatch(/#hud-strip[^}]*min-height:\s*4[4-8]px/);
  });
});
