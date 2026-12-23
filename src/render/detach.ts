import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  ShapeUtils, Vector2, Vector3, type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TIP_BREAK_FRACTION, type LostPart } from '../core/damage';
import type { AirframeModel } from './airframe';

type Lost = readonly LostPart[];
type Side = -1 | 1;

const SIDES = [-1, 1] as const;
/** The losses that take each region away. A lost wing takes its tip along. */
const TAKEN = {
  [-1]: { tip: ['leftTip', 'leftWing'], wing: ['leftWing'], tail: ['leftStabilizer'], wheel: ['mainLeft'], hung: ['mainLeft', 'leftWing'] },
  [1]: { tip: ['rightTip', 'rightWing'], wing: ['rightWing'], tail: ['rightStabilizer'], wheel: ['mainRight'], hung: ['mainRight', 'rightWing'] },
} as const satisfies Record<Side, Record<string, Lost>>;
const STAYS: Lost = [];
const TINT = new Color();

/** Whether a piece is off the aircraft, on its own or with the panel that carried it. */
export function isOff(lost: Lost, part: LostPart): boolean {
  return lost.includes(part) || (part === 'leftTip' && lost.includes('leftWing')) || (part === 'rightTip' && lost.includes('rightWing'));
}

/** A share of a mesh's skin and the losses that take it. */
interface Chunk { readonly skin: BufferGeometry; readonly taken: Lost }
/** The closed face between two neighbouring chunks, drawn on whichever of them is left alone. */
interface Face { readonly shape: BufferGeometry; readonly inner: Lost; readonly outer: Lost }
interface Split {
  readonly mesh: Mesh;
  readonly intact: BufferGeometry;
  readonly chunks: readonly Chunk[];
  readonly faces: readonly Face[];
  readonly joined: Map<string, BufferGeometry>;
}
interface Links { readonly bars: InstancedMesh; readonly takers: readonly Lost[]; readonly rest: ArrayLike<number> }

/** A point on an edge: `t` of the way from vertex `a` to vertex `b`. */
type Corner = readonly [a: number, b: number, t: number];

function gather(source: BufferGeometry, corners: readonly Corner[]): BufferGeometry {
  const out = new BufferGeometry();
  for (const [name, from] of Object.entries(source.attributes)) {
    const n = from.itemSize, all = from.array, values = new Float32Array(corners.length*n);
    let at = 0;
    for (const [a,b,t] of corners) for (let k = 0; k < n; k++) {
      const start = all[a*n+k]!;
      values[at++] = t === 0 ? start : start+(all[b*n+k]!-start)*t;
    }
    out.setAttribute(name,new Float32BufferAttribute(values,n));
  }
  if (source.hasAttribute('normal')) out.normalizeNormals();
  return out;
}

/** Cut a triangle soup at a span station. `to` takes its points to the airframe's axes. */
function slice(source: BufferGeometry, to: Matrix4, side: Side, at: number) {
  const p = source.getAttribute('position'), point = new Vector3();
  const past = Array.from({ length: p.count },(_,i) => side*point.fromBufferAttribute(p,i).applyMatrix4(to).z-at);
  const outer: Corner[] = [], inner: Corner[] = [], rim: Corner[] = [];
  const whole = (i: number): Corner => [i,i,0];
  // Always measured from the outer end, so the two triangles that share an edge meet exactly.
  const crossing = (i: number, j: number): Corner => {
    const [a,b] = past[i]! >= 0 ? [i,j] : [j,i];
    return [a,b,past[a]!/(past[a]!-past[b]!)];
  };
  for (let i = 0; i < p.count; i += 3) {
    const ids = [i,i+1,i+2], out = ids.filter((k) => past[k]! >= 0);
    if (out.length === 0 || out.length === 3) {
      (out.length ? outer : inner).push(...ids.map(whole));
      continue;
    }
    const lone = out.length === 1 ? out[0]! : ids.find((k) => past[k]! < 0)!;
    const next = i+(lone-i+1)%3, last = i+(lone-i+2)%3;
    const a = crossing(lone,next), b = crossing(lone,last);
    const [near,far] = out.length === 1 ? [outer,inner] : [inner,outer];
    near.push(whole(lone),a,b);
    far.push(a,whole(next),whole(last),a,whole(last),b);
    rim.push(a,b);
  }
  return { outer: gather(source,outer), inner: gather(source,inner), rim: gather(source,rim) };
}

/** Farther apart than this, two ends of a cut are not the same corner. Metres. */
const WELD = 1e-4;

/** Close a cut: chain its segments into outlines and fill them. */
function fill(rim: BufferGeometry, to: Matrix4): BufferGeometry | undefined {
  const p = rim.getAttribute('position');
  const local = Array.from({ length: p.count },(_,i) => new Vector3().fromBufferAttribute(p,i));
  const flat = local.map((point) => { const { x, y } = point.clone().applyMatrix4(to); return new Vector2(x,y); });
  const open: number[] = [];
  for (let i = 0; i < flat.length; i += 2) if (flat[i]!.distanceTo(flat[i+1]!) > 1e-9) open.push(i);
  const corners: number[] = [];
  while (open.length) {
    const first = open.pop()!, loop = [first,first+1];
    for (;;) {
      const end = flat[loop.at(-1)!]!;
      let best = end.distanceTo(flat[first]!), found = -1, tail = 0;
      open.forEach((s,k) => {
        for (const near of [s,s+1]) {
          const gap = end.distanceTo(flat[near]!);
          if (gap < best) [best,found,tail] = [gap,k,near === s ? s+1 : s];
        }
      });
      if (found < 0 || best > WELD) break;
      open.splice(found,1);
      loop.push(tail);
    }
    if (loop.length < 3) continue;
    for (const face of ShapeUtils.triangulateShape(loop.map((i) => flat[i]!),[])) {
      const [a,b,c] = face.map((i) => loop[i]!) as [number,number,number];
      const turn = flat[b]!.clone().sub(flat[a]!).cross(flat[c]!.clone().sub(flat[a]!));
      if (turn !== 0) corners.push(...turn > 0 ? [a,b,c] : [a,c,b]);
    }
  }
  if (!corners.length) return;
  const face = new BufferGeometry();
  const out = new Vector3(0,0,1).transformDirection(to.clone().invert());
  face.setAttribute('position',new Float32BufferAttribute(corners.flatMap((i) => local[i]!.toArray()),3));
  face.setAttribute('normal',new Float32BufferAttribute(corners.flatMap(() => out.toArray()),3));
  return face;
}

/** Triangles joined by their corners, as lists of their first vertex. Wires that meet on the
 * centreline are still one for each side. */
function islands(points: readonly Vector3[]): number[][] {
  const parent: number[] = [], sides = [new Map<number,number>(),new Map<number,number>()] as const;
  const root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!; return i; };
  const weld = points.map((point,i) => {
    const first = i-i%3;
    const ids = sides[points[first]!.z+points[first+1]!.z+points[first+2]!.z < 0 ? 0 : 1];
    const key = cornerKey(point);
    let id = ids.get(key);
    if (id === undefined) { ids.set(key,id = parent.length); parent.push(id); }
    return id;
  });
  for (let i = 0; i < weld.length; i += 3) for (const j of [i+1,i+2]) parent[root(weld[j]!)] = root(weld[i]!);
  const groups = new Map<number,number[]>();
  for (let i = 0; i < weld.length; i += 3) {
    const id = root(weld[i]!);
    const group = groups.get(id);
    if (group) group.push(i); else groups.set(id,[i]);
  }
  return [...groups.values()];
}
/** A point to the nearest 20 µm, as one number. Good to 1.3 m from the centre of gravity. */
const cornerKey = ({ x, y, z }: Vector3) =>
  ((Math.round(x*5e4)+65536)*131072+Math.round(y*5e4)+65536)*131072+Math.round(z*5e4)+65536;

/** The side a part reaches out on. */
const sideOf = (points: readonly Vector3[]): Side => points.reduce((far,{ z }) => Math.abs(z) > Math.abs(far) ? z : far,0) < 0 ? -1 : 1;

const soup = (geometry: BufferGeometry) => geometry.index ? geometry.toNonIndexed() : geometry;

/** A mesh's place in the airframe, with its hinge at rest unless `posed`. */
function placeOf(mesh: Object3D, group: Group, posed = true): Matrix4 {
  const place = new Matrix4();
  if (posed) { mesh.updateMatrix(); place.copy(mesh.matrix); } else place.makeTranslation(mesh.position);
  for (let up = mesh.parent; up && up !== group; up = up.parent) { up.updateMatrix(); place.premultiply(up.matrix); }
  return place;
}

function pointsOf(geometry: BufferGeometry, to: Matrix4): Vector3[] {
  const p = geometry.getAttribute('position');
  return Array.from({ length: p.count },(_,i) => new Vector3().fromBufferAttribute(p,i).applyMatrix4(to));
}

/** Where a lifting surface lies, and so what is fixed to it: its chord and a line through its thickness. */
class Panel {
  private readonly front: number;
  private readonly rear: number;
  private readonly slope: number;
  private readonly level: number;
  private readonly half: number;

  constructor(points: readonly Vector3[], private readonly reach: number) {
    const n = points.length;
    let front = -Infinity, rear = Infinity, z = 0, y = 0, zz = 0, zy = 0, half = 0;
    for (const p of points) {
      const out = Math.abs(p.z);
      front = Math.max(front,p.x); rear = Math.min(rear,p.x);
      z += out/n; y += p.y/n; zz += out*out/n; zy += out*p.y/n;
    }
    this.front = front;
    this.rear = rear;
    this.slope = (zy-z*y)/(zz-z*z);
    this.level = y-this.slope*z;
    for (const p of points) half = Math.max(half,Math.abs(p.y-this.height(p.z)));
    this.half = half;
  }

  height(z: number): number { return this.level+this.slope*Math.abs(z); }
  under(p: Vector3): boolean { return p.x < this.front+this.reach && p.x > this.rear-this.reach; }
  touches(p: Vector3): boolean { return this.under(p) && Math.abs(p.y-this.height(p.z)) < this.half+this.reach; }
}

type Rig = Pick<AirframeModel, 'group' | 'dimensions' | 'parts' | 'flaps' | 'wheels' | 'thirdWheel' | 'thirdWheelId' | 'propeller'>;

/**
 * The finished model in the pieces it can lose.
 *
 * It works on the assembled group, whichever aircraft that is: panels are cut at a span station, and
 * whatever is fixed to them goes along whole. An intact aircraft costs nothing. The first loss splits
 * the meshes once, and from then on each loss only swaps their geometry, so hinges, paint and shadows
 * stay the model's own.
 */
export class Pieces {
  private splits: Split[] | undefined;
  private links: Links[] = [];
  private shown = '';
  private faces: Mesh[] = [];
  private readonly made = new Set<BufferGeometry>();
  /** Bare foam: what shows where a panel tears, on every aircraft. */
  private core: MeshStandardMaterial | undefined;

  constructor(private readonly rig: Rig) {}

  /** Draw the aircraft without its lost pieces, or whole again. */
  show(lost: Lost = STAYS): void {
    const key = lost.length ? lost.join() : '';
    if (key === this.shown) return;
    this.shown = key;
    for (const face of this.faces) face.removeFromParent();
    this.faces = [];
    const stays = (taken: Lost) => !taken.some((part) => lost.includes(part));
    for (const split of this.splits ??= this.split()) {
      const { mesh, intact } = split;
      const { skin, faces } = this.view(split,stays);
      mesh.visible = skin !== undefined;
      mesh.geometry = skin ?? intact;
      if (skin) this.faces.push(...this.close(mesh,faces));
    }
    for (const { bars, takers } of this.links) bars.userData.gone = lost.length ? takers.map((taken) => !stays(taken)) : undefined;
  }

  /** What comes off between two states, one group per piece, in the airframe's axes and present pose. */
  fragments(before: Lost, after: Lost): { part: LostPart; body: Group }[] {
    const had: LostPart[] = [...before], out: { part: LostPart; body: Group }[] = [];
    // A wing first, so that a tip lost with it is not a second piece.
    for (const part of [...after].sort((a,b) => Number(b.endsWith('Wing'))-Number(a.endsWith('Wing')))) {
      if (had.includes(part)) continue;
      const falls = (taken: Lost) => taken.includes(part) && !taken.some((one) => had.includes(one));
      const body = new Group();
      body.name = 'debris-'+part;
      for (const split of this.splits ??= this.split()) {
        const { skin, faces } = this.view(split,falls);
        if (!skin) continue;
        const piece = new Mesh(skin,split.mesh.material);
        piece.name = split.mesh.name;
        piece.castShadow = split.mesh.castShadow;
        piece.receiveShadow = split.mesh.receiveShadow;
        placeOf(split.mesh,this.rig.group).decompose(piece.position,piece.quaternion,piece.scale);
        this.close(piece,faces);
        body.add(piece);
      }
      for (const { bars, takers, rest } of this.links) {
        const some = takers.flatMap((taken,i) => falls(taken) ? [i] : []);
        if (!some.length) continue;
        const piece = new InstancedMesh(bars.geometry,bars.material,some.length);
        const matrix = new Matrix4();
        some.forEach((from,i) => {
          piece.setMatrixAt(i,matrix.fromArray(rest,from*16));
          if (bars.instanceColor) {
            bars.getColorAt(from,TINT);
            piece.setColorAt(i,TINT);
          }
        });
        piece.name = bars.name;
        piece.castShadow = piece.receiveShadow = true;
        body.add(piece);
      }
      had.push(part);
      if (body.children.length) out.push({ part, body });
    }
    return out;
  }

  /** Put the aircraft's own meshes back and free everything made here. */
  dispose(): void {
    this.show();
    for (const geometry of this.made) geometry.dispose();
    this.made.clear();
    this.core?.dispose();
    this.core = undefined;
    this.splits = undefined;
    this.links = [];
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.made.add(geometry);
    return geometry;
  }

  private view({ intact, chunks, faces, joined }: Split, seen: (taken: Lost) => boolean) {
    const some = chunks.flatMap(({ taken },i) => seen(taken) ? [i] : []);
    if (!some.length) return { skin: undefined, faces: [] };
    let skin = some.length === chunks.length ? intact : some.length === 1 ? chunks[some[0]!]!.skin : undefined;
    if (!skin) {
      const key = some.join();
      skin = joined.get(key);
      if (!skin) joined.set(key,skin = this.keep(mergeGeometries(some.map((i) => chunks[i]!.skin))));
    }
    return { skin, faces: faces.filter(({ inner, outer }) => seen(inner) !== seen(outer)) };
  }

  /** Mount the cut faces on the skin they close. */
  private close(mesh: Mesh, faces: readonly Face[]): Mesh[] {
    return faces.map(({ shape }) => {
      this.core ??= new MeshStandardMaterial({ color: 0xfff0d2, roughness: .95, side: DoubleSide });
      const face = new Mesh(shape,this.core);
      face.name = 'cut-face';
      face.receiveShadow = true;
      mesh.add(face);
      return face;
    });
  }

  private split(): Split[] {
    const { group, dimensions: d, parts, flaps, wheels, thirdWheel, thirdWheelId, propeller } = this.rig;
    const splits: Split[] = [];
    const whole = (mesh: Mesh, taken: Lost) => splits.push({
      mesh, intact: mesh.geometry, chunks: [{ skin: mesh.geometry, taken }], faces: [], joined: new Map(),
    });
    const wingPoints = pointsOf(parts.wing.geometry,placeOf(parts.wing,group));
    const reach = .01*d.wing.span;
    const wing = new Panel(wingPoints,reach);
    const tail = new Panel(pointsOf(parts.tailplane.geometry,placeOf(parts.tailplane,group)),reach);
    const widest = (mesh: Mesh, there: (p: Vector3) => boolean) =>
      pointsOf(mesh.geometry,placeOf(mesh,group)).reduce((most,p) => there(p) ? Math.max(most,Math.abs(p.z)) : most,0);
    // Beside the fuselage; either side of the fin, inside the stern; and the break the physics uses.
    const root = widest(parts.fuselage,(p) => wing.under(p))+.003;
    const middle = widest(parts.fin,() => true)+.001;
    const tip = TIP_BREAK_FRACTION*d.wing.span/2;

    const cutWing = (skin: BufferGeometry, to: Matrix4, chunks: Chunk[], faces?: Face[]) => {
      for (const side of SIDES) {
        const { tip: end, wing: panel } = TAKEN[side];
        const off = slice(skin,to,side,root), last = slice(off.outer,to,side,tip);
        chunks.push({ skin: last.outer, taken: end },{ skin: last.inner, taken: panel });
        this.face(faces,off.rim,to,STAYS,panel);
        this.face(faces,last.rim,to,panel,end);
        skin = off.inner;
      }
      chunks.push({ skin, taken: STAYS });
    };
    const cutTail = (skin: BufferGeometry, to: Matrix4, chunks: Chunk[], faces?: Face[]) => {
      for (const side of SIDES) {
        const off = slice(skin,to,side,middle);
        chunks.push({ skin: off.outer, taken: TAKEN[side].tail });
        this.face(faces,off.rim,to,STAYS,TAKEN[side].tail);
        skin = off.inner;
      }
      chunks.push({ skin, taken: STAYS });
    };
    const finish = (mesh: Mesh, chunks: Chunk[], faces: Face[] = []) => {
      const regions = new Map<string, Chunk[]>();
      for (const chunk of chunks) {
        if (!chunk.skin.getAttribute('position').count) continue;
        const key = chunk.taken.join();
        regions.set(key,[...regions.get(key) ?? [],chunk]);
      }
      const merged = [...regions.values()].map((some) => ({ taken: some[0]!.taken,
        skin: this.keep(some.length > 1 ? mergeGeometries(some.map(({ skin }) => skin)) : some[0]!.skin) }));
      if (merged.some(({ taken }) => taken.length)) splits.push({ mesh, intact: mesh.geometry, chunks: merged, faces, joined: new Map() });
    };
    const panel = (mesh: Mesh, cut: typeof cutWing) => {
      const chunks: Chunk[] = [], faces: Face[] = [];
      cut(soup(mesh.geometry),placeOf(mesh,group,false),chunks,faces);
      finish(mesh,chunks,faces);
    };

    panel(parts.wing,cutWing);
    panel(parts.tailplane,cutTail);
    panel(parts.elevator,cutTail);
    whole(parts.aileronLeft,TAKEN[-1].tip);
    whole(parts.aileronRight,TAKEN[1].tip);
    if (flaps) for (const [mesh,side] of [[flaps.left,-1],[flaps.right,1]] as const) {
      const inner = Math.min(...pointsOf(mesh.geometry,placeOf(mesh,group,false)).map((p) => p.z*side));
      // A flap that runs on under the fuselage tears there with the wing.
      if (inner > root-.01) whole(mesh,TAKEN[side].wing); else panel(mesh,cutWing);
    }

    const mains = { [-1]: wheels.mainLeft, [1]: wheels.mainRight } as const;
    // A leg that never reaches the fuselage hangs from the wing, and its wheel goes with it.
    const hung = { [-1]: true, [1]: true };
    const above = (d.gear.axleY+wing.height(0))/2;
    const own = new Set<Object3D>([parts.wing,parts.tailplane,parts.elevator,parts.aileronLeft,parts.aileronRight,
      parts.fuselage,parts.fin,parts.rudder,parts.cabin,parts.canopy,parts.canopyFrame,parts.fuselageStripe,
      parts.propellerDisc,propeller,wheels.mainLeft,wheels.mainRight,thirdWheel,...flaps ? [flaps.left,flaps.right] : []]);

    interface Trim { mesh: Mesh; skin: BufferGeometry; to: Matrix4; points: Vector3[]; bits: { first: number[]; taken: Lost | 'wing' | 'tail' }[] }
    const trims: Trim[] = [];
    const ends = new Map<number, Lost>();
    const place = (points: readonly Vector3[], gear: boolean): Lost | 'wing' | 'tail' => {
      const side = sideOf(points);
      let least = Infinity, most = 0;
      for (const { z } of points) { least = Math.min(least,Math.abs(z)); most = Math.max(most,Math.abs(z)); }
      const crosses = points.some(({ z }) => -z*side > middle);
      if (most > root && points.every((p) => wing.touches(p))) return 'wing';
      if (most > middle && points.every((p) => tail.touches(p))) return 'tail';
      if (gear) {
        if (least < root) hung[side] = false;
        return STAYS;
      }
      if (crosses) return STAYS;
      const { tip: end, wing: inner, tail: half } = TAKEN[side];
      const level = points.reduce((sum,p) => sum+p.y/points.length,0);
      if (points.some((p) => Math.abs(p.z) > root && wing.touches(p))
        || (least > root && level > above && points.every((p) => wing.under(p)))) return least > tip ? end : inner;
      return points.some((p) => Math.abs(p.z) > middle && tail.touches(p)) ? half : STAYS;
    };
    const visit = (object: Object3D): void => {
      if (!object.visible) return;
      // A model says it outright for what no shape tells: an engine's propeller leaves with its wing.
      const goes = object.userData.goesWith as Lost | undefined;
      if (goes) {
        object.traverseVisible((mesh) => { if (mesh instanceof Mesh) whole(mesh,goes); });
        return;
      }
      if (object instanceof InstancedMesh) {
        const takers = object.userData.takenBy as Lost[] | undefined;
        if (takers) this.links.push({ bars: object, takers, rest: object.instanceMatrix.array.slice() });
      } else if (object instanceof Mesh && !own.has(object)) {
        // An engine beside the cowl is not the wing's, however close it sits.
        if (!/muffler/i.test(object.name)) {
          const skin = soup(object.geometry), to = placeOf(object,group), points = pointsOf(skin,to);
          if (points.some((p) => Math.abs(p.z) > middle)) {
            const spats = object.name === 'wheelPants', gear = object === parts.mainGear;
            trims.push({ mesh: object, skin, to, points, bits: islands(points).map((first) => {
              const bit = first.flatMap((i) => [points[i]!,points[i+1]!,points[i+2]!]);
              // A store and all its fins go with the pylon, even well below the wing skin.
              const pylonBreak = object.parent?.userData.pylonBreak as number | undefined;
              const taken = pylonBreak !== undefined
                ? TAKEN[sideOf(bit)][Math.abs(bit[0]!.z) > pylonBreak ? 'tip' : 'wing']
                : spats ? TAKEN[sideOf(bit)].wheel : place(bit,gear);
              if (taken !== 'wing' && taken !== 'tail' && taken.length) for (const p of bit) ends.set(cornerKey(p),taken);
              return { first, taken };
            }) });
          }
        }
      }
      if (object === propeller || object === mains[-1] || object === mains[1] || object === thirdWheel) return;
      for (const child of object.children) visit(child);
    };
    for (const child of group.children) visit(child);

    for (const { mesh, skin, to, points, bits } of trims) {
      const chunks: Chunk[] = [];
      for (const { first, taken } of bits) {
        const part = gather(skin,first.flatMap((i) => [i,i+1,i+2].map((k): Corner => [k,k,0])));
        if (taken === 'wing') cutWing(part,to,chunks);
        else if (taken === 'tail') cutTail(part,to,chunks);
        else {
          let by = taken;
          if (!by.length) {
            const bit = first.flatMap((i) => [points[i]!,points[i+1]!,points[i+2]!]);
            const side = sideOf(bit);
            if (mesh === parts.mainGear) by = hung[side] ? TAKEN[side].wing : STAYS;
            // A rod pinned to a horn that goes, goes with it.
            else if (bit.every((p) => p.z*side > middle)) by = bit.map((p) => ends.get(cornerKey(p))).find(Boolean) ?? STAYS;
          }
          chunks.push({ skin: part, taken: by });
        }
      }
      finish(mesh,chunks);
    }
    const wheel = (tyre: Mesh, taken: Lost) => tyre.traverseVisible((object) => { if (object instanceof Mesh) whole(object,taken); });
    for (const side of SIDES) wheel(mains[side],hung[side] ? TAKEN[side].hung : TAKEN[side].wheel);
    wheel(thirdWheel,[thirdWheelId]);
    return splits;
  }

  private face(faces: Face[] | undefined, rim: BufferGeometry, to: Matrix4, inner: Lost, outer: Lost): void {
    const shape = faces && fill(rim,to);
    if (shape) faces.push({ shape: this.keep(shape), inner, outer });
  }
}
