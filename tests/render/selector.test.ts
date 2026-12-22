/**
 * The garage panel's DOM half, against a minimal stand-in for `document`: one stop
 * per family, live statistics and one segmented row per part the aircraft has.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Aircraft } from '../../src/core/aircraft';
import { AIRCRAFT_REGISTRY, PA18_ID, RANGER_ID, aircraftById, type AircraftEntry } from '../../src/data/aircraft/registry';
import { DEFAULT_SELECTOR_STATE, SelectorPanel, aircraftFor, partGroups, withAxisItem } from '../../src/app/selector';

class FakeElement {
  children: FakeElement[] = [];
  listeners: Record<string, (event: { preventDefault(): void }) => void> = {};
  className = '';
  textContent = '';
  title = '';
  type = '';
  disabled = false;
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
  focus(): void {
    page.activeElement = this;
  }
}

const page: { activeElement?: FakeElement | undefined; createElement(): FakeElement } = {
  createElement: () => new FakeElement(),
};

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
  page.activeElement = undefined;
});

function panel(entries?: readonly AircraftEntry[]) {
  vi.stubGlobal('document', page);
  const root = new FakeElement();
  const changes: { aircraftId: string; power: string; aircraft: unknown }[] = [];
  const selector = new SelectorPanel(
    root as unknown as HTMLElement,
    DEFAULT_SELECTOR_STATE,
    (state, aircraft) =>
      changes.push({ aircraftId: state.aircraftId, power: state.selection.power, aircraft }),
    entries,
  );
  const pick = (name: string) => button(root, name).listeners.click!({ preventDefault() {} });
  const content = () => all(root).map((node) => node.textContent).join(' ');
  const labels = () => all(root).filter((node) => node.className === 'garage-label').map((node) => node.textContent);
  return { root, selector, changes, pick, content, labels };
}

/** The Ranger family as it will be once its other two sizes are registered. */
function threeSizes(): readonly AircraftEntry[] {
  const ranger = aircraftById(RANGER_ID);
  const sized = (id: string, wingspan: number): AircraftEntry => ({
    ...ranger, id, label: `Ranger · ${1000 * wingspan} mm`, version: `${1000 * wingspan} mm`,
    aircraft: { ...ranger.aircraft, geometry: { ...ranger.aircraft.geometry, wingspan } },
  });
  return [...AIRCRAFT_REGISTRY.filter(({ family, id }) => id === RANGER_ID || family?.id !== 'ranger'),
    sized('test-850', 0.85), sized('test-1800', 1.8)];
}

describe('the garage panel', () => {
  it('draws the Ranger parts in the approved order with the standard ones pressed', () => {
    const { root, labels, content } = panel(AIRCRAFT_REGISTRY.filter(({ id, family }) => id === RANGER_ID || !family));
    expect(labels()).toEqual(['Tren', 'Estructura', 'Motor']);
    for (const name of ['Triciclo', 'Espuma EPO', 'Eléctrico']) {
      expect(button(root, name).attributes['aria-pressed']).toBe('true');
    }
    for (const name of ['Rueda de cola', 'Balsa', 'Nitro']) {
      expect(button(root, name).attributes['aria-pressed']).toBe('false');
    }
    expect(content()).not.toContain('Versión');
  });

  it('reports a click as that one choice, with the generated airframe', () => {
    const { root, changes, pick } = panel();
    pick('Espuma EPO');
    expect(changes).toHaveLength(0);
    pick('Nitro');
    expect(changes).toHaveLength(1);
    expect(changes[0]?.power).toBe('nitro');
    expect(button(root, 'Nitro').attributes['aria-pressed']).toBe('true');
  });

  it('updates the figures with the parts and shows the difference against the standard Ranger', () => {
    const { content, pick } = panel();
    expect(content()).toContain('1220 mm');
    expect(content()).toContain('Pérdida');
    const kilograms = (aircraft: Aircraft) => `${aircraft.mass.allUpMass.toFixed(2).replace('.', ',')} kg`;
    expect(content()).toContain(kilograms(aircraftById(RANGER_ID).aircraft));
    expect(content()).not.toMatch(/−0,\d\d kg/);
    pick('Balsa');
    expect(content()).toContain(kilograms(aircraftFor(withAxisItem(DEFAULT_SELECTOR_STATE, 'structure', 'balsa'))));
    expect(content()).toMatch(/−0,\d\d kg/);
  });

  it('says what each chosen part does and does not do yet', () => {
    const { content, pick } = panel();
    pick('Balsa');
    pick('Nitro');
    pick('Rueda de cola');
    expect(content()).toMatch(/rigidez/);
    expect(content()).toMatch(/combustible/);
    expect(content()).toMatch(/timón/);
  });

  it('returns to the standard parts, and nothing changes while locked', () => {
    const { root, selector, content, changes, pick } = panel();
    pick('Nitro');
    const revert = button(root, 'Volver al Ranger de serie');
    selector.setLocked(true);
    expect(selector.isLocked).toBe(true);
    expect(button(root, 'Balsa').disabled).toBe(true);
    revert.listeners.click!({ preventDefault() {} });
    selector.step(1);
    expect(selector.choice).toMatchObject({ aircraftId: RANGER_ID, selection: { power: 'nitro' } });
    selector.setLocked(false);
    pick('Volver al Ranger de serie');
    expect(selector.choice).toEqual(DEFAULT_SELECTOR_STATE);
    expect(content()).not.toContain('Volver al Ranger');
    expect(changes.at(-1)?.aircraft).toBe(aircraftFor(DEFAULT_SELECTOR_STATE));
  });

  it.each([
    ['j3-1300', 'Cub clásico', '1,05 kg', /Ala alta.*Rueda de cola.*Sin flaps/],
    ['t28-1400', 'Warbird T-28', '2,45 kg', /Ala baja.*Triciclo.*Flaps de 3 posiciones/],
    ['extra-300-2000', 'Acrobático', '6,00 kg', /Ala baja.*Rueda de cola.*Sin flaps/],
    [PA18_ID, 'PA-18 Super Cub', '2,10 kg', /Ala alta.*Rueda de cola.*Flaps de 3 posiciones/],
  ])('shows %s with its own figures and features, and no parts yet', (id, name, mass, features) => {
    const { selector, content, labels } = panel();
    selector.chooseAircraft(id);
    expect(selector.heading.name).toBe(name);
    expect(content()).toContain(mass);
    expect(content()).toMatch(features);
    expect(content()).toMatch(/Carga alar/);
    expect(content()).toMatch(/todavía/);
    expect(labels()).toEqual([]);
    expect(content()).not.toContain('Nitro');
    expect(selector.choice.selection).toEqual(DEFAULT_SELECTOR_STATE.selection);
  });

  it('`follow` redraws without reporting', () => {
    const { root, selector, changes } = panel();
    selector.chooseAircraft(PA18_ID);
    const reported = changes.length;
    selector.follow(aircraftFor(DEFAULT_SELECTOR_STATE));
    expect(changes).toHaveLength(reported);
    expect(button(root, 'Espuma EPO').attributes['aria-pressed']).toBe('true');
  });

  it('keeps the keyboard on the option it just chose, and the mouse off it', () => {
    const { root, pick } = panel();
    let prevented = false;
    button(root, 'Balsa').listeners.mousedown?.({ preventDefault: () => { prevented = true; } });
    expect(prevented).toBe(true);
    pick('Balsa');
    expect(page.activeElement).toBeUndefined();
    button(root, 'Nitro').focus();
    pick('Nitro');
    expect(page.activeElement).toBe(button(root, 'Nitro'));
  });
});

describe('walking the garage', () => {
  it('stops once per family, says where it is and wraps both ways', () => {
    const { selector } = panel(threeSizes());
    expect(selector.heading).toMatchObject({ name: 'Ranger', position: 1, total: 5 });
    expect(selector.heading.role).toBe('Entrenador · ala alta');
    selector.step(-1);
    expect(selector.heading).toMatchObject({ name: 'Warbird T-28', position: 5 });
    selector.step(1);
    expect(selector.heading.position).toBe(1);
    const seen = [1, 2, 3, 4, 5].map(() => { selector.step(1); return selector.heading.name; });
    expect(new Set(seen).size).toBe(5);
    expect(seen.at(-1)).toBe('Ranger');
  });

  it('keeps the parts of an aircraft while another one is looked at', () => {
    const { selector, pick, changes } = panel();
    pick('Nitro');
    selector.step(1);
    expect(selector.choice.aircraftId).toBe(PA18_ID);
    selector.step(-1);
    expect(selector.choice.selection.power).toBe('nitro');
    expect(changes.at(-1)?.aircraft).toBe(aircraftFor(selector.choice));
  });

  it('offers a version row only for a family with several, opening on the registered first', () => {
    const { root, selector, labels, pick, changes, content } = panel(threeSizes());
    expect(selector.choice.aircraftId).toBe(RANGER_ID);
    expect(labels()).toEqual(['Versión', 'Tren', 'Estructura', 'Motor']);
    expect(button(root, '1220 mm').attributes['aria-pressed']).toBe('true');
    pick('1800 mm');
    expect(changes.at(-1)?.aircraftId).toBe('test-1800');
    // Parts belong to the airframes that list them: this size has none yet.
    expect(labels()).toEqual(['Versión']);
    expect(content()).toMatch(/todavía/);
    selector.step(1);
    expect(labels()).toEqual([]);
    selector.step(-1);
    expect(selector.choice.aircraftId).toBe('test-1800');
    pick('1220 mm');
    expect(labels()).toContain('Tren');
  });
});

describe('the part groups', () => {
  it('are data: every option of a listed group builds a flyable airframe', () => {
    const groups = partGroups(RANGER_ID);
    expect(groups.map(({ id }) => id)).toEqual(['gear', 'structure', 'power']);
    for (const group of groups) {
      expect(group.options.map(({ id }) => id)).toContain(group.selected(DEFAULT_SELECTOR_STATE));
      for (const option of group.options) {
        const state = group.choose(DEFAULT_SELECTOR_STATE, option.id);
        expect(group.selected(state)).toBe(option.id);
        expect(aircraftFor(state).mass.allUpMass).toBeGreaterThan(0);
        expect(option.detail).not.toBe('');
      }
    }
    expect(partGroups(PA18_ID)).toEqual([]);
  });
});
