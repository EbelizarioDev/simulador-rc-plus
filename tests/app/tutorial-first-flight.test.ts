import { describe, expect, it } from 'vitest';

import { fakeGuide } from './tutorial-fakes';
import { AIRCRAFT_REGISTRY, RANGER_ID, aircraftById } from '../../src/data/aircraft/registry';

const STEPS = ['Las palancas', 'Acelera', 'Mantén el rumbo', 'Despega', 'Nivela y baja el gas', 'Gira', 'Cuando viene hacia ti', 'Si algo sale mal'];
const CRASHED = 'No pasa nada, a todos nos pasa';
type World = ReturnType<typeof fakeGuide>;

/** Presses keys, as a beginner who does what the balloon says would: nothing but full keys, on or off. */
function scriptedPilot(world: World) {
  const { view, cockpit, flight, press, release } = world;
  const down = new Set<string>();
  const key = (code: string, on: boolean) => {
    if (on === down.has(code)) return;
    if (on) { down.add(code); press(code); } else { down.delete(code); release(code); }
  };
  const letGo = () => { for (const code of [...down]) key(code, false); };
  let shown: unknown;
  let since = 0;
  const wings = (r: ReturnType<typeof flight.readings>, wanted = 0) => {
    const error = wanted - r.bank - .25 * flight.state.rates.x;
    key('ArrowRight', error > .1);
    key('ArrowLeft', error < -.1);
  };
  return (): void => {
    const { shown: now } = view;
    since += .02;
    if (!now) return letGo();
    if (now !== shown) { shown = now; since = 0; letGo(); }
    // A second to read it.
    if (now.waits) { if (since > 1) view.press(now.buttons[0]!.label); return; }
    const r = flight.readings();
    switch (now.title) {
      case 'Las palancas': return;
      case 'Acelera': key('KeyW', true); return;
      case 'Mantén el rumbo': {
        const error = Math.atan2(Math.sin(r.heading), Math.cos(r.heading)) + .05 * flight.state.position.y;
        key('KeyA', error > .06); key('KeyD', error < -.06);
        return;
      }
      case 'Despega':
        key('KeyA', false); key('KeyD', false);
        key('ArrowDown', r.pitch < .2 && r.airspeedVs > 1.1);
        if (r.airborne) wings(r);
        return;
      case 'Nivela y baja el gas':
        key('KeyS', cockpit.controls().throttle > .52);
        wings(r);
        key('ArrowDown', r.verticalSpeed < -.8); key('ArrowUp', r.verticalSpeed > 1.5);
        return;
      case 'Gira':
        wings(r, -.5);
        key('ArrowDown', Math.abs(r.bank) > .3 && r.verticalSpeed < .3);
        return;
      case 'Cuando viene hacia ti': wings(r); return;
      case 'Si algo sale mal':
        if (since > 2 && since < 2.5) cockpit.paused = true;
        else if (since > 3) cockpit.paused = false;
        return;
      default:
    }
  };
}

function fly(world: World, seconds = 240, until: () => boolean = () => false): number {
  const act = scriptedPilot(world);
  for (let t = 0; t < seconds; t += .02) {
    act();
    world.frame();
    if (!world.guide.active || until()) return t;
  }
  return seconds;
}

function begin(options: Parameters<typeof fakeGuide>[0] = {}): World {
  const world = fakeGuide(options);
  world.page.place = 'flight';
  world.guide.freeFlight();
  return world;
}

describe('the first flight, flown with keys as the balloons say', () => {
  it('asks in pause, walks the eight steps and shows where the rest is', () => {
    const world = begin({ wind: true });
    const { view, cockpit, memory, visits } = world;
    expect(view.shown?.text).toBe('Veo que es tu primera vez aquí. ¿Quieres un tutorial guiado?');
    expect(cockpit.paused).toBe(true);
    const counts: string[] = [];
    fly(world, 240, () => {
      if (view.shown?.count && counts.at(-1) !== view.shown.count) counts.push(view.shown.count);
      if (view.shown?.title === 'Acelera') {
        expect(cockpit.wind).toBe(false);
        expect(cockpit.soft).toBe(true);
      }
      return view.shown?.title === '¡Ya sabes volar!';
    });
    expect(view.titles).toEqual(['¡Hola!', ...STEPS, '¡Ya sabes volar!']);
    expect(counts).toEqual(STEPS.map((_, i) => `${i + 1} de 8`));
    expect(world.flight.readings().airborne).toBe(true);
    expect(cockpit.paused).toBe(false);
    expect(view.shown?.targets).toEqual(['#hud-more-toggle']);
    // The menus come next, in the same air, and what was borrowed is back.
    view.press('Entendido');
    expect(world.guide.id).toBe('menus');
    expect([cockpit.wind, cockpit.soft, cockpit.camera, cockpit.offerReturn]).toEqual([true, false, 'chase', false]);
    expect(memory.offered('first-flight')).toBe(true);
    expect(visits).toEqual([]);
  });

  it.each(AIRCRAFT_REGISTRY)('is completed with $label', ({ id, aircraft }) => {
    const world = begin({ aircraft, hard: id !== RANGER_ID });
    world.view.press(id === RANGER_ID ? 'Sí, vamos' : 'Sí, con este avión');
    const took = fly(world, 300, () => world.view.shown?.title === '¡Ya sabes volar!');
    expect(took, world.view.titles.join(' > ')).toBeLessThan(299);
  }, 60_000);
});

describe('what the first flight leaves as it was', () => {
  it('«Ahora no» just flies, and is not asked again', () => {
    const { guide, view, cockpit, memory, frame } = begin({ wind: true });
    view.press('Ahora no');
    frame();
    expect([cockpit.paused, cockpit.wind, cockpit.soft, guide.active]).toEqual([false, true, false, false]);
    expect(memory.offered('first-flight')).toBe(true);
    guide.freeFlight();
    expect(guide.active).toBe(false);
  });

  it('gives everything back when it is skipped, at any step', () => {
    for (const title of ['Las palancas', 'Acelera', 'Despega', 'Gira', 'Cuando viene hacia ti', 'Si algo sale mal']) {
      const world = begin({ wind: true });
      const { view, cockpit, guide } = world;
      view.press('Sí, vamos');
      fly(world, 240, () => view.shown?.title === title);
      expect(view.shown?.title).toBe(title);
      expect(view.shown!.buttons.at(-1)!.label).toBe('Saltar tutorial');
      view.press('Saltar tutorial');
      expect([cockpit.paused, cockpit.wind, cockpit.soft, cockpit.camera, cockpit.offerReturn]).toEqual([false, true, false, 'chase', false]);
      expect([guide.active, guide.assisting, view.shown]).toEqual([false, false, undefined]);
      expect(world.visits).toEqual(['give back']);
    }
  });

  it('gives a pause back too, when it was started from a stopped flight', () => {
    const { guide, view, cockpit, page } = fakeGuide({ firstTimer: false });
    page.place = 'flight';
    cockpit.paused = true;
    guide.start('first-flight');
    view.press('Saltar tutorial');
    expect(cockpit.paused).toBe(true);
  });

  it('gives the wind and the softness back when the pilot leaves for another place', () => {
    for (const place of ['home', 'garage', undefined] as const) {
      const world = begin({ wind: true });
      const { view, cockpit, page, guide, visits } = world;
      view.press('Sí, vamos');
      view.press('Entendido');
      page.place = place;
      cockpit.paused = true;
      world.frame();
      expect([guide.id, cockpit.wind, cockpit.soft, cockpit.paused]).toEqual([undefined, true, false, true]);
      expect(visits).toEqual(place === 'garage' ? ['give back'] : []);
    }
  });

  it('suggests the Ranger for a hard aircraft without insisting', () => {
    const { view, visits, guide } = begin({ hard: true });
    expect(view.shown?.text).toContain('Te sugiero el Ranger');
    expect(view.shown?.buttons.map(({ label }) => label)).toEqual(['Sí, con el Ranger', 'Sí, con este avión', 'Ahora no']);
    view.press('Sí, con el Ranger');
    expect(visits).toEqual(['lend']);
    expect(guide.id).toBe('first-flight');
    view.press('Saltar tutorial');
    expect(visits).toEqual(['lend', 'give back']);
  });
});

describe('started again from the list with a hard aircraft', () => {
  it('borrows the wind and the softness the second time too', () => {
    const { guide, view, cockpit, frame } = begin({ hard: true, wind: true });
    view.press('Sí, con el Ranger');
    view.press('Saltar tutorial');
    guide.start('first-flight');
    frame();
    view.press('Sí, con este avión');
    frame();
    expect([view.shown?.title, cockpit.wind, cockpit.soft, cockpit.paused]).toEqual(['Las palancas', false, true, true]);
    view.press('Saltar tutorial');
    expect([cockpit.wind, cockpit.soft, cockpit.paused]).toEqual([true, false, false]);
  });
});

describe('when something goes wrong', () => {
  const crash = (world: World) => {
    world.flight.state = { ...world.flight.state, position: { ...world.flight.state.position, z: -.4 }, velocity: { x: 12, y: 0, z: 14 } };
  };

  it('repeats only the step he was at, in the air once he has flown', () => {
    const world = begin();
    const { view, flight, frame, cockpit } = world;
    view.press('Sí, vamos');
    fly(world, 240, () => view.shown?.title === 'Gira' && !view.shown.waits);
    crash(world);
    for (let i = 0; i < 200 && view.shown?.title !== CRASHED; i++) frame();
    expect(view.shown).toMatchObject({ title: CRASHED, count: '6 de 8' });
    expect(cockpit.paused).toBe(true);
    view.press('Otra vez');
    expect(view.shown).toMatchObject({ title: 'Gira', count: '6 de 8' });
    expect(flight.crashed).toBe(false);
    expect(flight.readings().altitude).toBeGreaterThan(25);
    expect(cockpit.soft).toBe(true);
    fly(world, 240, () => view.shown?.title === '¡Ya sabes volar!');
    expect(view.titles.filter(title => title === 'Acelera')).toHaveLength(1);
  });

  it('goes back to the runway from a take-off, with the lever where it was', () => {
    const world = begin();
    const { view, flight, frame } = world;
    view.press('Sí, vamos');
    fly(world, 240, () => view.shown?.title === 'Despega' && !view.shown.waits);
    flight.state = { ...flight.state, position: { ...flight.state.position, x: 170 } };
    frame();
    expect(view.shown?.title).toBe(CRASHED);
    view.press('Otra vez');
    expect(view.shown?.title).toBe('Despega');
    expect(flight.state.position.x).toBe(0);
    expect(world.pilot.throttle).toBe(1);
  });

  it('R does not break the lesson: the step starts over', () => {
    const world = begin();
    const { view, flight, frame, cockpit } = world;
    view.press('Sí, vamos');
    fly(world, 240, () => view.shown?.title === 'Gira' && !view.shown.waits);
    flight.reset();
    cockpit.paused = false;
    frame();
    expect(view.shown?.title).toBe('Gira');
    expect(flight.readings().altitude).toBeGreaterThan(25);
  });

  it('keeps a stopped step stopped until he answers with the button or a stick', () => {
    const world = begin();
    const { view, cockpit, frame, press } = world;
    view.press('Sí, vamos');
    fly(world, 240, () => view.shown?.title === 'Nivela y baja el gas');
    expect(cockpit.paused).toBe(true);
    for (const code of ['KeyW', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) world.release(code);
    for (let i = 0; i < 100; i++) frame();
    expect(cockpit.paused).toBe(true);
    press('ArrowUp');
    frame();
    expect(cockpit.paused).toBe(false);
    expect(view.shown?.title).toBe('Nivela y baja el gas');
    // The stick he moved is still his.
    expect(cockpit.controls().elevator).toBeLessThan(0);
  });
});

describe('where it never starts by itself', () => {
  it('not for saved progress, not in a room, a race, a lesson or a mission', () => {
    const known = fakeGuide({ firstTimer: false });
    known.page.place = 'flight';
    known.guide.freeFlight();
    expect(known.guide.active).toBe(false);
    const away = fakeGuide();
    for (const place of ['flight', undefined, 'home', 'flight'] as const) {
      away.page.place = place;
      away.frame();
      expect(away.guide.active).toBe(false);
    }
    expect(aircraftById(RANGER_ID)).toBeDefined();
  });
});
