/**
 * Parts as pieces that go on any airframe that takes them (S7, S10 of `odd/tasks/selector-y-piezas.md`).
 *
 * `parts.json` says which airframes take which parts. This file knows how to fit each kind, and names no
 * aircraft: adding parts to another one is adding an entry there. A composed aircraft goes through
 * `validateAircraft` like every other, and it is built once per selection, so two callers that ask for
 * the same thing get the same object.
 *
 * The factory selection is the registry's own airframe, and a 1220 without the flap kit is the matching
 * one of the eight generated configurations, by identity in both cases.
 */

import { hasFlaps, validateAircraft, type Aircraft } from '../../core/aircraft';
import { AIRCRAFT_REGISTRY, RANGER_ID, aircraftById, aircraftPayload } from '../aircraft/registry';
import { AXES, configurationEntry } from './index';
import {
  AXIS_ITEM_IDS, appendAssumptions, checkPayload, derivedValuesOf, keepEnginePull, layerItem, weighPoints,
  type Configuration, type ConfigurationDerivedValues, type GearItemId, type PowerItemId, type StructureItemId,
} from './deltas';
import { applyPowerplant, availablePowerplants, factoryPowerplant } from './powerplants';
import data from './parts.json' with { type: 'json' };

export type FlapFit = 'none' | 'factory' | 'kit';
/** A pair of dummy drop tanks under the wing. */
export type TankFit = 'none' | 'tanks';

/** One choice of each part. */
export interface PartSelection {
  readonly structure: StructureItemId;
  readonly power: PowerItemId;
  readonly gear: GearItemId;
  readonly flaps: FlapFit;
  readonly tanks: TankFit;
}
export type PartId = keyof PartSelection;
export const PART_IDS: readonly PartId[] = ['structure', 'power', 'gear', 'flaps', 'tanks'];

/** What an airframe can be given for one part, factory choice included. */
export interface PartOptions<P extends PartId = PartId> {
  readonly options: readonly PartSelection[P][];
  readonly factory: PartSelection[P];
  /** False when there is nothing to choose. */
  readonly configurable: boolean;
}

export interface ComposedAircraft {
  /** Stable: the airframe's id, and for a changed one the selection after it. */
  readonly id: string;
  readonly baseId: string;
  readonly parts: PartSelection;
  readonly aircraft: Aircraft;
  readonly derived: ConfigurationDerivedValues;
  /** The structure's damage tolerance against foam: `thresholdScale` of `stepWithDamage`. */
  readonly damageThresholdProxy: number;
  /** The same selection in the shape the HUD and the recorder already read. */
  readonly configuration: Configuration;
}

interface TailWheel {
  readonly mainWheelArmAheadOfCg: number;
  readonly tailWheelArmBehindCg: number;
  readonly tailWheelRadius: number;
  readonly tailWheelAxleHeightBelowCg: number;
  readonly assumption: string;
}
interface FlapKit {
  readonly massKg: number;
  readonly massBasis: string;
  /** Where each half of that mass sits, from the CG, on the right wing. */
  readonly massAt: { readonly x: number; readonly y: number; readonly z: number };
  readonly controlSurfaceChordM: number;
  readonly spanwiseFraction: number;
  readonly settingsMm: { readonly takeoff: number; readonly landing: number };
  readonly assumption: string;
}
interface TankKit {
  /** Both tanks and their pylons. */
  readonly massKg: number;
  /** Added to CD0. */
  readonly cd0: number;
  /** Where each one hangs, from the CG, on the right wing. */
  readonly massAt: { readonly x: number; readonly y: number; readonly z: number };
  readonly assumption: string;
}
interface Offer {
  readonly structure: readonly StructureItemId[];
  readonly gear: { readonly factory: GearItemId; readonly conventional?: TailWheel | 'axis' };
  readonly flaps: { readonly factory: FlapFit; readonly kit?: FlapKit };
  readonly tanks?: TankKit;
}
type Payload = Record<string, unknown>;

const OFFERS = data.airframes as unknown as Readonly<Record<string, Offer>>;

function refuse(message: string): never {
  throw new Error(`invalid aircraft parts: ${message}`);
}

/** The choices of an airframe `parts.json` does not list: what it left the factory with. */
function stockOffer(baseId: string): Offer {
  const { aircraft } = aircraftById(baseId);
  return {
    structure: ['foam'],
    gear: { factory: aircraft.gear.layout === 'taildragger' ? 'conventional' : 'tricycle' },
    flaps: { factory: hasFlaps(aircraft) ? 'factory' : 'none' },
  };
}

/** Every part of an airframe with its options, the factory one first. */
export function partOptions(baseId: string): { readonly [P in PartId]: PartOptions<P> } {
  aircraftById(baseId);
  const offer = OFFERS[baseId] ?? stockOffer(baseId);
  const engine = factoryPowerplant(baseId);
  const list = <T,>(options: readonly T[]) => ({
    options, factory: options[0] as T, configurable: options.length > 1,
  });
  return {
    structure: list(offer.structure),
    power: list<PowerItemId>([engine, ...availablePowerplants(baseId).filter((power) => power !== engine)]),
    gear: list<GearItemId>(offer.gear.conventional ? [offer.gear.factory, 'conventional'] : [offer.gear.factory]),
    flaps: list<FlapFit>(offer.flaps.kit ? [offer.flaps.factory, 'kit'] : [offer.flaps.factory]),
    tanks: list<TankFit>(offer.tanks ? ['none', 'tanks'] : ['none']),
  };
}

/** What an airframe leaves the factory with. */
export function factoryParts(baseId: string): PartSelection {
  const options = partOptions(baseId);
  return {
    structure: options.structure.factory, power: options.power.factory,
    gear: options.gear.factory, flaps: options.flaps.factory, tanks: options.tanks.factory,
  };
}

/** One item of one axis, from the files the eight configurations use. */
function axisItem(axis: 'structure' | 'power' | 'gear', id: string) {
  const item = AXES.find((candidate) => candidate.id === axis)?.items.find((candidate) => candidate.id === id);
  if (item === undefined) refuse(`axis "${axis}" has no item "${id}"; it has ${AXIS_ITEM_IDS[axis].join(', ')}`);
  return item;
}

/** Take the nose leg off, move the main legs ahead of the CG and put a wheel under the tail. */
function fitTailWheel(payload: Payload, wheel: TailWheel): void {
  const { mainWheelArmBehindCg, noseWheelArmAheadOfCg, noseGearBox, ...kept } = payload.gear as Payload;
  void mainWheelArmBehindCg; void noseWheelArmAheadOfCg; void noseGearBox;
  const { assumption, ...stations } = wheel;
  payload.gear = { ...kept, ...stations, layout: 'taildragger' };
  appendAssumptions(payload, new Set(['gear']), assumption);
}

/** Declare the flap group and add the kit's own mass, half on each wing. */
function fitFlapKit(payload: Payload, kit: FlapKit): void {
  const { massKg, massBasis, massAt: { x, y, z }, assumption, ...flaps } = kit;
  (payload.control as Payload).flaps = { provenance: 'estimated', assumption, ...flaps };
  const points = payload.pointMasses as { items: unknown[] };
  points.items.push(
    { label: 'flapKitLeft', mass: massKg / 2, offset: { x, y: -y, z } },
    { label: 'flapKitRight', mass: massKg / 2, offset: { x, y, z } },
  );
  weighPoints(payload);
  appendAssumptions(payload, new Set(['mass', 'pointMasses', 'thrust']),
    `FLAP KIT, provisional: ${massBasis} The motor keeps its pull, and the battery moves to keep the CG at its station.`);
}

/** The point mass that says an airframe carries drop tanks: the drawing reads it too. */
export const TANK_LABEL = 'dropTank';

/** Hang the tanks: their weight where they are and their drag on the whole airframe. */
function fitTanks(payload: Payload, { massKg, cd0, massAt: { x, y, z }, assumption }: TankKit): void {
  const points = payload.pointMasses as { items: unknown[] };
  points.items.push(
    { label: `${TANK_LABEL}Left`, mass: massKg / 2, offset: { x, y: -y, z } },
    { label: `${TANK_LABEL}Right`, mass: massKg / 2, offset: { x, y, z } },
  );
  (payload.drag as { cd0: number }).cd0 += cd0;
  weighPoints(payload);
  appendAssumptions(payload, new Set(['mass', 'pointMasses', 'thrust', 'drag']), assumption);
}

/**
 * Put the engine on last, over the finished airframe.
 *
 * `applyPowerplant` states the pull as a ratio to the stock airframe's weight. The engine is the same one
 * whatever it is bolted to, so on a lighter or heavier airframe the ratio is restated for the same newtons.
 */
function fitPowerplant(baseId: string, payload: Payload, power: PowerItemId): Payload {
  const fitted = applyPowerplant(baseId, payload, power) as Payload;
  keepEnginePull(fitted, (aircraftPayload(baseId) as { mass: { allUpMass: number } }).mass.allUpMass);
  return fitted;
}

const composed = new Map<string, ComposedAircraft>();

/**
 * An airframe with the parts asked for. Any part left out is the factory's. A part the airframe does not
 * take is refused by name.
 */
export function composeAircraft(baseId: string, wanted: Partial<PartSelection> = {}): ComposedAircraft {
  const entry = aircraftById(baseId);
  const options = partOptions(baseId);
  const factory = factoryParts(baseId);
  const parts: PartSelection = { ...factory, ...wanted };
  for (const part of PART_IDS) {
    if (!(options[part].options as readonly string[]).includes(parts[part])) {
      refuse(`"${baseId}" does not take ${part} "${parts[part]}"; it takes ${options[part].options.join(', ')}`);
    }
  }
  const stock = PART_IDS.every((part) => parts[part] === factory[part]);
  const axes = `${parts.structure}-${parts.power}-${parts.gear}`;
  const id = stock ? baseId : `${baseId}:${axes}${parts.flaps === factory.flaps ? '' : `-${parts.flaps}`}${parts.tanks === factory.tanks ? '' : `-${parts.tanks}`}`;
  const known = composed.get(id);
  if (known !== undefined) return known;

  const items = [axisItem('structure', parts.structure), axisItem('power', parts.power), axisItem('gear', parts.gear)];
  const generated = baseId === RANGER_ID && parts.flaps === factory.flaps ? configurationEntry(axes) : undefined;
  const aircraft = stock ? entry.aircraft : generated?.aircraft ?? build(aircraftPayload(baseId), baseId, parts);
  const result: ComposedAircraft = Object.freeze({
    id, baseId, parts: Object.freeze(parts), aircraft,
    derived: generated?.derived ?? derivedValuesOf(aircraft),
    damageThresholdProxy: items[0]!.damageThresholdProxy?.value ?? 1,
    configuration: generated?.configuration ?? Object.freeze({
      id,
      label: [...items.map((item) => item.label), ...(parts.flaps === 'kit' ? ['Flap kit'] : []), ...(parts.tanks === 'tanks' ? ['Drop tanks'] : [])].join(' / '),
      selection: Object.freeze({ structure: parts.structure, power: parts.power, gear: parts.gear }),
    }),
  });
  composed.set(id, result);
  return result;
}

function build(source: unknown, baseId: string, parts: PartSelection): Aircraft {
  const offer = OFFERS[baseId] ?? stockOffer(baseId);
  const where = `"${baseId}"`;
  let payload = JSON.parse(JSON.stringify(source)) as Payload;
  layerItem(payload, axisItem('structure', parts.structure), where);
  // After the material: its ratios are for the airframe and not for the servos.
  if (parts.flaps === 'kit' && offer.flaps.kit) fitFlapKit(payload, offer.flaps.kit);
  if (parts.tanks === 'tanks' && offer.tanks) fitTanks(payload, offer.tanks);
  const { conventional } = offer.gear;
  if (parts.gear !== offer.gear.factory && conventional) {
    if (conventional === 'axis') layerItem(payload, axisItem('gear', 'conventional'), where);
    else fitTailWheel(payload, conventional);
  }
  payload = fitPowerplant(baseId, payload, parts.power);
  checkPayload(payload, baseId);
  return validateAircraft(payload);
}

/** The composition behind an airframe on screen, or `undefined` for one nobody changed. */
export function composedEntryOf(aircraft: Aircraft): ComposedAircraft | undefined {
  if (AIRCRAFT_REGISTRY.some((entry) => entry.aircraft === aircraft)) return undefined;
  for (const entry of composed.values()) if (entry.aircraft === aircraft) return entry;
  return undefined;
}
