/** The flap response of every airframe that leaves the factory with them (S8). The kit's is in `parts.test.ts`. */
import { AIRCRAFT_REGISTRY } from '../../src/data/aircraft/registry';
import { describeFlaps } from './flaps-response';

for (const { id, aircraft } of AIRCRAFT_REGISTRY) if (aircraft.control.flaps) describeFlaps(id, aircraft);
