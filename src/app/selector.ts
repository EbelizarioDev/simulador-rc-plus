/**
 * The garage's choices (M4, S5–S7, S10–S13): the aircraft, its version and its parts.
 *
 * The half that decides is pure — `SelectorState`, the functions on it and the texts of
 * the parts — so the choices can be tested in Node. `SelectorPanel` is the few lines of
 * DOM that draw the statistics and the parts and report a click. Which parts an airframe
 * takes comes from `partOptions`, and the airframe they make from `composeAircraft`:
 * nothing here knows an aircraft's parts by its name.
 *
 * The panel remembers what the pilot picked on each airframe for as long as the page is
 * open. A state set by a lesson or a room goes through `choose`, which remembers nothing.
 */

import { wingLoading, type Aircraft } from '../core/aircraft';
import { hasRetracts } from '../core/gear';
import { airframeDimensions } from '../render/geometry';
import {
  AIRCRAFT_REGISTRY, PLAYABLE_AIRCRAFT, TWIN_OTTER_ID,
  EXTRA_ID, F16_ID,
  withoutSize,
  J3_ID,
  PA18_ID,
  PA18_V2_ID,
  RANGER_ID,
  T28_ID,
  aircraftById,
  aircraftFamilies,
  familyVersions,
  type AircraftFamily,
} from '../data/aircraft/registry';
import {
  PART_IDS,
  composeAircraft,
  composedEntryOf,
  factoryParts,
  partOptions,
  type PartId,
  type PartSelection,
} from '../data/config/parts';
import { configurationEntryOf } from './configuration';
import { decimal, garageStats } from './garage-stats';
import { flapStops } from './input';

/** What the pilot has chosen: an airframe and one option of each of its parts. */
export interface SelectorState {
  readonly aircraftId: string;
  readonly parts: PartSelection;
}

/** The page opens on the factory Ranger 1220 (ADR-0004). */
export const DEFAULT_SELECTOR_STATE: SelectorState = withAircraft(RANGER_ID);

/** The airframe the state asks for. A factory one is the registry's own object. */
export function aircraftFor({ aircraftId, parts }: SelectorState): Aircraft {
  return composeAircraft(aircraftId, parts).aircraft;
}

/** An airframe with its factory parts; an unknown id is the registry's error. */
export function withAircraft(aircraftId: string): SelectorState {
  return { aircraftId, parts: factoryParts(aircraftId) };
}

/** Another version with every part it also takes, and its factory one for the rest. */
export function withVersion(state: SelectorState, aircraftId: string): SelectorState {
  const options = partOptions(aircraftId);
  const kept = PART_IDS.filter((part) => (options[part].options as readonly string[]).includes(state.parts[part]));
  return {
    aircraftId,
    parts: { ...factoryParts(aircraftId), ...Object.fromEntries(kept.map((part) => [part, state.parts[part]])) },
  };
}

/** The same airframe with one part changed. One it does not take is refused by `composeAircraft`. */
export function withPart(state: SelectorState, part: PartId, option: string): SelectorState {
  return {
    aircraftId: state.aircraftId,
    parts: composeAircraft(state.aircraftId, { ...state.parts, [part]: option }).parts,
  };
}

function isFactory({ aircraftId, parts }: SelectorState): boolean {
  const factory = factoryParts(aircraftId);
  return PART_IDS.every((part) => parts[part] === factory[part]);
}

/**
 * The state that describes an airframe already on screen, so the panel can follow a
 * change made elsewhere. One it does not know keeps the previous state.
 */
export function stateFor(aircraft: Aircraft, previous: SelectorState): SelectorState {
  const model = AIRCRAFT_REGISTRY.find((candidate) => candidate.aircraft === aircraft);
  if (model !== undefined) return withAircraft(model.id);
  const composed = composedEntryOf(aircraft);
  if (composed !== undefined) return { aircraftId: composed.baseId, parts: composed.parts };
  // One of the 1220's generated configurations, before anybody composed it.
  const generated = configurationEntryOf(aircraft);
  return generated === undefined ? previous : {
    aircraftId: RANGER_ID, parts: { ...factoryParts(RANGER_ID), ...generated.configuration.selection },
  };
}

/** One choice of a part, and what it does in the simulation. */
export interface PartOption {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
}

/** One row of the garage: a part with the options this airframe has for it. */
export interface PartGroup {
  readonly id: PartId;
  readonly label: string;
  readonly options: readonly PartOption[];
}

type PartTexts = { readonly [option: string]: Omit<PartOption, 'id'> };

/** The parts in the order the garage shows them, with a text for every option in the data. */
const PART_TEXTS: readonly { readonly id: PartId; readonly label: string; readonly options: PartTexts }[] = [
  { id: 'gear', label: 'Tren', options: {
    tricycle: { label: 'Triciclo', detail: 'Rueda de dirección en el morro. Dócil en la pista.' },
    conventional: { label: 'Rueda de cola', detail: 'En la pista exige corregir con el timón.' },
  } },
  { id: 'flaps', label: 'Flaps', options: {
    none: { label: 'Sin flaps', detail: 'El ala limpia, como sale de fábrica.' },
    kit: { label: 'Kit de flaps', detail: 'Se extienden poco a poco: levantan el morro y frenan el avión.' },
    factory: { label: 'Flaps de fábrica', detail: 'Esta versión ya los trae: levantan el morro y frenan el avión.' },
  } },
  { id: 'tanks', label: 'Depósitos', options: {
    none: { label: 'Sin depósitos', detail: 'El ala limpia, más ligera y rápida.' },
    tanks: { label: 'Dos bajo las alas', detail: 'Pesan un poco y frenan un poco. No llevan combustible.' },
  } },
  { id: 'structure', label: 'Estructura', options: {
    foam: { label: 'Espuma EPO', detail: 'El material de serie. Aguanta mejor los golpes.' },
    balsa: { label: 'Balsa', detail: 'Más ligera y ágil, pero aguanta menos golpes.' },
  } },
  { id: 'power', label: 'Motor', options: {
    electric: { label: 'Eléctrico', detail: 'Responde al instante. La batería pierde algo de fuerza al final.' },
    nitro: { label: 'Nitro', detail: 'Más fuerza y más peso. Gasta combustible, empuja en ralentí y tarda en acelerar.' },
  } },
];

const RADIAL: PartOption = {
  id: 'electric', label: 'Eléctrico con sonido radial', detail: 'Es el único motor de este avión: no se cambia.',
};

/**
 * The rows one airframe shows. A part with nothing to choose is still told when it is the
 * engine, or when another version of the same model does let the pilot choose it.
 */
export function partGroups(aircraftId: string): readonly PartGroup[] {
  const offered = partOptions(aircraftId);
  const siblings = familyVersions(aircraftId).map(({ id }) => partOptions(id));
  return PART_TEXTS
    .filter(({ id }) => id === 'power' || siblings.some((options) => options[id].configurable))
    .map(({ id, label, options }) => ({
      id, label,
      options: id === 'power' && !offered.power.configurable
        ? [onlyEngine(aircraftId)]
        : Object.entries(options)
          .filter(([option]) => (offered[id].options as readonly string[]).includes(option))
          .map(([option, text]) => ({ id: option, ...text })),
    }));
}

/** The engine of an airframe that comes with one and takes no other. */
function onlyEngine(aircraftId: string): PartOption {
  if (aircraftId === F16_ID) return { id: 'electric', label: 'Eléctrico', detail: 'El ventilador entubado tarda en subir de vueltas. Anticipa el gas.' };
  return aircraftById(aircraftId).aircraft.powerplant?.voice === 'radial' ? RADIAL
    : { id: 'electric', label: 'Eléctrico', detail: 'Esta versión solo lleva motor eléctrico, que responde al instante.' };
}

/** What each family is for, in a word. A family that is not listed shows its wing only. */
const FAMILY_ROLES: Readonly<Record<string, string>> = {
  ranger: 'Entrenador',
  [PA18_ID]: 'Clásico',
  [PA18_V2_ID]: 'Clásico',
  [EXTRA_ID]: 'Acrobacia',
  [F16_ID]: 'Jet eléctrico',
  [J3_ID]: 'Clásico',
  [T28_ID]: 'Warbird', [TWIN_OTTER_ID]: 'Bimotor',
  p51d: 'Warbird',
};

const BLADES: Readonly<Record<number, string>> = { 2: 'bipala', 3: 'tripala', 4: 'cuatripala' };

function wingPlacement(aircraft: Aircraft): string {
  const { wing, fuselageHeight } = airframeDimensions(aircraft);
  if (Math.abs(wing.midPlaneY) < .05 * fuselageHeight) return 'ala media';
  return wing.midPlaneY > 0 ? 'ala alta' : 'ala baja';
}

/** The features every aircraft can be read by, whether they can be changed or not. */
function features(aircraft: Aircraft): readonly string[] {
  const stops = flapStops(aircraft).length;
  const engine = aircraft.powerplant?.kind === 'nitro' ? 'Nitro' : 'Eléctrico';
  const wing = wingPlacement(aircraft);
  return [
    `${Math.round(1000 * aircraft.geometry.wingspan)} mm de envergadura`,
    wing[0]!.toUpperCase() + wing.slice(1),
    (aircraft.gear.layout === 'tricycle' ? 'Triciclo' : 'Rueda de cola') + (hasRetracts(aircraft) ? ', tren retráctil' : ''),
    aircraft.control.flaps === undefined ? 'Sin flaps' : `Flaps de ${stops} posiciones`,
    aircraft.prop.fan ? `EDF de ${Math.round(aircraft.prop.diameter * 1000)} mm, ${aircraft.prop.blades} palas` : `${engine}, hélice ${BLADES[aircraft.prop.blades] ?? `de ${aircraft.prop.blades} palas`}`,
    `Carga alar ${decimal(wingLoading(aircraft), 1)} kg/m²`,
  ];
}

/** What the garage writes over the aircraft. */
export interface GarageHeading {
  readonly name: string;
  readonly role: string;
  readonly position: number;
  readonly total: number;
}

/** The DOM half: draws the state and reports one choice at a time. */
export class SelectorPanel {
  private state: SelectorState;
  private locked = false;
  private readonly families: readonly AircraftFamily[] = aircraftFamilies(PLAYABLE_AIRCRAFT);
  /** The parts each airframe was left with, for the way back. */
  private readonly left = new Map<string, PartSelection>();
  /** The airframes whose parts the pilot chose himself: these take none from another version. */
  private readonly shaped = new Set<string>();
  /** The version each family was left on. */
  private readonly versions = new Map<string, string>();
  private buttons = new Map<string, HTMLButtonElement>();

  /** `onChange` says whether the pilot picked it here, or the page asked for it. */
  constructor(
    private readonly root: HTMLElement,
    initial: SelectorState,
    private readonly onChange: (state: SelectorState, aircraft: Aircraft, own: boolean) => void,
  ) {
    this.state = initial;
    this.render();
  }

  get choice(): SelectorState { return this.state; }

  get isLocked(): boolean { return this.locked; }

  get heading(): GarageHeading {
    const family = this.family;
    const wing = wingPlacement(aircraftFor(this.state));
    const role = FAMILY_ROLES[family.id];
    return {
      // The size is among the features, and in the version row of a family with several.
      name: withoutSize(family.label),
      role: role === undefined ? wing[0]!.toUpperCase() + wing.slice(1) : `${role} · ${wing}`,
      position: this.families.indexOf(family) + 1,
      total: this.families.length,
    };
  }

  /** Follow an airframe changed elsewhere. Reports nothing. */
  follow(aircraft: Aircraft): void {
    this.state = stateFor(aircraft, this.state);
    this.render();
  }

  setLocked(locked: boolean): void {
    this.locked = locked;
    this.render();
  }

  /** Choose an airframe, as a click would: as it was left, or with what the present version shares. */
  chooseAircraft(aircraftId: string): void {
    if (aircraftId === PA18_ID) aircraftId = PA18_V2_ID;
    const left = this.left.get(aircraftId);
    const sibling = this.family.versions.some(({ id }) => id === aircraftId);
    this.pick(left !== undefined && (!sibling || this.shaped.has(aircraftId)) ? { aircraftId, parts: left }
      : sibling ? withVersion(this.state, aircraftId) : withAircraft(aircraftId));
  }

  /** The previous or next family, wrapping round, in the version it was left on. */
  step(direction: 1 | -1): void {
    const count = this.families.length;
    const next = this.families[(this.families.indexOf(this.family) + direction + count) % count]!;
    // A family opens on the version registered first, whatever its size.
    const first = AIRCRAFT_REGISTRY.find((entry) => next.versions.includes(entry))!;
    this.chooseAircraft(this.versions.get(next.id) ?? first.id);
  }

  /** Put a state on the aircraft for the page: a lesson, a room, or the pilot's own back after one. */
  choose(next: SelectorState): void {
    this.settle(next, false);
  }

  private pick(next: SelectorState): void {
    if (this.locked) return;
    this.left.set(next.aircraftId, next.parts);
    this.settle(next, true);
    this.versions.set(this.family.id, next.aircraftId);
  }

  private pickParts(next: SelectorState): void {
    if (this.locked) return;
    this.shaped.add(next.aircraftId);
    this.pick(next);
  }

  private get family(): AircraftFamily {
    return this.families.find(({ versions }) => versions.some(({ id }) => id === this.state.aircraftId))!;
  }

  private settle(next: SelectorState, own: boolean): void {
    if (this.locked) return;
    this.state = next;
    this.render();
    this.onChange(next, aircraftFor(next), own);
  }

  private button(key: string, label: string, pressed: boolean | undefined, pick: () => void): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = this.locked;
    button.textContent = label;
    if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed));
    // The mouse leaves the focus where it was, so the arrow keys keep changing aircraft.
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      if (!pressed) pick();
    });
    this.buttons.set(key, button);
    return button;
  }

  private box(className: string, ...content: (HTMLElement | string)[]): HTMLElement {
    const element = document.createElement('div');
    element.className = className;
    if (typeof content[0] === 'string') element.textContent = content[0];
    else element.append(...content as HTMLElement[]);
    return element;
  }

  private group(id: string, label: string, detail: string | undefined, options: HTMLElement[]): HTMLElement {
    const row = this.box('garage-options', ...options);
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    const group = this.box('garage-group', this.box('garage-label', label), row);
    group.setAttribute('data-part', id);
    if (detail !== undefined) group.append(this.box('garage-note', detail));
    return group;
  }

  private stats(aircraft: Aircraft): HTMLElement {
    const standard = aircraftById(this.state.aircraftId).aircraft;
    const rows = garageStats(aircraft, standard).map((stat) => {
      const row = this.box('garage-stat', this.box('garage-stat__label', stat.label),
        this.box('garage-stat__value', stat.value));
      if (stat.difference !== undefined) row.append(this.box('garage-stat__difference', stat.difference));
      const bar = this.box('garage-stat__bar', this.box(''));
      bar.setAttribute('aria-hidden', 'true');
      bar.setAttribute('style', `--value:${(100 * stat.ratio).toFixed(1)}%`);
      row.append(bar);
      return row;
    });
    const stats = this.box('garage-stats', ...rows);
    stats.setAttribute('role', 'group');
    stats.setAttribute('aria-label', 'Estadísticas');
    return stats;
  }

  private render(): void {
    const held = [...this.buttons].find(([, button]) => button === document.activeElement)?.[0];
    this.buttons = new Map();
    const { aircraftId } = this.state;
    const aircraft = aircraftFor(this.state);
    const rows: HTMLElement[] = [];

    const { versions } = this.family;
    if (versions.length > 1) {
      rows.push(this.group('version', 'Versión', undefined, versions.map((entry) =>
        this.button(`version/${entry.id}`, entry.version ?? entry.label, entry.id === aircraftId,
          () => this.chooseAircraft(entry.id)))));
    }
    for (const { id, label, options } of partGroups(aircraftId)) {
      const selected = this.state.parts[id];
      rows.push(this.group(id, label, options.find((option) => option.id === selected)?.detail,
        options.length === 1 ? [this.box('garage-fixed', options[0]!.label)]
          : options.map((option) => this.button(`${id}/${option.id}`, option.label, option.id === selected,
            () => this.pickParts(withPart(this.state, id, option.id))))));
    }
    const notes: HTMLElement[] = [this.box('garage-facts', features(aircraft).join(' · '))];
    if (this.locked) notes.push(this.box('garage-note', 'En las salas y las lecciones el avión no cambia y lleva las piezas de serie.'));
    if (!isFactory(this.state)) {
      rows.push(this.box('garage-standard', this.button('standard', 'Volver a las piezas de serie', undefined,
        () => this.pickParts(withAircraft(aircraftId)))));
    }
    this.root.replaceChildren(this.stats(aircraft),
      this.box('garage-parts', ...rows, this.box('garage-notes', ...notes)));
    if (held !== undefined) this.buttons.get(held)?.focus({ preventScroll: true });
  }
}
