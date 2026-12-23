import type { Aircraft } from '../core/aircraft';
import {
  AIRCRAFT_REGISTRY, EXTRA_ID, F16_ID, J3_ID, MUSTANG_1450_ID, MUSTANG_800_ID, TWIN_OTTER_ID, PA18_ID, PA18_V2_ID, RANGER_850_ID, RANGER_1800_ID, RANGER_ID, T28_ID, defaultAircraft,
} from '../data/aircraft/registry';
import { configurationEntryOf } from './configuration';

// Provisional structural energy margins relative to the stock 1220 trainer.
const resistance: Record<string, number> = {
  [RANGER_ID]: 1, [RANGER_850_ID]: .95, [RANGER_1800_ID]: 1.1,
  [PA18_ID]: 1.2, [PA18_V2_ID]: 1.2, [J3_ID]: 1.05, [T28_ID]: 1.15, [MUSTANG_1450_ID]: 1.15, [MUSTANG_800_ID]: 1.05, [EXTRA_ID]: 1.4, [F16_ID]: 1, [TWIN_OTTER_ID]: 1.2,
};

export function damageScale(aircraft: Aircraft): number {
  const config = configurationEntryOf(aircraft);
  const base = config ? AIRCRAFT_REGISTRY.find(entry => entry.id === (config.baseId ?? RANGER_ID))
    : AIRCRAFT_REGISTRY.find(entry => entry.aircraft === aircraft);
  // Use design mass, not fitted mass: extra payload still increases the impact
  // and a lighter balsa build retains both its weight advantage and its own threshold.
  const mass = (base?.aircraft ?? aircraft).mass.allUpMass;
  return mass / defaultAircraft().aircraft.mass.allUpMass * (base ? resistance[base.id] ?? 1 : 1)
    * (config?.damageThresholdProxy ?? 1);
}
