import { OrthographicCamera, Vector3 } from 'three';
import type { AirframeModel } from './airframe';

export type Elevation = 'front' | 'side' | 'top';
export interface Measurement {
  readonly label: string;
  readonly millimetres: number;
  readonly x: number;
  readonly y: number;
  readonly pixels: number;
  readonly vertical: boolean;
}

/** A drawing parallel to the model's own axes. The taildragger's resting pitch
 * must not foreshorten the fuselage in the side and top views. */
export function planView(model: AirframeModel, view: Elevation, width: number, height: number) {
  const { dimensions: d, group } = model;
  const floor = Math.min(d.gear.axleY - d.gear.wheelRadius,
    d.gear.thirdAxleY - d.gear.thirdWheelRadius, -d.propeller.radius);
  const highest = Math.max(d.fin.baseY + d.fin.height, d.wing.midPlaneY + d.wing.thickness, d.propeller.radius);
  const across = view === 'side' ? d.length : d.wing.span;
  const tall = view === 'top' ? d.length : highest - floor;
  const y0 = view === 'top' ? 0 : (highest + floor) * .5;
  const centre = new Vector3((d.noseX + d.tailX) * .5, y0, 0);
  const padding = height < 480 ? 175 : 240;
  const scale = Math.min(Math.max(1, width - 70) / across, Math.max(1, height * .27, height - padding) / tall);
  const hw = width / (2 * scale), hh = height / (2 * scale);
  const camera = new OrthographicCamera(-hw, hw, hh, -hh, .01, 12);
  const eye = view === 'side' ? new Vector3(0, 0, -4)
    : view === 'top' ? new Vector3(0, 4, 0) : new Vector3(4, 0, 0);
  centre.applyQuaternion(group.quaternion);
  camera.position.copy(eye).applyQuaternion(group.quaternion).add(centre);
  camera.up.set(view === 'top' ? 1 : 0, view === 'top' ? 0 : 1, 0).applyQuaternion(group.quaternion);
  camera.lookAt(centre);
  camera.updateMatrixWorld();
  const upper = (height - scale * tall) / 2 - 18;
  const lower = height - upper;
  const marks: Measurement[] = [];
  const mark = (label: string, metres: number, x: number, y: number, vertical = false) => {
    marks.push({ label, millimetres: Math.round(metres * 1000), x, y, vertical, pixels: metres * scale });
  };
  if (view === 'side') {
    mark('Largo', d.length, width / 2, upper);
    const wheelbase = Math.abs(d.gear.mainStationX - d.gear.thirdStationX);
    const middle = (d.noseX + d.tailX - d.gear.mainStationX - d.gear.thirdStationX) / 2;
    mark('Entre ejes', wheelbase, width / 2 + middle * scale, lower);
  } else {
    mark('Envergadura', d.wing.span, width / 2, upper);
    if (view === 'front') mark('Vía del tren', d.gear.track, width / 2, lower);
    else mark('Largo', d.length, (width + scale * across) / 2 + 18, height / 2, true);
  }
  // Flight models pivot about their CG. Project its true origin through the
  // same lens as the rulers, including the resting pitch of a taildragger.
  const centreOfGravity = new Vector3().project(camera);
  const cg = {
    x: (1+centreOfGravity.x)*width/2, y: (1-centreOfGravity.y)*height/2,
    aftMm: d.wing.leadingEdgeX*1000,
  };
  return { camera, marks, cg };
}
