/** The registry grouped for a menu: one stop per model, however many sizes it has. */
import { describe, expect, it } from 'vitest';

import {
  AIRCRAFT_REGISTRY,
  PA18_ID,
  RANGER_ID,
  aircraftById,
  aircraftFamilies,
  familyVersions,
  type AircraftEntry,
} from '../../src/data/aircraft/registry';

describe('aircraft families', () => {
  it('groups the registry in its own order and loses no airframe', () => {
    const families = aircraftFamilies();
    expect(families[0]).toMatchObject({ id: 'ranger', label: 'Ranger' });
    expect(families.flatMap(({ versions }) => versions).map(({ id }) => id).sort())
      .toEqual(AIRCRAFT_REGISTRY.map(({ id }) => id).sort());
  });

  it('makes one family of an airframe that stands alone', () => {
    expect(familyVersions(PA18_ID)).toEqual([aircraftById(PA18_ID)]);
    expect(familyVersions(RANGER_ID)).toContain(aircraftById(RANGER_ID));
  });

  it('sorts the versions of one family by wingspan and keeps the family where it first appears', () => {
    const ranger = aircraftById(RANGER_ID);
    const sized = (id: string, wingspan: number): AircraftEntry => ({
      ...ranger, id, version: `${1000 * wingspan} mm`,
      aircraft: { ...ranger.aircraft, geometry: { ...ranger.aircraft.geometry, wingspan } },
    });
    const families = aircraftFamilies([ranger, aircraftById(PA18_ID), sized('big', 1.8), sized('small', 0.85)]);
    expect(families.map(({ id }) => id)).toEqual(['ranger', PA18_ID]);
    expect(families[0]!.versions.map(({ id }) => id)).toEqual(['small', RANGER_ID, 'big']);
  });
});
