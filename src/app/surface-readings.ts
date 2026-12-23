import { flapDeflectionRad, hasFlaps, type Aircraft } from '../core/aircraft';

/** Where the flaps are and where they are going: they run for a moment after the lever. */
export function flapReading(aircraft: Aircraft, flap: number, lever: number): string {
  if (!hasFlaps(aircraft)) return 'Sin flaps';
  const degrees = `${Math.round(flapDeflectionRad(aircraft, flap) * 180 / Math.PI)}°`;
  if (Math.abs(lever - flap) > 1e-3) return `Flaps ${lever > flap ? 'bajando' : 'subiendo'} · ${degrees}`;
  return flap > 0 ? `Flaps abajo · ${degrees}` : 'Flaps arriba';
}

export function brakeReading(brakes: number): string {
  if (!(brakes > 0.001)) return 'Frenos sueltos';
  return brakes > 0.999 ? 'Frenos puestos' : `Frenos puestos · ${Math.round(brakes * 100)} %`;
}
