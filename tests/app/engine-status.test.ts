import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  EngineAlert, engineGauge, engineLever, engineStatus, exhaustDensity, FLOODING_SETTING, motorReading, propellerLever,
} from '../../src/app/engine-status';
import { AppFlight, stripState } from '../../src/app/flight';
import { FlightHistory, snapshot } from '../../src/app/history';
import { EXTRA_ID, RANGER_ID, T28_ID, aircraftById } from '../../src/data/aircraft/registry';
import { aircraftForConfiguration } from '../../src/data/config';

const nitro = aircraftForConfiguration('foam-nitro-tricycle');
const ranger = aircraftById(RANGER_ID).aircraft;

function flying(aircraft = nitro, throttle = 0.5): AppFlight {
  const flight = new AppFlight(false, aircraft);
  flight.startAt({ northM: 0, eastM: 0, heightM: 100, headingDeg: 0, airspeedMs: 14, throttle } as never);
  return flight;
}
const used = (flight: AppFlight, amount: number, flooded = false) => {
  flight.state = { ...flight.state, engine: { used: amount, flooded } };
  return flight;
};
const run = (flight: AppFlight, seconds: number) => { for (let i = 0; i < seconds * 250; i++) flight.stepOnce(); return flight; };

describe('the tank belongs to the flight', () => {
  it('is full after a reset, a new start and a change of aircraft', () => {
    for (const restart of [
      (f: AppFlight) => f.reset(),
      (f: AppFlight) => f.startGlide(),
      (f: AppFlight) => f.selectAircraft(aircraftById(EXTRA_ID).aircraft),
    ]) {
      const flight = used(flying(), 0.6);
      restart(flight);
      expect(engineStatus(flight)!.fraction).toBe(1);
    }
  });

  it('starts with what the pilot asked for, only from a reset', () => {
    for (const plane of [nitro, ranger]) {
      const flight = flying(plane);
      flight.startUsed = () => 0.9;
      flight.reset();
      expect(engineStatus(flight)).toMatchObject({ fraction: expect.closeTo(0.1, 9), state: 'running' });
      flight.startGlide();
      expect(engineStatus(flight)!.fraction).toBe(1);
    }
  });

  it('comes back with a rewind, and the flight continues the same from there', () => {
    const flight = flying(nitro, 0.8);
    const history = new FlightHistory();
    let checkpoint = snapshot(flight, false);
    for (let i = 0; i < 2000; i++) {
      flight.stepOnce();
      history.observe(flight, false);
      if (i === 999) checkpoint = snapshot(flight, false);
    }
    const end = flight.state;
    expect(end.engine!.used).toBeGreaterThan(checkpoint.state.engine!.used);
    flight.restore(checkpoint);
    expect(flight.state.engine).toEqual(checkpoint.state.engine);
    run(flight, 4);
    expect(flight.state).toEqual(end);
    expect(history.replay(flight, false)).toEqual([]);
  });
});

describe('the engine emergency on a combustion engine', () => {
  it('stops it instead of leaving it at idle', () => {
    const flight = flying();
    flight.setEmergency('cut');
    run(flight, 4);
    expect(flight.state.thrust).toBeLessThan(1e-3);
    expect(engineStatus(flight)).toMatchObject({ state: 'stopped', text: 'Motor apagado' });
    flight.setEmergency('normal');
    run(flight, 4);
    expect(flight.state.thrust).toBeGreaterThan(1);
  });

  it('sends the electric Ranger exactly the controls it always did', () => {
    const flight = flying(ranger);
    flight.setFlooding(true);
    flight.setEmergency('cut');
    expect(flight.controls).toEqual({ ...flight.commanded, throttle: 0 });
    flight.setEmergency('normal');
    expect(flight.controls).toBe(flight.commanded);
  });
});

describe('the flooding option', () => {
  const slam = (flight: AppFlight) => {
    flight.controls = { ...flight.controls, throttle: 0 };
    run(flight, 3);
    flight.controls = { ...flight.controls, throttle: 1 };
    return run(flight, 1);
  };

  it('is offered in Ajustes with its one line of help', () => {
    expect(FLOODING_SETTING.label).toBe('El nitro se puede ahogar');
    const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(page).toContain(`id="nitro-flooding" aria-pressed="false">${FLOODING_SETTING.label}<`);
    expect(page).toContain(FLOODING_SETTING.help);
  });

  it('is off by default and flies a slam from idle', () => {
    expect(FLOODING_SETTING.initial).toBe(false);
    expect(engineStatus(slam(flying()))!.state).toBe('running');
  });

  it('floods on a slam once the setting is on, and starts again on the strip', () => {
    const flight = flying();
    flight.setFlooding(true);
    expect(engineStatus(slam(flight))).toMatchObject({ state: 'flooded', text: 'Motor ahogado', warning: true });
    flight.state = { ...stripState(nitro), engine: flight.state.engine! };
    flight.controls = { ...flight.controls, throttle: 0 };
    run(flight, 0.1);
    expect(engineStatus(flight)!.state).toBe('running');
    flight.reset();
    expect(engineStatus(slam(flight))!.state).toBe('flooded');
    flight.setFlooding(false);
    flight.reset();
    expect(engineStatus(slam(flight))!.state).toBe('running');
  });
});

describe('what the instruments say', () => {
  it('reads the tank', () => {
    expect(engineStatus(used(flying(), 0.28))).toMatchObject({
      kind: 'nitro', state: 'running', fraction: 0.72, text: 'Combustible 72 %', warning: false,
    });
    expect(engineStatus(used(flying(), 0.85))).toMatchObject({ text: 'Combustible 15 %', warning: true });
    expect(engineStatus(used(flying(), 1))).toMatchObject({
      state: 'empty', fraction: 0, minutes: 0, text: 'Sin combustible: planea', warning: true,
    });
  });

  it('reads the battery, and says when it is spent', () => {
    expect(engineStatus(flying(ranger))).toMatchObject({ kind: 'electric', state: 'running', text: 'Batería 100 %', warning: false });
    expect(engineStatus(used(flying(ranger), 0.9))).toMatchObject({ text: 'Batería baja: 10 %', warning: true });
    expect(engineStatus(used(flying(ranger), 1))).toMatchObject({
      state: 'empty', fraction: 0, text: 'Batería agotada: planea', warning: true,
    });
  });

  it('tells the minutes left at the cruise lever', () => {
    const full = engineStatus(flying())!.minutes;
    expect(full).toBeGreaterThan(12);
    expect(full).toBeLessThan(16);
    expect(engineStatus(used(flying(), 0.5))!.minutes).toBeCloseTo(full / 2, 9);
    expect(engineStatus(flying(ranger))!.minutes).toBeGreaterThan(8);
  });

  it('says nothing for an airframe with no tank or battery', () => {
    const { powerplant: _none, ...bare } = ranger;
    expect(engineStatus(new AppFlight(false, bare))).toBeUndefined();
  });
});

describe('what the propeller, the sound and the smoke follow', () => {
  it('is the plain lever on an electric motor', () => {
    const flight = flying(ranger, 0.37);
    expect(engineLever(flight, 14)).toBe(0.37);
    expect(exhaustDensity(flight, 14)).toBe(0);
  });

  it('idles, follows the engine rather than the lever, and stops with it', () => {
    const flight = flying(nitro, 0);
    const idle = engineLever(flight, 14);
    expect(idle).toBeGreaterThan(0.15);
    expect(idle).toBeLessThan(0.35);
    const thin = exhaustDensity(flight, 14);
    expect(thin).toBeGreaterThan(0);
    flight.controls = { ...flight.controls, throttle: 1 };
    flight.stepOnce();
    expect(engineLever(flight, 14)).toBeLessThan(0.4);
    run(flight, 4);
    const speed = flight.readings().airspeed;
    expect(engineLever(flight, speed)).toBeGreaterThan(0.95);
    expect(exhaustDensity(flight, speed)).toBeGreaterThan(thin * 2);
    used(flight, 1);
    expect(exhaustDensity(flight, speed)).toBe(0);
    run(flight, 3);
    expect(engineLever(flight, speed)).toBeLessThan(0.01);
  });

  it('spools the jet up from rest without idle, smoke or a running sound after damage', () => {
    const flight = flying(aircraftById('f16-64').aircraft, 0);
    expect(engineLever(flight, 14)).toBe(0);
    flight.controls = { ...flight.controls, throttle: 1 };
    flight.stepOnce();
    expect(engineLever(flight, 14)).toBeGreaterThan(0);
    expect(engineLever(flight, 14)).toBeLessThan(.2);
    expect(exhaustDensity(flight, 14)).toBe(0);
    expect(propellerLever(flight, 14, true)).toBe(0);
  });

  it('idles the radial too, and stops it with the emergency', () => {
    const flight = flying(aircraftById(T28_ID).aircraft, 0);
    expect(engineLever(flight, 14)).toBeCloseTo(0.22, 6);
    expect(exhaustDensity(flight, 14)).toBe(0);
    flight.setEmergency('cut');
    expect(engineLever(flight, 14)).toBe(0);
  });
});

describe('the propeller’s own lever', () => {
  it('is the engine’s, and nothing with the propeller gone', () => {
    const flight = flying(nitro, 0);
    expect(propellerLever(flight, 14, false)).toBe(engineLever(flight, 14));
    expect(propellerLever(flight, 14, false)).toBeGreaterThan(0.15);
    expect(propellerLever(flight, 14, true)).toBe(0);
    expect(propellerLever(flying(ranger, 0.37), 14, false)).toBe(0.37);
  });
});

describe('with nothing left', () => {
  it.each([['fuel', nitro], ['battery', ranger]] as const)('stops the propeller, its sound and the motor reading: %s', (_, plane) => {
    const flight = used(flying(plane, 1), 1);
    run(flight, 4);
    // In a dive past the propeller's pitch speed too, where the lever used to take over.
    for (const airspeed of [14, 60]) expect(propellerLever(flight, airspeed, false)).toBeLessThan(0.02);
    expect(motorReading(flight, 1)).toBe(0);
    flight.reset();
    expect(motorReading(flight, 0.6)).toBe(0.6);
  });
});

describe('the gauge', () => {
  const gauge = (flight: AppFlight) => engineGauge(engineStatus(flight));

  it('puts the tank in the strip and leaves a healthy battery behind «Más»', () => {
    expect(gauge(used(flying(), 0.28))).toEqual({
      label: 'Combustible', percent: '72', low: false, strip: true, detail: expect.stringMatching(/^Combustible 72 % · \d+ min$/),
    });
    expect(gauge(used(flying(ranger), 0.1))).toEqual({
      label: 'Batería', percent: '90', low: false, strip: false, detail: expect.stringMatching(/^Batería 90 % · \d+ min$/),
    });
  });

  it('brings a low battery to the strip, and marks both when they run low', () => {
    expect(gauge(used(flying(ranger), 0.85))).toMatchObject({ percent: '15', low: true, strip: true });
    expect(gauge(used(flying(), 0.85))).toMatchObject({ percent: '15', low: true, strip: true });
    expect(gauge(used(flying(), 1))).toMatchObject({ percent: '0', low: true, strip: true, detail: 'Sin combustible' });
    expect(gauge(used(flying(ranger), 1))).toMatchObject({ percent: '0', detail: 'Batería agotada' });
  });

  it('shows nothing for an airframe with neither', () => {
    expect(engineGauge(undefined)).toBeUndefined();
  });
});

describe('the engine warnings', () => {
  const say = (alert: EngineAlert, flight: AppFlight, time: number, airborne = true) =>
    alert.text(engineStatus({ ...flight, aircraft: flight.aircraft, controls: flight.controls, state: { ...flight.state, time } }), time, airborne);

  it('announces low fuel once and leaves the strip to keep it', () => {
    const alert = new EngineAlert();
    expect(say(alert, used(flying(), 0.5), 10)).toBe('');
    expect(say(alert, used(flying(), 0.81), 20)).toMatch(/Combustible bajo.*pista/);
    expect(say(alert, used(flying(), 0.815), 24)).toMatch(/Combustible bajo/);
    expect(say(alert, used(flying(), 0.83), 40)).toBe('');
    // A rewind to before it announces it again when it comes.
    expect(say(alert, used(flying(), 0.5), 12)).toBe('');
    expect(say(alert, used(flying(), 0.81), 20)).toMatch(/Combustible bajo/);
  });

  it('says what to do with an empty tank, in the air and on the ground', () => {
    const alert = new EngineAlert();
    expect(say(alert, used(flying(), 1), 5)).toMatch(/Sin combustible.*[Pp]lanea/);
    expect(say(alert, used(flying(), 1), 30)).toBe('');
    expect(say(alert, used(flying(), 1), 31, false)).toMatch(/Sin combustible.*R.*llenar/);
  });

  it('says the same of a spent battery in its own words', () => {
    const alert = new EngineAlert();
    expect(say(alert, used(flying(ranger), 1), 5)).toBe('Batería agotada · Planea y aterriza');
    expect(say(alert, used(flying(ranger), 1), 31, false)).toBe('Batería agotada · Pulsa R para cargarla');
  });

  it('says how to restart a flooded engine when it can be done', () => {
    const alert = new EngineAlert();
    expect(say(alert, used(flying(), 0.2, true), 5)).toMatch(/Motor ahogado.*[Pp]lanea/);
    expect(say(alert, used(flying(), 0.2, true), 40, false)).toMatch(/Motor ahogado.*gas/);
    expect(say(alert, flying(), 41, false)).toBe('');
  });

  it('warns about a low battery the same way', () => {
    const alert = new EngineAlert();
    expect(say(alert, used(flying(ranger), 0.85), 5)).toMatch(/Batería baja/);
    expect(say(alert, used(flying(ranger), 0.86), 60)).toBe('');
  });
});
