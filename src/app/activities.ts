/**
 * The activities catalogue (T2, S2): the twelve entries of the approved board,
 * grouped in the three sections the pilot asked for. Pure data and small helpers,
 * so the screen, the tests and the launch wiring share one list.
 */

export type ActivitySectionId = 'training' | 'arcade' | 'competition';

export type ActivityId =
  | 'learn-controls'
  | 'lessons'
  | 'school'
  | 'guided-landing'
  | 'rings'
  | 'emergencies'
  | 'limbo'
  | 'balloons'
  | 'bag'
  | 'sprint'
  | 'landing-contest'
  | 'multiplayer-race';

export interface ActivitySection {
  readonly id: ActivitySectionId;
  readonly title: string;
  readonly detail: string;
}

export interface Activity {
  readonly id: ActivityId;
  readonly section: ActivitySectionId;
  readonly title: string;
  readonly detail: string;
  /** The restriction label the board prints, exactly as the approved design says it. */
  readonly restriction: string;
  /** True when the feature flies the default Ranger and must switch to it first. */
  readonly rangerOnly: boolean;
}

export const ACTIVITY_SECTIONS: readonly ActivitySection[] = [
  { id: 'training', title: 'Entrenamiento', detail: 'Aprende y practica sin puntuación' },
  { id: 'arcade', title: 'Arcade', detail: 'Partidas cortas para divertirse' },
  { id: 'competition', title: 'Competencia', detail: 'Puntos, récords y rivales' },
];

const ALL = 'Todos los aviones';
const RANGER = 'Solo Ranger';

export const ACTIVITIES: readonly Activity[] = [
  {
    id: 'learn-controls', section: 'training', title: 'Aprende los controles',
    detail: '4 ejercicios sin despegar', restriction: ALL, rangerOnly: false,
  },
  {
    id: 'lessons', section: 'training', title: 'Lecciones de pilotaje',
    detail: '5 lecciones guiadas', restriction: RANGER, rangerOnly: true,
  },
  {
    id: 'school', section: 'training', title: 'Escuela de maniobras',
    detail: 'Aterrizaje, rizo, tonel y eslalon', restriction: RANGER, rangerOnly: true,
  },
  {
    id: 'guided-landing', section: 'training', title: 'Aterrizaje guiado',
    detail: '4 puertas y diana', restriction: ALL, rangerOnly: false,
  },
  {
    id: 'rings', section: 'training', title: 'Aros de práctica',
    detail: 'Pasada de precisión y eslalon', restriction: ALL, rangerOnly: false,
  },
  {
    id: 'emergencies', section: 'training', title: 'Emergencias',
    detail: 'Corte de motor y fallos', restriction: ALL, rangerOnly: false,
  },
  {
    id: 'limbo', section: 'arcade', title: 'Limbo',
    detail: 'Pasa bajo una barra cada vez más baja', restriction: ALL, rangerOnly: false,
  },
  {
    id: 'balloons', section: 'arcade', title: 'Revienta globos',
    detail: '12 globos contra el reloj', restriction: ALL, rangerOnly: false,
  },
  {
    id: 'bag', section: 'arcade', title: 'Bombardeo de saquito',
    detail: '5 saquitos sobre la diana', restriction: ALL, rangerOnly: false,
  },
  {
    id: 'sprint', section: 'competition', title: 'Contrarreloj',
    detail: '10 aros, +3 s por fallo', restriction: ALL, rangerOnly: false,
  },
  {
    id: 'landing-contest', section: 'competition', title: 'Concurso de toma',
    detail: '5 aterrizajes puntuados', restriction: ALL, rangerOnly: false,
  },
  {
    id: 'multiplayer-race', section: 'competition', title: 'Carrera multijugador',
    detail: '3 vueltas entre pilones', restriction: 'Todos los aviones · en sala', rangerOnly: false,
  },
];

export function activitiesIn(section: ActivitySectionId): readonly Activity[] {
  return ACTIVITIES.filter((activity) => activity.section === section);
}

export function activityById(id: ActivityId): Activity {
  const found = ACTIVITIES.find((activity) => activity.id === id);
  if (found === undefined) {
    throw new Error(`unknown activity id "${String(id)}"`);
  }
  return found;
}

export function requiresRanger(activity: Activity): boolean {
  return activity.rangerOnly;
}
