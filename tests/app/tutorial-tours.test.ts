import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { TUTORIALS } from '../../src/app/tutorial/texts';
import { fakeGuide } from './tutorial-fakes';

const INDEX = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const cruise = { northM: 0, eastM: 20, heightM: 34, headingDeg: 0, airspeedMs: 13,
  tolerance: { positionM: 1, heightM: 1, headingDeg: 1, airspeedMs: 1 } };

function airborne(options: Parameters<typeof fakeGuide>[0] = {}) {
  const world = fakeGuide({ firstTimer: false, ...options });
  world.page.place = 'flight';
  world.cockpit.put(flight => flight.startPractice('cruise', cruise));
  return world;
}

describe('the approved balloons', () => {
  it('keep their order and point at things the page has', () => {
    const titles = (id: keyof typeof TUTORIALS) => TUTORIALS[id].map(({ title }) => title);
    expect(titles('menus')).toEqual(['Opciones', 'Pausa', 'Cámara', 'Taller', 'Práctica', 'Mostrar en vuelo', 'Volumen', 'Menú']);
    expect(titles('garage')).toEqual(['Las flechas', 'Los números', 'Versión y piezas', 'Color', 'Inspeccionar', 'Volar']);
    expect(titles('activities')).toEqual(['Entrenamiento', 'Aprende los controles', 'Arcade', 'Competencia', 'Qué avión sirve', 'Inicio']);
    for (const balloon of Object.values(TUTORIALS).flat()) {
      const targets = Array.isArray(balloon.targets) ? balloon.targets as string[] : Object.values(balloon.targets ?? {}).flat() as string[];
      for (const target of [...targets, ...balloon.narrow ?? []]) {
        for (const [, id] of target.matchAll(/#([\w-]+)/g)) expect(INDEX, target).toContain(`id="${id}"`);
        for (const [, name, value] of target.matchAll(/\[([\w-]+)="([\w-]+)"\]/g)) expect(INDEX, target).toContain(`${name}="${value}"`);
      }
    }
  });

  it('say how with the keyboard, the touch sticks and a radio in every step of the first flight', () => {
    for (const { how, closing } of TUTORIALS['first-flight']) {
      if (closing) continue;
      expect(how?.keyboard).toBeTruthy();
      expect(how?.touch).toBeTruthy();
      expect(how?.console).toMatch(/[Pp]alanca|Botones/);
    }
    expect(fakeGuide({ control: 'console' })).toBeDefined();
  });
});

describe('the walk through the menus', () => {
  it('opens Opciones by itself, and closes it at the end', () => {
    const { guide, view, page, frame } = airborne();
    guide.start('menus');
    const opened: boolean[] = [];
    for (let i = 0; i < 8; i++) {
      frame();
      opened.push(page.open);
      expect(view.shown?.count).toBe(`${i + 1} de 8`);
      expect(view.shown?.buttons.map(({ label }) => label)).toEqual([i === 7 ? 'Listo' : 'Siguiente', 'Saltar tutorial']);
      view.shown!.buttons[0]!.run();
    }
    expect(opened).toEqual([false, false, true, true, true, true, true, true]);
    expect([guide.active, page.open, view.shown]).toEqual([false, false, undefined]);
  });

  it('goes on by itself when the pilot opens Opciones, and opens it again if he closes it', () => {
    const { guide, view, page, frame } = airborne();
    guide.start('menus');
    page.open = true;
    frame();
    expect(view.shown?.title).toBe('Pausa');
    view.press('Siguiente');
    page.open = false;
    frame();
    expect([view.shown?.title, page.open]).toEqual(['Cámara', true]);
  });

  it('skips what is not there and waits behind another panel', () => {
    const { guide, view, page, frame } = airborne();
    page.missing.add('#camera');
    guide.start('menus');
    expect(view.shown?.count).toBe('1 de 7');
    page.covering = true;
    frame();
    expect(view.shown).toBeUndefined();
    expect(guide.handleKey('Escape')).toBe(false);
    page.covering = false;
    frame();
    expect(view.shown?.title).toBe('Opciones');
    view.press('Siguiente');
    view.press('Siguiente');
    expect(view.shown?.title).toBe('Taller');
  });

  it('flies the aircraft while he reads, and lets go at his first move without a jump of the lever', () => {
    const { guide, view, flight, frame, press, pilot, cockpit } = airborne();
    guide.start('menus');
    frame();
    expect(guide.assisting).toBe(true);
    for (let i = 0; i < 1500; i++) frame();
    expect(guide.assisting).toBe(true);
    expect(flight.crashed).toBe(false);
    expect(flight.readings().altitude).toBeGreaterThan(27);
    expect(cockpit.paused).toBe(false);
    const lever = flight.controls.throttle;
    press('ArrowRight');
    frame();
    expect(guide.assisting).toBe(false);
    expect(flight.controls.aileron).toBe(1);
    expect(pilot.throttle).toBeCloseTo(lever, 1);
    // The balloons stay: only the help has gone.
    expect(view.shown?.title).toBe('Opciones');
    pilot.release('ArrowRight');
    for (let i = 0; i < 20; i++) frame();
    expect(guide.assisting).toBe(false);
  });

  it('does nothing on the ground', () => {
    const { guide, flight, cockpit, page, frame } = fakeGuide({ firstTimer: false });
    page.place = 'flight';
    guide.start('menus');
    for (let i = 0; i < 100; i++) frame();
    expect([guide.assisting, cockpit.paused]).toEqual([false, false]);
    expect(flight.readings().airborne).toBe(false);
    expect(flight.controls.throttle).toBe(0);
  });

  it('stops an aircraft it cannot hold, and starts it again at the end', () => {
    const { guide, view, flight, cockpit, frame } = airborne();
    flight.setEmergency('cut');
    guide.start('menus');
    frame();
    expect([guide.assisting, cockpit.paused]).toEqual([false, true]);
    view.press('Saltar tutorial');
    expect(cockpit.paused).toBe(false);
  });

  it('keeps the pause the pilot had, his wind and his softness', () => {
    const { guide, view, cockpit, frame, page } = airborne({ wind: true });
    cockpit.paused = true;
    cockpit.soft = true;
    guide.start('menus');
    frame();
    view.press('Siguiente'); view.press('Siguiente');
    view.press('Saltar tutorial');
    expect([cockpit.paused, cockpit.wind, cockpit.soft, page.open]).toEqual([true, true, true, false]);
  });

  it('ends with a crash, leaving the page its own way back', () => {
    const { guide, view, flight, frame } = airborne();
    guide.start('menus');
    frame();
    flight.state = { ...flight.state, position: { ...flight.state.position, z: -.3 }, velocity: { x: 12, y: 0, z: 14 } };
    for (let i = 0; i < 5; i++) frame();
    expect(flight.crashed).toBe(true);
    expect([guide.active, guide.assisting, view.shown]).toEqual([false, false, undefined]);
  });
});

describe('the garage and the activities', () => {
  it.each([['garage', 'Taller', 6], ['activities', 'Actividades', 6]] as const)('%s offers its own six balloons', (place, title, total) => {
    const { guide, view, memory, page, frame } = fakeGuide();
    page.place = place;
    frame();
    expect(view.shown).toMatchObject({ title, text: '¿Te muestro cómo funciona?' });
    view.press('Sí, vamos');
    for (let i = 0; i < total; i++) {
      frame();
      expect(view.shown?.count).toBe(`${i + 1} de ${total}`);
      view.shown!.buttons[0]!.run();
    }
    expect(guide.active).toBe(false);
    expect(memory.offered(place)).toBe(true);
    expect(memory.offered('first-flight')).toBe(false);
    expect(page.open).toBe(false);
  });

  it('starts from the list, going there first', () => {
    const { guide, view, visits, page } = airborne();
    guide.start('activities');
    expect(visits).toEqual(['activities']);
    expect(page.place).toBe('activities');
    expect(view.shown?.title).toBe('Entrenamiento');
    guide.start('landing');
    expect(visits.at(-1)).toBe('landing');
    expect(guide.active).toBe(false);
  });

  it('passes over what an aircraft of the garage does not have', () => {
    const { guide, view, page, frame } = fakeGuide();
    page.place = 'garage';
    page.missing.add('#garage-colour');
    guide.start('garage');
    expect(view.shown?.count).toBe('1 de 5');
    view.press('Siguiente');
    // He goes to one without parts to choose while he reads.
    page.missing.add('.garage-parts');
    view.press('Siguiente');
    frame();
    expect(view.shown?.title).toBe('Inspeccionar');
  });

  it('the last balloon of the first flight leads to the landing', () => {
    const { guide, view, visits, page, cockpit } = airborne();
    guide.start('first-flight');
    for (let i = 0; view.shown?.title !== '¡Ya sabes volar!' && i < 10; i++) (guide as unknown as { next(): void }).next();
    expect(page.open).toBe(false);
    view.press('Practicar aterrizaje');
    expect(visits).toEqual(['flight', 'landing']);
    expect([guide.active, cockpit.soft]).toEqual([false, false]);
  });
});
