import { describe, expect, it } from 'vitest';
import { dragCoefficient, longitudinalForce } from '../../src/core/aero';
import { groundEffectFactor } from '../../src/core/ground-effect';
import { initialState, step } from '../../src/core/simulation';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { NEUTRAL_CONTROLS } from '../../src/core/forces';
import { defaultAircraft, aircraftById, PA18_ID } from '../../src/data/aircraft/registry';

const ranger = defaultAircraft().aircraft;
const span = ranger.geometry.wingspan;
const at = (height: number, bank = 0) => initialState({
  position: vec3(0,0,-height),
  velocity: vec3(10,0,0),
  attitude: quatFromAxisAngle(vec3(1,0,0),bank),
});

describe('induced drag in ground effect', () => {
  it('uses the wing height, recovers the 16 h/b law, and has no default correction', () => {
    expect(groundEffectFactor(ranger, at(0))).toBe(1);
    expect(groundEffectFactor(ranger, at(0),0)).toBe(0);
    expect(groundEffectFactor(ranger, at(0),span/16)).toBeCloseTo(.5,12);
    expect(groundEffectFactor(ranger, at(span/16),0)).toBeCloseTo(.5,12);
    expect(groundEffectFactor(ranger, at(.133),.0972469)).toBeCloseTo(.90116,4);
    expect(groundEffectFactor(ranger, at(2*span),0)).toBe(1);
    expect(groundEffectFactor(ranger, at(-.002),0)).toBe(0);
  });

  it('fades continuously away from the runway and excludes a knife edge or inverted pass', () => {
    let previous = 0;
    for (let i=0;i<=300;i++) {
      const ratio = groundEffectFactor(ranger, at(i*span/100), .097);
      expect(ratio).toBeGreaterThanOrEqual(previous);
      expect(ratio).toBeLessThanOrEqual(1);
      previous = ratio;
    }
    const flat = groundEffectFactor(ranger,at(.14),.097);
    expect(groundEffectFactor(ranger,at(.14,Math.PI/3),.097)).toBeGreaterThan(flat);
    expect(groundEffectFactor(ranger,at(.14,Math.PI/2),.097)).toBe(1);
    expect(groundEffectFactor(ranger,at(.14,Math.PI),.097)).toBe(1);
  });

  it('leaves parasite drag, flap drag and lift unchanged at fixed speed and incidence', () => {
    const cub = aircraftById(PA18_ID).aircraft;
    for (const flap of [0,.5,1]) {
      const base = dragCoefficient(cub,0,flap);
      expect(dragCoefficient(cub,0,flap,.25)).toBe(base);
      const full = dragCoefficient(cub,1,flap);
      expect(dragCoefficient(cub,1,flap,.25)-base).toBeCloseTo((full-base)*.25,13);
      const free = longitudinalForce(cub,0,10,1.225,flap);
      const near = longitudinalForce(cub,0,10,1.225,flap,.25);
      expect(near.z).toBe(free.z);
      expect(near.x).toBeGreaterThan(free.x);
      expect(near.x).toBeLessThan(0);
    }
  });

  it('retains slightly more speed in a low pass without altering pitch or creating extra lift', () => {
    for (const altitude of [.23,10]) {
      const state = at(altitude);
      const normal = step(ranger,state,NEUTRAL_CONTROLS);
      const near = step(ranger,state,NEUTRAL_CONTROLS,undefined,0,.097);
      if (altitude>1) expect(near).toEqual(normal);
      else expect(near.velocity.x).toBeGreaterThan(normal.velocity.x);
      expect(near.velocity.z).toBe(normal.velocity.z);
      expect(near.attitude).toEqual(normal.attitude);
    }
  });
});
