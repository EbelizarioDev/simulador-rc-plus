import { expect, it } from 'vitest';
import { BoxGeometry, Mesh, Scene } from 'three';
import { AIRCRAFT, AppFlight, stripState } from '../../src/app/flight';
import { createDamageState } from '../../src/core/damage';
import { vec3 } from '../../src/core/frames';
import { initialState } from '../../src/core/simulation';
import { aircraftById, EXTRA_ID } from '../../src/data/aircraft/registry';
import { CONFIGURATION_ENTRIES } from '../../src/data/config';
import { airframeDimensions } from '../../src/render/geometry';
import { FieldObstacles } from '../../src/render/obstacles';
import { LimboBar, LIMBO_BAR_LABEL } from '../../src/render/limbo-bar';
import { LIMBO_START_HEIGHT_M } from '../../src/sim/limbo';

function sideSwipe(speed: number, aircraft = AIRCRAFT) {
  const flight = new AppFlight(false, aircraft);
  const dimensions = airframeDimensions(aircraft);
  const scene = new Scene();
  const wall = new Mesh(new BoxGeometry(50, 4, 1));
  wall.name = 'club';
  wall.position.set(0, 10, dimensions.wing.span / 2 + .501);
  scene.add(wall);
  const obstacles = new FieldObstacles(scene);
  flight.obstacleTest = (a, b) => obstacles.contact(a, b, dimensions);
  flight.state = initialState({ position: vec3(0, 0, -10), velocity: vec3(18, speed, 0) });
  flight.stepOnce();
  return flight;
}

it('ignores a fast pass grazing a wall at low normal speed', () => {
  const flight = sideSwipe(1);
  expect(flight.obstacle).toBe('Instalaciones del club');
  expect(flight.damage).toEqual(createDamageState());
  expect(flight.crashed).toBe(false);
});

it('scores a sustained lateral hit once, leaving the wing partly functional and the flight live', () => {
  const flight = sideSwipe(4);
  const { wing } = flight.damage;
  expect(wing).toBeGreaterThan(0);
  expect(wing).toBeLessThan(1);
  expect(flight.damage).toEqual({ ...createDamageState(), wing });
  expect(flight.impacts.map(hit => hit.zone)).toEqual(['wing']);
  for (let i = 0; i < 8; i++) flight.stepOnce();
  expect(flight.impacts).toEqual([]);
  expect(flight.damage.wing).toBe(wing);
  expect(flight.state.time).toBeGreaterThan(.03);
  expect(flight.crashed).toBe(false);
});

it('distinguishes the reinforced aerobatic model and more fragile balsa at equal normal speed', () => {
  const balsa = CONFIGURATION_ENTRIES.find(entry => entry.configuration.selection.structure === 'balsa')!;
  const foam = sideSwipe(4).damage.wing;
  expect(sideSwipe(4, balsa.aircraft).damage.wing).toBeGreaterThan(foam);
  expect(sideSwipe(4, aircraftById(EXTRA_ID).aircraft).damage.wing).toBeLessThan(foam);
});

it('still destroys the aircraft on a high-speed direct hit', () => {
  const flight = sideSwipe(16);
  expect(flight.crashed).toBe(true);
  expect(flight.state.thrust).toBe(0);
});

it('preserves high-speed limbo crashes with the full surface contact', () => {
  const scene = new Scene();
  const bar = new LimboBar();
  scene.add(bar.group);
  bar.show(LIMBO_START_HEIGHT_M);
  const obstacles = new FieldObstacles(scene);
  const dimensions = airframeDimensions(AIRCRAFT);
  const flight = new AppFlight();
  flight.obstacleTest = (a, b) => obstacles.contact(a, b, dimensions);
  flight.state = initialState({ position: vec3(37, 0, -6.1), velocity: vec3(16, 0, 0) });
  for (let i = 0; i < 200 && !flight.crashed; i++) flight.stepOnce();
  expect(flight.obstacle).toBe(LIMBO_BAR_LABEL);
  expect(flight.crashed).toBe(true);
  expect(flight.damage.wing).toBe(1);
  expect(flight.damage.motorMount).toBe(1);
});

for (const [aircraft, wheel] of [[AIRCRAFT, 'nose'], [aircraftById(EXTRA_ID).aircraft, 'main(Left|Right)']] as const) {
  it(`can break just the landing gear of ${aircraft.name}`, () => {
    const flight = new AppFlight(false, aircraft);
    const rest = stripState(aircraft);
    flight.state = { ...rest, position: vec3(0, 0, rest.position.z - .005), velocity: vec3(10, 0, 5.5) };
    let steps = 0;
    while (!flight.damage.gear && steps++ < 25) flight.stepOnce();
    // The wheel under the hardest hit comes off; what the airframe then falls on is its own story.
    expect(flight.damage).toEqual({ ...createDamageState(), gear: 1, lost: [expect.stringMatching(wheel)] });
    for (; steps < 25; steps++) flight.stepOnce();
    expect(flight.damage).toMatchObject({ gear: 1, wing: 0, motorMount: 0, tail: 0 });
    expect(flight.crashed).toBe(false);
  });
}
