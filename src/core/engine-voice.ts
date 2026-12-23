/**
 * The combustion engines' sound as numbers: seeded loops of exhaust pulses, and how
 * the lever plays them. No Web Audio here; `src/app/audio.ts` owns the graph.
 *
 * A voice is a train of firing pulses. Each pulse is a few damped resonances plus a
 * burst of noise, with its own strength and a little irregularity from a fixed seed.
 * Two loops are made, one as the engine idles and one at full rpm, because playing a
 * single loop slowly would drag its resonances down with it. Both hold the same
 * number of firings, so they stay in step while the lever crosses from one to the
 * other.
 *
 * Every number is a declared timbre choice. Nobody recorded or measured an engine.
 */

import { createNoiseSource } from './audio';
import type { EngineVoice } from './powerplant';

export type CombustionVoice = Exclude<EngineVoice, 'outrunner' | 'fan'>;

/** Share of full rpm an engine idles at. */
export const IDLE_SHARE = 0.22;
/** Loudest an engine loop is mixed, under the master gain. */
export const ENGINE_GAIN = 0.34;
/** The propeller's own note under a combustion engine, against its level on an electric one. */
export const PROPELLER_UNDER_ENGINE = 0.35;
/** Firings in each loop: whole cycles for one, two and nine cylinders. */
const FIRINGS = 36;

interface Resonance {
  readonly hz: number;
  readonly gain: number;
  /** Time to fall to 1/e, seconds. */
  readonly decay: number;
}

interface VoiceShape {
  /** Firings per propeller turn. */
  readonly firingsPerTurn: number;
  /** Full rpm of the sound when it is not the model's own: a radial of this size would whine. */
  readonly fullTurnsPerSecond?: number;
  /** Turns per second the full loop is made at. The playback rate covers the difference. */
  readonly referenceTurns: number;
  /** Strength of each cylinder's pulse, repeated. */
  readonly pattern: readonly number[];
  readonly resonances: readonly Resonance[];
  readonly noise: number;
  readonly noiseDecay: number;
  /** Random share of a pulse's strength and of the time between pulses. */
  readonly roughness: number;
  /** Saturation: how hard the pulses are pushed. */
  readonly drive: number;
  /** Low-pass corner at idle and at full throttle, Hz. */
  readonly cutoffHz: readonly [number, number];
}

const SHAPES: Readonly<Record<CombustionVoice, VoiceShape>> = {
  // One firing per turn, short and bright.
  'two-stroke': {
    firingsPerTurn: 1, referenceTurns: 183, pattern: [1],
    resonances: [
      { hz: 420, gain: 0.8, decay: 0.0024 }, { hz: 1150, gain: 0.7, decay: 0.0016 }, { hz: 2600, gain: 0.35, decay: 0.0009 },
    ],
    noise: 0.5, noiseDecay: 0.0016, roughness: 0.16, drive: 2.2, cutoffHz: [3200, 7000],
  },
  // One firing every other turn, long and round.
  'four-stroke': {
    firingsPerTurn: 0.5, referenceTurns: 167, pattern: [1],
    resonances: [
      { hz: 95, gain: 0.45, decay: 0.011 }, { hz: 250, gain: 1, decay: 0.006 }, { hz: 620, gain: 0.6, decay: 0.0025 },
    ],
    noise: 0.12, noiseDecay: 0.003, roughness: 0.1, drive: 1.6, cutoffHz: [1100, 2400],
  },
  // A big twin: one strong and one weaker cylinder, pushed hard.
  aerobatic: {
    firingsPerTurn: 1, referenceTurns: 132, pattern: [1, 0.72],
    resonances: [
      { hz: 130, gain: 0.4, decay: 0.007 }, { hz: 520, gain: 1, decay: 0.0032 }, { hz: 1400, gain: 0.8, decay: 0.0014 },
    ],
    noise: 0.4, noiseDecay: 0.0025, roughness: 0.13, drive: 3.2, cutoffHz: [2200, 5200],
  },
  // Nine cylinders firing every other turn, uneven, at the rpm of a full-size one.
  radial: {
    firingsPerTurn: 4.5, fullTurnsPerSecond: 30, referenceTurns: 30,
    pattern: [1, 0.7, 0.9, 0.6, 0.95, 0.75, 0.55, 0.85, 0.65],
    resonances: [
      { hz: 62, gain: 0.5, decay: 0.016 }, { hz: 170, gain: 1, decay: 0.007 }, { hz: 380, gain: 0.6, decay: 0.0035 },
    ],
    noise: 0.16, noiseDecay: 0.004, roughness: 0.14, drive: 1.6, cutoffHz: [700, 1600],
  },
};

export type EngineLayer = 'idle' | 'full';

const layerShare = (layer: EngineLayer): number => layer === 'idle' ? IDLE_SHARE : 1;

/** One seamless loop of the engine at idle or at full rpm, peak under 1 and with no offset. */
export function engineLoop(voice: CombustionVoice, layer: EngineLayer, sampleRate: number): Float32Array {
  const shape = SHAPES[voice];
  const period = sampleRate / (shape.firingsPerTurn * shape.referenceTurns * layerShare(layer));
  const length = Math.round(FIRINGS * period);
  const random = createNoiseSource(0x3e6 + voice.length * 97 + shape.pattern.length);
  const sum = new Float64Array(length);
  const slowest = Math.max(shape.noiseDecay, ...shape.resonances.map(({ decay }) => decay));
  const ring = Math.min(length, Math.ceil(7 * slowest * sampleRate));
  for (let firing = 0; firing < FIRINGS; firing++) {
    const strength = shape.pattern[firing % shape.pattern.length]! * (1 + shape.roughness * random());
    const start = Math.round((firing + 0.25 * shape.roughness * random()) * period);
    for (let i = 0; i < ring; i++) {
      const t = i / sampleRate;
      let pulse = shape.noise * random() * Math.exp(-t / shape.noiseDecay);
      for (const { hz, gain, decay } of shape.resonances) {
        // A resonance above half the sample rate would fold back as another note.
        if (hz < sampleRate / 2) pulse += gain * Math.exp(-t / decay) * Math.sin(2 * Math.PI * hz * t);
      }
      const at = (((start + i) % length) + length) % length;
      sum[at] = sum[at]! + strength * pulse;
    }
  }
  let mean = 0;
  for (let i = 0; i < length; i++) mean += (sum[i] = Math.tanh(shape.drive * sum[i]!)) / length;
  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(sum[i]! - mean));
  const loop = new Float32Array(length);
  for (let i = 0; i < length; i++) loop[i] = 0.95 * (sum[i]! - mean) / peak;
  return loop;
}

/** What one frame asks of the engine's part of the graph. */
export interface EngineTargets {
  readonly idleRate: number;
  readonly fullRate: number;
  readonly idleGain: number;
  readonly fullGain: number;
  readonly cutoffHz: number;
}

/** Firings per second at a lever position, for an engine whose propeller turns at `designRpm` when open. */
export function firingHz(voice: CombustionVoice, designRpm: number, lever: number): number {
  const shape = SHAPES[voice];
  return shape.firingsPerTurn * (shape.fullTurnsPerSecond ?? designRpm / 60) * lever;
}

/**
 * The loops' speed and level at a lever position. Zero is a stopped engine and is
 * silent; from idle upwards the full loop takes over from the idle one.
 */
export function engineTargets(voice: CombustionVoice, designRpm: number, lever: number): EngineTargets {
  const open = Number.isFinite(lever) ? Math.min(1, Math.max(0, lever)) : 0;
  const shape = SHAPES[voice];
  const made = shape.firingsPerTurn * shape.referenceTurns;
  const firing = firingHz(voice, designRpm, open);
  const over = Math.min(1, Math.max(0, (open - IDLE_SHARE) / 0.5));
  const level = ENGINE_GAIN * Math.min(1, open / IDLE_SHARE) * (0.4 + 0.6 * open);
  const [closed, wide] = shape.cutoffHz;
  return {
    idleRate: firing / (made * IDLE_SHARE),
    fullRate: firing / made,
    idleGain: level * (1 - over),
    fullGain: level * over,
    cutoffHz: closed + (wide - closed) * open,
  };
}
