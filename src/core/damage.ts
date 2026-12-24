import { dynamicPressure, liftForce } from './aero';
import { flownDeflectionRad, inertiaTensor, maxStaticThrust, meanChord, tailHardPoint, thrustAxisOffset, wheelIds, type Aircraft, type WheelId } from './aircraft';
import { STILL_AIR, type Atmosphere } from './atmosphere';
import type { ControlInputs } from './forces';
import { add, angleOfAttack, cross, dot, magnitude, normalize, quatMultiply, quatNormalize, rotateBodyToWorld, rotateWorldToBody, scale, sub, vec3, type Vec3 } from './frames';
import { gearAt, hasRetracts, isCapsized, lyingPoints, restPoints, standingAirframe } from './gear';
import { CONTACT_ENVELOPE_M, contactOffsets, GROUND_PLANE_Z, type GroundMotion } from './ground';
import { weighed, type EngineSwitches } from './powerplant';
import { solveInertia } from './rigid-body';
import { ENGINE_SIDES, engineOffsets, enginePulls, isTwin, type EngineSide } from './twin';
import { FIXED_STEP_SECONDS, step, type FlightState } from './simulation';
import belly from '../data/damage/belly.json' with { type: 'json' };
import zones from '../data/damage/zones.json' with { type: 'json' };

export type DamageZone = keyof typeof zones;
/** A piece the airframe can shed. Left is body y < 0. A lost wing includes its tip. */
export type LostPart =
  | 'leftTip' | 'rightTip' | 'leftWing' | 'rightWing'
  | 'leftStabilizer' | 'rightStabilizer' | WheelId
  /** Only on a twin, whose engines fail one by one. A single's is the whole `propeller` zone. */
  | 'leftPropeller' | 'rightPropeller';
/** Where a tip breaks off, as a fraction of the half span. The physics, the collision boxes and the drawing share it. */
export const TIP_BREAK_FRACTION = 0.8;
/** Immutable per-flight severity: zero is intact, one is destroyed. `lost` is absent until a piece comes off. */
export type DamageState = Readonly<Record<DamageZone, number>> & {
  readonly lost?: readonly LostPart[];
  /** A twin's two propellers, left first. Its `propeller` zone is their mean, so 1 is still no thrust at all. */
  readonly propellers?: readonly [number, number];
};

export interface ImpactEvent {
  readonly zone: DamageZone;
  /** Estimated normal contact energy, joules. */
  readonly energyJ: number;
  /** World NED contact position, metres. Ground contacts are projected onto the strip. */
  readonly point: Vec3;
  /** Which propeller of a twin. */
  readonly side?: EngineSide;
}

export interface DamageStep {
  readonly state: FlightState;
  readonly damage: DamageState;
  readonly impacts: readonly ImpactEvent[];
}

export function createDamageState(): DamageState {
  return Object.freeze({ wing: 0, gear: 0, propeller: 0, motorMount: 0, tail: 0 });
}

/** Energy above one threshold is cumulative; two thresholds in one hit destroy an intact zone. */
export function recordImpact(
  damage: DamageState,
  zone: DamageZone,
  energyJ: number,
  thresholdScale = 1,
): DamageState {
  const threshold = zones[zone].thresholdJ * thresholdScale;
  if (!Number.isFinite(threshold) || threshold <= 0 || !Number.isFinite(energyJ) || energyJ <= threshold || damage[zone] === 1) {
    return damage;
  }
  const severity = Math.min(1, damage[zone] + (energyJ - threshold) / threshold);
  return Object.freeze({ ...damage, [zone]: severity });
}

export const PROPELLER_PARTS: Readonly<Record<EngineSide, LostPart>> = { left: 'leftPropeller', right: 'rightPropeller' };
export const engineOf = (part: LostPart | undefined): EngineSide | undefined => ENGINE_SIDES.find((side) => PROPELLER_PARTS[side] === part);

function withPropeller(damage: DamageState, side: EngineSide, severity: number): DamageState {
  const [left, right] = damage.propellers ?? [0, 0];
  const propellers = [side === 'left' ? severity : left, side === 'right' ? severity : right] as const;
  const part = PROPELLER_PARTS[side], lost = damage.lost ?? [];
  return Object.freeze({
    ...damage, propellers: Object.freeze(propellers), propeller: (propellers[0] + propellers[1]) / 2,
    ...(severity >= 1 && !lost.includes(part) ? { lost: Object.freeze([...lost, part]) } : {}),
  });
}

/** `recordImpact` for one propeller of a twin. */
export function recordPropellerImpact(damage: DamageState, side: EngineSide, energyJ: number, thresholdScale = 1): DamageState {
  const before = damage.propellers?.[ENGINE_SIDES.indexOf(side)] ?? 0;
  const { propeller } = recordImpact({ ...damage, propeller: before }, 'propeller', energyJ, thresholdScale);
  return propeller === before ? damage : withPropeller(damage, side, propeller);
}

/** The wing a tip belongs to. */
export const wingOf: Partial<Record<LostPart, LostPart>> = { leftTip: 'leftWing', rightTip: 'rightWing' };

const legOf: Partial<Record<LostPart, LostPart>> = { leftWing: 'mainLeft', rightWing: 'mainRight' };

/** Take a piece off. A tip cannot leave a wing that is already gone, and a wing takes the leg it carries. */
export function shed(aircraft: Aircraft, damage: DamageState, part: LostPart): DamageState {
  const lost = damage.lost ?? [];
  if (lost.includes(part) || lost.includes(wingOf[part]!)) return damage;
  const engine = engineOf(part);
  if (engine) return withPropeller(damage, engine, 1);
  const next = Object.freeze({ ...damage, lost: Object.freeze([...lost, part]) });
  const carried = isTwin(aircraft) ? part === 'leftWing' ? 'left' : part === 'rightWing' ? 'right' : undefined : undefined;
  // Each engine hangs from its wing.
  if (carried) return withPropeller(next, carried, 1);
  const leg = legOf[part];
  return leg && belly.legsOnWing.some((name) => aircraft.name.startsWith(name)) ? shed(aircraft, next, leg) : next;
}

/** What is missing, side by side, left first. */
function missing({ lost = [] }: DamageState) {
  const has = (part: LostPart) => lost.includes(part);
  const side = (tip: LostPart, wing: LostPart) => has(wing) ? WING_GONE : has(tip) ? TIP_GONE : undefined;
  return {
    wings: [side('leftTip', 'leftWing'), side('rightTip', 'rightWing')] as const,
    stabilizers: Number(has('leftStabilizer')) + Number(has('rightStabilizer')),
  };
}

/**
 * A wing broken at `from`, as a fraction of the half span: the share of the whole lift that went
 * with the outer part and where that share acted, both under an elliptical load.
 */
interface Break { readonly from: number; readonly liftShare: number; readonly centroid: number; readonly edgeCd: number; readonly aileronLeft: number }
function breakAt(from: number, edgeCd: number, aileronLeft: number): Break {
  const outer = (Math.PI / 2 - from * Math.sqrt(1 - from ** 2) - Math.asin(from)) / 2;
  return { from, edgeCd, aileronLeft, liftShare: outer / (Math.PI / 2), centroid: (1 - from ** 2) ** 1.5 / 3 / outer };
}
// The open end's drag, net of the panel that left, over the whole wing area, and the aileron authority
// that remains. Both provisional. A tip takes its own aileron, half of the total. Half would still let
// the aerobatic model fly level on one wing, so a whole wing leaves a quarter.
const TIP_GONE = breakAt(TIP_BREAK_FRACTION, 0.003, 0.5);
const WING_GONE = breakAt(0.11, 0.012, 0.25);
/** Past this throw, 15.5 degrees, a lone aileron gives nothing more: its wing already carries everything. Provisional. */
const LONE_AILERON_RAD = 0.271;

export function hasCriticalDamage(damage: DamageState): boolean {
  return Object.keys(zones).some((key) => {
    const zone = key as DamageZone;
    return zones[zone].critical && damage[zone] >= 1;
  });
}

export function hasLostPropeller(damage: DamageState): boolean {
  return damage.propeller >= 1;
}

function powerFraction(damage: DamageState): number {
  return (1 - damage.propeller * zones.propeller.degradation.thrustLoss) *
    (1 - damage.motorMount * zones.motorMount.degradation.thrustLoss);
}

function bellyDrop(aircraft: Aircraft): number {
  const named = Object.entries(belly.byName).find(([name]) => aircraft.name.startsWith(name));
  return (named?.[1] ?? belly.toWingspan) * aircraft.geometry.wingspan;
}

/** The airframe the ground meets: with what the flight broke, and with its legs where they are. */
export function groundedAircraft(aircraft: Aircraft, damage: DamageState, state: { readonly gear?: number }): Aircraft {
  return standingAirframe(degradedAircraft(aircraft, damage), gearAt(state));
}

const capsized = new WeakMap<Aircraft, Aircraft>();
/** Brought up out of the ground no faster than this, so a point found deep does not make it jump: m/s. */
const PUSH_OUT_SPEED = 1;
/** Points of the outside this near the nose station are the nose, over the wingspan. */
const NOSE_TO_SPAN = 0.05;
/** Nothing of an aircraft reaches farther than this from its CG, over the wingspan. */
const LYING_REACH = 1.2;

/**
 * The airframe the ground meets once it is on its back, its side or its nose: besides its wheels, or the belly
 * where one is gone, it lies on the ends of its wings, its nose and the points of its outside it still has.
 */
function capsizedAirframe(aircraft: Aircraft, effective: Aircraft, damage: DamageState): Aircraft {
  let result = capsized.get(effective);
  if (result === undefined) {
    const { torn } = effective.gear;
    result = Object.freeze({
      ...effective,
      gear: Object.freeze({
        ...effective.gear,
        torn: {
          wheels: torn?.wheels ?? [],
          bellyDrop: torn?.bellyDrop ?? bellyDrop(aircraft),
          rests: [...fixedStations(aircraft, damage).map(({ offset }) => offset),
            ...shell(aircraft, damage).map(({ offset }) => offset)],
        },
      }),
    });
    capsized.set(effective, result);
  }
  return result;
}

/** The points of the outside that are still there. */
function shell(aircraft: Aircraft, { lost = [] }: DamageState) {
  return lyingPoints(aircraft).filter(({ part }) =>
    !lost.includes(part as LostPart) && !lost.includes(wingOf[part as LostPart]!));
}

/** Whether the legs are down and locked, or fixed. */
export function onLegs(aircraft: Aircraft, state: { readonly gear?: number }): boolean {
  return !hasRetracts(aircraft) || gearAt(state) >= 1;
}

// Stable derived instances let the core's trim memo survive subsequent steps with the same damage.
const degraded = new WeakMap<Aircraft, WeakMap<DamageState, Aircraft>>();

/** Always derive from the pristine configured airframe, never from a previous degraded copy. */
export function degradedAircraft(aircraft: Aircraft, damage: DamageState): Aircraft {
  if (
    damage.wing === 0 &&
    damage.gear === 0 &&
    damage.propeller === 0 &&
    damage.motorMount === 0 &&
    damage.tail === 0 &&
    damage.lost === undefined
  ) {
    return aircraft;
  }
  let byDamage = degraded.get(aircraft);
  const cached = byDamage?.get(damage);
  if (cached !== undefined) return cached;

  // A missing piece replaces the symmetric loss of its zone; `stepWithDamage` adds its one-sided force.
  const { wings, stabilizers } = missing(damage);
  const broken = wings.some((side) => side !== undefined);
  const wheels = wheelIds(aircraft).filter((id) => damage.lost?.includes(id));
  const wing = broken ? 0 : damage.wing;
  const gear = wheels.length > 0 ? 0 : damage.gear;
  const tail = stabilizers > 0 ? 0 : damage.tail;
  const lift = 1 - wing * zones.wing.degradation.liftLoss;
  const result: Aircraft = Object.freeze({
    ...aircraft,
    lift: Object.freeze({
      ...aircraft.lift,
      cl0: aircraft.lift.cl0 * lift,
      clAlphaPerRad: aircraft.lift.clAlphaPerRad * lift,
      clMax: aircraft.lift.clMax * lift,
      postStallSlopePerRad: aircraft.lift.postStallSlopePerRad * lift,
    }),
    drag: Object.freeze({ ...aircraft.drag, cd0: aircraft.drag.cd0 + wing * zones.wing.degradation.extraCd0 }),
    thrust: Object.freeze({ ...aircraft.thrust, thrustToWeightRatio: aircraft.thrust.thrustToWeightRatio *
      (aircraft.twin ? powerFraction({ ...damage, propeller: 0 }) : powerFraction(damage)) }),
    // A twin keeps its rating: each engine loses its own share of it (`twin.ts`).
    ...(aircraft.twin && damage.propellers ? { twin: Object.freeze({ ...aircraft.twin, propellerLoss: damage.propellers }) } : {}),
    gear: Object.freeze({
      ...aircraft.gear,
      rollingResistanceCoefficient: aircraft.gear.rollingResistanceCoefficient + gear * zones.gear.degradation.extraRollingResistance,
      steeringLimitRad: aircraft.gear.steeringLimitRad * (1 - gear * zones.gear.degradation.steeringLoss),
      ...(wheels.length > 0 ? { torn: { wheels, bellyDrop: bellyDrop(aircraft), rests: fixedStations(aircraft, damage).map(({ offset }) => offset) } } : {}),
    }),
    // The fifth zone's whole delta: a bent elevator and rudder hinge line costs **control
    // effectiveness**, the two factors `derivatives.ts` builds `Cm_delta_e` and `Cn_delta_r`
    // from. Nothing else moves — the mass distribution, the wings, the gear, the powerplant —
    // which is plan R5's «parameter deltas only, per flight, no debris» spent honestly: a
    // damaged tail makes the aeroplane harder to rotate and to hold straight, and it does not
    // turn into a different aeroplane. The untouched object is carried by reference when the
    // tail is intact, so the four zones the model had before produce exactly the airframe they
    // produced before.
    derivatives:
      tail === 0 && stabilizers === 0 && !broken
        ? aircraft.derivatives
        : Object.freeze({
            ...aircraft.derivatives,
            elevatorEffectiveness:
              aircraft.derivatives.elevatorEffectiveness *
              (1 - tail * zones.tail.degradation.elevatorLoss) * 0.5 ** stabilizers,
            rudderEffectiveness:
              aircraft.derivatives.rudderEffectiveness *
              (1 - tail * zones.tail.degradation.rudderLoss),
            aileronEffectiveness: wings.reduce((left, gone) => left * (gone?.aileronLeft ?? 1), aircraft.derivatives.aileronEffectiveness) *
              (wings.includes(WING_GONE) ? Math.min(1, LONE_AILERON_RAD / flownDeflectionRad(aircraft, 'aileron')) : 1),
          }),
  });

  if (Object.isFrozen(aircraft) && Object.isFrozen(damage)) {
    if (byDamage === undefined) {
      byDamage = new WeakMap();
      degraded.set(aircraft, byDamage);
    }
    byDamage.set(damage, result);
  }
  return result;
}

// The pitch-moment calibration uses powered trim. For a dead-stick step keep
// the airframe's nominal thrust data for that calibration, not for propulsion.
const deadStickAirframes = new WeakMap<Aircraft, Aircraft>();

function deadStickAirframe(aircraft: Aircraft, effective: Aircraft): Aircraft {
  let result = deadStickAirframes.get(effective);
  if (result === undefined) {
    result = Object.freeze({ ...effective, thrust: aircraft.thrust });
    deadStickAirframes.set(effective, result);
  }
  return result;
}

function capThrust(aircraft: Aircraft, damage: DamageState, state: FlightState): FlightState {
  const fraction = powerFraction(damage);
  if (fraction === 1) return state;
  if (aircraft.twin && fraction > 0) {
    const mount = powerFraction({ ...damage, propeller: 0 }), [left, right] = enginePulls(state).map((pull, side) =>
      Math.min(pull, maxStaticThrust(aircraft) / 2 * mount * (1 - (damage.propellers?.[side] ?? 0)))) as [number, number];
    const thrust = left + right;
    return thrust === state.thrust ? state : { ...state, thrust, leftShare: thrust > 0 ? left / thrust : 0.5 };
  }
  const thrust = fraction === 0 ? 0 : Math.min(state.thrust, maxStaticThrust(aircraft) * fraction);
  return thrust === state.thrust ? state : { ...state, thrust };
}

const UP = vec3(0, 0, -1);
const DOWN = vec3(0, 0, 1);
const NEW_CONTACT_CLEARANCE_M = 1e-6;
// The wheel solver lands using a linearized clearance, so its integrated pose can retain
// small second-order clearance errors. This tolerance is for recording wheel hits only.
const WHEEL_CLEARANCE_TOLERANCE_M = 0.001;

function pointAt(motion: GroundMotion, offset: Vec3): Vec3 {
  return add(motion.position, rotateBodyToWorld(motion.attitude, offset));
}

function onPlane(point: Vec3): Vec3 {
  return vec3(point.x, point.y, GROUND_PLANE_Z);
}

function approachSpeed(motion: GroundMotion, offset: Vec3): number {
  return motion.velocity.z + rotateBodyToWorld(motion.attitude, cross(motion.rates, offset)).z;
}

/**
 * Take away the lift of the panels that are gone, at the arm it had, and drag the open ends.
 * An extra force after the step, so the trim of the whole airframe is never recomputed. The mass
 * of the pieces is not taken off: it is a few per cent and the CG does not move.
 */
function withoutPanels(
  aircraft: Aircraft, before: FlightState, next: FlightState, damage: DamageState, atmosphere: Atmosphere,
): FlightState {
  const { wings } = missing(damage);
  const air = rotateWorldToBody(before.attitude, sub(before.velocity, atmosphere.windAt(before.time)));
  const speed = magnitude(air);
  if (speed === 0 || (wings[0] === undefined && wings[1] === undefined)) return next;
  const alpha = angleOfAttack(air);
  const lift = liftForce(aircraft, alpha, speed, atmosphere.density, next.flap);
  const pressure = dynamicPressure(atmosphere.density, speed) * aircraft.geometry.wingArea;
  const halfSpan = aircraft.geometry.wingspan / 2;
  let force = vec3(0, 0, 0);
  let moment = vec3(0, 0, 0);
  wings.forEach((gone, index) => {
    if (gone === undefined) return;
    const side = (index === 0 ? -1 : 1) * halfSpan;
    const lost = scale(vec3(-Math.sin(alpha), 0, Math.cos(alpha)), lift * gone.liftShare);
    const drag = scale(air, -pressure * gone.edgeCd / speed);
    force = add(force, add(lost, drag));
    moment = add(moment, add(cross(vec3(0, side * gone.centroid, 0), lost), cross(vec3(0, side * gone.from, 0), drag)));
  });
  const loaded = weighed(aircraft, next.engine);
  return nudge(next,
    scale(rotateBodyToWorld(before.attitude, force), FIXED_STEP_SECONDS / loaded.mass.allUpMass),
    scale(solveInertia(inertiaTensor(loaded), moment), FIXED_STEP_SECONDS));
}

/** Change the velocity and rates of a finished step as if the step had integrated them. */
export function nudge(state: FlightState, velocity: Vec3, rates: Vec3): FlightState {
  const { attitude: q } = state;
  const half = 0.5 * FIXED_STEP_SECONDS;
  const spin = quatMultiply(q, { w: 0, x: rates.x, y: rates.y, z: rates.z });
  return {
    ...state,
    velocity: add(state.velocity, velocity),
    rates: add(state.rates, rates),
    position: add(state.position, scale(velocity, FIXED_STEP_SECONDS)),
    attitude: quatNormalize({ w: q.w + half * spin.w, x: q.x + half * spin.x, y: q.y + half * spin.y, z: q.z + half * spin.z }),
  };
}

function normalResponse(aircraft: Aircraft, motion: GroundMotion, offset: Vec3) {
  const upBody = rotateWorldToBody(motion.attitude, UP);
  const arm = cross(offset, upBody);
  const angular = solveInertia(inertiaTensor(aircraft), arm);
  return { angular, inverseMass: 1 / aircraft.mass.allUpMass + dot(angular, arm) };
}

/**
 * Score the strongest hit of one kind of ground contact: the wheels' tyres, or the tail's own point.
 *
 * For a contact that reached the plane, estimate the normal approach energy lost between step
 * samples. This does not distinguish load sharing, friction or aerodynamic changes from the contact
 * impulse. `zone` names which contact is being scored, and its threshold is the one that applies —
 * the wheels' and the tail's are separate provisional numbers, so the same reading scales two
 * different structures.
 */
function contactImpact(
  aircraft: Aircraft,
  zone: DamageZone,
  offsets: readonly Vec3[],
  before: FlightState,
  after: FlightState,
  thresholdScale: number,
  buried = WHEEL_CLEARANCE_TOLERANCE_M,
): ImpactEvent | undefined {
  const threshold = zones[zone].thresholdJ * thresholdScale;
  let hardest: ImpactEvent | undefined;
  for (const offset of offsets) {
    const point = pointAt(after, offset);
    const depth = point.z - GROUND_PLANE_Z;
    if (depth < -WHEEL_CLEARANCE_TOLERANCE_M || depth > buried) continue;
    const incoming = Math.max(0, approachSpeed(before, offset));
    const remaining = Math.max(0, approachSpeed(after, offset));
    const speedSquaredLost = incoming ** 2 - remaining ** 2;
    if (0.5 * speedSquaredLost * aircraft.mass.allUpMass <= threshold) continue;
    const { inverseMass } = normalResponse(aircraft, before, offset);
    const energyJ = 0.5 * speedSquaredLost / inverseMass;
    if (energyJ > threshold && (hardest === undefined || energyJ > hardest.energyJ)) {
      hardest = { zone, energyJ, point: onPlane(point) };
    }
  }
  return hardest;
}

/**
 * Score just the strongest wheel hit, on the gear's zone.
 */
function wheelImpact(
  aircraft: Aircraft,
  offsets: readonly Vec3[],
  before: FlightState,
  after: FlightState,
  thresholdScale: number,
): ImpactEvent | undefined {
  return contactImpact(aircraft, 'gear', offsets, before, after, thresholdScale);
}

/**
 * The structural stations: the points the model hits the strip with that no wheel and no ground
 * contact of their own resolves.
 *
 * The tail is deliberately **not** here. An airframe that declares a tail hard point has that
 * contact solved by `ground.ts`, with the wheels, inside `step` — so an impulse here would push the
 * same point twice, and the approach it would score has already been taken away by the time this
 * list is sampled. Its strike is scored the way the gear's is, from the two steps (see
 * `contactImpact`), at the same point in the data. What is left below are the proxies that have no
 * contact of their own: the wing tips, the spinner tip and the swept prop disc. Fuselage strikes
 * other than the declared tail point are still not resolved.
 */
type StructuralZone = Exclude<DamageZone, 'gear' | 'tail'>;
interface Station {
  readonly zone: StructuralZone;
  readonly offset: Vec3;
  readonly side?: EngineSide;
}

/** The stations that do not depend on the attitude: the end of each wing, wherever it is now, and the spinner. */
function fixedStations(aircraft: Aircraft, damage: DamageState): readonly Station[] {
  const [left, right] = missing(damage).wings;
  const [leftTip, rightTip, spinner] = restPoints(aircraft, left?.from, right?.from);
  return [
    { zone: 'wing', offset: leftTip },
    { zone: 'wing', offset: rightTip },
    { zone: 'motorMount', offset: aircraft.prop.fan?.nose ?? spinner },
  ];
}

function structuralStations(aircraft: Aircraft, motion: GroundMotion, motor: Vec3, damage: DamageState): readonly Station[] {
  const down = rotateWorldToBody(motion.attitude, DOWN);
  if (aircraft.prop.fan) return [...fixedStations(aircraft, damage), { zone: 'propeller', offset: aircraft.prop.fan.intake }];
  const rim = scale(normalize(vec3(0, down.y, down.z)), aircraft.prop.diameter / 2);
  if (aircraft.twin) {
    return [...fixedStations(aircraft, damage), ...engineOffsets(aircraft).map((engine, i) =>
      ({ zone: 'propeller' as const, offset: add(engine, rim), side: ENGINE_SIDES[i]! }))];
  }
  return [...fixedStations(aircraft, damage), { zone: 'propeller', offset: add(motor, rim) }];
}

/**
 * Opt-in fixed step; ordinary `step` is unchanged. Use the pristine configured
 * aircraft and the last returned damage, or `createDamageState()` on a new flight.
 * `thresholdScale` accepts the configuration's existing material proxy (default foam).
 * The caller owns critical-flight termination, per-frame event aggregation and reset.
 *
 * Split solve: wheels **and the declared tail hard point** are still solved by `step`. Structural
 * contacts are sampled at the resulting pose (not continuous collision detection), with a fixed
 * ordering for ties. A frictionless, zero-restitution point impulse removes normal approach
 * and transfers torque through the full inertia tensor. Plane projection removes
 * any positional overlap without adding energy. Coupled contacts, blade phase, fuselage strikes at
 * any point other than a declared tail hard point, and aerostructural failure are not resolved in
 * this provisional model.
 */
export function stepWithDamage(
  aircraft: Aircraft,
  state: FlightState,
  controls: ControlInputs & EngineSwitches,
  damage: DamageState,
  atmosphere: Atmosphere = STILL_AIR,
  brakes = 0,
  thresholdScale = 1,
  wingAboveCg?: number,
): DamageStep {
  if (!Number.isFinite(thresholdScale) || thresholdScale <= 0) {
    throw new RangeError('damage threshold scale must be positive and finite');
  }
  const effective = degradedAircraft(aircraft, damage);
  const deadStick = powerFraction(damage) === 0;
  const flipped = state.position.z > -LYING_REACH * aircraft.geometry.wingspan && isCapsized(state.attitude);
  const flown = deadStick ? deadStickAirframe(aircraft, effective) : effective;
  const ground = flipped ? capsizedAirframe(aircraft, flown, damage) : flown;
  const stepped = step(
    ground,
    capThrust(aircraft, damage, state),
    deadStick ? { ...controls, throttle: 0, ignition: false } : controls,
    atmosphere,
    brakes,
    wingAboveCg,
  );
  const next = damage.lost === undefined ? stepped : withoutPanels(effective, state, stepped, damage, atmosphere);
  const motor = thrustAxisOffset(aircraft);
  const reach = Math.max(aircraft.geometry.wingspan / 2 + meanChord(aircraft), magnitude(aircraft.prop.fan?.nose ?? motor) + aircraft.prop.diameter / 2);
  // Only the wheels this layout has and still carries: a belly skid is not a wheel to break.
  const offsets = contactOffsets(aircraft);
  // Legs that are not locked down carry none either.
  const legs = onLegs(aircraft, next);
  const wheels = legs ? wheelIds(aircraft).filter((id) => !damage.lost?.includes(id)).map((id) => offsets[id]) : [];
  const wheelReach = Math.max(...wheels.map(magnitude));
  // The tail hard point, when the airframe declares one: it reaches far enough aft that the wheels'
  // own reach is not what decides whether this step is near the strip.
  const tail = tailHardPoint(aircraft)?.offset;
  const groundReach = tail === undefined ? wheelReach : Math.max(wheelReach, magnitude(tail));
  if (!flipped && next.position.z + Math.max(reach, groundReach) < GROUND_PLANE_Z - WHEEL_CLEARANCE_TOLERANCE_M) {
    return { state: next, damage, impacts: [] };
  }

  const loaded = weighed(aircraft, next.engine);
  let motion = next;
  let accumulated = damage;
  const impacts: ImpactEvent[] = [];
  const gear = wheelImpact(loaded, wheels, state, next, thresholdScale);
  if (gear !== undefined) {
    impacts.push(gear);
    accumulated = recordImpact(accumulated, gear.zone, gear.energyJ, thresholdScale);
  }
  // The tail strike, scored exactly the way the wheels' is and for the same reason: the contact
  // itself belongs to `ground.ts`, so all that is left to do here is measure what it absorbed. An
  // airframe with no hard point has nothing to score, which is the PA-18. An airframe on its back
  // scores nothing here: that face looks at the sky, and whatever slowed the point was something else.
  if (tail !== undefined && rotateBodyToWorld(state.attitude, DOWN).z > 0) {
    const tailHit = contactImpact(loaded, 'tail', [tail], state, next, thresholdScale);
    if (tailHit !== undefined) {
      impacts.push(tailHit);
      accumulated = recordImpact(accumulated, tailHit.zone, tailHit.energyJ, thresholdScale);
    }
  }

  // An airframe that has lost a wheel or is on its back lies on these points, so `ground.ts` holds it up on them.
  const lying = wheels.length < 3 || flipped;
  let depth = 0;
  if (flipped) {
    // The canopy, the cowl and the tail break no zone of their own, like the belly: `groundDamage` judges the sink.
    const panels = shell(aircraft, damage).filter(({ part }) => part?.endsWith('Tip') || part?.endsWith('Wing')).map(({ offset }) => offset);
    const hit = contactImpact(loaded, 'wing', panels, state, next, thresholdScale, Infinity);
    if (hit !== undefined) {
      impacts.push(hit);
      accumulated = recordImpact(accumulated, 'wing', hit.energyJ, thresholdScale);
    }
    const held = standingAirframe(ground, gearAt(next));
    const stands = Object.values(contactOffsets(held)).filter(({ x }) => Number.isFinite(x));
    for (const offset of [...stands, ...held.gear.torn!.rests]) depth = Math.max(depth, pointAt(next, offset).z - GROUND_PLANE_Z);
    depth = Math.min(depth, PUSH_OUT_SPEED * FIXED_STEP_SECONDS);
  }
  for (const { zone, offset, side } of structuralStations(aircraft, next, motor, damage)) {
    if (zone === 'propeller' && (hasLostPropeller(damage) || (side && damage.lost?.includes(PROPELLER_PARTS[side])))) continue;
    const point = pointAt(next, offset);
    if (lying && zone !== 'propeller' && (flipped || point.z < GROUND_PLANE_Z + CONTACT_ENVELOPE_M)) {
      // The first touch of an intact aircraft is an impact however soft, as it is on the wheels' side.
      const touched = flipped && damage.lost === undefined && pointAt(state, offset).z < GROUND_PLANE_Z - NEW_CONTACT_CLEARANCE_M;
      // The outside round the nose hits as the nose, whichever of the two is lower.
      const face = flipped && zone === 'motorMount' ? shell(aircraft, damage).filter(({ offset: point, part }) => !part &&
        magnitude(sub(point, offset)) < NOSE_TO_SPAN * aircraft.geometry.wingspan).map((point) => point.offset) : [];
      const hit = contactImpact(loaded, zone, [offset, ...face], state, next, touched ? 0 : thresholdScale, flipped ? Infinity : undefined);
      if (hit !== undefined) {
        impacts.push(hit);
        accumulated = recordImpact(accumulated, zone, hit.energyJ, thresholdScale);
      }
      continue;
    }
    if (point.z < GROUND_PLANE_Z) continue;
    // Off its wheels the airframe would stand on the disc, and a blade cannot carry it: it snaps.
    if (zone === 'propeller' && lying) {
      accumulated = side ? withPropeller(accumulated, side, 1) : Object.freeze({ ...accumulated, propeller: 1 });
      impacts.push({ zone, energyJ: 2 * zones.propeller.thresholdJ * thresholdScale, point: onPlane(point), ...(side && { side }) });
      continue;
    }
    depth = Math.max(depth, point.z - GROUND_PLANE_Z);
    const speed = approachSpeed(motion, offset);
    if (speed <= 0) continue;
    const { angular, inverseMass } = normalResponse(loaded, motion, offset);
    const impulse = speed / inverseMass;
    const energyJ = 0.5 * impulse * speed;
    const changed = side ? recordPropellerImpact(accumulated, side, energyJ, thresholdScale) : recordImpact(accumulated, zone, energyJ, thresholdScale);
    // A resting contact still supports the model but is not a new impact on each tick. Sliding on a torn
    // end rocks it off the plane by micrometres, so there only a hit that could hurt an intact zone counts.
    const fresh = damage.lost === undefined && legs
      ? pointAt(state, offset).z < GROUND_PLANE_Z - NEW_CONTACT_CLEARANCE_M
      : energyJ > zones[zone].thresholdJ * thresholdScale;
    if (fresh || changed !== accumulated) {
      impacts.push({ zone, energyJ, point: onPlane(point), ...(side && { side }) });
    }
    accumulated = changed;
    motion = {
      ...motion,
      velocity: add(motion.velocity, scale(UP, impulse / loaded.mass.allUpMass)),
      rates: add(motion.rates, scale(angular, impulse)),
    };
  }
  if (depth > 0) motion = { ...motion, position: add(motion.position, scale(UP, depth)) };
  // A newly damaged prop cannot carry its pre-impact thrust into the next tick.
  return { state: capThrust(aircraft, accumulated, motion), damage: accumulated, impacts };
}
