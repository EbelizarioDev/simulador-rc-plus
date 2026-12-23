import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  thrustAvailableNewtons,
  validateAircraft,
  type Aircraft,
} from '../../src/core/aircraft';
import { aerodynamicMoment, thrustForce, type ControlInputs } from '../../src/core/forces';
import {
  quatFromAxisAngle,
  quatMultiply,
  rotateBodyToWorld,
  vec3,
} from '../../src/core/frames';
import { initialState, type FlightState } from '../../src/core/simulation';
import { G, SEA_LEVEL_DENSITY } from '../../src/core/units';
import {
  STEPS_PER_SECOND,
  airspeed,
  alphaOf,
  climbRateOf,
  controls,
  derivedStallSpeedMs,
  fly,
  loadAircraft,
  trimmedState,
  trimOf,
} from './harness';

const EXTRA_RAW = readFileSync(
  new URL('../../src/data/aircraft/extra-300-2000.json', import.meta.url),
  'utf8',
);

/** El avión deportivo acrobático, cargado por el mismo loader público. */
const extra = validateAircraft(JSON.parse(EXTRA_RAW));
const ranger = loadAircraft();
const DEGREES = 180 / Math.PI;

function weightN(aircraft: Aircraft): number {
  return aircraft.mass.allUpMass * G;
}

describe('avión deportivo acrobático de 2000 mm: vuelo', () => {
  it('trimula en vuelo nivelado a velocidad de crucero', () => {
    const trim = trimOf(extra);
    expect(trim.speedMs).toBeGreaterThan(10);
    expect(trim.speedMs).toBeLessThan(25);
    expect(trim.alphaRad).toBeGreaterThan(0);
    expect(trim.throttle).toBe(extra.thrust.cruiseThrottleFraction);

    const entry = trimmedState(extra, trim);
    let z0 = entry.position.z;
    let speedSum = 0;
    let count = 0;
    const end = fly(
      extra,
      entry,
      () => controls({ throttle: trim.throttle }),
      30,
      (index, state) => {
        if (index === STEPS_PER_SECOND) z0 = state.position.z;
        if (index > STEPS_PER_SECOND) {
          speedSum += airspeed(state);
          count += 1;
        }
      },
    );
    const altitudeDrift = -(end.position.z - z0);
    const meanSpeed = speedSum / count;
    expect(Math.abs(altitudeDrift)).toBeLessThan(0.1);
    expect(Math.abs(meanSpeed - trim.speedMs)).toBeLessThan(0.1);
  });

  it('sostiene una subida vertical a pleno gas durante 3 s sin bajar de la pérdida', () => {
    const stall = derivedStallSpeedMs(extra);
    const entrySpeed = trimOf(extra).speedMs;
    // Actitud vertical, velocidad vertical y gas a fondo.
    const attitude = quatFromAxisAngle(vec3(0, 1, 0), Math.PI / 2);
    const entry = initialState({
      position: vec3(0, 0, -400),
      velocity: rotateBodyToWorld(attitude, vec3(entrySpeed, 0, 0)),
      attitude,
      thrust: thrustForce(extra, 1, entrySpeed),
    });

    let minSpeed = airspeed(entry);
    let maxHorizontalSpeed = 0;
    let minClimb = climbRateOf(entry);
    let maxAbsAlpha = 0;
    // Un piloto que mantiene el morro vertical con el ascensor: realimentación
    // de alpha y de velocidad de cabeceo, siempre dentro del recorrido.
    const holdVertical = (state: FlightState): ControlInputs => {
      const alpha = alphaOf(state);
      const elevator = Math.max(
        -1,
        Math.min(1, -4 * alpha - 1.5 * state.rates.y),
      );
      return controls({ throttle: 1, elevator });
    };

    const end = fly(extra, entry, (_index, state) => holdVertical(state), 3, (_index, state) => {
      const speed = airspeed(state);
      minSpeed = Math.min(minSpeed, speed);
      maxHorizontalSpeed = Math.max(
        maxHorizontalSpeed,
        Math.hypot(state.velocity.x, state.velocity.y),
      );
      minClimb = Math.min(minClimb, climbRateOf(state));
      maxAbsAlpha = Math.max(maxAbsAlpha, Math.abs(alphaOf(state)));
    });

    expect(minSpeed).toBeGreaterThan(stall);
    expect(Math.abs(climbRateOf(end))).toBeGreaterThan(0);
    expect(minClimb).toBeGreaterThan(0);
    expect(maxHorizontalSpeed).toBeLessThan(1);
    expect(maxAbsAlpha).toBeLessThan(5 / DEGREES);
  });

  it('rueda más rápido que el Ranger a pleno alerón a la misma velocidad', () => {
    const speed = 15;

    function rollRate(aircraft: Aircraft): number {
      const weight = weightN(aircraft);
      const liftCoef =
        weight / (0.5 * SEA_LEVEL_DENSITY * aircraft.geometry.wingArea * speed * speed);
      const alpha = (liftCoef - aircraft.lift.cl0) / aircraft.lift.clAlphaPerRad;
      const attitude = quatFromAxisAngle(vec3(0, 1, 0), alpha);
      const velocity = rotateBodyToWorld(
        attitude,
        vec3(speed * Math.cos(alpha), 0, speed * Math.sin(alpha)),
      );
      const entry = initialState({
        position: vec3(0, 0, -400),
        velocity,
        attitude,
        thrust: thrustForce(aircraft, 1, speed),
      });
      let rateSum = 0;
      let count = 0;
      fly(
        aircraft,
        entry,
        () => controls({ aileron: 1, throttle: 1 }),
        1,
        (index, state) => {
          if (index > STEPS_PER_SECOND / 2) {
            rateSum += Math.abs(state.rates.x);
            count += 1;
          }
        },
      );
      return rateSum / count;
    }

    const extraRate = rollRate(extra);
    expect(extraRate * DEGREES).toBeGreaterThan(300);
    expect(extraRate * DEGREES).toBeLessThan(400);
    const rangerRate = rollRate(ranger);
    expect(extraRate).toBeGreaterThan(rangerRate);
    expect(extraRate).toBeGreaterThan(rangerRate * 1.2);
  });

  it('sostiene vuelo invertido nivelado con el ascensor (perfil simétrico)', () => {
    const speed = trimOf(extra).speedMs;
    const throttle = trimOf(extra).throttle;

    const alphaForLevel = (inverted: boolean): number => {
      const cl =
        (inverted ? -1 : 1) *
        weightN(extra) /
        (0.5 * SEA_LEVEL_DENSITY * speed * speed * extra.geometry.wingArea);
      return (cl - extra.lift.cl0) / extra.lift.clAlphaPerRad;
    };
    const alpha = alphaForLevel(true);
    const velocityBody = vec3(
      speed * Math.cos(alpha),
      0,
      speed * Math.sin(alpha),
    );
    const thrust = thrustAvailableNewtons(extra, throttle, speed);
    const momentAt = (elevator: number) =>
      aerodynamicMoment(
        extra,
        velocityBody,
        vec3(0, 0, 0),
        { aileron: 0, elevator, rudder: 0, throttle },
        SEA_LEVEL_DENSITY,
        thrust,
      ).y;

    // El empuje del perfil simétrico es realizar el mismo momento con el
    // ascensor invertido: se resuelve la fracción de recorrido que lo anula.
    const centred = momentAt(0);
    const fullPush = momentAt(-1);
    const demand = -centred / (centred - fullPush);
    expect(Math.abs(demand)).toBeLessThan(1);

    const attitude = quatMultiply(
      quatFromAxisAngle(vec3(0, 1, 0), alpha),
      quatFromAxisAngle(vec3(1, 0, 0), Math.PI),
    );
    const entry = initialState({
      position: vec3(0, 0, -400),
      velocity: rotateBodyToWorld(
        attitude,
        vec3(speed * Math.cos(alpha), 0, speed * Math.sin(alpha)),
      ),
      attitude,
      thrust: thrustAvailableNewtons(extra, throttle, speed),
    });

    const attempt = (elevator: number) => {
      let z0 = 0;
      let speedSum = 0;
      let count = 0;
      const end = fly(
        extra,
        entry,
        () => controls({ throttle, elevator }),
        10,
        (index, state) => {
          if (index === STEPS_PER_SECOND) z0 = state.position.z;
          if (index > STEPS_PER_SECOND) {
            speedSum += airspeed(state);
            count += 1;
          }
        },
      );
      return {
        meanClimb: -(end.position.z - z0) / 9,
        meanSpeed: speedSum / count,
      };
    };

    // Se busca por bisección la posición fija de ascensor que mantiene altura
    // invertido: el empuje del perfil simétrico pide un empujón parcial.
    let sinks = -0.02;
    let climbs = -0.3;
    for (let step = 0; step < 13; step += 1) {
      const middle = (sinks + climbs) / 2;
      if (attempt(middle).meanClimb < 0) {
        sinks = middle;
      } else {
        climbs = middle;
      }
    }
    const elevator = (sinks + climbs) / 2;
    const held = attempt(elevator);
    expect(elevator).toBeLessThan(0);
    expect(Math.abs(elevator)).toBeLessThan(1);
    expect(Math.abs(held.meanClimb)).toBeLessThan(0.05);
    expect(Math.abs(held.meanSpeed - speed)).toBeLessThan(1.0);
  });

  it('replays the same numbers', () => {
    const trim = trimOf(extra);
    expect(trim.speedMs).toBe(trimOf(extra).speedMs);
    expect(trimOf(extra).speedMs).toBeGreaterThan(derivedStallSpeedMs(extra));
  });
});
