import { Vector3, type PerspectiveCamera } from 'three';
import type { FlightState } from '../../core/simulation';
import type { Box } from './placement';

const centre = new Vector3();
const side = new Vector3();

/** Where the aircraft is drawn, in CSS pixels, or nothing when the camera does not see it. */
export function aircraftBox(state: FlightState, spanM: number, camera: PerspectiveCamera, width: number, height: number): Box | undefined {
  const { x, y, z } = state.position;
  centre.set(x, -z, y);
  side.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(spanM * .56).add(centre);
  centre.project(camera);
  side.project(camera);
  if (centre.z > 1 || Math.abs(centre.x) > 1 || Math.abs(centre.y) > 1) return undefined;
  const half = Math.max(14, Math.hypot(side.x - centre.x, side.y - centre.y) * width / 2);
  if (half * 2 > width * .95) return undefined;
  const left = (centre.x + 1) * width / 2 - half, top = (1 - centre.y) * height / 2 - half * .32;
  return { left, top, width: half * 2, height: half * .72 };
}
