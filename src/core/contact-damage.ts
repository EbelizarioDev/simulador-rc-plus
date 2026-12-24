import { inertiaTensor, wheelIds, type Aircraft } from './aircraft';
import {
  createDamageState, engineOf, groundedAircraft, hasCriticalDamage, hasLostPropeller, nudge, onLegs, recordImpact, recordPropellerImpact, shed, wingOf,
  type DamageState, type DamageStep, type DamageZone, type ImpactEvent, type LostPart,
} from './damage';
import { add, cross, dot, magnitude, rotateBodyToWorld, rotateWorldToBody, scale as times, sub, vec3, type Vec3 } from './frames';
import { isCapsized } from './gear';
import { contactOffsets, GROUND_PLANE_Z, tailContactOffset } from './ground';
import { weighed } from './powerplant';
import { inertiaProduct, solveInertia } from './rigid-body';
import type { FlightState } from './simulation';

export interface ObstacleContact {
  readonly label: string;
  readonly zone: DamageZone;
  readonly point: Vec3;
  /** Unit face normal in world NED, out of the obstacle and toward the aircraft. */
  readonly normal: Vec3;
  /** The piece that would come off here. Absent on the fuselage, the fin and the propeller. */
  readonly part?: LostPart;
}

// Provisional effective fractions of the mass loading each structure on first contact.
// For the stock trainer, the wing begins denting at 3.6 m/s normal to the surface.
const participatingMass: Record<DamageZone, number> = {
  wing: .025, tail: .02, gear: .12, propeller: .016, motorMount: .04,
};

const PROPELLER_BREAKS_AT = 15;
// Provisional strengths, all as the kinetic energy of the whole aircraft at the normal
// speed of the hit, joules on the stock trainer: 14 is about 5 m/s, 36 is 8, 66 is 11, 125 is 15.
const breaksAt: Record<LostPart, number> = {
  leftTip: 14, rightTip: 14, leftWing: 36, rightWing: 36, leftStabilizer: 14, rightStabilizer: 14,
  mainLeft: 16, mainRight: 16, nose: 16, tail: 16, leftPropeller: PROPELLER_BREAKS_AT, rightPropeller: PROPELLER_BREAKS_AT,
};
const WRECKED_HEAD_ON = 66;
const WRECKED_BY_ONE_SIDE = 125;
/** Below about 1 m/s a touch still pushes, but it is not worth an event. */
const NEGLIGIBLE = .5;
const FRICTION = .5;
const SWEEPS = 12;
/** Share of the added spin that reaches the airframe: the panel flexes and the rest is lost, provisional. */
const SPIN_KEPT = .5;
/** Slower than one step of gravity, so nothing hangs on a wall: held against an obstacle, m/s. */
const HELD_SPEED = .01;

// At ~9 m/s sink on the stock trainer, even a gear-first arrival can break
// the fuselage. Never promote an old injury or forward airspeed to a crash.
const FATAL_SINK_ENERGY = 44;
/** Sink lost in one step that only the ground can take, m/s: 12 g. */
const TOUCHED_SPEED = .5;

/** What the ground takes: the wheel or the tip under a hit that destroys its zone, or the whole aircraft. */
export function groundDamage(
  step: DamageStep, before: FlightState, previous: DamageState, aircraft: Aircraft, scale: number,
): DamageState {
  const { impacts, state } = step;
  const mass = aircraft.mass.allUpMass;
  const fatal = FATAL_SINK_ENERGY * scale;
  // The belly breaks no zone of its own: without a wheel, judge it by the sink it stopped.
  // On its back the fin or a tip touches first and only slows it: there the sink it touched down with counts whole.
  const verticalEnergy = .5 * mass * Math.max(0, before.velocity.z) ** 2;
  const toppled = isCapsized(before.attitude) && verticalEnergy >= fatal && state.position.z > -aircraft.geometry.wingspan &&
    before.velocity.z - state.velocity.z > TOUCHED_SPEED;
  const slammed = toppled || (previous.lost !== undefined || !onLegs(aircraft, state)) && before.velocity.z > 0 && state.position.z > -aircraft.geometry.wingspan / 2 &&
    .5 * mass * (before.velocity.z ** 2 - state.velocity.z ** 2) >= fatal;
  if (!impacts.length && !slammed) return step.damage;
  if (slammed || (verticalEnergy >= fatal && impacts.some(hit => step.damage[hit.zone] === 1))) {
    return Object.freeze({ ...step.damage, motorMount: 1 });
  }
  let damage = step.damage;
  for (const { zone, energyJ, point } of impacts) {
    const destroyed = damage[zone] === 1 &&
      (previous[zone] < 1 || recordImpact(createDamageState(), zone, energyJ, scale)[zone] === 1);
    if (!destroyed) continue;
    const at = rotateWorldToBody(state.attitude, sub(point, state.position));
    if (zone === 'wing') damage = shed(aircraft, damage, at.y < 0 ? 'leftTip' : 'rightTip');
    if (zone === 'gear') {
      const offsets = contactOffsets(aircraft);
      const [nearest] = wheelIds(aircraft).filter(id => !damage.lost?.includes(id))
        .sort((a, b) => magnitude(sub(offsets[a], at)) - magnitude(sub(offsets[b], at)));
      if (nearest) damage = shed(aircraft, damage, nearest);
    }
  }
  return damage;
}

/** The energy of the approach only: a surface the point is leaving does no harm. */
export function obstacleImpact(contact: ObstacleContact | string, before: FlightState, mass: number): ImpactEvent {
  // Label-only providers have neither a surface nor a lever arm.
  const { zone, point } = typeof contact === 'string' ? { zone: 'wing' as const, point: before.position } : contact;
  const offset = rotateWorldToBody(before.attitude, sub(point, before.position));
  const velocity = add(before.velocity, rotateBodyToWorld(before.attitude, cross(before.rates, offset)));
  const speed = typeof contact === 'string' ? magnitude(velocity) : Math.max(0, -dot(velocity, contact.normal));
  return { zone, point, energyJ: .5 * mass * participatingMass[zone] * speed ** 2 };
}

interface Strike {
  readonly contact: ObstacleContact | string;
  readonly key: string;
  readonly hit: ImpactEvent;
  /** Hit energy over the participating mass and the strength of the airframe: see `breaksAt`. */
  readonly energy: number;
  readonly part: LostPart | undefined;
}

export interface ObstacleStep {
  readonly state: FlightState;
  readonly damage: DamageState;
  readonly impacts: readonly ImpactEvent[];
  /** Encounters still touching that have already been counted. */
  readonly counted: ReadonlySet<string>;
}

const NONE: ReadonlySet<string> = new Set();

/**
 * What the obstacles touched in this step do to the aircraft: pieces lost, zones hurt, and the push.
 * The push applies on every step the point approaches. Damage is counted once per encounter and
 * piece, or again when a new blow inside the same encounter would break something.
 */
export function strikeObstacles(
  aircraft: Aircraft, before: FlightState, after: FlightState, contacts: readonly (ObstacleContact | string)[],
  damage: DamageState, scale: number, counted: ReadonlySet<string>,
): ObstacleStep {
  const strikes = contacts.flatMap((contact): Strike[] => {
    if (typeof contact !== 'string' && contact.zone === 'propeller' && hasLostPropeller(damage)) return [];
    const part = typeof contact === 'string' ? undefined : contact.part, side = engineOf(part);
    const hit = { ...obstacleImpact(contact, before, aircraft.mass.allUpMass), ...(side && { side }) };
    const key = typeof contact === 'string' ? contact : `${contact.label}|${part ?? contact.zone}`;
    return [{ contact, key, hit, part, energy: hit.energyJ / participatingMass[hit.zone] / scale }];
  });
  if (!strikes.length) return { state: after, damage, impacts: [], counted: NONE };

  const still = new Set<string>();
  const strongest = new Map<DamageZone, Strike>();
  for (const strike of strikes) {
    const { contact, key, energy, hit } = strike;
    const fresh = typeof contact === 'string' ? !counted.has(key)
      : energy > NEGLIGIBLE && (!counted.has(key) || energy >= breaksAt.leftTip);
    if (fresh || counted.has(key)) still.add(key);
    if (fresh && energy > (strongest.get(hit.zone)?.energy ?? -1)) strongest.set(hit.zone, strike);
  }
  const impacts = [...strongest.values()].map(({ hit }) => hit);
  let next = damage;
  for (const { zone, energyJ, side } of impacts) {
    next = side ? recordPropellerImpact(next, side, energyJ, scale) : recordImpact(next, zone, energyJ, scale);
  }

  const torn = new Map<Strike, LostPart>();
  for (const strike of strikes) {
    const { part, energy } = strike;
    const piece = part && [wingOf[part], part].find(candidate => candidate && energy >= breaksAt[candidate]);
    if (piece) torn.set(strike, piece);
  }
  // Wings first, so that a tip does not come off beside its own wing.
  for (const piece of [...torn.values()].sort((a, b) => breaksAt[b] - breaksAt[a])) next = shed(aircraft, next, piece);

  const left = (part: LostPart | undefined) => part === 'leftTip' || part === 'leftWing';
  const right = (part: LostPart | undefined) => part === 'rightTip' || part === 'rightWing';
  const bothWings = strikes.some(({ part }) => left(part)) && strikes.some(({ part }) => right(part));
  const wrecked = strikes.some(({ contact, hit: { zone }, energy }) => zone !== 'gear' && energy >=
    (typeof contact === 'string' || zone === 'propeller' || zone === 'motorMount' || (zone === 'wing' && bothWings)
      ? WRECKED_HEAD_ON : WRECKED_BY_ONE_SIDE));
  if (wrecked) next = Object.freeze({ ...next, wing: 1, motorMount: 1 });
  // A wreck keeps its speed: the flight ends here and the pieces carry it on.
  if (hasCriticalDamage(next)) return { state: after, damage: next, impacts, counted: still };

  const pushes = strikes.flatMap(({ contact, energy }, index) => {
    if (typeof contact === 'string') return [];
    const piece = torn.get(strikes[index]!);
    // A piece that gives way passes on only the impulse of the speed that breaks it.
    const limit = piece ? breaksAt[piece] : contact.zone === 'propeller' && hasLostPropeller(next) ? PROPELLER_BREAKS_AT : Infinity;
    return [{ contact, share: Math.min(1, Math.sqrt(limit / Math.max(energy, 1e-9))) }];
  });
  return { state: push(aircraft, after, pushes, next), damage: next, impacts, counted: still };
}

/**
 * Point impulses without restitution, with Coulomb friction, on the whole loaded aircraft, swept
 * so that several contacts share the load. As if solved inside the step: the pose the step
 * reached with the removed speed is taken back too, so a steady push does not creep in.
 */
function push(
  aircraft: Aircraft, state: FlightState, pushes: readonly { contact: ObstacleContact; share: number }[], damage: DamageState,
): FlightState {
  const loaded = weighed(aircraft, state.engine);
  const tensor = inertiaTensor(loaded);
  const inverseMass = 1 / loaded.mass.allUpMass;
  const initial = rotateWorldToBody(state.attitude, state.velocity);
  let velocity = initial;
  let { rates } = state;
  const speedAt = (arm: Vec3) => add(velocity, cross(rates, arm));
  const contacts = pushes.map(({ contact, share }) => {
    const arm = rotateWorldToBody(state.attitude, sub(contact.point, state.position));
    const normal = rotateWorldToBody(state.attitude, contact.normal);
    return { arm, normal, allowed: Math.min(0, dot(speedAt(arm), normal)) * (1 - share), load: 0, drag: vec3(0, 0, 0) };
  });
  const apply = (arm: Vec3, impulse: Vec3) => {
    velocity = add(velocity, times(impulse, inverseMass));
    rates = add(rates, solveInertia(tensor, cross(arm, impulse)));
  };
  const softness = (arm: Vec3, along: Vec3) =>
    inverseMass + dot(along, cross(solveInertia(tensor, cross(arm, along)), arm));
  let touched = false;
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    for (const contact of contacts) {
      const { arm, normal, allowed } = contact;
      const load = Math.max(0, contact.load + (allowed - dot(speedAt(arm), normal)) / softness(arm, normal));
      if (load !== contact.load) {
        touched = true;
        apply(arm, times(normal, load - contact.load));
        contact.load = load;
      }
      const slip = speedAt(arm);
      const sliding = sub(slip, times(normal, dot(slip, normal)));
      const pace = magnitude(sliding);
      if (load === 0 || pace < 1e-9) continue;
      let drag = sub(contact.drag, times(sliding, 1 / softness(arm, times(sliding, 1 / pace))));
      const size = magnitude(drag);
      if (size > FRICTION * load) drag = times(drag, FRICTION * load / size);
      apply(arm, sub(drag, contact.drag));
      contact.drag = drag;
    }
  }
  if (!touched) return state;
  // Only where the hit adds spin, so this can never add energy. The next step meets what is left.
  const spin = (r: Vec3) => dot(r, inertiaProduct(tensor, r));
  if (spin(rates) > spin(state.rates)) rates = add(state.rates, times(sub(rates, state.rates), SPIN_KEPT));
  // Stopped is stopped. A residue of micrometres per second has no direction the air could act on.
  if (magnitude(velocity) < HELD_SPEED && magnitude(rates) < HELD_SPEED) velocity = rates = vec3(0, 0, 0);
  const moved = nudge(state, rotateBodyToWorld(state.attitude, sub(velocity, initial)), sub(rates, state.rates));
  // The turn just added must not bury a wheel: deep under the plane the ground solver lets go of it.
  const offsets = Object.values(contactOffsets(groundedAircraft(aircraft, damage, state))).filter(({ x }) => Number.isFinite(x));
  const tail = tailContactOffset(aircraft);
  if (tail) offsets.push(tail);
  const depth = ({ position, attitude }: FlightState) =>
    Math.max(0, ...offsets.map(offset => position.z + rotateBodyToWorld(attitude, offset).z - GROUND_PLANE_Z));
  const buried = depth(moved) - depth(state);
  return buried > 0 ? { ...moved, position: add(moved.position, vec3(0, 0, -buried)) } : moved;
}
