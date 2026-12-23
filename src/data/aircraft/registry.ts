/**
 * The aircraft the project can fly, in one list.
 *
 * The owner chooses which model he flies (S6), so the airframe is a **value the
 * simulation, the renderer and both edges of the app are handed** — it is not a
 * module constant any more. This file is the one place that says which airframes
 * exist, keyed by a stable id, and it is the only place that has to change when a
 * third one is added: the app reads the list, it never names an airframe.
 *
 * Every entry loads its file through `validateAircraft` — the same loader the app
 * already used for the Ranger — so the registry can never be a second, laxer gate
 * on the data. Validation is **loud**: a file that fails throws here, at load, and
 * the program does not start with one aircraft fewer and no explanation. A
 * selector that silently dropped an airframe would be a lie about what can be
 * flown.
 *
 * The JSON is imported with `with { type: 'json' }` rather than read with
 * `node:fs`, so this one list works in the browser bundle (Vite), in the test
 * runner and in the terminal demo under Node's own type stripping. That is what
 * makes it *one* list instead of one per environment.
 *
 * Labels are here and not in the data files because the schema has no field for
 * them (`validateAircraft` rejects an unknown top-level key, and S7 says a field
 * the schema lacks is reported, not bent). A label is a way to *name* an airframe
 * the owner already has, never a number about it.
 */

import { validateAircraft, type Aircraft } from '../../core/aircraft';
import { applyPowerplant, factoryPowerplant } from '../config/powerplants';

import j3Parameters from './j3-1300.json' with { type: 'json' };
import trojanParameters from './t28-1400.json' with { type: 'json' };
import extraParameters from './extra-300-2000.json' with { type: 'json' };
import pa18Parameters from './pa18-super-cub-1700.json' with { type: 'json' };
import f16Parameters from './f16-64.json' with { type: 'json' };
import pa18V2Parameters from './pa18-super-cub-v2-1700.json' with { type: 'json' };
import rangerParameters from './ranger-v2-1220.json' with { type: 'json' };
import ranger850Parameters from './ranger-850.json' with { type: 'json' };
import ranger1800Parameters from './ranger-1800.json' with { type: 'json' };
import mustang1450Parameters from './p51d-1450.json' with { type: 'json' };
import mustang800Parameters from './p51d-800.json' with { type: 'json' };
import twinOtterParameters from './twin-otter-1450.json' with { type: 'json' };

/** The id of the owner's Ranger, the airframe the project started with. */
export const RANGER_ID = 'ranger-v2-1220';

/** The id of the owner's second aircraft, the taildragger with flaps. */
export const PA18_ID = 'pa18-super-cub-1700';
/** The same kit redrawn from its own manual and photographs. */
export const PA18_V2_ID = 'pa18-super-cub-v2-1700';

/** The id of the third aircraft, the 2 m Extra 300. */
export const EXTRA_ID = 'extra-300-2000';
export const T28_ID = 't28-1400';
export const J3_ID = 'j3-1300';
/** The first jet, a 64 mm ducted fan. */
export const F16_ID = 'f16-64';

/** The Ranger's other two sizes. Only the 1800 has flaps. */
export const RANGER_850_ID = 'ranger-850';
export const RANGER_1800_ID = 'ranger-1800';

/** The Mustang's two sizes. Only the 1450 folds its gear and has flaps. */
export const MUSTANG_1450_ID = 'p51d-1450';
export const MUSTANG_800_ID = 'p51d-800';

/** The DHC-6, the first with two engines. */
export const TWIN_OTTER_ID = 'twin-otter-1450';

/** One model sold in several sizes, which a menu can offer as a single choice. */
export interface FamilyRef {
  readonly id: string;
  /** The model's name without a size, for a heading. */
  readonly label: string;
}

/** One aircraft file as the registry lists it: a payload the loader validates. */
export interface AircraftSource {
  /** The stable id the app keys the airframe by. */
  readonly id: string;
  /** How the HUD and the selector name it, in words. */
  readonly label: string;
  /** The parsed data file, as `validateAircraft` expects it. */
  readonly payload: unknown;
  /** The family this airframe is one version of. Absent: it stands alone. */
  readonly family?: FamilyRef;
  /** How this version is named inside its family. */
  readonly version?: string;
}

/** One aircraft the project can fly: its id, its name, and the loaded airframe. */
export interface AircraftEntry {
  readonly id: string;
  readonly label: string;
  readonly aircraft: Aircraft;
  readonly family?: FamilyRef;
  readonly version?: string;
}

const RANGER_FAMILY: FamilyRef = { id: 'ranger', label: 'Ranger' };
const MUSTANG_FAMILY: FamilyRef = { id: 'p51d', label: 'Mustang P-51D' };

/**
 * The airframes this project flies, in the order the selector cycles them.
 *
 * Adding a third aircraft is adding a row here plus its JSON file — no file under
 * `src/app/`, `src/render/` or `tools/demo/` names an airframe.
 */
const AIRCRAFT_FILES: readonly AircraftSource[] = [
  { id: RANGER_ID, label: 'Ranger V2 1220', payload: rangerParameters, family: RANGER_FAMILY, version: '1220 mm' },
  { id: PA18_ID, label: 'PA-18 Super Cub 1700', payload: pa18Parameters },
  { id: PA18_V2_ID, label: 'Super Cub V2', payload: pa18V2Parameters },
  { id: EXTRA_ID, label: 'Extra 300', payload: extraParameters },
  { id: J3_ID, label: 'Cub clásico · 1300 mm', payload: j3Parameters },
  { id: T28_ID, label: 'Warbird T-28 · 1400 mm', payload: trojanParameters },
  { id: F16_ID, label: 'F-16', payload: f16Parameters },
  { id: RANGER_850_ID, label: 'Ranger · 850 mm', payload: ranger850Parameters, family: RANGER_FAMILY, version: '850 mm' },
  { id: RANGER_1800_ID, label: 'Ranger · 1800 mm', payload: ranger1800Parameters, family: RANGER_FAMILY, version: '1800 mm' },
  { id: MUSTANG_1450_ID, label: 'Mustang P-51D · 1450 mm', payload: mustang1450Parameters, family: MUSTANG_FAMILY, version: '1450 mm' },
  { id: MUSTANG_800_ID, label: 'Mustang P-51D · 800 mm', payload: mustang800Parameters, family: MUSTANG_FAMILY, version: '800 mm' },
  { id: TWIN_OTTER_ID, label: 'Twin Otter', payload: twinOtterParameters },
];

/**
 * Load a list of aircraft files through `validateAircraft`.
 *
 * This is the whole of the registry's behaviour, and it is exported so the
 * loudness is testable: one invalid payload is one thrown error with the loader's
 * own message in it, never a skipped entry.
 */
export function loadRegistry(sources: readonly AircraftSource[]): readonly AircraftEntry[] {
  return sources.map((source) => ({
    id: source.id,
    label: source.label,
    aircraft: validateAircraft(source.payload),
    ...(source.family === undefined ? {} : { family: source.family }),
    ...(source.version === undefined ? {} : { version: source.version }),
  }));
}

/** The size at the end of a label: four digits, or three with their unit. The 300 of the Extra is its name. */
const LABEL_SIZE = /[\s·]*(?:\d{4}|\d{3,4} mm)$/;

/** A label without its size, which every screen writes in its own way. */
export const withoutSize = (label: string): string => label.replace(LABEL_SIZE, '');

/** Every aircraft the project can fly, with its factory engine, validated and frozen at load. */
export const AIRCRAFT_REGISTRY: readonly AircraftEntry[] = loadRegistry(
  AIRCRAFT_FILES.map((source) => ({
    ...source, payload: applyPowerplant(source.id, source.payload, factoryPowerplant(source.id)),
  })),
);

/** The parsed data file behind an airframe, for `config/parts.ts` to build on. Never written to. */
export function aircraftPayload(id: string): unknown {
  aircraftById(id);
  return AIRCRAFT_FILES.find((source) => source.id === id)?.payload;
}

/** The airframe the page and the terminal demo open with: the first in the list. */
// Retain the original Cub only for old room poses and regression references.
export const PLAYABLE_AIRCRAFT = AIRCRAFT_REGISTRY.filter(({ id }) => id !== PA18_ID);

export function defaultAircraft(): AircraftEntry {
  return AIRCRAFT_REGISTRY[0] as AircraftEntry;
}

/**
 * One aircraft by its stable id.
 *
 * An id nobody registered is an error naming what *is* registered, because the
 * caller asked for an aircraft and got nothing: a silent fallback would fly the
 * wrong model with no sign of it.
 */
export function aircraftById(id: string): AircraftEntry {
  const entry = AIRCRAFT_REGISTRY.find((candidate) => candidate.id === id);
  if (entry === undefined) {
    const known = AIRCRAFT_REGISTRY.map((candidate) => candidate.id).join(', ');
    throw new Error(`unknown aircraft id "${id}"; the registry lists ${known}`);
  }
  return entry;
}

/**
 * The entry after `current`, wrapping round: what the selector key presses.
 *
 * The order is the registry's own, so the cycle is data and not a second list
 * kept in step by hand.
 */
export function nextAircraft(current: AircraftEntry): AircraftEntry {
  const index = AIRCRAFT_REGISTRY.findIndex((candidate) => candidate.id === current.id);
  return AIRCRAFT_REGISTRY[(index + 1) % AIRCRAFT_REGISTRY.length] as AircraftEntry;
}

/** A family with every version of it. An ungrouped airframe is a family of one. */
export interface AircraftFamily extends FamilyRef {
  readonly versions: readonly AircraftEntry[];
}

/** The registry grouped for a menu: families in registry order, versions by wingspan. */
export function aircraftFamilies(
  entries: readonly AircraftEntry[] = AIRCRAFT_REGISTRY,
): readonly AircraftFamily[] {
  const families = new Map<string, FamilyRef & { versions: AircraftEntry[] }>();
  for (const entry of entries) {
    const { id, label } = entry.family ?? entry;
    const known = families.get(id);
    if (known) known.versions.push(entry);
    else families.set(id, { id, label, versions: [entry] });
  }
  for (const { versions } of families.values()) {
    versions.sort((a, b) => a.aircraft.geometry.wingspan - b.aircraft.geometry.wingspan);
  }
  return [...families.values()];
}

/** Every version of the model an airframe belongs to, itself included. */
export function familyVersions(id: string): readonly AircraftEntry[] {
  const entry = aircraftById(id);
  return aircraftFamilies().find(({ versions }) => versions.includes(entry))?.versions ?? [entry];
}

/**
 * How a loaded airframe is named in words, for a HUD row or a selector.
 *
 * Identity first (the registry hands out the same frozen object everywhere), then
 * the airframe's own `name` — a copy re-validated by a test or a scenario is still
 * the same aircraft — and finally that name itself, so an airframe from nowhere
 * keeps the name it carries instead of being given one here.
 */
export function aircraftLabel(aircraft: Aircraft): string {
  const entry =
    AIRCRAFT_REGISTRY.find((candidate) => candidate.aircraft === aircraft) ??
    AIRCRAFT_REGISTRY.find((candidate) => candidate.aircraft.name === aircraft.name);
  return entry === undefined ? aircraft.name : entry.label;
}

/**
 * The airframe whose **shapes** the renderer draws.
 *
 * `src/render/geometry.ts` builds one set of shapes — cabin layout, canopy,
 * cowling sections, livery, checker markings — from the Ranger's proportions, and
 * `airframeDimensions` scales them by whatever airframe it is handed. Until T4
 * builds the Cub from the owner's three-view, every airframe is drawn with these
 * shapes, so this is a fact the viewer has to *state* rather than a detail to
 * leave implicit: a Cub-proportioned Ranger must not pass itself off as a PA-18.
 */
const SHAPES_SOURCE_ID = RANGER_ID;

/** The airframe whose shapes the renderer draws: the Ranger, until T4. */
export function shapesSource(): AircraftEntry {
  return aircraftById(SHAPES_SOURCE_ID);
}
