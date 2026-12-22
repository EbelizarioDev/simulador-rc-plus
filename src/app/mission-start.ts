import type { Aircraft } from '../core/aircraft';
import { trimPoint } from '../core/trim';
import { hasChangedParts } from './configuration';

/**
 * A mission's start for the aircraft that flies it: the speed the table gives a factory
 * one, and its own level flight for one with other parts, which neither climbs nor sinks
 * hands off however strong or light it is.
 */
export function missionPlacement<T extends { readonly airspeedMs: number }>(
  start: T, aircraft: Aircraft, factorySpeedMs: number | undefined,
): T {
  if (hasChangedParts(aircraft)) {
    const { speedMs, throttle } = trimPoint(aircraft);
    return { ...start, airspeedMs: speedMs, throttle };
  }
  return { ...start, airspeedMs: factorySpeedMs ?? start.airspeedMs };
}
