import { describe, expect, it } from 'vitest';
import { AIRCRAFT, AppFlight, stripState } from '../../src/app/flight';
import { CLEAR_M, StartChoice, roomStart, runwayPosition, seatStart, startPoints, type StartPoint, type StartZone } from '../../src/app/start-points';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { restHeight } from '../../src/core/ground';
import { initialState } from '../../src/core/simulation';
import { RACE_START_NORTH_M } from '../../src/sim/race';
import { AIRCRAFT_REGISTRY, EXTRA_ID, aircraftById } from '../../src/data/aircraft/registry';
import { Fields } from '../../src/render/fields';
import { airframeDimensions } from '../../src/render/geometry';
import { Sky } from '../../src/render/sky';
import { FieldSurface } from '../../src/render/surface';
import { buildWorld } from '../../src/render/world';
import { collision } from '../../multiplayer/collisions.mjs';

const FIELDS = ['club', 'guamuchil', 'mesa'] as const;
const ZONES: readonly StartZone[] = ['runway', 'stations'];
const SEATS = [1, 2, 3, 4, 5, 6, 7, 8];
const world = buildWorld();
const fields = new Fields(world.scene, new Sky(world), new FieldSurface(world.scene));
const placed = (start: StartPoint, ahead: number, height: number) => {
  const heading = start.headingDeg * Math.PI / 180;
  return initialState({
    position: vec3(start.north + ahead * Math.cos(heading), start.east + ahead * Math.sin(heading), -height),
    attitude: quatFromAxisAngle(vec3(0, 0, 1), heading),
  });
};
/** What the aircraft touches standing there and rolling straight on for `reach` metres. */
const inTheWay = (start: StartPoint, reach: number, aircraft = AIRCRAFT) => {
  const size = airframeDimensions(aircraft);
  for (let ahead = 0; ahead <= reach; ahead += 0.25) {
    const at = placed(start, ahead, restHeight(aircraft));
    const hit = fields.obstacles.hit(at, at, size);
    if (hit) return `${hit} at ${ahead} m`;
  }
  return undefined;
};

/** An aircraft at rest there, as the server keeps it. */
const standing = (id: string, start: StartPoint) => {
  const { position: p, attitude: q } = stripState(aircraftById(id).aircraft, start);
  return { aircraft: id, pose: [p.x, p.y, p.z, q.x, q.y, q.z, q.w, 0, 0, 0, 0, 0, 1], before: 0, seen: 10 };
};

describe('the start points of each field', () => {
  for (const field of FIELDS) {
    it(`${field}: offers its distinct places, all clear for every aircraft, with a way to the runway`, () => {
      fields.select(field);
      const points = startPoints(field);
      // Guamúchil has four more, in front of its stands.
      expect(points).toHaveLength(field === 'guamuchil' ? 12 : 8);
      expect(new Set(points.map((p) => p.label)).size).toBe(points.length);
      expect(points[0]).toMatchObject({ north: 0, east: 0, headingDeg: 0 });
      for (const [i, a] of points.entries()) {
        for (const b of points.slice(i + 1)) expect(Math.hypot(a.north - b.north, a.east - b.east)).toBeGreaterThan(5);
        const reach = a.label.startsWith('Estación') ? 8.2 : 20;
        for (const { id, aircraft } of AIRCRAFT_REGISTRY) expect(inTheWay(a, reach, aircraft), `${a.label} ${id}`).toBeUndefined();
      }
    });

    it(`${field}: a room's places are clear, apart from each other, and leave room to accelerate`, () => {
      fields.select(field);
      const places = ZONES.flatMap((zone) => SEATS.map((seat) => seatStart(field, zone, seat)));
      for (const [i, a] of places.entries()) {
        for (const { id, aircraft } of AIRCRAFT_REGISTRY) {
          expect(inTheWay(a, a.headingDeg === 0 ? 20 : 8.2, aircraft), `place ${i} ${id}`).toBeUndefined();
        }
        for (const b of places.slice(i + 1)) {
          expect(Math.hypot(a.north - b.north, a.east - b.east), `${i}`).toBeGreaterThan(2.9);
          // Nobody starts in front of anybody else within the length of a take-off.
          const heading = a.headingDeg * Math.PI / 180;
          const [n, e] = [b.north - a.north, b.east - a.east];
          const ahead = n * Math.cos(heading) + e * Math.sin(heading);
          const aside = Math.abs(e * Math.cos(heading) - n * Math.sin(heading));
          if (ahead > 0 && ahead < 40 && a.headingDeg === b.headingDeg) expect(aside).toBeGreaterThan(2.9);
        }
      }
    });
  }

  it('the server’s collision never fires between eight aircraft standing at their places, whichever they are', () => {
    for (const { id } of AIRCRAFT_REGISTRY) for (const field of FIELDS) for (const zone of ZONES) {
      const rows = SEATS.map((seat) => standing(id, seatStart(field, zone, seat)));
      for (const [i, a] of rows.entries()) for (const b of rows.slice(i + 1)) expect(collision(a, b)).toBeUndefined();
    }
  });

  it('no two aircraft touch at the distance the room calls clear, however they point', () => {
    for (let one = 0; one < 360; one += 30) for (let two = 0; two < 360; two += 30) for (let side = 0; side < 360; side += 30) {
      const at = side * Math.PI / 180;
      expect(collision(standing(EXTRA_ID, { north: 0, east: 0, headingDeg: one }),
        standing(EXTRA_ID, { north: CLEAR_M * Math.cos(at), east: CLEAR_M * Math.sin(at), headingDeg: two })), `${one} ${two} ${side}`).toBeUndefined();
    }
  });
});

describe('the race grid', () => {
  const grid = SEATS.map((seat) => {
    const { north, east } = runwayPosition(seat);
    return { north: RACE_START_NORTH_M + north, east, headingDeg: 0 };
  });
  const widest = Math.max(...AIRCRAFT_REGISTRY.map(({ aircraft }) => aircraft.geometry.wingspan));

  it('keeps the whole wing of the largest aircraft on the 12 m strip, behind the line', () => {
    for (const { north, east } of grid) {
      expect(Math.abs(east) + widest / 2).toBeLessThanOrEqual(6);
      expect(north).toBeLessThanOrEqual(RACE_START_NORTH_M);
    }
  });

  it('separates all 28 pairs of the largest aircraft', () => {
    let pairs = 0;
    const size = airframeDimensions(aircraftById(EXTRA_ID).aircraft);
    for (const [i, a] of grid.entries()) for (const b of grid.slice(i + 1)) {
      pairs++;
      // The boxes the aircraft fill on the ground, wing tips and tail included.
      expect(Math.abs(a.east - b.east) > size.wing.span || Math.abs(a.north - b.north) > size.length, `${i}`).toBe(true);
      expect(collision(standing(EXTRA_ID, a), standing(EXTRA_ID, b))).toBeUndefined();
    }
    expect(pairs).toBe(28);
  });

  it('is clear of every field’s obstacles for every aircraft', () => {
    for (const field of FIELDS) {
      fields.select(field);
      for (const [i, place] of grid.entries()) for (const { id, aircraft } of AIRCRAFT_REGISTRY) {
        expect(inTheWay(place, 20, aircraft), `${field} ${i + 1} ${id}`).toBeUndefined();
      }
    }
  });

  it('stands every aircraft on its own wheels, still, instead of below the ground', () => {
    for (const { id, aircraft } of AIRCRAFT_REGISTRY) {
      const flight = new AppFlight(false, aircraft);
      flight.restAt(grid[2]!);
      expect(flight.state, id).toEqual(stripState(aircraft, grid[2]!));
      for (let i = 0; i < 250; i++) flight.stepOnce();
      expect(flight.state.position.y, id).toBeCloseTo(grid[2]!.east, 2);
      expect(flight.state.position.z, id).toBeCloseTo(-restHeight(aircraft), 2);
      expect(flight.crashed, id).toBe(false);
    }
  });
});

describe('the room’s check', () => {
  const own = seatStart('club', 'runway', 3);
  it('gives the seat its own place, and the other zone’s when somebody is standing on it', () => {
    expect(roomStart('club', 'runway', 3, [])).toEqual(own);
    expect(roomStart('club', 'runway', 3, [seatStart('club', 'runway', 1), seatStart('club', 'runway', 7)])).toEqual(own);
    expect(roomStart('club', 'runway', 3, [{ north: own.north + 1, east: own.east }])).toEqual(seatStart('club', 'stations', 3));
  });
  it('still finds a free place with both taken', () => {
    const others = [own, seatStart('club', 'stations', 3)];
    const start = roomStart('club', 'runway', 3, others);
    for (const { north, east } of others) expect(Math.hypot(start.north - north, start.east - east)).toBeGreaterThanOrEqual(CLEAR_M);
  });
});

describe('the pilot’s choice', () => {
  it('is kept for each field, and starts where the aircraft always did', () => {
    const choice = new StartChoice();
    expect(choice.at('club')).toMatchObject({ north: 0, east: 0, headingDeg: 0 });
    choice.pick('club', 4);
    choice.pick('club', 99);
    expect(choice.at('club')).toBe(startPoints('club')[4]);
    expect(choice.index('mesa')).toBe(0);
  });

  it('comes back the next time the page opens, and survives a store that is broken or blocked', () => {
    const saved = new Map<string, string>();
    const store = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) };
    const first = new StartChoice(store);
    first.pick('club', 4);
    first.pick('guamuchil', 6);
    const next = new StartChoice(store);
    expect(FIELDS.map((field) => next.index(field))).toEqual([4, 6, 0]);
    for (const text of ['{', 'null', '[]', '{"club":99,"mesa":"2","guamuchil":-1}']) {
      const odd = new StartChoice({ getItem: () => text, setItem: () => {} });
      expect(FIELDS.map((field) => odd.index(field)), text).toEqual([0, 8, 0]);
    }
    const blocked = () => { throw new Error('blocked'); };
    const private_ = new StartChoice({ getItem: blocked, setItem: blocked });
    private_.pick('mesa', 3);
    expect(private_.index('mesa')).toBe(3);
  });

  it('is where a reset leaves the aircraft, at rest and pointing its way', () => {
    const flight = new AppFlight();
    const point = startPoints('club')[5]!;
    flight.startPoint = () => point;
    flight.state = initialState({ position: vec3(300, 40, -50), velocity: vec3(14, 0, 0) });
    flight.reset();
    for (let i = 0; i < 250; i++) flight.stepOnce();
    expect(flight.state.position.x).toBeCloseTo(point.north, 2);
    expect(flight.state.position.y).toBeCloseTo(point.east, 2);
    expect(flight.readings().heading).toBeCloseTo(Math.PI / 2, 3);
    expect(flight.crashed).toBe(false);
  });

  it('can be taxied from a station onto the runway', () => {
    const flight = new AppFlight();
    flight.startPoint = () => startPoints('club')[5]!;
    flight.reset();
    fields.select('club');
    flight.obstacleTest = (a, b) => fields.obstacles.contact(a, b, airframeDimensions(AIRCRAFT));
    flight.controls = { ...flight.controls, throttle: 0.35 };
    for (let i = 0; i < 250 * 20 && flight.state.position.y < 0; i++) flight.stepOnce();
    expect(flight.state.position.y).toBeGreaterThanOrEqual(0);
    expect(flight.crashed).toBe(false);
    expect(flight.obstacle).toBeUndefined();
  });
});
