/**
 * The white trail of a glow engine: a fixed ring of soft puffs left in the air.
 *
 * One `Points` with buffers made once. A frame writes numbers into them and creates
 * nothing. The puffs live in world space, so the caller adds `object` to the scene,
 * not to the model.
 */

import {
  BufferAttribute, BufferGeometry, DataTexture, DynamicDrawUsage, LinearFilter, Points, PointsMaterial, Quaternion, Vector3,
} from 'three';

import { thrustAxisOffset, type Aircraft } from '../core/aircraft';
import type { FlightState } from '../core/simulation';

/** The most puffs the trail ever holds. */
export const EXHAUST_PUFFS = 96;
/** How long a puff lasts, seconds. With the rate below, the ring cannot overrun a live one. Exact in 32 bits. */
const LIFE = 1.5;
const PUFFS_PER_SECOND = 60;
/** A gap in the flight's own clock longer than this is another place in the flight. */
const JUMP_SECONDS = 0.5;

export interface Exhaust {
  readonly object: Points;
  /**
   * One frame. `density` is `exhaustDensity` of `engine-status.ts`, 0..1, and `dt` the
   * simulated time since the last frame: 0 while paused.
   */
  update(state: FlightState, density: number, dt: number): void;
  reset(): void;
  dispose(): void;
}

/** A soft round dot, white with the edge faded out. */
function dot(): DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const r = Math.hypot((i % size) - 15.5, Math.floor(i / size) - 15.5) / 15.5;
    const soft = Math.max(0, 1 - r);
    data.set([255, 255, 255, 255 * soft * soft * (3 - 2 * soft)], i * 4);
  }
  const texture = new DataTexture(data, size, size);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createExhaust(aircraft: Aircraft): Exhaust {
  const positions = new Float32Array(EXHAUST_PUFFS * 3);
  const colours = new Float32Array(EXHAUST_PUFFS * 4).fill(1);
  const sizes = new Float32Array(EXHAUST_PUFFS);
  const ages = new Float32Array(EXHAUST_PUFFS).fill(LIFE);
  const strengths = new Float32Array(EXHAUST_PUFFS);
  const geometry = new BufferGeometry();
  const dynamic = (array: Float32Array, width: number) => new BufferAttribute(array, width).setUsage(DynamicDrawUsage);
  const position = dynamic(positions, 3);
  const colour = dynamic(colours, 4);
  const puff = dynamic(sizes, 1);
  geometry.setAttribute('position', position).setAttribute('color', colour).setAttribute('puff', puff);

  const map = dot();
  // The width a puff leaves with, metres; the attribute grows it up to six times.
  const material = new PointsMaterial({
    size: 0.12 * Math.sqrt(aircraft.geometry.wingspan), map, vertexColors: true, transparent: true, depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('uniform float size;', 'uniform float size;\nattribute float puff;')
      .replace('gl_PointSize = size;', 'gl_PointSize = size * puff;');
  };
  const object = new Points(geometry, material);
  object.name = 'exhaust';
  // The trail is long and moves every frame: a bounding sphere would be recomputed for nothing.
  object.frustumCulled = false;

  // The silencer's end: under the engine and to its right, in the model's own axes (x ahead, y up, z right).
  const motor = thrustAxisOffset(aircraft);
  const outlet = new Vector3(0.6 * motor.x, -motor.z - 0.05 * aircraft.geometry.overallLength, 0.06 * aircraft.geometry.overallLength);
  const turn = new Quaternion();
  const from = new Vector3();

  let next = 0;
  let owed = 0;
  let clock: number | undefined;
  let live = false;

  function show(): void {
    live = false;
    for (let i = 0; i < EXHAUST_PUFFS; i++) {
      const age = ages[i]! / LIFE;
      const left = Math.max(0, 1 - age);
      colours[i * 4 + 3] = age < 1 ? 0.42 * strengths[i]! * left * left : 0;
      sizes[i] = 1 + 5 * Math.min(1, age);
      if (age < 1) live = true;
    }
    object.visible = live;
    position.needsUpdate = colour.needsUpdate = puff.needsUpdate = true;
  }
  function reset(): void {
    ages.fill(LIFE);
    owed = 0;
    clock = undefined;
    show();
  }
  reset();

  return {
    object,
    reset,
    update(state, density, dt) {
      if (clock !== undefined && (state.time < clock - 1e-6 || state.time - clock > JUMP_SECONDS)) reset();
      clock = state.time;
      if (!(dt > 0)) return;
      const thick = Math.min(1, Math.max(0, density));
      if (!live && thick === 0) return;
      for (let i = 0; i < EXHAUST_PUFFS; i++) {
        ages[i] = Math.min(LIFE, ages[i]! + dt);
        // Warm smoke rises a little as it spreads.
        positions[i * 3 + 1] = positions[i * 3 + 1]! + 0.25 * dt;
      }
      if (thick > 0) {
        // NED into three's axes, as `frame.ts` does it, without its new vectors.
        const { attitude: q, position: p, velocity: v } = state;
        from.copy(outlet).applyQuaternion(turn.set(q.x, -q.z, q.y, q.w));
        owed += PUFFS_PER_SECOND * (0.35 + 0.65 * thick) * Math.min(dt, 0.1);
        const born = Math.floor(owed);
        owed -= born;
        for (let k = 0; k < born; k++) {
          // Spread along the path flown this frame, so that a fast pass leaves a line and not beads.
          const back = dt * (k + owed) / Math.max(1, born);
          positions[next * 3] = p.x + from.x - v.x * back;
          positions[next * 3 + 1] = -p.z + from.y + v.z * back;
          positions[next * 3 + 2] = p.y + from.z - v.y * back;
          ages[next] = back;
          strengths[next] = 0.4 + 0.6 * thick;
          next = (next + 1) % EXHAUST_PUFFS;
        }
      }
      show();
    },
    dispose() {
      object.removeFromParent();
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
}
