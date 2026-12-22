import type { Aircraft } from '../core/aircraft';
import { flapDeflectionRad } from '../core/aircraft';
import type { AirframeModel } from './airframe';

/** Clean to the last setting, the pace of a slow flap servo. */
export const FLAP_TRAVEL_SECONDS = 1.8;

/**
 * Run the drawn flaps towards the lever instead of jumping to it.
 *
 * The lever stays the one the core flies: this only spreads its steps over time, and a lever that
 * already moves slower than the servo is followed exactly. The first frame, a rewind and a lever
 * moved while no time passes (the hangar, a paused replay) show the lever as it is.
 */
export function withFlapMotion(
  model: AirframeModel,
  aircraft: Aircraft,
  seconds = FLAP_TRAVEL_SECONDS,
): AirframeModel {
  const { flaps } = model;
  if (flaps === undefined) return model;
  let shown: number | undefined;
  let lever = 0;
  let time = 0;
  return {
    ...model,
    update(state, dt, controls) {
      model.update(state, dt, controls);
      const target = Math.min(1, Math.max(0, controls.flap ?? 0));
      if (shown === undefined || state.time < time || (dt <= 0 && target !== lever)) {
        shown = target;
      } else {
        const travel = Math.max(0, dt) / seconds;
        shown += Math.min(travel, Math.max(-travel, target - shown));
      }
      lever = target;
      time = state.time;
      flaps.left.rotation.z = flaps.right.rotation.z = flapDeflectionRad(aircraft, shown);
    },
  };
}
