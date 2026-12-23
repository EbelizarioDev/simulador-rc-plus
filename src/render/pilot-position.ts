import { PerspectiveCamera, Vector3 } from 'three';
import type { Vec3 } from '../core/frames';
import type { Field } from './fields';
import { pitch } from './guamuchil-layout';
import { BLOCK_NORTHS, stationSpot } from './stations';

/** Flight coordinates, in metres. East is the core's Y and the scene's Z. */
export interface Spot { readonly north: number; readonly east: number }
export interface Landmark extends Spot { readonly label: string }
export const eyeHeight = 1.65;
export const homeSpot: Spot = { north: 10, east: -11 };

export function landmarks(field: Field): readonly Landmark[] {
  return field === 'guamuchil' ? [
    { north: 12, east: -21, label: 'Banda' },
    { north: 42, east: -24, label: 'Gradas' },
    { north: -27, east: 14, label: 'Portería' },
    { north: 4, east: 36, label: 'Banda este' },
  ] : [
    { ...homeSpot, label: 'Puesto' },
    { north: -20, east: -11, label: 'Cabecera' },
    { north: 60, east: -12, label: 'Centro' },
    { north: 12, east: 14, label: 'Lado este' },
  ];
}

export function walkArea(field: Field) {
  return field === 'guamuchil'
    ? { south: pitch.x-pitch.length/2+1, north: pitch.x+pitch.length/2-1, west: -25, east: 38 }
    : { south: -30, north: 150, west: -16, east: 18 };
}

export function safeSpot(field: Field, point: Spot, plane?: Vec3): Spot {
  const bounds = walkArea(field);
  let north = Math.min(bounds.north, Math.max(bounds.south, point.north));
  let east = Math.min(bounds.east, Math.max(bounds.west, point.east));
  // Leave room at the origin even when the aircraft will only be there after R.
  if (Math.hypot(north,east) < 2) east = east > 0 ? 2 : -2;
  if (plane && -plane.z < 2.5 && Math.hypot(north-plane.x,east-plane.y) < 2) {
    const direction = east >= plane.y ? 1 : -1;
    const clear = plane.y + 2 * direction;
    east = clear < bounds.west || clear > bounds.east ? plane.y - 2 * direction : clear;
  }
  // The eight low station blocks and the rail along their front edge.
  if (field !== 'guamuchil' && east > -10.85 && east < -9.12) {
    for (const x of BLOCK_NORTHS) {
      if (Math.abs(north-x) < 1.2) east = east < -10 ? -10.85 : -9.12;
    }
  }
  return { north, east };
}

/** A draft belongs to the position editor, never to a replay or an attempt. */
export class PilotSpots {
  private readonly alone: Partial<Record<Field, Spot>> = {};
  private saved = this.alone;
  private readonly pitchStart = landmarks('guamuchil')[0]!;
  lesson = false;
  /** The station the pilot has now, counted from 0: his seat's in a room, or the one his aircraft starts from. */
  station: () => number | undefined = () => undefined;
  at(field: Field): Spot {
    if (this.lesson) return homeSpot;
    const saved = this.saved[field], index = this.station();
    if (saved) return saved;
    if (index !== undefined) return stationSpot(field, index);
    return field === 'guamuchil' ? this.pitchStart : homeSpot;
  }
  /** Everybody begins a room at his own station. What he chose while flying alone waits for him outside. */
  enterRoom(inside: boolean): void {
    this.saved = inside ? {} : this.alone;
  }
  save(field: Field, spot: Spot): void {
    if (!this.lesson) this.saved[field] = safeSpot(field,spot);
  }
}

export interface Viewport {
  width: number; height: number;
  /** Pixels reserved for the controls at the top and bottom. */
  top: number; bottom: number;
}

/** In landscape the long axis runs left to right. In portrait north is up.
 * Look slightly across the site to see the goals and the windsock in relief.
 * Include the closer edge when fitting a perspective view. */
export function fieldOverview(camera: PerspectiveCamera, site: Field, window: Viewport): number {
  const bounds = walkArea(site);
  const north = (bounds.north+bounds.south)/2, east = (bounds.east+bounds.west)/2;
  const { width, height, top, bottom } = window;
  const usable = Math.max(90, height-top-bottom);
  const wide = width > usable * 1.05;
  const along = bounds.north-bounds.south+12, across = bounds.east-bounds.west+11;
  const halfWidth = (wide ? along : across)/2, halfDepth = (wide ? across : along)/2;
  const heading = wide ? -Math.PI/2 : 0;
  const elevation = 1.23;
  camera.fov = 43;
  camera.zoom = 1;
  const slope = Math.tan(camera.fov*Math.PI/360);
  const distance = halfDepth*Math.cos(elevation) + Math.max(
    halfWidth*height/(width*.94), halfDepth*Math.sin(elevation)*height/usable,
  ) / slope;
  const reach = Math.cos(elevation)*distance;
  camera.position.set(north-Math.cos(heading)*reach, Math.sin(elevation)*distance,
    east-Math.sin(heading)*reach);
  camera.lookAt(north,0,east);
  camera.setViewOffset(width,height,0,(bottom-top)/2,width,height);
  camera.updateMatrixWorld();
  return heading;
}

/** Intersect a screen ray with the same flat Y=0 contact plane used by the model. */
export function pickSpot(camera: PerspectiveCamera, u: number, v: number): Spot {
  const dir = new Vector3(2*u-1, 1-2*v, .5).unproject(camera).sub(camera.position);
  const point = dir.multiplyScalar(-camera.position.y / dir.y).add(camera.position);
  return { north: point.x, east: point.z };
}

export function walk(spot: Spot, forward: number, right: number, heading: number, distance: number): Spot {
  const step = distance / Math.max(1, Math.hypot(forward,right));
  return {
    north: spot.north + step*(forward*Math.cos(heading) - right*Math.sin(heading)),
    east: spot.east + step*(forward*Math.sin(heading) + right*Math.cos(heading)),
  };
}
