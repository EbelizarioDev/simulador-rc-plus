import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { liftCoefficient } from '../../src/core/aero';
import {
  deriveAll,
  maxStaticThrust,
  stallSpeed,
  validateAircraft,
  weight,
  type Aircraft,
} from '../../src/core/aircraft';

const RAW = readFileSync(
  new URL('../../src/data/aircraft/extra-300-2000.json', import.meta.url),
  'utf8',
);

function load(): Aircraft {
  return validateAircraft(JSON.parse(RAW));
}

describe('avión deportivo acrobático de 2000 mm: datos de vuelo', () => {
  it('carga y valida el archivo por el loader público de aeronaves', () => {
    const aircraft = load();
    expect(aircraft.name).toBeTruthy();
    expect(Object.isFrozen(aircraft)).toBe(true);

    // Clase de ~2 m: envergadura, superficie alar y largo publicados de clase.
    expect(aircraft.geometry.wingspan).toBeCloseTo(2, 2);
    expect(aircraft.geometry.wingArea).toBeCloseTo(0.833, 2);
    expect(aircraft.geometry.overallLength).toBeCloseTo(1.83, 2);
    expect(deriveAll(aircraft).aspectRatio).toBeCloseTo(4.8, 1);

    // Ala baja/media con hélice, sin flaps y tren convencional de cola.
    expect(aircraft.prop.blades).toBe(2);
    expect(aircraft.prop.diameter).toBeGreaterThan(0.25);
    expect(aircraft.control.flaps).toBeUndefined();
    expect(aircraft.gear.layout).toBe('taildragger');

    // La distribución de masas suma la masa total y da inercias positivas.
    const total = aircraft.pointMasses.items.reduce((sum, item) => sum + item.mass, 0);
    expect(total).toBeCloseTo(aircraft.mass.allUpMass, 6);
    const tensor = deriveAll(aircraft).inertia;
    expect(tensor.ixx).toBeGreaterThan(0);
    expect(tensor.iyy).toBeGreaterThan(0);
    expect(tensor.izz).toBeGreaterThan(0);
    expect(tensor.iyy).toBeGreaterThan(tensor.ixx);
  });

  it('usa un perfil simétrico: CL en alpha 0 es aproximadamente cero', () => {
    const aircraft = load();
    expect(aircraft.lift.cl0).toBeCloseTo(0, 6);
    expect(liftCoefficient(aircraft, 0)).toBeCloseTo(0, 6);
    expect(liftCoefficient(aircraft, 0.1)).toBeGreaterThan(0);
    expect(liftCoefficient(aircraft, -0.1)).toBeLessThan(0);
    // La curva es simétrica respecto de alpha = 0.
    const stall = aircraft.lift.alphaStall;
    expect(liftCoefficient(aircraft, stall) + liftCoefficient(aircraft, -stall)).toBeCloseTo(
      0,
      9,
    );
  });

  it('tiene empuje de sobra para el vuelo 3D: casi el doble de su peso', () => {
    const aircraft = load();
    const ratio = maxStaticThrust(aircraft) / weight(aircraft);
    expect(ratio).toBeGreaterThan(1.6);
    expect(ratio).toBeLessThan(2);
  });

  it('rechaza una estela de hélice o una placa plana sin sentido', () => {
    const broken = (group: string, key: string, value: unknown) => {
      const raw = JSON.parse(RAW);
      (group === 'propwash' ? raw.slipstream.propwash : raw[group])[key] = value;
      return () => validateAircraft(raw);
    };
    expect(broken('propwash', 'elevatorImmersion', 1.2)).toThrow(/propwash elevatorImmersion must be inside 0..1/);
    expect(broken('propwash', 'aileronImmersion', undefined)).toThrow(/propwash aileronImmersion must be inside 0..1/);
    expect(broken('propwash', 'torquePerNewtonM', -0.1)).toThrow(/propwash torquePerNewtonM must be non-negative/);
    expect(broken('propwash', 'assumption', '')).toThrow(/"propwash" is estimated but states no assumption/);
    expect(broken('lift', 'flatPlateNormalCoefficient', 0)).toThrow(/flatPlateNormalCoefficient must be positive/);
  });

  it('tiene una velocidad de pérdida plausible de 9 a 11 m/s a 1 g', () => {
    const aircraft = load();
    expect(aircraft.mass.allUpMass).toBeGreaterThanOrEqual(5.3);
    expect(aircraft.mass.allUpMass).toBeLessThanOrEqual(5.5);
    expect(stallSpeed(aircraft)).toBeGreaterThan(9);
    expect(stallSpeed(aircraft)).toBeLessThan(11);
  });
});
