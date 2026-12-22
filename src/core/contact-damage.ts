import { recordImpact, type DamageState, type DamageStep, type DamageZone, type ImpactEvent } from './damage';
import { add, cross, dot, magnitude, rotateBodyToWorld, rotateWorldToBody, sub, type Vec3 } from './frames';
import type { FlightState } from './simulation';

export interface ObstacleContact {
  readonly label: string;
  readonly zone: DamageZone;
  readonly point: Vec3;
  /** Unit face normal in world NED. Thin obstacles can be hit from either side. */
  readonly normal: Vec3;
}

// Provisional effective fractions of the mass loading each structure on first contact.
// For the stock trainer, the wing begins denting at 3.6 m/s normal to the surface.
const participatingMass: Record<DamageZone, number> = {
  wing: .025, tail: .02, gear: .12, propeller: .016, motorMount: .04,
};

// At ~9 m/s sink on the stock trainer, even a gear-first arrival can break
// the fuselage. Never promote an old injury or forward airspeed to a crash.
export function groundDamage(step: DamageStep, before: FlightState, mass: number, scale: number): DamageState {
  const { impacts, damage } = step;
  if (!impacts.length) return damage;
  const verticalEnergy = .5 * mass * Math.max(0, before.velocity.z) ** 2;
  return verticalEnergy >= 44 * scale && impacts.some(hit => damage[hit.zone] === 1)
    ? Object.freeze({ ...damage, motorMount: 1 }) : damage;
}

export function obstacleImpact(contact: ObstacleContact | string, before: FlightState, mass: number): ImpactEvent {
  // Label-only providers have neither a surface nor a lever arm.
  const { zone, point } = typeof contact === 'string' ? { zone: 'wing' as const, point: before.position } : contact;
  const offset = rotateWorldToBody(before.attitude, sub(point, before.position));
  const velocity = add(before.velocity, rotateBodyToWorld(before.attitude, cross(before.rates, offset)));
  const speed = typeof contact === 'string' ? magnitude(velocity) : dot(velocity, contact.normal);
  return { zone, point, energyJ: .5 * mass * participatingMass[zone] * speed ** 2 };
}

export function applyObstacleImpact(damage: DamageState, hit: ImpactEvent, scale: number): DamageState {
  const local = recordImpact(damage, hit.zone, hit.energyJ, scale);
  // A direct strike at about 11 m/s on the reference trainer overwhelms the whole frame.
  return hit.energyJ >= 66 * participatingMass[hit.zone] * scale
    ? Object.freeze({ ...local, wing: 1, motorMount: 1 }) : local;
}
