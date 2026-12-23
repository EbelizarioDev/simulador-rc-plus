import { describe, expect, it } from 'vitest';
import { BoxGeometry, Mesh, Scene } from 'three';
import { AIRCRAFT, AppFlight, stripState } from '../../src/app/flight';
import { FlightHistory, snapshot } from '../../src/app/history';
import { telemetryCsv } from '../../src/app/replay';
import { createDamageState, stepWithDamage, type DamageState, type LostPart } from '../../src/core/damage';
import { NEUTRAL_CONTROLS, type ControlInputs } from '../../src/core/forces';
import { rotateBodyToWorld, vec3, type Vec3 } from '../../src/core/frames';
import { initialState, step, type FlightState } from '../../src/core/simulation';
import { trimPoint } from '../../src/core/trim';
import { AIRCRAFT_REGISTRY, aircraftById, EXTRA_ID, MUSTANG_1450_ID, MUSTANG_800_ID, T28_ID } from '../../src/data/aircraft/registry';
import { airframeDimensions } from '../../src/render/geometry';
import { FieldObstacles } from '../../src/render/obstacles';

const size = airframeDimensions(AIRCRAFT);
const HALF_SPAN = size.wing.span / 2;

type Block = { north: number; east: number; height: number; size: [north: number, up: number, east: number] };
const post = (north: number, east: number): Block => ({ north, east, height: 0, size: [.08, 40, .08] });

/** A flight among solid blocks, wired the way main.ts wires it. */
function among(blocks: readonly Block[], state: FlightState, aircraft = AIRCRAFT): AppFlight {
  const scene = new Scene();
  for (const block of blocks) {
    const mesh = new Mesh(new BoxGeometry(...block.size));
    mesh.name = 'fenceRails';
    mesh.position.set(block.north, block.height, block.east);
    scene.add(mesh);
  }
  const obstacles = new FieldObstacles(scene);
  const flight = new AppFlight(false, aircraft);
  const dimensions = airframeDimensions(aircraft);
  flight.obstacleTest = (before, after) => obstacles.contacts(before, after, dimensions, flight.damage.lost);
  flight.state = state;
  return flight;
}
const flying = (speed: number, velocity = vec3(speed, 0, 0)) => initialState({ position: vec3(0, 0, -10), velocity });
const rolling = (speed: number) => ({ ...stripState(AIRCRAFT), velocity: vec3(speed, 0, 0) });
const run = (flight: AppFlight, seconds: number) => {
  for (let i = 0; i < seconds * 250; i++) flight.stepOnce();
  return flight;
};
/** Fly on and say whether anything was touched on the way. */
const touches = (flight: AppFlight, seconds: number) => {
  let touched = false;
  for (let i = 0; i < seconds * 250; i++) {
    flight.stepOnce();
    touched ||= flight.obstacle === 'Cerca';
  }
  return touched;
};
const heading = (flight: AppFlight) => {
  const nose = rotateBodyToWorld(flight.state.attitude, vec3(1, 0, 0));
  return Math.atan2(nose.y, nose.x);
};
const bank = (state: FlightState) =>
  Math.atan2(rotateBodyToWorld(state.attitude, vec3(0, 1, 0)).z, rotateBodyToWorld(state.attitude, vec3(0, 0, 1)).z);
const speed = ({ velocity: v }: FlightState) => Math.hypot(v.x, v.y, v.z);
const without = (...lost: LostPart[]): DamageState => Object.freeze({ ...createDamageState(), lost: Object.freeze(lost) });

/** The post stands just ahead of the outer wing panel. */
const tipHit = (speed: number, side: 1 | -1, state = flying(speed)) => among([post(.2, side * HALF_SPAN * .9)], state);

describe('hitting an obstacle moves the aircraft', () => {
  it('turns toward the side a slow wingtip touches, and nothing comes off', () => {
    const [left, right] = [tipHit(3, -1, rolling(3)), tipHit(3, 1, rolling(3))];
    for (const flight of [left, right]) expect(touches(flight, .3)).toBe(true);
    expect(heading(left)).toBeLessThan(-.15);
    expect(heading(right)).toBeCloseTo(-heading(left), 6);
    for (const flight of [left, right]) {
      expect(flight.state.velocity.x).toBeLessThan(2.8);
      expect(flight.damage).toEqual(createDamageState());
      expect(flight.crashed).toBe(false);
    }
  });

  for (const { id, aircraft } of AIRCRAFT_REGISTRY) {
    it(`swings the ${id} toward a post it taxies into, without spinning around`, () => {
      const half = airframeDimensions(aircraft).wing.span / 2;
      const flight = among([post(1.5, -half * .95)], { ...stripState(aircraft), velocity: vec3(2, 0, 0) }, aircraft);
      run(flight, 6);
      expect(heading(flight)).toBeLessThan(-.35);
      expect(heading(flight)).toBeGreaterThan(-1.8);
      expect(flight.damage.lost).toBeUndefined();
    });
  }

  it('stops on a symmetric head-on touch without turning', () => {
    const wall: Block = { north: 1, east: 0, height: 0, size: [.1, 40, 40] };
    const flight = among([wall], rolling(1.5));
    expect(touches(flight, 1)).toBe(true);
    expect(flight.crashed).toBe(false);
    expect(Math.abs(heading(flight))).toBeLessThan(1e-3);
    expect(flight.state.position.x).toBeLessThan(1 - .05 - size.noseX + .01);
  });

  it('holds a sustained push against a wall without passing, shaking or gaining energy', () => {
    const wall: Block = { north: 1.5, east: 0, height: 0, size: [.1, 40, 40] };
    const flight = among([wall], rolling(1));
    flight.controls = { ...NEUTRAL_CONTROLS, throttle: .5 };
    run(flight, 3);
    let [near, far, fastest, events] = [Infinity, -Infinity, 0, 0];
    for (let i = 0; i < 1250; i++) {
      flight.stepOnce();
      const { x } = flight.state.position;
      near = Math.min(near, x);
      far = Math.max(far, x);
      fastest = Math.max(fastest, speed(flight.state));
      events += flight.impacts.length;
    }
    expect(flight.crashed).toBe(false);
    expect(far).toBeLessThan(1.45 - size.noseX + .02);
    expect(far - near).toBeLessThan(.005);
    expect(fastest).toBeLessThan(.1);
    expect(events).toBe(0);
  });

  it('pivots around a post under power without the air throwing it', () => {
    for (const [speedMs, throttle, east] of [[4, .3, -.25], [3, .6, -.25], [4, .3, -.1]] as const) {
      const flight = among([post(1, east)], rolling(speedMs));
      flight.controls = { ...NEUTRAL_CONTROLS, throttle };
      let fastest = 0;
      for (let i = 0; i < 1000; i++) {
        flight.stepOnce();
        fastest = Math.max(fastest, speed(flight.state));
      }
      expect(fastest).toBeLessThan(8);
    }
  });

  it('never adds energy while a wing scrapes along a wall', () => {
    const wall: Block = { north: 0, east: HALF_SPAN + .501, height: 10, size: [50, 8, 1] };
    const flight = among([wall], flying(12, vec3(12, 2, 0)));
    const energy = ({ state }: AppFlight) => .5 * speed(state) ** 2 - 9.81 * state.position.z;
    let last = energy(flight);
    for (let i = 0; i < 100; i++) {
      flight.stepOnce();
      expect(energy(flight)).toBeLessThan(last + .02);
      last = energy(flight);
      const tip = flight.state.position.y + rotateBodyToWorld(flight.state.attitude, vec3(0, HALF_SPAN, 0)).y;
      expect(tip).toBeLessThan(HALF_SPAN + .06);
    }
    expect(flight.damage).toEqual(createDamageState());
    // The scrape drags the wing back: the nose comes round toward the wall.
    expect(flight.state.rates.z).not.toBe(0);
  });

  it('flies exactly the same trajectory while nothing touches', () => {
    const flight = tipHit(13, 1, initialState({ position: vec3(50, 0, -30), velocity: vec3(13, 0, 0) }));
    flight.controls = { ...NEUTRAL_CONTROLS, throttle: .6, aileron: .1, elevator: .1 };
    let expected = flight.state;
    for (let i = 0; i < 1000; i++) {
      expected = step(AIRCRAFT, expected, flight.controls);
      flight.stepOnce();
    }
    expect(flight.state).toEqual(expected);
    expect(flight.damage.lost).toBeUndefined();
  });
});

describe('pieces come off one by one', () => {
  for (const [side, tip, wing] of [[-1, 'leftTip', 'leftWing'], [1, 'rightTip', 'rightWing']] as const) {
    it(`sheds only the ${tip} on a medium hit, and the ${wing} on a fast one`, () => {
      const medium = tipHit(6.5, side);
      run(medium, .1);
      expect(medium.damage.lost).toEqual([tip]);
      expect(medium.crashed).toBe(false);
      expect(Math.sign(medium.state.rates.z)).toBe(side);
      const fast = tipHit(11, side);
      run(fast, .1);
      expect(fast.damage.lost).toEqual([wing]);
      expect(fast.crashed).toBe(false);
      // The piece gives way, so it cannot take all the speed.
      expect(fast.state.velocity.x).toBeGreaterThan(8.5);
    });
  }

  it('takes the main wheel along with a wing that carries the leg, and only on that aircraft', () => {
    for (const { id, aircraft } of AIRCRAFT_REGISTRY) {
      const dims = airframeDimensions(aircraft);
      for (const [side, wing, wheel] of [[-1, 'leftWing', 'mainLeft'], [1, 'rightWing', 'mainRight']] as const) {
        const east = side * dims.wing.span * .35;
        const flight = among([post(dims.wing.leadingEdgeX + .1, east)], flying(11), aircraft);
        run(flight, .06);
        expect(flight.damage.lost, id).toEqual([T28_ID, MUSTANG_1450_ID, MUSTANG_800_ID].includes(id) ? [wing, wheel] : aircraft.twin ? [wing, side < 0 ? 'leftPropeller' : 'rightPropeller'] : [wing]);
        expect(flight.crashed, id).toBe(false);
      }
    }
  });

  it('needs the outer panel for a tip: the same hit closer in only dents the wing', () => {
    const flight = run(among([post(.2, -HALF_SPAN * .5)], flying(6.5)), .1);
    expect(flight.damage.lost).toBeUndefined();
    expect(flight.damage.wing).toBeGreaterThan(0);
  });

  for (const [side, part] of [[-1, 'leftStabilizer'], [1, 'rightStabilizer']] as const) {
    it(`sheds the ${part} and keeps part of the elevator`, () => {
      const { leadingEdgeX, span } = size.tailplane;
      const flight = run(among([post(leadingEdgeX + .1, side * span * .4)], flying(6.5)), .06);
      expect(flight.damage.lost).toEqual([part]);
      expect(flight.crashed).toBe(false);
      const authority = (damage: DamageState) => {
        const at = (elevator: number) =>
          stepWithDamage(AIRCRAFT, flying(13), { ...NEUTRAL_CONTROLS, elevator }, damage).state.rates.y;
        return at(1) - at(0);
      };
      expect(authority(flight.damage) / authority(createDamageState())).toBeCloseTo(.5, 6);
    });
  }

  const { gear } = size;
  for (const [wheel, x, y] of [
    ['mainLeft', gear.mainStationX, -gear.halfTrack],
    ['mainRight', gear.mainStationX, gear.halfTrack],
    [gear.thirdStationId, gear.thirdStationX, 0],
  ] as const) {
    it(`tears off the ${wheel} wheel and settles on what is left`, () => {
      const kerb: Block = { north: x + gear.wheelRadius + .06, east: y, height: 0, size: [.03, .09, .03] };
      const flight = among([kerb], rolling(7));
      run(flight, .1);
      expect(flight.damage.lost).toEqual([wheel]);
      flight.brakes = 1;
      run(flight, 12);
      expect(flight.crashed).toBe(false);
      const height = -flight.state.position.z;
      expect(height).toBeGreaterThan(.02);
      expect(height).toBeLessThan(-stripState(AIRCRAFT).position.z);
      const rest = flight.state;
      run(flight, 2);
      expect(speed(flight.state)).toBeLessThan(.05);
      expect(Math.hypot(flight.state.position.x - rest.position.x, flight.state.position.y - rest.position.y,
        flight.state.position.z - rest.position.z)).toBeLessThan(.002);
    });
  }

  it('slides to a stop on its belly without any wheel, neither braking nor steering', () => {
    const lost = without('mainLeft', 'mainRight', 'nose');
    const slide = (rudder: number, brakes: number) => {
      let [state, damage] = [initialState({ position: vec3(0, 0, -.06), velocity: vec3(6, 0, 0) }), lost];
      for (let i = 0; i < 1500; i++) {
        ({ state, damage } = stepWithDamage(AIRCRAFT, state, { ...NEUTRAL_CONTROLS, rudder }, damage, undefined, brakes));
      }
      return state;
    };
    const plain = slide(0, 0);
    expect(speed(plain)).toBe(0);
    expect(-plain.position.z).toBeCloseTo(size.fuselageHeight / 2 - size.wing.midPlaneY * .24, 2);
    expect(plain.position.x).toBeLessThan(6);
    expect(slide(0, 1)).toEqual(plain);
  });

  it('destroys the aircraft on a very fast or direct hit, but never on a wheel alone', () => {
    const tip = run(tipHit(16.5, -1), .1);
    expect(tip.crashed).toBe(true);
    expect(tip.state.thrust).toBe(0);
    expect(run(among([post(.6, 0)], flying(12)), .1).crashed).toBe(true);
    const wheel = among([{ north: .15, east: -gear.halfTrack, height: 0, size: [.03, .09, .03] }], rolling(18));
    run(wheel, .02);
    expect(wheel.damage.lost).toEqual(['mainLeft']);
    expect(wheel.crashed).toBe(false);
  });

  it('counts one encounter once per struck piece, and again after it ends', () => {
    const wall: Block = { north: 0, east: HALF_SPAN + .501, height: 10, size: [50, 40, 1] };
    const flight = among([wall], flying(12, vec3(12, 4, 0)));
    flight.stepOnce();
    expect(flight.impacts.map(({ zone }) => zone)).toEqual(['wing']);
    const { wing } = flight.damage;
    for (let i = 0; i < 25; i++) {
      flight.stepOnce();
      expect(flight.impacts).toEqual([]);
    }
    expect(flight.damage.wing).toBe(wing);
    flight.state = flying(12);
    flight.stepOnce();
    expect(flight.obstacle).toBeUndefined();
    flight.state = flying(12, vec3(12, 4, 0));
    flight.stepOnce();
    expect(flight.damage.wing).toBeGreaterThan(wing);
  });
});

describe('the ground takes pieces too', () => {
  it('tears off the tip that digs in hard enough to destroy the wing', () => {
    const flight = new AppFlight();
    const roll = -.6;
    flight.state = initialState({
      position: vec3(0, 0, -HALF_SPAN * Math.sin(.6) - .02), velocity: vec3(12, 0, 4.5),
      attitude: { w: Math.cos(roll / 2), x: Math.sin(roll / 2), y: 0, z: 0 },
    });
    for (let i = 0; i < 10; i++) flight.stepOnce();
    expect(flight.damage.wing).toBe(1);
    expect(flight.damage.lost).toEqual(['leftTip']);
    expect(flight.crashed).toBe(false);
  });

  it('does not count the slide on a torn wing as a new impact on every step', () => {
    const flight = tipHit(10, -1, rolling(10));
    let events = 0;
    for (let i = 0; i < 1500; i++) {
      flight.stepOnce();
      events += flight.impacts.length;
    }
    expect(flight.damage.lost).toContain('leftWing');
    expect(events).toBeLessThan(20);
  });

  it('still wrecks the aircraft when it falls hard on its belly', () => {
    const flight = new AppFlight();
    flight.restore({ ...snapshot(flight, false), damage: without('mainLeft', 'mainRight', 'nose'),
      state: initialState({ position: vec3(0, 0, -.2), velocity: vec3(5, 0, 11) }) });
    run(flight, .2);
    expect(flight.crashed).toBe(true);
  });
});

describe('flying without a piece', () => {
  /** Fly from trim with a pilot who sees the bank. */
  function fly(damage: DamageState, seconds: number, stick: (state: FlightState) => Partial<ControlInputs>, aircraft = AIRCRAFT) {
    const { speedMs, throttle, alphaRad } = trimPoint(aircraft);
    let state = initialState({ position: vec3(0, 0, -60), velocity: vec3(speedMs, 0, 0), thrust: 3,
      attitude: { w: Math.cos(alphaRad / 2), x: 0, y: Math.sin(alphaRad / 2), z: 0 } });
    const banks: number[] = [];
    for (let i = 0; i < seconds * 250; i++) {
      state = stepWithDamage(aircraft, state, { ...NEUTRAL_CONTROLS, throttle, ...stick(state) }, damage).state;
      banks.push(bank(state));
    }
    return { state, banks };
  }
  const level = (state: FlightState) => ({ aileron: -3 * bank(state) - .5 * state.rates.x });

  for (const [side, tip, wing] of [[-1, 'leftTip', 'leftWing'], [1, 'rightTip', 'rightWing']] as const) {
    it(`rolls toward the missing ${tip} with the stick free, and holds level with the ailerons`, () => {
      expect(side * fly(without(tip), 1.5, () => ({})).state.rates.x).toBeGreaterThan(0);
      expect(side * fly(without(tip), 1.5, () => ({})).banks.at(-1)!).toBeGreaterThan(.25);
      const held = fly(without(tip), 8, level);
      expect(Math.max(...held.banks.map(Math.abs))).toBeLessThan(.4);
      expect(-held.state.position.z).toBeGreaterThan(20);
    });

    it(`cannot hold level without the ${wing}`, () => {
      // The aerobatic model has by far the strongest ailerons.
      for (const aircraft of [AIRCRAFT, aircraftById(EXTRA_ID).aircraft]) {
        const lost = fly(without(wing), 1.2, () => ({ aileron: -side }), aircraft);
        expect(side * lost.state.rates.x).toBeGreaterThan(0);
        expect(side * lost.banks.at(-1)!).toBeGreaterThan(.25);
      }
    });
  }

  it('halves the elevator again with both stabilizers gone, but never to zero', () => {
    const pull = (damage: DamageState) => {
      const at = (elevator: number) =>
        stepWithDamage(AIRCRAFT, flying(13), { ...NEUTRAL_CONTROLS, elevator }, damage).state.rates.y;
      return at(1) - at(0);
    };
    expect(pull(without('leftStabilizer', 'rightStabilizer')) / pull(createDamageState())).toBeCloseTo(.25, 6);
  });

  it('rewinds to the pieces of the moment shown, and exports the same columns as before', () => {
    const flight = tipHit(6.5, -1);
    const history = new FlightHistory();
    history.observe(flight, false);
    run(flight, .1);
    history.observe(flight, false, true);
    const kept = flight.damage;
    run(flight, .2);
    const track = history.track;
    // The export keeps the columns it always had.
    const [heads, first] = telemetryCsv(track, 'ranger', 'foam').trim().split('\r\n').map((row) => row.split(','));
    expect(heads!.at(-1)).toBe('emergencia');
    expect(first).toHaveLength(heads!.length);
    history.rewind(flight, track[1]);
    expect(flight.damage).toBe(kept);
    flight.stepOnce();
    expect(flight.damage.lost).toEqual(['leftTip']);
    history.rewind(flight, track[0]);
    expect(flight.damage.lost).toBeUndefined();
  });
});
