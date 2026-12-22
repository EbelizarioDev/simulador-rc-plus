import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { HudStrip } from '../../src/app/hud';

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
  const extras = [new Fake(), new Fake(), new Fake()];
  const strip = new HudStrip(
    root as unknown as HTMLElement,
    toggle as unknown as HTMLButtonElement,
    panel as unknown as HTMLElement,
    extras as unknown as HTMLElement[],
  );
  return { strip, root, toggle, panel, extras };
}

describe('the slim HUD strip keeps the extra instruments behind Más', () => {
  it('starts collapsed with speed, height and motor visible and extras hidden', () => {
    const { strip, toggle, panel, extras } = build();
    expect(strip.expanded).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
    expect(extras.every((extra) => extra.hidden)).toBe(true);
  });

  it('toggles the extras and the existing tools with Más, remembering only the instance', () => {
    const { strip, toggle, panel, extras } = build();
    toggle.listeners.click?.();
    expect(strip.expanded).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);
    expect(extras.every((extra) => !extra.hidden)).toBe(true);

    toggle.listeners.click?.();
    expect(strip.expanded).toBe(false);
    expect(panel.hidden).toBe(true);
    expect(extras.every((extra) => extra.hidden)).toBe(true);

    // A fresh session starts collapsed again: nothing is stored anywhere.
    const fresh = build();
    expect(fresh.strip.expanded).toBe(false);
    expect(INDEX).not.toMatch(/(?:localStorage|sessionStorage)/);
  });
});

describe('the flight markup follows the slim strip design', () => {
  it('puts the three primary readings in the strip and the extras behind data-hud-extra', () => {
    const strip = INDEX.slice(INDEX.indexOf('id="hud-strip"'), INDEX.indexOf('id="hud-more-panel"'));
    expect(strip).toMatch(/id="menu-open"[\s\S]*☰ Menú/);
    expect(strip).toMatch(/id="speed"[\s\S]*id="height"[\s\S]*id="power"/);
    expect(strip).toMatch(/id="tank" hidden/);
    expect(strip).toMatch(/id="hud-more-toggle"[\s\S]*Más/);
    expect(INDEX).toMatch(/<div data-hud-extra hidden id="attitude"/);
    expect(INDEX).toMatch(/<div data-hud-extra hidden>Ascenso/);
    expect(INDEX).toMatch(/<div data-hud-extra hidden>Rumbo/);
    expect(INDEX).toMatch(/<div data-hud-extra hidden id="energy">/);
    const panel = INDEX.slice(INDEX.indexOf('id="hud-more-panel"'), INDEX.indexOf('id="stack"'));
    expect(panel).toMatch(/id="map-toggle"/);
    expect(panel).toMatch(/id="toolbar"/);
  });

  it('keeps touch targets around 44 px and the flight strip clear of the sticks', () => {
    expect(CSS).toMatch(/#hud-strip/);
    expect(CSS).toMatch(/#sticks button[^}]*min-height:\s*44px/);
    expect(CSS).toMatch(/#hud-strip[^}]*min-height:\s*4[4-8]px/);
  });
});
