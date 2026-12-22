/**
 * The aircraft selector (M4, S6): choose the model, and for the Ranger choose each
 * axis of its generated configuration separately.
 *
 * The half that decides is pure — `SelectorState` and the functions on it — so the
 * choices can be tested in Node. `SelectorPanel` is the few lines of DOM that draw
 * the state and report a click. Both read only what the data side publishes
 * (L4 of `odd/tasks/aircraft-configurations.md`): the registry's aircraft, the
 * axes with their items, the eight configurations and the values derived from each.
 * Nothing here re-derives a number or keeps a list of its own.
 *
 * Only the Ranger has variants: the Cub is a fixed airframe, and its panel says so
 * instead of showing axes that would do nothing. The Ranger's selection is
 * remembered while the Cub is flown, so going back finds the variant just left.
 */

import { stallSpeed, wingLoading, type Aircraft } from '../core/aircraft';
import {
  AIRCRAFT_REGISTRY,
  PA18_ID,
  T28_ID,
  J3_ID,
  RANGER_ID,
  aircraftById,
  type AircraftEntry,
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

/** The airframe the state asks for: a configuration of the Ranger, or the Cub as is. */
export function aircraftFor(state: SelectorState): Aircraft {
  return configurationOf(state)?.aircraft ?? aircraftById(state.aircraftId).aircraft;
}

/** The same state on another model; the Ranger's selection is kept for the way back. */
export function withAircraft(state: SelectorState, aircraftId: string): SelectorState {
  aircraftById(aircraftId);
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

const axisNames: Record<AxisId, string> = {
  structure: 'Estructura', power: 'Motor', gear: 'Tren',
};

const itemText: Record<Selection[AxisId], [label: string, detail: string]> = {
  foam: ['Espuma EPO', 'El material del Ranger de serie.'],
  balsa: ['Balsa', 'Menos masa y resistencia aerodinámica. Tolera menos daño.'],
  electric: ['Eléctrico', 'Respuesta rápida al acelerador.'],
  nitro: ['Nitro', 'Dos tiempos con una respuesta más lenta al acelerador.'],
  tricycle: ['Triciclo', 'Rueda de dirección en el morro.'],
  conventional: ['Rueda de cola', 'Tren principal adelantado y rueda de dirección en la cola.'],
};

/** The DOM half: draws the state and reports one choice at a time. */
export class SelectorPanel {
  private state: SelectorState;
  private locked = false;

  constructor(
    private readonly root: HTMLElement,
    initial: SelectorState,
    private readonly onChange: (state: SelectorState, aircraft: Aircraft) => void,
    private readonly language: 'en' | 'es' = 'en',
  ) {
    this.state = initial;
    this.render();
  }

  /** The model as the registry knows it, for labels. */
  get model(): AircraftEntry {
    return aircraftById(this.state.aircraftId);
  }

  /** Follow an airframe changed elsewhere (the `M` key). Reports nothing. */
  follow(aircraft: Aircraft): void {
    this.state = stateFor(aircraft, this.state);
    this.render();
  }

  get choice(): SelectorState { return this.state; }

  setLocked(locked: boolean): void {
    this.locked = locked;
    this.render();
  }

  /** Choose a model, as a click would. */
  chooseAircraft(aircraftId: string): void {
    this.choose(withAircraft(this.state, aircraftId));
  }

  choose(next: SelectorState): void {
    if (this.locked) return;
    this.state = next;
    this.render();
    this.onChange(next, aircraftFor(next));
  }

  private button(label: string, pressed: boolean, title: string, pick: () => void): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.disabled = this.locked;
    button.textContent = label;
    button.title = title;
    button.setAttribute('aria-pressed', String(pressed));
    // A focused button would take Space and Enter from the stick: the click
    // changes the airframe and the page keeps flying on the keys.
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => {
      button.blur();
      if (!pressed) pick();
    });
    return button;
  }

  private line(label: string, ...content: HTMLElement[]): HTMLElement {
    const row = document.createElement('div');
    row.className = 'selector__row';
    const name = document.createElement('span');
    name.className = 'selector__label';
    name.textContent = label;
    row.append(name, ...content);
    return row;
  }

  private text(className: string, value: string): HTMLElement {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = value;
    return element;
  }

  private render(): void {
    const es = this.language === 'es';
    const parts: HTMLElement[] = [this.text('selector__title', es ? 'Elige un avión' : 'Aircraft')];
    const models = document.createElement('span');
    models.className = 'selector__choices';
    for (const entry of AIRCRAFT_REGISTRY) {
      models.append(
        this.button(entry.label, entry.id === this.state.aircraftId, entry.label, () =>
          this.chooseAircraft(entry.id),
        ),
      );
    }
    parts.push(this.line(es ? 'Modelo' : 'Model', models));

    const configuration = configurationOf(this.state);
    if (configuration === undefined) {
      const fixed = this.state.aircraftId === PA18_ID
        ? 'Configuración fija con rueda de cola y flaps de tres posiciones.'
        : this.state.aircraftId === T28_ID
          ? 'Ala baja, flaps y tren triciclo fijo extendido.'
        : this.state.aircraftId === J3_ID
          ? 'Configuración fija con ala alta, sin flaps y con rueda de cola.'
          : 'Configuración fija: ala baja, sin flaps y tren de cola.';
      parts.push(this.text('selector__note', es
        ? fixed
        : 'A fixed airframe: no variants to choose.'));
    } else {
      for (const axis of AXES) {
        const choices = document.createElement('span');
        choices.className = 'selector__choices';
        for (const item of axis.items) {
          const [label, summary] = es ? itemText[item.id as Selection[AxisId]] : [item.label, item.summary];
          choices.append(
            this.button(
              label,
              item.id === this.state.selection[axis.id],
              summary,
              () => this.choose(withAxisItem(this.state, axis.id, item.id)),
            ),
          );
        }
        parts.push(this.line(es ? axisNames[axis.id] : axis.label, choices));
      }
      const { wingLoading, stallSpeed } = configuration.derived;
      if (!es) parts.push(
        this.text(
          'selector__derived',
          `${wingLoading.toFixed(1)} kg/m\u00b2   stall ${stallSpeed.toFixed(1)} m/s`,
        ),
      );
      if (!es) for (const note of unmodelledNotes(this.state)) {
        parts.push(this.text('selector__note', `not modelled \u2014 ${note}`));
      }
    }
    if (es) {
      const aircraft = aircraftFor(this.state);
      const mass = Math.round(1000 * aircraft.mass.allUpMass);
      const span = Math.round(1000 * aircraft.geometry.wingspan);
      const speed = Math.round(stallSpeed(aircraft) * 3.6);
      parts.push(this.text('selector__derived',
        `${span} mm · ${mass} g · ${wingLoading(aircraft).toFixed(1)} kg/m² · Pérdida ≈ ${speed} km/h`));
      const { structure, power } = this.state.selection;
      if (configuration && structure === 'balsa') {
        parts.push(this.text('selector__note', 'La balsa conserva la rigidez del ala de espuma en la simulación.'));
      }
      if (configuration && power === 'nitro') {
        parts.push(this.text('selector__note', 'El nitro conserva la masa y el centro de gravedad durante el vuelo.'));
      }
      parts.push(this.text('selector__note', this.locked
        ? 'La lección usa el Ranger de serie.'
        : 'Cada cambio reinicia el vuelo en la pista.'));
      if (configuration?.configuration !== DEFAULT_CONFIGURATION) {
        parts.push(this.button('Volver al Ranger de serie', false, 'Espuma EPO, motor eléctrico y tren triciclo',
          () => this.choose(DEFAULT_SELECTOR_STATE)));
      }
    }
    this.root.replaceChildren(...parts);
  }
}
