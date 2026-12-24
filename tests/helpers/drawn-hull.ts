/** The drawn aircraft as points in body axes, to compare what the ground holds with what the pilot sees. */
import { InstancedMesh, Matrix4, Mesh, Vector3, type Object3D } from 'three';
import type { Aircraft } from '../../src/core/aircraft';
import { createDamageState, type LostPart } from '../../src/core/damage';
import type { Vec3 } from '../../src/core/frames';
import type { LyingPoint } from '../../src/core/gear';
import type { AirframeModel } from '../../src/render/airframe';

const COUNT = 1500;
const DIRECTIONS: readonly Vec3[] = Array.from({ length: COUNT }, (_, i) => {
  const z = 1 - (2 * i + 1) / COUNT, r = Math.sqrt(1 - z * z), turn = i * Math.PI * (3 - Math.sqrt(5));
  return { x: r * Math.cos(turn), y: r * Math.sin(turn), z };
});
/** World down in body axes once the aircraft is tilted past 35 degrees, where `isCapsized` begins. */
export const CAPSIZED_DIRECTIONS = DIRECTIONS.filter(({ z }) => z < 0.82);

export const along = (d: Vec3, p: Vec3): number => d.x * p.x + d.y * p.y + d.z * p.z;
export const reach = (points: readonly Vec3[], d: Vec3): number => {
  let far = -Infinity;
  for (const p of points) far = Math.max(far, along(d, p));
  return far;
};

const cell = ({ x, y, z }: Vec3): string => `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`;

/** What is drawn, without the propeller and the tyres, which the solver holds on their own. */
export function drawnPoints(model: AirframeModel, lost: readonly LostPart[] = []): Map<string, Vec3> {
  model.setDamage(lost.length ? { ...createDamageState(), lost } : createDamageState());
  model.group.updateMatrixWorld(true);
  const back = model.group.matrixWorld.clone().invert(), all = new Map<string, Vec3>();
  const skipped = new Set<Object3D>([model.propeller, ...Object.values(model.wheels), model.thirdWheel]);
  const visit = (object: Object3D): void => {
    if (!object.visible || skipped.has(object)) return;
    if (object instanceof Mesh) {
      const position = object.geometry.getAttribute('position'), { index } = object.geometry;
      const copies = object instanceof InstancedMesh ? object.count : 1, own = new Matrix4(), v = new Vector3();
      for (let copy = 0; copy < copies; copy++) {
        const to = new Matrix4().multiplyMatrices(back, object.matrixWorld);
        if (object instanceof InstancedMesh) { object.getMatrixAt(copy, own); if (own.determinant() === 0) continue; to.multiply(own); }
        for (let i = 0; i < (index?.count ?? position.count); i++) {
          v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(to);
          const p = { x: v.x, y: v.z, z: -v.y }, key = cell(p);
          if (!all.has(key)) all.set(key, p);
        }
      }
    }
    object.children.forEach(visit);
  };
  visit(model.group);
  model.setDamage(createDamageState());
  return all;
}

/** The points of those that can be the lowest for some attitude. */
export function hullOf(points: Iterable<Vec3>): Vec3[] {
  const all = [...points], kept = new Set<Vec3>();
  // Flat numbers: it is tens of millions of products per aircraft.
  const x = Float64Array.from(all, (p) => p.x), y = Float64Array.from(all, (p) => p.y), z = Float64Array.from(all, (p) => p.z);
  for (const d of DIRECTIONS) {
    let best = 0, far = -Infinity;
    for (let i = 0; i < all.length; i++) { const h = d.x * x[i]! + d.y * y[i]! + d.z * z[i]!; if (h > far) { far = h; best = i; } }
    kept.add(all[best]!);
  }
  return [...kept];
}

export type StoredPoint = readonly [x: number, y: number, z: number, part?: string];

/** Losing any of these uncovers something new to lie on. The other side mirrors it. */
export const LOSSES: readonly (readonly LostPart[])[] = [[], ['leftTip'], ['leftWing'], ['leftStabilizer'], ['mainLeft']];

/** Which of the stored points an aircraft still has. */
export const heldBy = (points: readonly LyingPoint[], lost: readonly LostPart[]): Vec3[] => points.filter(({ part }) =>
  !lost.some((gone) => part === gone || part === gone.replace('Wing', 'Tip'))).map(({ offset }) => offset);

/** How far the drawn aircraft sinks between the points that hold it, in its worst attitude and state, metres. */
export async function deepest(model: AirframeModel, points: readonly LyingPoint[]): Promise<{ readonly sunk: number; readonly lost: readonly LostPart[] }> {
  let worst = { sunk: -Infinity, lost: [] as readonly LostPart[] };
  for (const lost of LOSSES) {
    await new Promise((done) => { setTimeout(done); }); // Leaves the runner time to hear from the worker.
    const hull = hullOf(drawnPoints(model, lost).values()), held = heldBy(points, lost);
    for (const down of CAPSIZED_DIRECTIONS) {
      const sunk = reach(hull, down) - reach(held, down);
      if (sunk > worst.sunk) worst = { sunk, lost };
    }
  }
  return worst;
}

/**
 * The fewest points that hold the drawn aircraft within `tolerance` of the ground in every attitude past
 * 35 degrees, whole or without a piece: over the wingspan, from the CG, each with the piece it leaves with.
 */
export function measureLyingPoints(model: AirframeModel, aircraft: Aircraft, tolerance: number): StoredPoint[] {
  const span = aircraft.geometry.wingspan;
  const looks = LOSSES.map(lost => {
    const points = drawnPoints(model, lost);
    return { lost, points, hull: hullOf(points.values()) };
  });
  const chosen: { readonly at: Vec3; readonly part: LostPart | undefined }[] = [];
  for (;;) {
    let worst = tolerance, found: { at: Vec3; from: LostPart | undefined } | undefined;
    for (const { lost, hull } of looks) {
      const held = chosen.filter(({ part }) => !part || !(lost.includes(part) || (part === 'leftTip' && lost.includes('leftWing')))).map(({ at }) => at);
      for (const d of CAPSIZED_DIRECTIONS) {
        let at = hull[0]!;
        for (const p of hull) if (along(d, p) > along(d, at)) at = p;
        const sunk = held.length ? along(d, at) - reach(held, d) : 1;
        if (sunk > worst) { worst = sunk; found = { at, from: lost[0] }; }
      }
    }
    if (!found) break;
    const { at, from } = found, own = at.y > 0 ? { ...at, y: -at.y } : at;
    const part = looks.map(({ lost }) => lost[0]).find((loss, i) => loss && loss !== from && !looks[i]!.points.has(cell(own)));
    chosen.push({ at: own, part });
    if (Math.abs(own.y) > 0.005) chosen.push({ at: { ...own, y: -own.y }, part: part && part.replace('left', 'right').replace('Left', 'Right') as LostPart });
  }
  const short = (value: number) => Number((value / span).toFixed(4));
  return chosen.map(({ at, part }) => part ? [short(at.x), short(at.y), short(at.z), part] as const : [short(at.x), short(at.y), short(at.z)] as const);
}
