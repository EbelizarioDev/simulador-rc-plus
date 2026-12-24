import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  FLIGHT_MENU_ITEMS,
  HomeNavigation,
  leaveFlight,
  type FlightLeaveHost,
} from '../../src/app/home';

const INDEX = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const MAIN = readFileSync(new URL('../../src/app/main.ts', import.meta.url), 'utf8');
const CSS = readFileSync(new URL('../../src/app/plus.css', import.meta.url), 'utf8');

describe('the start board replaces the old question screen', () => {
  it('puts Vuelo libre, Taller and the three activity sections on the board', () => {
    expect(INDEX).toMatch(/<section\s+id="home"[\s\S]*id="home-free-flight"[\s\S]*Vuelo libre/);
    expect(INDEX).toMatch(/id="home-taller"[\s\S]*Taller/);
    for (const section of ['training', 'arcade', 'competition']) {
      expect(INDEX).toContain(`data-home-activities="${section}"`);
    }
    expect(INDEX).toMatch(/id="home-control"[\s\S]*Control:[\s\S]*Teclado/);
    // The old start-screen question is no longer the page's first screen.
    expect(INDEX).not.toContain('¿Con qué vas a volar?');
  });

  it('keeps a labelled field button whose text is the current field (S9)', () => {
    expect(INDEX).toMatch(/id="preview-field"[\s\S]*Escenario[\s\S]*id="preview-site"/);
    expect(INDEX).toMatch(/id="home-site"/);
    expect(CSS).toMatch(/#home/);
  });

  it('keeps Multijugador and the Ranger colour picker on the start screen', () => {
    expect(INDEX).toMatch(/<section\s+id="home"[\s\S]*id="online-mode"[\s\S]*Multijugador/);
    expect(INDEX).toMatch(/<section\s+id="home"[\s\S]*id="solo-paint"/);
  });

  it('opens the garage from Taller with previous and next arrows', () => {
    expect(INDEX).toMatch(/id="hangar-prev"[\s\S]*Avión anterior/);
    expect(INDEX).toMatch(/id="hangar-next"[\s\S]*Avión siguiente/);
    expect(MAIN).toMatch(/onOpenHangar: \(\) => \{\s*hangar\.open\('home'\)/);
    expect(MAIN).toMatch(/step: \(direction\) => selector\.step\(direction\)/);
  });

  it('shows the selected aircraft in the Taller tile, photographed before the live view is drawn', () => {
    expect(INDEX).toMatch(/id="home-taller"[\s\S]{0,120}<canvas id="taller-photo" aria-hidden="true">/);
    const frame = MAIN.slice(MAIN.indexOf('const frame = ('));
    const taken = frame.indexOf('tallerPhoto.refresh(flight.aircraft, multiplayer.paint)');
    expect(taken).toBeGreaterThan(0);
    expect(taken).toBeLessThan(frame.indexOf('viewer.render('));
    // One WebGL context on the page: the tile is a 2D copy.
    expect(INDEX.match(/<canvas/g)).toHaveLength(2);
  });

  it('leaves the live aircraft clear on an upright phone', () => {
    const portrait = CSS.slice(CSS.lastIndexOf('@media (max-width: 600px) and (orientation: portrait)'));
    expect(portrait).toMatch(/#home \{\s*background: linear-gradient\(180deg, transparent/);
    expect(portrait).toMatch(/#home-stage \{\s*display: block/);
  });
});

describe('the flight menu and returning home', () => {
  it('offers the five approved entries in order', () => {
    expect(FLIGHT_MENU_ITEMS).toEqual([
      'Continuar',
      'Volver a la pista',
      'Cambiar avión',
      'Actividades',
      'Volver al inicio',
    ]);
    expect(INDEX).toMatch(/id="menu-open"[\s\S]*☰ Menú/);
    for (const label of FLIGHT_MENU_ITEMS) {
      expect(INDEX, `index.html is missing the menu entry ${label}`).toContain(label);
    }
  });

  it('leaves cleanly: overlays, lesson, missions, room, flight, pause and preview', () => {
    const calls: string[] = [];
    const host: FlightLeaveHost = {
      closeOverlays: () => calls.push('overlays'),
      lessonActive: () => true,
      abortLesson: () => calls.push('abort-lesson'),
      selectPractice: () => calls.push('practice'),
      closeMissions: () => calls.push('missions'),
      leaveRoom: () => calls.push('room'),
      resetFlight: () => calls.push('flight'),
      resetPause: () => calls.push('pause'),
      preview: (enabled) => calls.push(`preview:${enabled}`),
    };
    leaveFlight(host, 'home');
    expect(calls).toEqual([
      'overlays',
      'abort-lesson',
      'practice',
      'missions',
      'room',
      'flight',
      'pause',
      'preview:true',
    ]);
  });

  it('does not abort a lesson that is not running, and only previews at home', () => {
    const calls: string[] = [];
    const host: FlightLeaveHost = {
      closeOverlays: () => calls.push('overlays'),
      lessonActive: () => false,
      abortLesson: () => calls.push('abort-lesson'),
      selectPractice: () => calls.push('practice'),
      closeMissions: () => calls.push('missions'),
      leaveRoom: () => calls.push('room'),
      resetFlight: () => calls.push('flight'),
      resetPause: () => calls.push('pause'),
      preview: (enabled) => calls.push(`preview:${enabled}`),
    };
    leaveFlight(host, 'activities');
    expect(calls).not.toContain('abort-lesson');
    expect(calls.at(-1)).toBe('preview:false');
  });

  it('navigates between home and activities at a chosen section without reloading', () => {
    const navigation = new HomeNavigation();
    expect(navigation.current).toBe('home');
    navigation.openActivities('arcade');
    expect(navigation.current).toBe('activities');
    expect(navigation.section).toBe('arcade');
    navigation.openActivities('competition');
    expect(navigation.section).toBe('competition');
    navigation.home();
    expect(navigation.current).toBe('home');
    expect(() => navigation.openActivities('missing' as never)).toThrow();
  });

  it('return home does not reload the page', () => {
    expect(MAIN).not.toMatch(/location\.reload\(/);
    expect(MAIN).toMatch(/leaveFlight\(/);
  });
});

describe('one garage replaces every other way to choose an aircraft', () => {
  const garage = INDEX.slice(INDEX.indexOf('<section id="hangar"'), INDEX.indexOf('<pre id="error">'));

  it('has no in-flight aircraft panel and no rotating button left', () => {
    for (const gone of ['menu-aircraft', 'preview-aircraft', 'Elige un avión', 'id="inspect"']) {
      expect(INDEX).not.toContain(gone);
      expect(MAIN).not.toContain(gone);
    }
    expect(MAIN).not.toMatch(/nextAircraft/);
  });

  it('keeps what the old panel had: colours, Cub livery, flight sheet and inspection', () => {
    for (const kept of ['menu-paint', 'cub-paint', 'hud-aircraft', 'hangar-views', 'test-controls', 'projection']) {
      expect(garage).toContain(`id="${kept}"`);
    }
  });

  it('opens from the menu, the toolbar and the keys, with a way to fly and a way home', () => {
    expect(INDEX).toMatch(/id="open-garage"[^>]*>Taller</);
    expect(garage).toMatch(/id="leave-hangar"[^>]*>← Inicio</);
    expect(garage).toMatch(/id="garage-fly"[^>]*>Volar</);
    expect(garage).toMatch(/id="hangar-name" tabindex="-1"/);
    // The fourth is the garage's own tutorial, started from the list.
    expect(MAIN.match(/hangar\.open\('flight'\)/g)).toHaveLength(4);
  });

  it('keeps the garage closed in a lesson, and the menu and M away from it in a room', () => {
    const open = MAIN.slice(MAIN.indexOf('new Hangar('), MAIN.indexOf('const board'));
    expect(open).toMatch(/if \(lesson\.active[^)]*\) return undefined/);
    expect(open).toMatch(/locked: \(\) => selector\.isLocked/);
    expect(MAIN).toMatch(/aircraft: lesson\.active \|\| multiplayer\.connected/);
    expect(MAIN).toMatch(/if \(!multiplayer\.connected\) hangar\.open\('flight'\)/);
  });
});
