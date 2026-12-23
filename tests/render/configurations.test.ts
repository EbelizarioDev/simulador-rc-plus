/**
 * The browser's aircraft selector (M4, S6): what the owner sees and what the
 * page does when he picks one of the eight generated configurations.
 *
 * The picker is the keyboard's: one free key, `N`, stepping through the eight
 * configurations T1 publishes and no others. The contract is the whole test's
 * honesty requirement: the UI consumes the published list, ids, labels and
 * derived values, and never re-derives a number the data side already computed
 * (L4 of `odd/tasks/aircraft-configurations.md`) — so these tests import from
 * `src/data/config/index.ts` and would fail if the picker invented a second
 * source of truth.
 *
 * The switch itself is the seam the aircraft selector (`M`) already uses: the
 * flight goes back to the strip at rest, the model is rebuilt, and every
 * dependent part is told — pinned here the same way `tests/render/hud.test.ts`
 * pins the aircraft switch, because a configuration change is an airframe change
 * wearing a different hat.
 */

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { vec3 } from '../../src/core/frames';
import { restHeight, restingPitchRad } from '../../src/core/ground';
import {
  AIRCRAFT,
  AppFlight,
  stripState,
} from '../../src/app/flight';
import { hudRows } from '../../src/app/hud';
import { configurationEntryOf } from '../../src/app/configuration';
import {
  DEFAULT_SELECTOR_STATE,
  aircraftFor,
  stateFor,
  withAircraft,
  withPart,
  withVersion,
} from '../../src/app/selector';
import {
  AIRCRAFT_REGISTRY, PA18_ID, RANGER_1800_ID, RANGER_850_ID, RANGER_ID, aircraftById,
} from '../../src/data/aircraft/registry';
import { composeAircraft, factoryParts } from '../../src/data/config/parts';
import type { HudRow } from '../../src/app/hud';
import { readingsFrom } from '../../src/app/readings';
import {
  CONFIGURATION_ENTRIES,
  DEFAULT_CONFIGURATION_ID,
  derivedValuesForConfiguration,
} from '../../src/data/config';
import { defaultAircraft } from '../../src/data/aircraft/registry';
import { STILL_AIR } from '../../src/core/atmosphere';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf8');

const MAIN = read('../../src/app/main.ts');
const INDEX = read('../../index.html');
const README = read('../../README.md');

/** The base trainer the eight configurations are deltas of. */
const RANGER = defaultAircraft().aircraft;

function row(rows: readonly HudRow[], label: string): HudRow {
  const found = rows.find((candidate) => candidate.label === label);
  if (found === undefined) {
    throw new Error(`no HUD row labelled ${label}; got ${rows.map((r) => r.label).join(', ')}`);
  }
  return found;
}

/** The HUD rows of one configuration's airframe, parked on the strip. */
function configRows(configurationId: string): readonly HudRow[] {
  const entry = CONFIGURATION_ENTRIES.find(
    (candidate) => candidate.configuration.id === configurationId,
  );
  if (entry === undefined) {
    throw new Error(`unknown configuration id "${configurationId}"`);
  }
  return hudRows(
    readingsFrom(entry.aircraft, stripState(entry.aircraft), NEUTRAL_CONTROLS, 0, STILL_AIR),
    'chase',
    entry.aircraft,
  );
}

/**
 * The selector: the owner picks the model and each of its parts on its own. Every
 * choice resolves to the airframe `composeAircraft` builds, never one built here.
 */
describe('the selector state', () => {
  it('opens on the factory Ranger 1220, which is the default configuration', () => {
    expect(DEFAULT_SELECTOR_STATE).toEqual({ aircraftId: RANGER_ID, parts: factoryParts(RANGER_ID) });
    // The registry's own object, so the records of the page's first flight stay its records.
    expect(aircraftFor(DEFAULT_SELECTOR_STATE)).toBe(defaultAircraft().aircraft);
    expect(aircraftFor(DEFAULT_SELECTOR_STATE)).toStrictEqual(
      CONFIGURATION_ENTRIES.find(({ configuration }) => configuration.id === DEFAULT_CONFIGURATION_ID)?.aircraft,
    );
  });

  it('reaches every one of the eight configurations by choosing one part at a time', () => {
    const reached = new Set<string>();
    for (const structure of ['foam', 'balsa']) {
      for (const power of ['electric', 'nitro']) {
        for (const gear of ['tricycle', 'conventional']) {
          let state = withPart(DEFAULT_SELECTOR_STATE, 'structure', structure);
          state = withPart(state, 'power', power);
          state = withPart(state, 'gear', gear);
          const entry = configurationEntryOf(aircraftFor(state));
          expect(entry?.configuration.id).toBe(`${structure}-${power}-${gear}`);
          reached.add(entry?.configuration.id ?? '');
        }
      }
    }
    expect(reached.size).toBe(8);
  });

  it('changing one part leaves the others as they were', () => {
    expect(withPart(DEFAULT_SELECTOR_STATE, 'power', 'nitro').parts)
      .toEqual({ ...DEFAULT_SELECTOR_STATE.parts, power: 'nitro' });
  });

  it('refuses a part the airframe does not take, naming the ones it does', () => {
    expect(() => withPart(DEFAULT_SELECTOR_STATE, 'gear', 'floats')).toThrow(/gear.*floats.*tricycle/);
    expect(() => withPart(withAircraft(RANGER_850_ID), 'power', 'nitro')).toThrow(/power.*nitro.*electric/);
  });

  it('opens every other aircraft with its factory parts', () => {
    for (const { id, aircraft } of AIRCRAFT_REGISTRY) {
      expect(withAircraft(id).parts, id).toEqual(factoryParts(id));
      expect(aircraftFor(withAircraft(id)), id).toBe(aircraft);
    }
    expect(withAircraft('extra-300-2000').parts.power).toBe('nitro');
  });

  it('keeps the parts another version takes and gives the factory one for the rest', () => {
    let state = withAircraft(RANGER_ID);
    for (const [part, option] of [['structure', 'balsa'], ['power', 'nitro'], ['gear', 'conventional'], ['flaps', 'kit']] as const) {
      state = withPart(state, part, option);
    }
    expect(withVersion(state, RANGER_850_ID).parts)
      .toEqual({ structure: 'balsa', power: 'electric', gear: 'conventional', flaps: 'kit', tanks: 'none' });
    expect(withVersion(state, RANGER_1800_ID).parts)
      .toEqual({ structure: 'balsa', power: 'nitro', gear: 'conventional', flaps: 'factory', tanks: 'none' });
    expect(withVersion(withVersion(state, RANGER_1800_ID), RANGER_ID).parts.flaps).toBe('none');
  });

  it('follows an airframe put on screen elsewhere, whatever it is built on', () => {
    const before = withPart(DEFAULT_SELECTOR_STATE, 'power', 'nitro');
    expect(stateFor(defaultAircraft().aircraft, before)).toEqual(DEFAULT_SELECTOR_STATE);
    expect(stateFor(aircraftById(PA18_ID).aircraft, before)).toEqual(withAircraft(PA18_ID));
    for (const { aircraft, configuration } of CONFIGURATION_ENTRIES) {
      expect(stateFor(aircraft, before)).toEqual({
        aircraftId: RANGER_ID, parts: { ...configuration.selection, flaps: 'none', tanks: 'none' },
      });
    }
    // Built on the 850, the 1800 or the Cub: the composed entry says on which.
    for (const [id, parts] of [
      [RANGER_850_ID, { gear: 'conventional' }], [RANGER_1800_ID, { power: 'nitro' }], [PA18_ID, { power: 'nitro' }],
    ] as const) {
      const composed = composeAircraft(id, parts);
      expect(stateFor(composed.aircraft, before)).toEqual({ aircraftId: id, parts: composed.parts });
    }
  });
});

/** The wiring: the page builds the selector, and one seam applies every change. */
describe('the page wiring', () => {
  const keyboard = MAIN.slice(
    MAIN.indexOf("window.addEventListener('keydown'"),
    MAIN.indexOf("addEventListener('keyup'"),
  );

  it('has no key that cycles configurations any more', () => {
    expect(MAIN).not.toMatch(/CONFIGURATION_KEY/);
    expect(MAIN).not.toMatch(/nextConfiguration/);
  });

  it('applies a garage choice through the one seam every airframe change uses', () => {
    const seam = MAIN.slice(
      MAIN.indexOf('new SelectorPanel('),
      MAIN.indexOf("window.addEventListener('keydown'"),
    );
    expect(seam).toMatch(/flight\.selectAircraft\(/);
    expect(seam).toMatch(/pilot\.useAircraft\(/);
    expect(seam).toMatch(/pilot\.centre\(\)/);
    expect(seam).toMatch(/viewer\.setAircraft\(/);
    expect(seam).toMatch(/audio\.setAircraft\(/);
    expect(seam).toMatch(/perf\.cancel\('aircraft'\)/);
    // M opens the garage, the one place to choose, and never swaps the airframe itself.
    expect(keyboard).toMatch(/event\.code === AIRCRAFT_KEY\)[\s\S]{0,200}hangar\.open\('flight'\)/);
    expect(keyboard).not.toMatch(/selector\.choose/);
  });

  it('the garage holds the panel, and the README names it', () => {
    expect(INDEX).toMatch(/<section id="hangar"[\s\S]*id="selector"/);
    expect(README).toMatch(/\*\*Taller\*\*/);
    expect(README).not.toMatch(/Aircraft menu/);
  });
});

/**
 * The rows: the configuration's own label, and the derived values beside it —
 * the two numbers the plan names (wing loading, stall speed), read from the
 * contract, in the units the core computes them in.
 */
describe('the HUD shows what the axis changed', () => {
  it('names the selected configuration beside the aircraft it modifies', () => {
    const rows = configRows(DEFAULT_CONFIGURATION_ID);
    const config = row(rows, 'Config');
    expect(config.value).toContain('Foam / Electric / Tricycle');
    expect(config.flag).toBeUndefined();
  });

  it('shows the derived wing loading and stall speed of that configuration', () => {
    const derived = derivedValuesForConfiguration(DEFAULT_CONFIGURATION_ID);
    const rows = configRows(DEFAULT_CONFIGURATION_ID);
    const derivedRow = row(rows, 'Derived');
    expect(derivedRow.value).toContain(`${derived.wingLoading.toFixed(1)} kg/m\u00b2`);
    expect(derivedRow.value).toContain(`${derived.stallSpeed.toFixed(1)} m/s`);
    // Not hand-typed numbers: the row and the contract agree, or this fails.
    expect(derived.wingLoading).toBeGreaterThan(0);
    expect(derived.stallSpeed).toBeGreaterThan(0);
  });

  it('changes its numbers when the configuration changes, per axis', () => {
    // The two structure items differ in mass and drag, so wing loading and stall
    // speed differ: the row the owner reads while picking must show the change,
    // not the default's numbers frozen.
    const foam = derivedValuesForConfiguration('foam-electric-tricycle');
    const balsa = derivedValuesForConfiguration('balsa-electric-tricycle');
    expect(foam.wingLoading).not.toBeCloseTo(balsa.wingLoading, 6);
    const foamRow = row(configRows('foam-electric-tricycle'), 'Derived').value;
    const balsaRow = row(configRows('balsa-electric-tricycle'), 'Derived').value;
    expect(foamRow).not.toBe(balsaRow);
  });

  it('sits with the aircraft rows, not among the instruments', () => {
    const rows = configRows(DEFAULT_CONFIGURATION_ID);
    const config = rows.findIndex((candidate) => candidate.label === 'Config');
    const derived = rows.findIndex((candidate) => candidate.label === 'Derived');
    const aircraft = rows.findIndex((candidate) => candidate.label === 'Aircraft');
    const mesh = rows.findIndex((candidate) => candidate.label === 'Mesh');
    expect(config).toBe(mesh + 1);
    expect(derived).toBe(config + 1);
    expect(aircraft).toBe(0);
  });
});

/**
 * The switch: the same seam the aircraft selector uses. A configuration change
 * is an airframe change — the deltas produced a different `Aircraft` — so the
 * flight goes back to the strip at rest and nothing of the previous airframe's
 * state is carried across.
 */
describe('switching configuration in the browser flight', () => {
  it('puts the new airframe on the strip at rest, sticks centred', () => {
    const flight = new AppFlight();
    flight.controls = { ...NEUTRAL_CONTROLS, throttle: 0.8, elevator: 0.4 };
    for (let step = 0; step < 250; step += 1) {
      flight.stepOnce();
    }
    expect(flight.state.time).toBeCloseTo(1, 9);

    const balsa = CONFIGURATION_ENTRIES.find(
      (candidate) => candidate.configuration.id === 'balsa-electric-tricycle',
    );
    if (balsa === undefined) {
      throw new Error('balsa-electric-tricycle is not in the published eight');
    }
    flight.selectAircraft(balsa.aircraft);
    expect(flight.state.time).toBe(0);
    expect(flight.state.velocity).toEqual(vec3(0, 0, 0));
    expect(flight.state.rates).toEqual(vec3(0, 0, 0));
    expect(flight.state.position.z).toBeCloseTo(-restHeight(balsa.aircraft), 9);
    expect(flight.state.attitude.w).toBeCloseTo(
      Math.cos(restingPitchRad(balsa.aircraft) / 2),
      12,
    );
    expect(flight.controls).toEqual(NEUTRAL_CONTROLS);
    expect(flight.brakes).toBe(0);
  });
});

/**
 * The Ranger the page opens on is the default configuration's airframe: the
 * registry's own first entry, bit for bit. This is what keeps the grading
 * comparable — the page does not silently fly a delta of the trainer.
 */
describe('the page opens on the default configuration', () => {
  it('flies the registry default, which is the default configuration', () => {
    const entry = CONFIGURATION_ENTRIES.find(
      (candidate) => candidate.configuration.id === DEFAULT_CONFIGURATION_ID,
    );
    expect(entry).toBeDefined();
    expect((entry as { aircraft: typeof RANGER }).aircraft).toStrictEqual(
      defaultAircraft().aircraft,
    );
  });
});
