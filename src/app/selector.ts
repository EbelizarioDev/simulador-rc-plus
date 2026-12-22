/**
 * The garage's choices (M4, S5/S6): the aircraft, its version and its parts.
 *
 * The half that decides is pure — `SelectorState`, the functions on it and the data
 * list of part groups — so the choices can be tested in Node. `SelectorPanel` is the
 * few lines of DOM that draw the statistics and the parts and report a click. Both
 * read only what the data side publishes (L4 of `odd/tasks/aircraft-configurations.md`):
 * the registry's families, the eight configurations and the flight model's own figures.
 *
 * An aircraft without listed parts is shown with its fixed features. The Ranger's
 * parts and the last version seen of each family are remembered while another
 * aircraft is looked at.
 */

import { wingLoading, type Aircraft } from '../core/aircraft';
import { airframeDimensions } from '../render/geometry';
import {
  AIRCRAFT_REGISTRY,
  EXTRA_ID,
  J3_ID,
  PA18_ID,
  RANGER_ID,
  T28_ID,
  aircraftById,
  aircraftFamilies,
  type AircraftEntry,
  type AircraftFamily,
} from '../data/aircraft/registry';
import {
  AXES,
  AXIS_ITEM_IDS,
  CONFIGURATION_ENTRIES,
  DEFAULT_CONFIGURATION,
  type AxisId,
  type ConfigurationEntry,
  type Selection,
} from '../data/config';
import { configurationEntryOf } from './configuration';
import { decimal, garageStats } from './garage-stats';
import { flapStops } from './input';

/** What the owner has chosen: a model and, for the Ranger, one item per axis. */
export interface SelectorState {
  readonly aircraftId: string;
  readonly selection: Selection;
}

/** The page opens on the Ranger in its default configuration (ADR-0004). */
export const DEFAULT_SELECTOR_STATE: SelectorState = {
  aircraftId: RANGER_ID,
  selection: DEFAULT_CONFIGURATION.selection,
};

/** Whether this model has variants to choose among. Only the Ranger does. */
export function hasVariants(state: SelectorState): boolean {
  return state.aircraftId === RANGER_ID;
}

function entryForSelection(selection: Selection): ConfigurationEntry {
  const found = CONFIGURATION_ENTRIES.find(
    (entry) =>
      entry.configuration.selection.structure === selection.structure &&
      entry.configuration.selection.power === selection.power &&
      entry.configuration.selection.gear === selection.gear,
  );
  if (found === undefined) {
    throw new Error(
      `no generated configuration for ${selection.structure} / ${selection.power} / ${selection.gear}`,
    );
  }
  return found;
}

/** The configuration behind the state, or `undefined` for a model without variants. */
export function configurationOf(state: SelectorState): ConfigurationEntry | undefined {
  return hasVariants(state) ? entryForSelection(state.selection) : undefined;
}

/** An entry of the list the garage was given; an id in no list is the registry's error. */
function entryIn(entries: readonly AircraftEntry[], id: string): AircraftEntry {
  return entries.find((entry) => entry.id === id) ?? aircraftById(id);
}

/** The airframe the state asks for: a configuration of the Ranger, or the aircraft as is. */
export function aircraftFor(
  state: SelectorState,
  entries: readonly AircraftEntry[] = AIRCRAFT_REGISTRY,
): Aircraft {
  return configurationOf(state)?.aircraft ?? entryIn(entries, state.aircraftId).aircraft;
}

/** The same state on another model; the Ranger's selection is kept for the way back. */
export function withAircraft(
  state: SelectorState,
  aircraftId: string,
  entries: readonly AircraftEntry[] = AIRCRAFT_REGISTRY,
): SelectorState {
  entryIn(entries, aircraftId);
  return { aircraftId, selection: state.selection };
}

/** The same state with one axis set to one of its items; an unknown item is an error. */
export function withAxisItem(
  state: SelectorState,
  axis: AxisId,
  itemId: string,
): SelectorState {
  if (!AXIS_ITEM_IDS[axis].includes(itemId)) {
    throw new Error(`axis "${axis}" has no item "${itemId}"; it has ${AXIS_ITEM_IDS[axis].join(', ')}`);
  }
  return { ...state, selection: { ...state.selection, [axis]: itemId } as Selection };
}

/**
 * The state that describes an airframe already on screen — a configuration of the
 * Ranger, the registry's own Ranger (the default configuration), or the Cub — so
 * the panel can follow a change made elsewhere. An airframe it does not know keeps
 * the previous state.
 */
export function stateFor(aircraft: Aircraft, previous: SelectorState): SelectorState {
  const entry = configurationEntryOf(aircraft);
  if (entry !== undefined) {
    return { aircraftId: RANGER_ID, selection: entry.configuration.selection };
  }
  const model = AIRCRAFT_REGISTRY.find((candidate) => candidate.aircraft === aircraft);
  return model === undefined ? previous : withAircraft(previous, model.id);
}

/** Every item the selected configuration cannot model, as the data files record them. */
export function unmodelledNotes(state: SelectorState): readonly string[] {
  if (!hasVariants(state)) {
    return [];
  }
  return AXES.flatMap((axis) =>
    axis.items
      .filter((item) => item.id === state.selection[axis.id])
      .flatMap((item) => (item.unmodelled ?? []).map((note) => `${item.label}: ${note.what}`)),
  );
}

/** One choice of a part, and what it honestly does in the simulation today. */
export interface PartOption {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
}

/** One row of the garage: a part with its options, on the airframes that have it. */
export interface PartGroup {
  readonly id: string;
  readonly label: string;
  readonly aircraft: readonly string[];
  readonly options: readonly PartOption[];
  selected(state: SelectorState): string;
  choose(state: SelectorState, optionId: string): SelectorState;
}

/** A part that is one axis of the generated configurations. */
function axisPart(axis: AxisId, label: string, options: readonly PartOption[]): PartGroup {
  return {
    id: axis,
    label,
    aircraft: [RANGER_ID],
    options,
    selected: (state) => state.selection[axis],
    choose: (state, optionId) => withAxisItem(state, axis, optionId),
  };
}

/** Every part of every aircraft, in the order the garage shows them. A new part is a row here. */
const PART_GROUPS: readonly PartGroup[] = [
  axisPart('gear', 'Tren', [
    { id: 'tricycle', label: 'Triciclo', detail: 'Rueda de dirección en el morro. El más dócil en la pista.' },
    { id: 'conventional', label: 'Rueda de cola', detail: 'Rueda pequeña atrás. En la pista exige corregir con el timón.' },
  ]),
  axisPart('structure', 'Estructura', [
    { id: 'foam', label: 'Espuma EPO', detail: 'El material de serie.' },
    { id: 'balsa', label: 'Balsa', detail: 'Más ligera y con menos resistencia al aire, pero aguanta menos golpes. La rigidez del ala no se simula.' },
  ]),
  axisPart('power', 'Motor', [
    { id: 'electric', label: 'Eléctrico', detail: 'El motor de serie. Responde casi al instante.' },
    { id: 'nitro', label: 'Nitro', detail: 'Por ahora solo tarda más en responder al acelerador. La fuerza y el peso no cambian y no gasta combustible.' },
  ]),
];

/** The parts one airframe offers; none is an aircraft flown as it comes. */
export function partGroups(aircraftId: string): readonly PartGroup[] {
  return PART_GROUPS.filter(({ aircraft }) => aircraft.includes(aircraftId));
}

/** What each family is for, in a word. A family that is not listed shows its wing only. */
const FAMILY_ROLES: Readonly<Record<string, string>> = {
  ranger: 'Entrenador',
  [PA18_ID]: 'Clásico',
  [EXTRA_ID]: 'Acrobacia',
  [J3_ID]: 'Clásico',
  [T28_ID]: 'Warbird',
};

const BLADES: Readonly<Record<number, string>> = { 2: 'bipala', 3: 'tripala' };

function wingPlacement(aircraft: Aircraft): string {
  return airframeDimensions(aircraft).wing.midPlaneY > 0 ? 'ala alta' : 'ala baja';
}

/** The features every aircraft can be read by, whether they can be changed or not. */
function features(state: SelectorState, aircraft: Aircraft): readonly string[] {
  const stops = flapStops(aircraft).length;
  // Every airframe in the registry has an electric motor; a configuration can replace it.
  const engine = hasVariants(state) && state.selection.power === 'nitro' ? 'Nitro' : 'Eléctrico';
  const wing = wingPlacement(aircraft);
  return [
    `${Math.round(1000 * aircraft.geometry.wingspan)} mm de envergadura`,
    wing[0]!.toUpperCase() + wing.slice(1),
    aircraft.gear.layout === 'tricycle' ? 'Triciclo' : 'Rueda de cola',
    aircraft.control.flaps === undefined ? 'Sin flaps' : `Flaps de ${stops} posiciones`,
    `${engine}, hélice ${BLADES[aircraft.prop.blades] ?? `de ${aircraft.prop.blades} palas`}`,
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
  private readonly families: readonly AircraftFamily[];
  /** The version each family was left on, for the way back. */
  private readonly versions = new Map<string, string>();
  private buttons = new Map<string, HTMLButtonElement>();

  constructor(
    private readonly root: HTMLElement,
    initial: SelectorState,
    private readonly onChange: (state: SelectorState, aircraft: Aircraft) => void,
    private readonly entries: readonly AircraftEntry[] = AIRCRAFT_REGISTRY,
  ) {
    this.families = aircraftFamilies(entries);
    this.state = initial;
    this.render();
  }

  get choice(): SelectorState { return this.state; }

  get isLocked(): boolean { return this.locked; }

  get heading(): GarageHeading {
    const family = this.family;
    const wing = wingPlacement(aircraftFor(this.state, this.entries));
    const role = FAMILY_ROLES[family.id];
    return {
      // The size is among the features, and in the version row of a family with several.
      name: family.label.replace(/[\s·]*\d{3,4}(?: mm)?$/, ''),
      role: role === undefined ? wing[0]!.toUpperCase() + wing.slice(1) : `${role} · ${wing}`,
      position: this.families.indexOf(family) + 1,
      total: this.families.length,
    };
  }

  /** Follow an airframe changed elsewhere. Reports nothing. */
  follow(aircraft: Aircraft): void {
    this.settle(stateFor(aircraft, this.state));
  }

  setLocked(locked: boolean): void {
    this.locked = locked;
    this.render();
  }

  /** Choose a model, as a click would. */
  chooseAircraft(aircraftId: string): void {
    this.choose(withAircraft(this.state, aircraftId, this.entries));
  }

  /** The previous or next family, wrapping round, in the version it was left on. */
  step(direction: 1 | -1): void {
    const count = this.families.length;
    const next = this.families[(this.families.indexOf(this.family) + direction + count) % count]!;
    // A family opens on the version registered first, whatever its size.
    const first = this.entries.find((entry) => next.versions.includes(entry))!;
    this.chooseAircraft(this.versions.get(next.id) ?? first.id);
  }

  choose(next: SelectorState): void {
    if (this.locked) return;
    this.settle(next);
    this.onChange(next, aircraftFor(next, this.entries));
  }

  private get family(): AircraftFamily {
    return this.families.find(({ versions }) => versions.some(({ id }) => id === this.state.aircraftId))!;
  }

  private settle(next: SelectorState): void {
    this.state = next;
    this.versions.set(this.family.id, next.aircraftId);
    this.render();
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
    const standard = entryIn(this.entries, this.state.aircraftId).aircraft;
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
    const aircraft = aircraftFor(this.state, this.entries);
    const parts: HTMLElement[] = [];

    const { versions } = this.family;
    if (versions.length > 1) {
      parts.push(this.group('version', 'Versión', undefined, versions.map((entry) =>
        this.button(`version/${entry.id}`, entry.version ?? entry.label, entry.id === aircraftId,
          () => this.chooseAircraft(entry.id)))));
    }
    const groups = partGroups(aircraftId);
    for (const group of groups) {
      const selected = group.selected(this.state);
      parts.push(this.group(group.id, group.label, group.options.find(({ id }) => id === selected)?.detail,
        group.options.map((option) => this.button(`${group.id}/${option.id}`, option.label, option.id === selected,
          () => this.choose(group.choose(this.state, option.id))))));
    }
    const facts = this.box('garage-facts', features(this.state, aircraft).join(' · '));
    const notes: HTMLElement[] = [facts];
    if (groups.length === 0) {
      notes.push(this.box('garage-note', versions.length > 1
        ? 'Las piezas de esta versión todavía no están disponibles.'
        : 'Este avión todavía no tiene piezas para cambiar.'));
    }
    if (this.locked) notes.push(this.box('garage-note', 'En las salas y las lecciones se vuela el Ranger de serie.'));
    const configuration = configurationOf(this.state)?.configuration;
    if (configuration !== undefined && configuration !== DEFAULT_CONFIGURATION) {
      notes.push(this.button('standard', 'Volver al Ranger de serie', undefined,
        () => this.choose({ ...this.state, selection: DEFAULT_CONFIGURATION.selection })));
    }
    this.root.replaceChildren(this.stats(aircraft),
      this.box('garage-parts', ...parts, this.box('garage-notes', ...notes)));
    if (held !== undefined) this.buttons.get(held)?.focus({ preventScroll: true });
  }
}
