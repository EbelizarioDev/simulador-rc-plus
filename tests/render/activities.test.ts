import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  ACTIVITIES,
  ACTIVITY_SECTIONS,
  activityById,
  activitiesIn,
  requiresRanger,
} from '../../src/app/activities';

const INDEX = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const MAIN = readFileSync(new URL('../../src/app/main.ts', import.meta.url), 'utf8');

describe('the activities catalogue is the board’s twelve entries in three sections', () => {
  it('has the three sections in the design’s order', () => {
    expect(ACTIVITY_SECTIONS.map((section) => section.title)).toEqual([
      'Entrenamiento',
      'Arcade',
      'Competencia',
    ]);
    expect(ACTIVITY_SECTIONS.map((section) => section.id)).toEqual([
      'training',
      'arcade',
      'competition',
    ]);
    expect(activitiesIn('training').map((entry) => entry.title)).toEqual([
      'Aprende los controles',
      'Lecciones de pilotaje',
      'Escuela de maniobras',
      'Aterrizaje guiado',
      'Aros de práctica',
      'Emergencias',
    ]);
    expect(activitiesIn('arcade').map((entry) => entry.title)).toEqual([
      'Limbo',
      'Revienta globos',
      'Bombardeo de saquito',
    ]);
    expect(activitiesIn('competition').map((entry) => entry.title)).toEqual([
      'Contrarreloj',
      'Concurso de toma',
      'Carrera multijugador',
    ]);
    expect(ACTIVITIES).toHaveLength(12);
  });

  it('names the restriction of every entry and marks the Ranger-only ones', () => {
    expect(activityById('lessons').restriction).toBe('Solo Ranger');
    expect(activityById('school').restriction).toBe('Solo Ranger');
    expect(activityById('multiplayer-race').restriction).toBe('Todos los aviones · en sala');
    expect(requiresRanger(activityById('lessons'))).toBe(true);
    expect(requiresRanger(activityById('school'))).toBe(true);
    expect(requiresRanger(activityById('multiplayer-race'))).toBe(false);
    for (const id of [
      'learn-controls',
      'guided-landing',
      'rings',
      'emergencies',
      'limbo',
      'balloons',
      'bag',
      'sprint',
      'landing-contest',
    ] as const) {
      expect([id, activityById(id).restriction, requiresRanger(activityById(id))]).toEqual([
        id,
        'Todos los aviones',
        false,
      ]);
    }
  });

  it('renders every entry from the catalogue in index.html', () => {
    expect(INDEX).toMatch(/<section\s+id="activities"[\s\S]*class="screen actividades"/);
    for (const entry of ACTIVITIES) {
      expect(INDEX, `index.html is missing activity ${entry.id}`).toContain(`data-activity="${entry.id}"`);
      expect(INDEX, `index.html is missing the title ${entry.title}`).toContain(entry.title);
      expect(INDEX, `index.html is missing the restriction ${entry.restriction}`).toContain(entry.restriction);
    }
    for (const section of ACTIVITY_SECTIONS) {
      expect(INDEX).toContain(`data-activity-section="${section.id}"`);
    }
  });
});

describe('the activities screen launches the existing features', () => {
  it('wires each entry to the handler that already owns that feature', () => {
    const launches = MAIN.slice(
      MAIN.indexOf('const enterFreeFlight'),
      MAIN.indexOf('const clock = new FixedStepClock'),
    );
    for (const handler of [
      'learn-controls',
      'guided-final',
      'fly-level',
      'fly-slalom',
      'glide',
      'mission-limbo',
      'mission-balloons',
      'mission-bag',
      'mission-sprint',
      'mission-landing',
      'online-mode',
    ]) {
      expect(launches, `no activity launches ${handler}`).toContain(handler);
    }
    expect(launches).toMatch(/case 'lessons':[\s\S]*?menus\.set\('lesson', true\)/);
    // Lent and given back on leaving: tests/app/standard-loan.test.ts.
    expect(MAIN).toMatch(/if \(requiresRanger\(activityById\(id\)\)\) loan\.take\(\)/);
  });

  it('offers both ring practices from Aros de práctica', () => {
    expect(INDEX).toMatch(/id="rings-choice"[\s\S]*Pasada de precisión[\s\S]*Eslalon/);
  });
});
