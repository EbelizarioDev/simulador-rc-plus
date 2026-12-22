/**
 * The selector panel's DOM half, against a minimal stand-in for `document`:
 * a click on an axis item reports exactly that choice and the airframe the data
 * side generated for it, and the Cub's panel shows no axes.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { PA18_ID } from '../../src/data/aircraft/registry';
import { DEFAULT_SELECTOR_STATE, SelectorPanel, aircraftFor } from '../../src/app/selector';

class FakeElement {
  children: FakeElement[] = [];
  listeners: Record<string, (event: { preventDefault(): void }) => void> = {};
  className = '';
  textContent = '';
  title = '';
  type = '';
  attributes: Record<string, string> = {};
  append(...nodes: FakeElement[]): void {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes: FakeElement[]): void {
    this.children = nodes;
  }
  addEventListener(name: string, listener: (event: { preventDefault(): void }) => void): void {
    this.listeners[name] = listener;
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  blur(): void {}
}

function all(root: FakeElement): FakeElement[] {
  return [root, ...root.children.flatMap(all)];
}

function button(root: FakeElement, label: string): FakeElement {
  const found = all(root).find((node) => node.listeners.click !== undefined && node.textContent === label);
  if (found === undefined) {
    throw new Error(`no button "${label}"`);
  }
  return found;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function panel(language: 'es' | 'en' = 'en') {
  vi.stubGlobal('document', { createElement: () => new FakeElement() });
  const root = new FakeElement();
  const changes: { aircraftId: string; power: string; aircraft: unknown }[] = [];
  const selector = new SelectorPanel(
    root as unknown as HTMLElement,
    DEFAULT_SELECTOR_STATE,
    (state, aircraft) =>
      changes.push({ aircraftId: state.aircraftId, power: state.selection.power, aircraft }),
    language,
  );
  return { root, selector, changes };
}

describe('the selector panel', () => {
  it('draws the Ranger axes with the default items pressed', () => {
    const { root } = panel();
    expect(button(root, 'Foam').attributes['aria-pressed']).toBe('true');
    expect(button(root, 'Nitro').attributes['aria-pressed']).toBe('false');
  });

  it('reports a click as that one choice, with the generated airframe', () => {
    const { root, changes } = panel();
    button(root, 'Nitro').listeners.click?.({ preventDefault() {} });
    expect(changes).toHaveLength(1);
    expect(changes[0]?.power).toBe('nitro');
    expect(button(root, 'Nitro').attributes['aria-pressed']).toBe('true');
  });

  it('shows the flight data in Spanish and resets only on a deliberate change', () => {
    const { root, selector, changes } = panel('es');
    const pick = (name: string) => button(root, name).listeners.click!({ preventDefault() {} });
    const content = () => all(root).map(n => n.textContent).join(' ');
    expect(content()).toContain('1220 mm');
    expect(content()).toContain('Pérdida');
    pick('Espuma EPO');
    expect(changes).toHaveLength(0);
    pick('Nitro');
    pick('Balsa');
    expect(content()).toMatch(/rigidez.*centro de gravedad/);
    selector.chooseAircraft(PA18_ID);
    expect(content()).toContain('1700 mm');
    expect(content()).not.toContain('Nitro');
    const revert = button(root, 'Volver al Ranger de serie');
    selector.setLocked(true);
    revert.listeners.click!({ preventDefault() {} });
    expect(selector.choice.aircraftId).toBe(PA18_ID);
    selector.setLocked(false);
    pick('Volver al Ranger de serie');
    expect(selector.choice).toEqual(DEFAULT_SELECTOR_STATE);
    expect(content()).not.toContain('Volver al Ranger');
    expect(changes.at(-1)?.aircraft).toBe(aircraftFor(DEFAULT_SELECTOR_STATE));
  });

  it('selects j3-1300 with the correct gear and equipment', () => {
    const { root, selector } = panel('es');
    selector.chooseAircraft('j3-1300');
    expect(selector.model.label).toBe('Cub clásico · 1300 mm');
    const content = all(root).map(n => n.textContent).join(' ');
    expect(content).toContain('1050 g');
    expect(content).toContain('sin flaps');
    expect(content).not.toContain('Nitro');
  });

  it('selects t28-1400 with the correct gear and equipment', () => {
    const { root, selector } = panel('es');
    selector.chooseAircraft('t28-1400');
    expect(selector.model.label).toBe('Warbird T-28 · 1400 mm');
    const content = all(root).map(n => n.textContent).join(' ');
    expect(content).toContain('2450 g');
    expect(content).toContain('tren triciclo');
    expect(content).not.toContain('Nitro');
  });

  it('shows the Acrobático 2000 as a fixed airframe with its own dimensions', () => {
    const { root, selector } = panel('es');
    selector.chooseAircraft('extra-300-2000');
    expect(selector.choice.aircraftId).toBe('extra-300-2000');
    const content = all(root).map(n => n.textContent).join(' ');
    expect(content).toContain('2000 mm');
    expect(content).toContain('6000 g');
    expect(content).not.toContain('Nitro');
    // Its fixed-airframe note is its own: no flaps on this taildragger.
    expect(content).toMatch(/ala baja.*sin flaps/);
    expect(selector.choice.selection).toEqual(DEFAULT_SELECTOR_STATE.selection);
    expect(selector.model.label).toBe('Acrobático 2000');
  });

  it('shows no axes for the Cub, and `follow` redraws without reporting', () => {
    const { root, selector, changes } = panel();
    selector.chooseAircraft(PA18_ID);
    expect(all(root).some((node) => node.textContent === 'Nitro')).toBe(false);
    expect(all(root).some((node) => /no variants/.test(node.textContent))).toBe(true);
    const reported = changes.length;
    selector.follow(aircraftFor(DEFAULT_SELECTOR_STATE));
    expect(changes).toHaveLength(reported);
    expect(button(root, 'Foam').attributes['aria-pressed']).toBe('true');
  });

  it('keeps the page flying: a button never takes focus from the keys', () => {
    const { root } = panel();
    let prevented = false;
    button(root, 'Balsa').listeners.mousedown?.({
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(prevented).toBe(true);
  });
});
