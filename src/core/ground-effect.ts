import type { Aircraft } from './aircraft';
import type { FlightState } from './simulation';

/**
 * Induced-drag ratio near the runway, using the 16 h/b approximation in
 * Virginia Tech AOE 3104, Takeoff and Landing, p. 7. The height is measured at
 * the centre of the wing above the CG, in metres. Positions use NED.
 *
 * Two simulator choices limit extrapolation beyond level approaches. Blend out
 * with the squared vertical projection of the wing normal, then fade the last
 * <0.4% of the correction between one and two spans. Above that, or with no
 * wing offset selected, the reference polar is recovered exactly.
 */
export function groundEffectFactor(
  aircraft: Aircraft,
  state: Pick<FlightState, 'position' | 'attitude'>,
  wingAboveCg?: number,
): number {
  if (wingAboveCg === undefined || !Number.isFinite(wingAboveCg)) return 1;
  const { x, y } = state.attitude;
  const upright = Math.min(1, Math.max(0, 1 - 2 * (x * x + y * y)));
  if (upright <= 0) return 1;
  const height = -state.position.z + wingAboveCg * upright;
  const ratio = Math.max(0, height / aircraft.geometry.wingspan);
  if (ratio >= 2) return 1;
  const t = Math.max(0, ratio - 1);
  const fade = 1 - t * t * (3 - 2 * t);
  return 1 - fade * upright * upright / (1 + (16 * ratio) ** 2);
}
