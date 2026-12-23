/**
 * The garage panel's DOM half, against a minimal stand-in for `document`: one stop
 * per family, live statistics and one segmented row per part the aircraft has.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Aircraft } from '../../src/core/aircraft';
import {
  AIRCRAFT_REGISTRY, EXTRA_ID, J3_ID, PA18_ID, PA18_V2_ID, RANGER_1800_ID, RANGER_850_ID, RANGER_ID, T28_ID, aircraftById,
} from '../../src/data/aircraft/registry';
import { composeAircraft, factoryParts, partOptions } from '../../src/data/config/parts';
import {
  DEFAULT_SELECTOR_STATE, SelectorPanel, aircraftFor, partGroups, withPart, type SelectorState,
} from '../../src/app/selector';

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

function panel() {
  vi.stubGlobal('document', page);
  const root = new FakeElement();
  const changes: { state: SelectorState; aircraft: Aircraft; own: boolean }[] = [];
  const selector = new SelectorPanel(
    root as unknown as HTMLElement,
    DEFAULT_SELECTOR_STATE,
    (state, aircraft, own) => changes.push({ state, aircraft, own }),
  );
  const pick = (name: string) => button(root, name).listeners.click!({ preventDefault() {} });
  const content = () => all(root).map((node) => node.textContent).join(' ');
  const labels = () => all(root).filter((node) => node.className === 'garage-label').map((node) => node.textContent);
  const options = (part: string) => {
    const group = all(root).find((node) => node.attributes['data-part'] === part);
    return group === undefined ? [] : all(group).filter((node) => node.listeners.click !== undefined || node.className === 'garage-fixed')
      .map((node) => node.textContent);
  };
  const parts = () => selector.choice.parts;
  return { root, selector, changes, pick, content, labels, options, parts };
}

describe('the garage panel', () => {
  it('draws the Ranger parts with the factory ones pressed', () => {
    const { root, labels, options } = panel();
    expect(labels()).toEqual(['Versión', 'Tren', 'Flaps', 'Estructura', 'Motor']);
    expect(options('version')).toEqual(['850 mm', '1220 mm', '1800 mm']);
    expect(options('flaps')).toEqual(['Sin flaps', 'Kit de flaps']);
    for (const name of ['1220 mm', 'Triciclo', 'Sin flaps', 'Espuma EPO', 'Eléctrico']) {
      expect(button(root, name).attributes['aria-pressed'], name).toBe('true');
    }
    for (const name of ['850 mm', 'Rueda de cola', 'Kit de flaps', 'Balsa', 'Nitro']) {
      expect(button(root, name).attributes['aria-pressed'], name).toBe('false');
    }
  });

  it('reports a click as that one choice, with the composed airframe', () => {
    const { root, changes, pick } = panel();
    pick('Espuma EPO');
    expect(changes).toHaveLength(0);
    pick('Kit de flaps');
    pick('Nitro');
    expect(changes).toHaveLength(2);
    expect(changes[1]).toMatchObject({ own: true, state: { aircraftId: RANGER_ID, parts: { power: 'nitro', flaps: 'kit' } } });
    expect(changes[1]!.aircraft).toBe(composeAircraft(RANGER_ID, { power: 'nitro', flaps: 'kit' }).aircraft);
    expect(button(root, 'Nitro').attributes['aria-pressed']).toBe('true');
  });

  it('updates the figures with the parts and shows the difference against the factory version', () => {
    const { content, pick } = panel();
    const kilograms = (aircraft: Aircraft) => `${aircraft.mass.allUpMass.toFixed(2).replace('.', ',')} kg`;
    expect(content()).toContain('1220 mm');
    expect(content()).toContain(kilograms(aircraftById(RANGER_ID).aircraft));
    expect(content()).not.toMatch(/[−+]0,\d\d kg/);
    pick('Balsa');
    expect(content()).toContain(kilograms(aircraftFor(withPart(DEFAULT_SELECTOR_STATE, 'structure', 'balsa'))));
    expect(content()).toMatch(/−0,\d\d kg/);
    // Another version is compared with its own factory state, not with the 1220.
    pick('Espuma EPO');
    pick('1800 mm');
    expect(content()).toContain(kilograms(aircraftById(RANGER_1800_ID).aircraft));
    expect(content()).not.toMatch(/[−+]\d,\d\d kg/);
    pick('Nitro');
    expect(content()).toMatch(/\+0,\d\d kg/);
  });

  it('says briefly what each chosen part really does', () => {
    const { content, pick } = panel();
    pick('Balsa');
    pick('Nitro');
    pick('Rueda de cola');
    pick('Kit de flaps');
    expect(content()).toMatch(/Más ligera y ágil.*aguanta menos golpes/);
    expect(content()).toMatch(/Más fuerza y más peso.*[Gg]asta combustible.*ralentí.*tarda en acelerar/);
    expect(content()).toMatch(/timón/);
    expect(content()).toMatch(/morro.*frenan/);
    // What was true before the parts did anything.
    for (const gone of [/no gasta combustible/, /todavía/, /[Pp]or ahora/, /no se simula/, /no cambian/]) {
      expect(content()).not.toMatch(gone);
    }
  });

  it('returns to the factory parts, and nothing changes while locked', () => {
    const { root, selector, content, changes, pick } = panel();
    pick('Nitro');
    const revert = button(root, 'Volver a las piezas de serie');
    selector.setLocked(true);
    expect(selector.isLocked).toBe(true);
    expect(button(root, 'Balsa').disabled).toBe(true);
    revert.listeners.click!({ preventDefault() {} });
    selector.step(1);
    expect(selector.choice).toMatchObject({ aircraftId: RANGER_ID, parts: { power: 'nitro' } });
    selector.setLocked(false);
    pick('Volver a las piezas de serie');
    expect(selector.choice).toEqual(DEFAULT_SELECTOR_STATE);
    expect(content()).not.toContain('Volver a las piezas');
    expect(changes.at(-1)?.aircraft).toBe(aircraftFor(DEFAULT_SELECTOR_STATE));
  });

  it.each([
    ['f16-64', 'F-16', '1,35 kg', /Ala media.*Triciclo.*Sin flaps.*EDF de 64 mm/],
    [J3_ID, 'Cub clásico', '1,05 kg', /Ala alta.*Rueda de cola.*Sin flaps/],
    [T28_ID, 'Warbird T-28', '2,45 kg', /Ala baja.*Triciclo.*Flaps de 3 posiciones/],
    [EXTRA_ID, 'Extra 300', '6,00 kg', /Ala media.*Rueda de cola.*Sin flaps/],
    [PA18_V2_ID, 'Super Cub V2', '2,10 kg', /Ala alta.*Rueda de cola.*Flaps de 3 posiciones/],
  ])('shows %s with its own figures and features, and only its engine as a part', (id, name, mass, features) => {
    const { selector, content, labels } = panel();
    selector.chooseAircraft(id);
    expect(selector.heading.name).toBe(name);
    expect(content()).toContain(mass);
    expect(content()).toMatch(features);
    expect(content()).toMatch(/Carga alar/);
    expect(labels()).toEqual(['Motor']);
    expect(content()).not.toMatch(/todavía/);
  });

  it.each([
    [PA18_V2_ID, 'Eléctrico', 'Nitro'], [J3_ID, 'Eléctrico', 'Nitro'], [EXTRA_ID, 'Nitro', 'Eléctrico'],
  ])('%s comes with %s and can be given the other engine', (id, factory, other) => {
    const { root, selector, options, pick, changes } = panel();
    selector.chooseAircraft(id);
    expect([...options('power')].sort()).toEqual(['Eléctrico', 'Nitro']);
    expect(button(root, factory).attributes['aria-pressed']).toBe('true');
    pick(other);
    const power = other === 'Nitro' ? 'nitro' : 'electric';
    expect(changes.at(-1)!.aircraft).toBe(composeAircraft(id, { power }).aircraft);
    expect(changes.at(-1)!.aircraft.powerplant!.kind).toBe(power);
  });

  it('shows what cannot be changed as text and not as a button', () => {
    const { selector, options, content, pick } = panel();
    selector.chooseAircraft(T28_ID);
    expect(options('power')).toEqual(['Eléctrico con sonido radial']);
    expect(content()).toMatch(/no se cambia/);
    selector.chooseAircraft(RANGER_ID);
    pick('1800 mm');
    expect(options('flaps')).toEqual(['Flaps de fábrica']);
    expect(options('power')).toEqual(['Eléctrico', 'Nitro']);
    pick('850 mm');
    expect(options('power')).toEqual(['Eléctrico']);
    expect(options('flaps')).toEqual(['Sin flaps', 'Kit de flaps']);
  });

  it('`follow` redraws without reporting', () => {
    const { root, selector, changes } = panel();
    selector.chooseAircraft(PA18_ID);
    const reported = changes.length;
    selector.follow(composeAircraft(RANGER_850_ID, { structure: 'balsa' }).aircraft);
    expect(changes).toHaveLength(reported);
    expect(button(root, 'Balsa').attributes['aria-pressed']).toBe('true');
    expect(button(root, '850 mm').attributes['aria-pressed']).toBe('true');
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
    const { selector } = panel();
    expect(selector.heading).toMatchObject({ name: 'Ranger', position: 1, total: 8 });
    expect(selector.heading.role).toBe('Entrenador · ala alta');
    selector.step(-1);
    expect(selector.heading).toMatchObject({ name: 'Twin Otter', position: 8 });
    selector.step(1);
    expect(selector.heading.position).toBe(1);
    const seen = [1, 2, 3, 4, 5, 6, 7, 8].map(() => { selector.step(1); return selector.heading.name; });
    expect(new Set(seen).size).toBe(8);
    expect(seen.at(-1)).toBe('Ranger');
    expect(seen).toContain('F-16');
    expect(seen).toContain('Super Cub V2');
    expect(seen).not.toContain('PA-18 Super Cub');
  });

  it('keeps the parts of an aircraft while another one is looked at', () => {
    const { selector, pick, changes, parts } = panel();
    pick('Nitro');
    selector.step(1);
    expect(selector.choice.aircraftId).toBe(PA18_V2_ID);
    expect(parts().power).toBe('electric');
    pick('Nitro');
    selector.step(1);
    selector.step(-1);
    expect(selector.choice).toMatchObject({ aircraftId: PA18_V2_ID, parts: { power: 'nitro' } });
    selector.step(-1);
    expect(parts().power).toBe('nitro');
    expect(changes.at(-1)?.aircraft).toBe(aircraftFor(selector.choice));
  });

  it('carries the parts to a version not touched yet, and keeps the choices of one that was', () => {
    const { selector, pick, parts } = panel();
    pick('Balsa');
    pick('Nitro');
    pick('850 mm');
    expect(parts()).toMatchObject({ structure: 'balsa', power: 'electric' });
    pick('Rueda de cola');
    pick('1220 mm');
    // The 1220 as it was left, not the 850's gear.
    expect(parts()).toEqual({ structure: 'balsa', power: 'nitro', gear: 'tricycle', flaps: 'none', tanks: 'none' });
    pick('Espuma EPO');
    pick('850 mm');
    expect(parts()).toMatchObject({ structure: 'balsa', gear: 'conventional' });
    // Leaving the family comes back to the version and the parts left.
    selector.step(1);
    selector.step(-1);
    expect(selector.choice).toMatchObject({ aircraftId: RANGER_850_ID, parts: { structure: 'balsa', gear: 'conventional' } });
  });

  it('a state forced by a lesson or a room is not remembered as the pilot’s choice', () => {
    const { selector, pick, changes, parts } = panel();
    pick('Nitro');
    pick('1800 mm');
    pick('Balsa');
    const own = selector.choice;
    selector.choose(DEFAULT_SELECTOR_STATE);
    expect(changes.at(-1)).toMatchObject({ own: false, state: DEFAULT_SELECTOR_STATE });
    selector.choose(own);
    expect(selector.choice).toEqual(own);
    pick('1220 mm');
    expect(parts().power).toBe('nitro');
  });
});

describe('the part groups', () => {
  it('are data: every option of every airframe builds a flyable aircraft with an honest text', () => {
    for (const { id } of AIRCRAFT_REGISTRY) {
      const state = { aircraftId: id, parts: factoryParts(id) };
      for (const group of partGroups(id)) {
        const offered = partOptions(id)[group.id];
        expect([...group.options.map((option) => option.id)].sort(), `${id} ${group.id}`).toEqual([...offered.options].sort());
        for (const option of group.options) {
          const chosen = withPart(state, group.id, option.id);
          expect(chosen.parts[group.id]).toBe(option.id);
          expect(aircraftFor(chosen).mass.allUpMass).toBeGreaterThan(0);
          expect(option.detail.length).toBeGreaterThan(10);
          expect(option.detail.length).toBeLessThan(105);
        }
      }
    }
  });
});
