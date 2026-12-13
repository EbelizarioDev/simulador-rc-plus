import type { ControlInputs } from '../core/forces';
import { courses } from '../sim/rings';
import type { AppFlight } from './flight';
import { ringStart } from './ring-practice';

const first = ringStart(false);
const route = [{ x: first.northM, height: first.heightM, east: first.eastM }, ...courses.slalom.rings];
const limit = (n: number, max: number) => Math.max(-max, Math.min(max, n));

/** Smooth target between successive openings, with continuous slope at the join.
 * Only the recorded example reads this curve. It never prescribes the plane's pose. */
function target(x: number, field: 'height' | 'east') {
  const last = route.length - 1;
  if (x > route[last]!.x) return { value: route[last]![field], slope: 0, bend: 0 };
  const gap = route[1]!.x - route[0]!.x;
  const i = Math.min(last - 1, Math.max(0, Math.floor((x - first.northM) / gap)));
  const at = (k: number) => route[Math.min(last, Math.max(0, k))]![field];
  const t = Math.min(1, Math.max(0, (x - route[i]!.x) / gap));
  const start = at(i), end = at(i + 1);
  const g = (end - at(i - 1)) / 2, h = (at(i + 2) - start) / 2;
  const a = 2 * (start - end) + g + h, b = 3 * (end - start) - 2 * g - h;
  return {
    value: start + t * (g + t * (b + t * a)),
    slope: (g + t * (2 * b + 3 * a * t)) / gap,
    bend: (2 * b + 6 * a * t) / (gap * gap),
  };
}

/** A stock Ranger demonstration in calm air, generated through ordinary sticks. */
export function slalomExample(flight: AppFlight): ControlInputs {
  const { position: p, velocity: v, rates } = flight.state;
  const lead = p.x + v.x * .19;
  const line = target(lead, 'east');
  const height = target(lead, 'height');
  const acceleration = .85 * (line.value - p.y) + 1.45 * (line.slope * v.x - v.y)
    + .68 * line.bend * v.x * v.x;
  const bank = limit(Math.atan(acceleration / 9.81), .65);
  const aileron = limit(1.55 * (bank - flight.readings().bank) - .05 * rates.x, .6);
  const elevator = limit(.15 * (height.value + p.z) + .21 * (v.z + height.slope * v.x)
    + .017 * height.bend * v.x * v.x, .5);
  return { throttle: .5, aileron, elevator, rudder: .07 * aileron + .16 * bank, flap: 0 };
}
