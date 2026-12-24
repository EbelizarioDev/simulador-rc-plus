import { AppFlight } from '../../src/app/flight';
import { Pilot } from '../../src/app/input';
import type { Control } from '../../src/app/tutorial/balloon';
import type { Cockpit } from '../../src/app/tutorial/first-flight';
import { Guide, type GuidePage, type GuideView, type Place, type Shown } from '../../src/app/tutorial/guide';
import { TutorialMemory } from '../../src/app/tutorial/memory';
import type { Aircraft } from '../../src/core/aircraft';
import { FIXED_STEP_SECONDS } from '../../src/core/simulation';
import { StrandedWatch } from '../../src/app/stranded';
import { defaultAircraft } from '../../src/data/aircraft/registry';
import type { CameraMode } from '../../src/render/cameras';

export class FakeView implements GuideView {
  shown: Shown | undefined;
  readonly titles: string[] = [];
  show(shown: Shown): void { this.shown = shown; if (this.titles.at(-1) !== shown.title) this.titles.push(shown.title); }
  hide(): void { this.shown = undefined; }
  press(label: string): void {
    const button = this.shown?.buttons.find(item => item.label === label);
    if (!button) throw new Error(`no «${label}» in «${this.shown?.title}»`);
    button.run();
  }
}

interface Options { firstTimer?: boolean; hard?: boolean; aircraft?: Aircraft; control?: Control; wind?: boolean }

/** The guide on a page without a DOM, over the real flight and the real keyboard pilot. */
export function fakeGuide(options: Options = {}) {
  const flight = new AppFlight(options.wind ?? false, options.aircraft ?? defaultAircraft().aircraft);
  const pilot = new Pilot(flight.aircraft);
  const stranded = new StrandedWatch();
  const store = new Map<string, string>();
  const memory = new TutorialMemory({ getItem: name => store.get(name) ?? null, setItem: (name, value) => { store.set(name, value); } });
  const cockpit = {
    flight,
    paused: false as boolean,
    camera: 'chase' as CameraMode,
    offerReturn: false as boolean,
    get wind() { return flight.windOn; },
    set wind(on: boolean) { pilot.windOn = on; flight.setWind(on); },
    get soft() { return pilot.precision; },
    set soft(on: boolean) { pilot.setPrecision(on); },
    get stranded() { return stranded.text(flight) !== undefined; },
    controls: () => pilot.controls(),
    setThrottle: (position: number) => pilot.setThrottle(position),
    put(place: (target: AppFlight) => void, throttle?: number) {
      pilot.centre();
      place(flight);
      pilot.setThrottle(throttle ?? flight.controls.throttle);
    },
    pilotSpot: () => ({ north: 0, east: -13 }),
  } satisfies Cockpit;
  const visits: string[] = [];
  const page = {
    at: 'home' as Place | undefined,
    get place() { return this.at; },
    set place(value: Place | undefined) { this.at = value; },
    covering: false, open: false, missing: new Set<string>(),
  };
  const host: GuidePage = {
    place: () => page.at,
    covered: () => page.covering,
    control: () => options.control ?? 'keyboard',
    small: () => false,
    available: targets => targets.some(target => !page.missing.has(target)),
    firstTimer: () => options.firstTimer ?? true,
    hardAircraft: () => options.hard ?? false,
    get drawer() { return page.open; },
    set drawer(open: boolean) { page.open = open; },
    goTo: place => { page.at = place; visits.push(place); },
    landing: () => { visits.push('landing'); },
    lendRanger: () => { visits.push('lend'); },
    giveBack: () => { visits.push('give back'); },
  };
  const view = new FakeView();
  const guide = new Guide(host, cockpit, view, memory);
  let now = 0;
  /** One picture at 50 Hz, as the page's own loop does it. */
  const frame = (): void => {
    now += 20;
    if (!cockpit.paused && !flight.crashed) {
      for (let i = 0; i < Math.round(.02 / FIXED_STEP_SECONDS); i++) {
        pilot.tick(FIXED_STEP_SECONDS);
        flight.controls = guide.steer(pilot.controls());
        flight.brakes = pilot.brakes;
        flight.stepOnce();
      }
    }
    guide.frame(now);
  };
  const press = (code: string) => pilot.press(code);
  const release = (code: string) => pilot.release(code);
  return { guide, view, memory, page, cockpit, flight, pilot, visits, frame, press, release };
}
