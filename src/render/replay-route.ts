import {
  Box3, BufferGeometry, Group, Line, LineBasicMaterial, LineDashedMaterial, Mesh,
  MeshBasicMaterial, PerspectiveCamera, RingGeometry, Vector3,
} from 'three';
import type { FlightState } from '../core/simulation';
import { nedToThree } from './frame';

/** A world-space track, never a second aircraft. The wide view fits the entire recorded pass. */
export class ReplayRoute {
  readonly group = new Group();
  readonly camera = new PerspectiveCamera(36, 1, .05, 4000);
  private path = new Line(new BufferGeometry(), new LineBasicMaterial({
    color: 0x73f4ce, transparent: true, opacity: .98, toneMapped: false, depthWrite: false,
  }));
  private future = new Line(new BufferGeometry(), new LineDashedMaterial({
    color: 0xfef8e9, dashSize: .75, gapSize: .5, transparent: true, opacity: .65,
    toneMapped: false, depthWrite: false,
  }));
  private target = new Mesh(new RingGeometry(.92, 1, 48), new MeshBasicMaterial({
    color: 0xffdb77, transparent: true, opacity: .95, toneMapped: false, depthWrite: false,
  }));
  private points: Vector3[] = [];
  private centre = new Vector3();
  private wing = 1;

  constructor() {
    this.group.visible = false;
    this.group.add(this.path, this.future, this.target);
  }

  set(states: readonly FlightState[], span: number, aspect: number): void {
    this.points = states.map(s => nedToThree(s.position));
    this.wing = span;
    this.path.geometry.dispose();
    this.future.geometry.dispose();
    this.path.geometry = new BufferGeometry().setFromPoints(this.points);
    this.future.geometry = this.path.geometry.clone();
    this.future.computeLineDistances();
    new Box3().setFromPoints(this.points).getCenter(this.centre);
    this.frame(aspect);
  }

  private frame(aspect: number): void {
    const c = this.camera;
    c.aspect = aspect;
    const delta = this.points.at(-1)!.clone().sub(this.points[0]!);
    const normal = new Vector3(-delta.z, 0, delta.x);
    if (normal.lengthSq() < .01) normal.set(0, 0, 1);
    normal.normalize().setY(.25).normalize();
    c.position.copy(this.centre).add(normal);
    c.lookAt(this.centre);
    const inverse = c.quaternion.clone().invert();
    const tangent = Math.tan(c.fov * Math.PI / 360);
    let distance = 5;
    for (const point of this.points) {
      const p = point.clone().sub(this.centre).applyQuaternion(inverse);
      const radius = Math.max((Math.abs(p.x) + this.wing) / (.88 * aspect),
        (Math.abs(p.y) + this.wing) / .56);
      distance = Math.max(distance, p.z + radius / tangent);
    }
    c.position.copy(this.centre).addScaledVector(normal, distance);
    // Leave space for the controls without putting the track behind the header.
    c.setViewOffset(aspect, 1, 0, .085, aspect, 1);
    this.target.quaternion.copy(c.quaternion);
  }

  show(index: number, state: FlightState, aspect: number, overview: boolean): void {
    if (this.camera.aspect !== aspect) this.frame(aspect);
    this.group.visible = true;
    this.target.visible = overview;
    this.path.geometry.setDrawRange(0, index + 1);
    this.future.geometry.setDrawRange(index, this.points.length - index);
    if (overview) {
      this.target.position.copy(nedToThree(state.position));
      this.target.scale.setScalar(Math.max(.8 * this.wing, this.camera.position.distanceTo(this.target.position) * .018));
    }
  }
}
