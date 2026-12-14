import type { PerspectiveCamera, Vector3 } from 'three';

/** Bound magnification in fixed observer views to keep both aircraft legible at a distance. */
export function observerZoom(distance: number, aspect: number, span: number, fov: number): number {
  const visibleHeight = 2 * distance * Math.tan(fov * Math.PI / 360);
  return Math.max(1, Math.min(16, .17 * visibleHeight * Math.min(aspect, 1) / span));
}

/** Start exactly on the model. For an approach, trade some magnification for
 * ground in the lower frame. Limit the angular offset so a close or overhead
 * pass cannot throw an entire wing out of view. */
export function frameObserver(camera: PerspectiveCamera, position: Vector3,
  span: number, automatic: boolean, ground: boolean): number {
  camera.lookAt(position);
  const d = camera.position.distanceTo(position);
  const zoom = automatic ? observerZoom(d,camera.aspect,span,camera.fov) : 1;
  const h = position.y;
  if (!ground || h <= .6) return zoom;
  const slope = Math.tan(camera.fov*Math.PI/360);
  const t = Math.min(1,(h-.6)/3), blend = t*t*(3-2*t);
  const adjusted = Math.min(zoom,Math.max(1,d*slope/Math.max(.55,h*.93)));
  const vertical = h-camera.position.y;
  const flat = Math.hypot(position.x-camera.position.x,position.z-camera.position.z);
  const angle = Math.atan2(vertical,flat);
  // Points directly overhead have no unique horizontal direction.
  const desired = angle - Math.atan2(vertical-.62*h*blend,flat);
  const half = Math.atan(slope/adjusted);
  const margin = Math.asin(Math.min(1,span*.64/Math.max(.001,d)));
  const room = Math.max(0,Math.min(half-margin,half*.71));
  camera.rotateX(-Math.min(desired, room, flat / Math.max(.1,d)));
  return adjusted;
}
