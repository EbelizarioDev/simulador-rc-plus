/** The way back to the runway once the aircraft can go no further, without being destroyed (#3). */
import { describe, expect, it } from 'vitest';
import { AppFlight } from '../../src/app/flight';
import { crashText, returnLabel, reviewLabel, StrandedWatch } from '../../src/app/stranded';
import { createDamageState, shed, type DamageState } from '../../src/core/damage';
import { quatFromAxisAngle, vec3 } from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';

const intact = createDamageState();

/** Watch one frozen state for a while, as the page does several times a second. */
function watched(damage: DamageState, state: Partial<FlightState>, seconds = 2, watch = new StrandedWatch()) {
  const flight = new AppFlight();
  let told: string | undefined;
  for (let time = 0; time <= seconds; time += 0.1) {
    told = watch.text({ aircraft: flight.aircraft, damage, crashed: false, generation: 1, state: initialState({ ...state, time }) });
  }
  return told;
}

describe('an aircraft that can go no further', () => {
  const { aircraft } = new AppFlight();
  const ground = vec3(0, 0, -0.12);

  it('offers the way back once it lies still without its propeller, a wing or a wheel', () => {
    expect(watched({ ...intact, propeller: 1 }, { position: ground })).toBe('Sin hélice');
    expect(watched(shed(aircraft, intact, 'leftWing'), { position: ground })).toBe('Avión dañado');
    expect(watched(shed(aircraft, intact, 'nose'), { position: ground })).toBe('Avión dañado');
  });

  it('offers it to an intact aircraft on its back or on its side', () => {
    expect(watched(intact, { position: ground, attitude: quatFromAxisAngle(vec3(1, 0, 0), Math.PI) })).toBe('Avión volcado');
    expect(watched(intact, { position: ground, attitude: quatFromAxisAngle(vec3(1, 0, 0), 1.5) })).toBe('Avión volcado');
  });

  it('says nothing while the damaged aircraft flies, rolls out or has only just stopped', () => {
    const damage = { ...intact, propeller: 1 };
    expect(watched(damage, { position: vec3(0, 0, -20), velocity: vec3(12, 0, 0) })).toBeUndefined();
    expect(watched(damage, { position: vec3(0, 0, -20) })).toBeUndefined();
    expect(watched(damage, { position: ground, velocity: vec3(2, 0, 0) })).toBeUndefined();
    expect(watched(damage, { position: ground }, 0.5)).toBeUndefined();
  });

  it('says nothing to an intact aircraft standing on its wheels', () => {
    expect(watched(intact, { position: ground })).toBeUndefined();
  });

  it('counts the stillness again after a new start or as soon as it moves', () => {
    const watch = new StrandedWatch();
    const at = (time: number, generation: number, speed = 0) => watch.text({
      aircraft, damage: { ...intact, propeller: 1 }, crashed: false, generation,
      state: initialState({ position: ground, velocity: vec3(speed, 0, 0), time }),
    });
    at(0, 1);
    expect(at(2, 1)).toBe('Sin hélice');
    expect(at(2.1, 1, 2)).toBeUndefined();
    expect(at(2.2, 1)).toBeUndefined();
    expect(at(4, 1)).toBe('Sin hélice');
    expect(at(4, 2)).toBeUndefined();
  });

  it('leaves a destroyed aircraft to the crash notice', () => {
    const watch = new StrandedWatch();
    for (const time of [0, 5]) {
      expect(watch.text({ aircraft, damage: { ...intact, motorMount: 1 }, crashed: true, generation: 1,
        state: initialState({ position: ground, time }) })).toBeUndefined();
    }
  });
});

it('names no key on a touch screen, and keeps the keys elsewhere', () => {
  expect([crashText(true), returnLabel(true), reviewLabel(true)]).toEqual(['Impacto', 'Volver a la pista', 'Revisar vuelo']);
  expect([crashText(false), returnLabel(false), reviewLabel(false)])
    .toEqual(['Impacto · Z para retroceder', 'Volver a la pista · R', 'Revisar vuelo · L']);
});
