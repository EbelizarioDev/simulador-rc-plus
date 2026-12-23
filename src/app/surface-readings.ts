import type { Readings } from './readings';
import { flapDeflectionRad, hasFlaps, type Aircraft } from '../core/aircraft';

/** Where the flaps are and where they are going: they run for a moment after the lever. */
export function flapReading(aircraft: Aircraft, flap: number, lever: number): string {
  if (!hasFlaps(aircraft)) return 'Sin flaps';
  const degrees = `${Math.round(flapDeflectionRad(aircraft, flap) * 180 / Math.PI)}°`;
  if (Math.abs(lever - flap) > 1e-3) return `Flaps ${lever > flap ? 'bajando' : 'subiendo'} · ${degrees}`;
  return flap > 0 ? `Flaps abajo · ${degrees}` : 'Flaps arriba';
}

/** What the gear's own button says: where the legs are, or that they are on their way. */
export function gearReading(gear: number, up: boolean): string {
  if (gear >= 1 && !up) return 'Tren abajo';
  if (gear <= 0 && up) return 'Tren arriba';
  return up ? 'Tren subiendo' : 'Tren bajando';
}

/** Low, slow on power and coming down without wheels: the moment to be told. */
export function forgottenGear(r: Pick<Readings, 'gear' | 'airborne' | 'altitude' | 'verticalSpeed' | 'controls'>): boolean {
  return r.gear < 1 && r.controls.gearUp === true && r.airborne && r.altitude < 8 && r.verticalSpeed < -.3 && r.controls.throttle < .35;
}

export function brakeReading(brakes: number): string {
  if (!(brakes > 0.001)) return 'Frenos sueltos';
  return brakes > 0.999 ? 'Frenos puestos' : `Frenos puestos · ${Math.round(brakes * 100)} %`;
}
