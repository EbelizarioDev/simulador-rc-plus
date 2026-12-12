import { Quaternion, Vector3, type Mesh } from 'three';
import type { Aircraft } from '../core/aircraft';
import type { Vec3 } from '../core/frames';
import { contactOffsets } from '../core/ground';
import type { FlightState } from '../core/simulation';
import type { GearDimensions } from './geometry';

// Visual bearing drag only. A wheel that has lifted off is no longer driven by airspeed.
const COAST_SECONDS = 1.1;
const CONTACT_TOLERANCE_M = 0.001;

class Wheel {
  private spin = 0;

  constructor(private mesh: Mesh, private offset: Vec3, private radius: number) {}

  roll(state: FlightState, velocity: Vector3, down: Vector3, steer: number, dt: number, reset: boolean): void {
    if (reset) {
      this.spin = 0;
      this.mesh.rotation.z = 0;
    }
    if (dt <= 0) return;
    const { x, y, z } = this.offset;
    const clearance = -(state.position.z + x * down.x + y * down.y + z * down.z);
    if (clearance <= CONTACT_TOLERANCE_M) {
      // Velocity of the axle = velocity of the CG + body rates crossed with the axle arm.
      // Keep the signed component along the steered wheel, excluding sideways skid.
      const rates = state.rates;
      const u = velocity.x + rates.y * (z - this.radius) - rates.z * y;
      const v = velocity.y + rates.z * x - rates.x * (z - this.radius);
      this.spin = (u * Math.cos(steer) + v * Math.sin(steer)) / this.radius;
      this.mesh.rotation.z -= this.spin * dt;
    } else {
      const remaining = Math.exp(-dt / COAST_SECONDS);
      this.mesh.rotation.z -= this.spin * COAST_SECONDS * (1 - remaining);
      this.spin *= remaining;
    }
  }
}

/** Uses the solver's three contact offsets in NED axes. No allocations during a frame. */
export class WheelMotion {
  private readonly inverse = new Quaternion();
  private readonly velocity = new Vector3();
  private readonly down = new Vector3();
  private readonly left: Wheel;
  private readonly right: Wheel;
  private readonly third: Wheel;
  private lastTime = 0;

  constructor(aircraft: Aircraft, gear: GearDimensions, left: Mesh, right: Mesh, third: Mesh) {
    const offsets = contactOffsets(aircraft);
    this.left = new Wheel(left, offsets.mainLeft, gear.wheelRadius);
    this.right = new Wheel(right, offsets.mainRight, gear.wheelRadius);
    this.third = new Wheel(third, offsets[gear.thirdStationId], gear.thirdWheelRadius);
  }

  update(state: FlightState, dt: number, steer: number): void {
    const reset = state.time < this.lastTime;
    this.lastTime = state.time;
    const { x, y, z, w } = state.attitude;
    this.inverse.set(-x, -y, -z, w);
    const v = state.velocity;
    this.velocity.set(v.x, v.y, v.z).applyQuaternion(this.inverse);
    this.down.set(0, 0, 1).applyQuaternion(this.inverse);
    this.left.roll(state, this.velocity, this.down, 0, dt, reset);
    this.right.roll(state, this.velocity, this.down, 0, dt, reset);
    this.third.roll(state, this.velocity, this.down, steer, dt, reset);
  }
}
