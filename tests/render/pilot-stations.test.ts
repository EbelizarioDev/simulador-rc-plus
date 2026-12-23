/** Where each pilot stands and what he sees from there (S6, S7 of `odd/tasks/orden-23-dic.md`). */
import { InstancedMesh, Mesh, PerspectiveCamera, Raycaster, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { StartChoice, runwayPosition, seatStart, startPoints, zoneNames, defaultZone, type StartPoint } from '../../src/app/start-points';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { restHeight } from '../../src/core/ground';
import { initialState } from '../../src/core/simulation';
import { AppFlight } from '../../src/app/flight';
import { AIRCRAFT_REGISTRY, EXTRA_ID, aircraftById } from '../../src/data/aircraft/registry';
import { CameraRig } from '../../src/render/cameras';
import { Crew } from '../../src/render/crew';
import { Fields, type Field } from '../../src/render/fields';
import { airframeDimensions } from '../../src/render/geometry';
import { pitch } from '../../src/render/guamuchil-layout';
import { PilotSpots, eyeHeight, homeSpot, safeSpot, walkArea, type Spot } from '../../src/render/pilot-position';
import { Sky } from '../../src/render/sky';
import { stationSpot } from '../../src/render/stations';
import { FieldSurface } from '../../src/render/surface';
import { buildWorld, sceneBudget } from '../../src/render/world';
import { RACE_START_NORTH_M } from '../../src/sim/race';

const FIELDS = ['club', 'guamuchil', 'mesa'] as const;
const SEATS = [1, 2, 3, 4, 5, 6, 7, 8];
const world = buildWorld();
const fields = new Fields(world.scene, new Sky(world), new FieldSurface(world.scene));
const spots = (field: Field) => SEATS.map((seat) => stationSpot(field, seat - 1));
const seen = () => {
  world.scene.updateMatrixWorld(true);
  const found: Object3D[] = [];
  world.scene.traverseVisible((node) => { if (node instanceof Mesh && node.name !== 'daylight' && node.frustumCulled) found.push(node); });
  return found;
};
const largest = airframeDimensions(aircraftById(EXTRA_ID).aircraft);
/** The ground an aircraft covers there, wing and tail included, or a pilot with his transmitter. */
type Box = { south: number; north: number; west: number; east: number };
const covered = ({ north, east, headingDeg }: StartPoint): Box => {
  const a = headingDeg * Math.PI / 180, half = largest.wing.span / 2;
  const n: number[] = [], e: number[] = [];
  for (const ahead of [largest.noseX, largest.tailX]) for (const side of [-half, half]) {
    n.push(north + ahead * Math.cos(a) - side * Math.sin(a));
    e.push(east + ahead * Math.sin(a) + side * Math.cos(a));
  }
  return { south: Math.min(...n), north: Math.max(...n), west: Math.min(...e), east: Math.max(...e) };
};
const person = ({ north, east }: Spot): Box => ({ south: north - .3, north: north + .3, west: east - .2, east: east + .5 });
const gap = (a: Box, b: Box) => Math.max(a.south - b.north, b.south - a.north, a.west - b.east, b.west - a.east);

describe('the stations', () => {
  it.each(FIELDS)('of %s are eight, apart, inside the walk and clear of the scenery', (field) => {
    fields.select(field);
    const area = walkArea(field), ray = new Raycaster(), solid = seen();
    for (const [i, spot] of spots(field).entries()) {
      for (const other of spots(field).slice(i + 1)) expect(Math.hypot(spot.north - other.north, spot.east - other.east)).toBeGreaterThan(1.4);
      expect(safeSpot(field, spot)).toEqual(spot);
      expect(spot.east).toBeGreaterThan(area.west);
      // From all round towards the pilot's middle, at every height of his body.
      for (const y of [.12, .5, 1, 1.4, 1.75]) for (let a = 0; a < 16; a++) {
        const out = new Vector3(Math.cos(a * Math.PI / 8), 0, Math.sin(a * Math.PI / 8));
        ray.set(new Vector3(spot.north, y, spot.east).addScaledVector(out, .36), out.clone().negate());
        ray.far = .36;
        expect(ray.intersectObjects(solid, false).map(({ object }) => object.name), `${i + 1} at ${y}`).toEqual([]);
      }
    }
  });

  it.each(FIELDS)('of %s keep every pilot off every place an aircraft starts from', (field) => {
    const places = [...startPoints(field), ...SEATS.flatMap((seat) => [seatStart(field, 'runway', seat), seatStart(field, 'stations', seat)]),
      ...SEATS.map((seat) => { const { north, east } = runwayPosition(seat); return { north: RACE_START_NORTH_M + north, east, headingDeg: 0 }; })];
    for (const [i, spot] of spots(field).entries()) for (const place of places) {
      expect(gap(person(spot), covered(place)), `${i + 1} ${JSON.stringify(place)}`).toBeGreaterThan(.2);
    }
  });

  it('have a block each on both airfields, that K walks round', () => {
    const blocks = world.scene.getObjectByName('pilotStations') as InstancedMesh;
    expect(blocks.count).toBe(8);
    expect(spots('club')[2]).toEqual(homeSpot);
    expect(spots('mesa')).toEqual(spots('club'));
    for (const { north } of spots('club')) for (const east of [-10.3, -9.7]) {
      const { east: clear } = safeSpot('club', { north, east });
      expect(clear < -10.8 || clear > -9.2).toBe(true);
    }
  });

  it('are finished alike at the club: a painted block with its rail in front of each pilot', () => {
    fields.select('club');
    const solid = seen(), down = new Vector3(0, -1, 0);
    for (const { north } of spots('club')) {
      const hits = new Raycaster(new Vector3(north, 2, -9.62), down, 0, 1.2).intersectObjects(solid, false);
      expect(hits[0]?.point.y, `${north}`).toBeCloseTo(1.07, 2);
    }
  });

  it('fit with seven other pilots in the draws of a night field', () => {
    for (const field of FIELDS) {
      fields.select(field);
      expect(sceneBudget(world.scene).drawCalls, field).toBeLessThanOrEqual(16);
    }
    const crew = new Crew(world.scene);
    crew.gather(SEATS.slice(1).map((seat) => ({ seat, look: seat, spot: stationSpot('club', seat - 1) })));
    const before = sceneBudget(world.scene).drawCalls;
    crew.on = true;
    crew.draw(new Vector3(0, 40, 0), new Vector3(1, 1, 1));
    expect(sceneBudget(world.scene).drawCalls - before).toBeLessThanOrEqual(15);
    crew.gather([]);
  });
});

describe('the pilot’s own place', () => {
  it('is the station he was given, unless he moved with K, and a lesson keeps its own', () => {
    const own = new PilotSpots();
    let index: number | undefined;
    own.station = () => index;
    expect(own.at('club')).toEqual(homeSpot);
    expect(own.at('guamuchil')).toMatchObject({ north: 12, east: -21 });
    index = 6;
    for (const field of FIELDS) expect(own.at(field)).toEqual(stationSpot(field, 6));
    own.save('club', { north: 60, east: -12 });
    expect(own.at('club')).toEqual({ north: 60, east: -12 });
    expect(own.at('mesa')).toEqual(stationSpot('mesa', 6));
    own.lesson = true;
    for (const field of FIELDS) expect(own.at(field)).toEqual(homeSpot);
  });

  it('is his station again on entering a room, and what he chose alone comes back on leaving', () => {
    const own = new PilotSpots();
    own.station = () => 1;
    own.save('club', { north: 60, east: -12 });
    own.enterRoom(true);
    expect(own.at('club')).toEqual(stationSpot('club', 1));
    own.save('club', { north: 5, east: 12 });
    expect(own.at('club')).toEqual({ north: 5, east: 12 });
    own.enterRoom(false);
    expect(own.at('club')).toEqual({ north: 60, east: -12 });
    own.enterRoom(true);
    expect(own.at('club')).toEqual(stationSpot('club', 1));
  });

  it('follows the start chosen alone when it is a station, and every seat of a room has its own', () => {
    for (const field of FIELDS) {
      const points = startPoints(field), choice = new StartChoice({ getItem: () => null, setItem() {} });
      let stations = 0;
      for (const [i, point] of points.entries()) {
        choice.pick(field, i);
        const index = choice.at(field).station;
        if (index === undefined) continue;
        stations++;
        // His aircraft is in front of him, or a couple of paces to one side.
        const spot = stationSpot(field, index);
        expect(Math.hypot(point.north - spot.north, point.east - spot.east), point.label).toBeLessThan(4);
      }
      expect(stations).toBeGreaterThanOrEqual(4);
      for (const seat of SEATS) {
        const spot = stationSpot(field, seat - 1), start = seatStart(field, 'stations', seat);
        expect(Math.hypot(start.north - spot.north, start.east - spot.east)).toBeLessThan(4);
      }
    }
    expect(startPoints('club')[0]!.station).toBeUndefined();
  });
});

describe('in front of the stands of Guamúchil', () => {
  const solid = () => { fields.select('guamuchil'); return seen().filter(({ name }) => name === 'schoolGrounds'); };
  const label = (hit: { object: Object3D; instanceId?: number | undefined }) => (hit.object.userData.obstacles as string[])[hit.instanceId!];

  it('nothing of the roof or the stands is between the pilots and the pitch, the sky over it or straight up', () => {
    const grounds = solid(), ray = new Raycaster();
    const south = pitch.x - pitch.length / 2, west = pitch.z - pitch.width / 2;
    for (const { north, east } of spots('guamuchil')) {
      expect(east).toBeGreaterThan(-24.75);
      const eye = new Vector3(north, eyeHeight, east);
      const clear = (target: Vector3) => {
        const way = target.clone().sub(eye);
        ray.set(eye, way.clone().normalize());
        ray.far = way.length();
        const met = ray.intersectObjects(grounds, false).map(label).filter((name) => name === 'Gradas y letreros');
        expect(met, `${north} to ${target.toArray()}`).toEqual([]);
      };
      for (const height of [.2, 2, 6, 15, 40, 120]) {
        for (let x = 0; x <= 8; x++) for (let z = 0; z <= 6; z++) {
          clear(new Vector3(south + pitch.length * x / 8, height, west + pitch.width * z / 6));
        }
      }
      clear(new Vector3(north, 300, east));
      // Every elevation, from the edge of the pitch to the vertical, along the whole of its side.
      for (let up = 0; up <= 90; up += 2) for (let side = -85; side <= 85; side += 5) {
        const a = up * Math.PI / 180, b = side * Math.PI / 180;
        clear(eye.clone().add(new Vector3(Math.sin(b) * Math.cos(a), Math.sin(a), Math.cos(b) * Math.cos(a)).multiplyScalar(30)));
      }
    }
    // The old idea, the first row of seats, does meet the roof: the test can fail.
    ray.set(new Vector3(35, .255 + eyeHeight, -26.6), new Vector3(0, 1, .6).normalize());
    ray.far = 100;
    expect(ray.intersectObjects(grounds, false).map(label)).toContain('Gradas y letreros');
  });

  it('every aircraft rolls straight from there to the middle of the pitch without touching anything', () => {
    solid();
    const starts = [...SEATS.map((seat) => seatStart('guamuchil', 'stations', seat)), ...startPoints('guamuchil').slice(8)];
    for (const { id, aircraft } of AIRCRAFT_REGISTRY) for (const start of starts) {
      expect(start.headingDeg).toBe(90);
      const size = airframeDimensions(aircraft), attitude = quatFromAxisAngle(vec3(0, 0, 1), Math.PI / 2);
      for (let east = start.east; east <= pitch.z; east += .25) {
        const at = initialState({ position: vec3(start.north, east, -restHeight(aircraft)), attitude });
        expect(fields.obstacles.hit(at, at, size), `${id} ${start.north} at ${east}`).toBeUndefined();
      }
    }
  });

  it('is flown there: the engine takes the largest aircraft onto the pitch, whole', () => {
    solid();
    const { aircraft } = aircraftById(EXTRA_ID), flight = new AppFlight(false, aircraft);
    flight.startPoint = () => seatStart('guamuchil', 'stations', 8);
    flight.reset();
    flight.obstacleTest = (a, b) => fields.obstacles.contacts(a, b, largest);
    flight.controls = { ...flight.controls, throttle: .3 };
    for (let i = 0; i < 250 * 25 && flight.state.position.y < -10; i++) flight.stepOnce();
    expect(flight.state.position.y).toBeGreaterThanOrEqual(-10);
    expect(flight.crashed).toBe(false);
    expect(flight.obstacle).toBeUndefined();
  });

  it('is where a flight alone and a room begin unless the pilot chose another place, whose number keeps its meaning', () => {
    const fresh = new StartChoice({ getItem: () => null, setItem() {} });
    expect(fresh.at('guamuchil').label).toMatch(/gradas/i);
    expect(fresh.index('club')).toBe(0);
    expect(fresh.index('mesa')).toBe(0);
    const old = ['Cancha · inicio', 'Cancha · extremo opuesto', 'Esquina 1', 'Esquina 2', 'Esquina 3', 'Esquina 4', 'Banda oeste', 'Banda este'];
    old.forEach((name, i) => {
      const saved = new StartChoice({ getItem: () => JSON.stringify({ guamuchil: i }), setItem() {} });
      expect(saved.at('guamuchil').label).toBe(name);
    });
    expect(zoneNames('guamuchil')).toEqual({ runway: 'Cancha', stations: 'Gradas' });
    expect(FIELDS.map(defaultZone)).toEqual(['runway', 'stations', 'runway']);
  });

  it('keeps an aircraft overhead in the pilot’s view', () => {
    const rig = new CameraRig(1.7, largest);
    rig.setMode('pilot-station');
    for (const spot of spots('guamuchil')) {
      rig.pilotSpot = spot;
      rig.update(initialState({ position: vec3(spot.north, spot.east + 4, -30) }), 0);
      const camera: PerspectiveCamera = rig.camera;
      expect(camera.position.toArray()).toEqual([spot.north, eyeHeight, spot.east]);
      expect(camera.getWorldDirection(new Vector3()).y).toBeGreaterThan(.98);
    }
  });
});
