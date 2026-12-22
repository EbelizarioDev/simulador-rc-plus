/**
 * Which configuration an airframe on screen is (M4, S6), for the HUD and the selector.
 *
 * It reads only what `src/data/config/index.ts` publishes (L4 of
 * `odd/tasks/aircraft-configurations.md`): the list, the ids, the labels and the
 * derived values. Nothing here re-derives a number or keeps a second list.
 */

import type { Aircraft } from '../core/aircraft';
import { composedEntryOf } from '../data/config/parts';
import { defaultAircraft } from '../data/aircraft/registry';
import {
  CONFIGURATION_ENTRIES,
  DEFAULT_CONFIGURATION_ID,
  type ConfigurationEntry,
} from '../data/config';

/**
 * The configuration an airframe is, or `undefined` for one straight from the
 * registry with none (the Cub, a stock 850). The registry's Ranger is the default
 * configuration bit for bit (ADR-0004), so it answers as that. An airframe composed
 * with other parts answers with its own id and the airframe it is built on, which is
 * how its damage tolerance reaches the flight.
 */
export function configurationEntryOf(
  aircraft: Aircraft,
): (ConfigurationEntry & { readonly baseId?: string }) | undefined {
  const exact = CONFIGURATION_ENTRIES.find((entry) => entry.aircraft === aircraft);
  if (exact !== undefined) {
    return exact;
  }
  if (aircraft === defaultAircraft().aircraft) {
    return CONFIGURATION_ENTRIES.find(
      (entry) => entry.configuration.id === DEFAULT_CONFIGURATION_ID,
    );
  }
  return composedEntryOf(aircraft);
}

/** Whether an airframe carries parts it did not leave the factory with. */
export function hasChangedParts(aircraft: Aircraft): boolean {
  const id = configurationEntryOf(aircraft)?.configuration.id;
  return id !== undefined && id !== DEFAULT_CONFIGURATION_ID;
}
