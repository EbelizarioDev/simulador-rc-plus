import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { AudioRig, MASTER_GAIN, type AudioContextLike } from '../../src/app/audio';
import { VolumeChoice } from '../../src/app/volume';
import { defaultAircraft } from '../../src/data/aircraft/registry';

const memory = (saved?: string) => {
  let value = saved ?? null;
  return { getItem: () => value, setItem: (_: string, next: string) => { value = next; } };
};

describe('the volume', () => {
  it('starts at the sound as designed, goes down to silence and is remembered', () => {
    const store = memory(), volume = new VolumeChoice(store);
    expect([volume.percent, volume.gain]).toEqual([100, 1]);
    volume.set(50);
    expect(volume.gain).toBe(.25);
    expect(new VolumeChoice(store).percent).toBe(50);
    volume.set(0);
    expect(new VolumeChoice(store).gain).toBe(0);
    volume.set(140);
    expect(volume.percent).toBe(100);
    volume.set(Number.NaN);
    expect(volume.percent).toBe(100);
  });

  it.each(['"loud"', '-5', '400', 'null', '{broken'])('ignores an invalid saved value: %s', (saved) => {
    expect(new VolumeChoice(memory(saved)).percent).toBe(100);
  });

  it('works with storage blocked', () => {
    const blocked = () => { throw new Error('blocked'); };
    const volume = new VolumeChoice({ getItem: blocked, setItem: blocked });
    volume.set(30);
    expect(volume.percent).toBe(30);
  });

  it('scales the master of the mix, whether it is set before or after the sound starts', () => {
    const gains: { gain: { value: number }; toPage: boolean }[] = [];
    const destination = {};
    const node = () => ({
      connect() {}, disconnect() {}, start() {}, stop() {}, gain: { value: 0 }, frequency: { value: 0 }, Q: { value: 0 },
      playbackRate: { value: 0 }, detune: { value: 0 }, type: '', buffer: null, loop: false,
    });
    const context = {
      sampleRate: 800, state: 'running', destination, currentTime: 0, resume: async () => {}, close: async () => {},
      createGain() {
        const made = { ...node(), toPage: false, connect(to: unknown) { if (to === destination) made.toPage = true; } };
        gains.push(made);
        return made;
      },
      createOscillator: node, createBiquadFilter: node, createBufferSource: node,
      createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    } as unknown as AudioContextLike;
    const rig = new AudioRig(defaultAircraft().aircraft, { createContext: () => context });
    rig.setVolume(.25);
    rig.unlock();
    const master = gains.find(({ toPage }) => toPage)!;
    expect(master.gain.value).toBeCloseTo(MASTER_GAIN / 4);
    rig.setVolume(1);
    expect(master.gain.value).toBe(MASTER_GAIN);
    rig.setVolume(0);
    expect(master.gain.value).toBe(0);
  });

  it('has a labelled slider among the flight options', () => {
    const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const options = page.slice(page.indexOf('id="hud-more-panel"'), page.indexOf('id="stack"'));
    expect(options).toMatch(/<label id="volume-row">Volumen <input id="volume" type="range" min="0" max="100" step="5" value="100"> <output id="volume-value" for="volume">100 %<\/output><\/label>/);
  });
});
