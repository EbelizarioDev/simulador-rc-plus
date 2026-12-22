import { describe, expect, it } from 'vitest';

import {
  ENGINE_GAIN, IDLE_SHARE, PROPELLER_UNDER_ENGINE, engineLoop, engineTargets, firingHz, type CombustionVoice,
} from '../../src/core/engine-voice';
import { powerSpectrum } from './spectrum';
import { PROPELLER_GAIN_AT_FULL_THROTTLE, WIND_GAIN_AT_FULL_AIRSPEED } from '../../src/core/audio';

const RATE = 48_000;
/** Each voice at the rpm of the aircraft that carries it. */
const RPM: Record<CombustionVoice, number> = { 'two-stroke': 11000, 'four-stroke': 10020, aerobatic: 7906, radial: 7900 };
const VOICES = Object.keys(RPM) as CombustionVoice[];

/** What the graph plays, rendered here: both loops at their rate and level, through two poles standing in for the filter. */
function clip(voice: CombustionVoice, lever: number, seconds = 1): Float32Array {
  const targets = engineTargets(voice, RPM[voice], lever);
  const out = new Float32Array(RATE * seconds);
  const layers = [
    { loop: engineLoop(voice, 'idle', RATE), rate: targets.idleRate, gain: targets.idleGain },
    { loop: engineLoop(voice, 'full', RATE), rate: targets.fullRate, gain: targets.fullGain },
  ];
  const alpha = 1 - Math.exp(-2 * Math.PI * targets.cutoffHz / RATE);
  let first = 0;
  let held = 0;
  for (let i = 0; i < out.length; i++) {
    let sample = 0;
    for (const { loop, rate, gain } of layers) {
      const at = (i * rate) % loop.length;
      const low = Math.floor(at);
      sample += gain * (loop[low]! + (at - low) * (loop[(low + 1) % loop.length]! - loop[low]!));
    }
    first += alpha * (sample - first);
    held += alpha * (first - held);
    out[i] = held;
  }
  return out;
}

/** Amplitude-weighted centre of the spectrum: how bright the voice is. */
function centre(samples: Float32Array): number {
  const { power, binHz } = powerSpectrum(samples, RATE);
  let sum = 0, weighted = 0;
  power.forEach((p, bin) => { sum += Math.sqrt(p); weighted += bin * binHz * Math.sqrt(p); });
  return weighted / sum;
}
/** Power within a few hertz of a frequency. */
function around(samples: Float32Array, hz: readonly number[]): number {
  const { power, binHz } = powerSpectrum(samples, RATE);
  return hz.reduce((sum, f) => {
    const bin = Math.round(f / binHz);
    return sum + power.slice(Math.max(0, bin - 2), bin + 3).reduce((total, p) => total + p, 0);
  }, 0);
}

describe('engine loops', () => {
  it('are the same every time, inside full scale, without offset and without a seam', () => {
    for (const voice of VOICES) for (const layer of ['idle', 'full'] as const) {
      const loop = engineLoop(voice, layer, RATE);
      expect(engineLoop(voice, layer, RATE)).toEqual(loop);
      let peak = 0, sum = 0, step = 0;
      for (let i = 1; i < loop.length; i++) {
        peak = Math.max(peak, Math.abs(loop[i]!));
        step = Math.max(step, Math.abs(loop[i]! - loop[i - 1]!));
        sum += loop[i]!;
      }
      expect(peak).toBeLessThanOrEqual(0.951);
      expect(Math.abs(sum / loop.length)).toBeLessThan(1e-3);
      expect(Math.abs(loop[0]! - loop[loop.length - 1]!)).toBeLessThanOrEqual(step);
      expect(loop.length).toBeLessThan(RATE * 3);
    }
  });

  it('leave headroom with the propeller and the wind on top', () => {
    const master = 0.8;
    expect(master * (ENGINE_GAIN + PROPELLER_GAIN_AT_FULL_THROTTLE * PROPELLER_UNDER_ENGINE + WIND_GAIN_AT_FULL_AIRSPEED))
      .toBeLessThan(0.7);
    for (const voice of VOICES) for (const lever of [IDLE_SHARE, 0.5, 1]) {
      expect(clip(voice, lever).reduce((peak, x) => Math.max(peak, Math.abs(x)), 0)).toBeLessThan(ENGINE_GAIN);
    }
  });
});

describe('what each voice sounds like, as a spectrum', () => {
  it('puts its lines on the firing rate, which follows the lever', () => {
    expect(firingHz('two-stroke', 11000, 1)).toBeCloseTo(183.3, 1);
    expect(firingHz('four-stroke', 10020, 1)).toBeCloseTo(83.5, 1);
    expect(firingHz('aerobatic', 7906, 1)).toBeCloseTo(131.8, 1);
    expect(firingHz('radial', 7900, 1)).toBeCloseTo(135, 1);
    for (const voice of VOICES) for (const lever of [IDLE_SHARE, 0.5, 1]) {
      const firing = firingHz(voice, RPM[voice], lever);
      const sound = clip(voice, lever, 2);
      const lines = Array.from({ length: 8 }, (_, k) => firing * (k + 1));
      const on = around(sound, lines);
      const off = around(sound, lines.map((hz) => hz + 0.27 * firing));
      expect(on, `${voice} ${lever}`).toBeGreaterThan(off * 3);
    }
  });

  it('is sharp on the two-stroke, deep on the Cubs, and lowest on the radial', () => {
    const bright = Object.fromEntries(VOICES.map((voice) => [voice, centre(clip(voice, 1))])) as Record<CombustionVoice, number>;
    expect(bright['two-stroke']).toBeGreaterThan(bright.aerobatic * 1.3);
    expect(bright.aerobatic).toBeGreaterThan(bright['four-stroke'] * 1.3);
    expect(bright['four-stroke']).toBeGreaterThan(bright.radial);
  });

  it('is quieter at idle, and silent and still when stopped', () => {
    for (const voice of VOICES) {
      const total = (lever: number) => { const t = engineTargets(voice, RPM[voice], lever); return t.idleGain + t.fullGain; };
      expect(total(IDLE_SHARE)).toBeLessThan(total(1) * 0.6);
      expect(total(IDLE_SHARE)).toBeGreaterThan(0);
      expect(engineTargets(voice, RPM[voice], 0)).toMatchObject({ idleGain: 0, fullGain: 0, idleRate: 0, fullRate: 0 });
      expect(engineTargets(voice, RPM[voice], Number.NaN).fullGain).toBe(0);
      // Both loops stay on the same firing.
      const { idleRate, fullRate } = engineTargets(voice, RPM[voice], 0.6);
      expect(idleRate * IDLE_SHARE).toBeCloseTo(fullRate, 12);
    }
  });
});
