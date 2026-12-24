import type { ControlInputs } from '../../core/forces';
import { Assist } from './assist';
import { Tour, targetsOf, type Balloon, type Control } from './balloon';
import { FirstFlight, type Cockpit } from './first-flight';
import { Hands } from './hands';
import type { TutorialId, TutorialMemory } from './memory';
import { FIRST_TIME, HARD_AIRCRAFT, NEVER_MIND, ONCE_MORE, SHOW_ME, TUTORIALS } from './texts';

export type Place = 'home' | 'activities' | 'garage' | 'flight';

export interface Choice { readonly label: string; readonly run: () => void }

/** What a balloon shows. A new object is a new balloon. */
export interface Shown {
  readonly title: string;
  readonly text: string;
  readonly how?: string;
  /** «3 de 8». */
  readonly count?: string;
  /** The first one is the main one. */
  readonly buttons: readonly Choice[];
  readonly targets: readonly string[];
  /** It waits for an answer, so it takes the keyboard focus. */
  readonly waits: boolean;
}

export interface GuideView {
  show(shown: Shown): void;
  hide(): void;
}

/** The rest of the page, as the tutorials need it. */
export interface GuidePage {
  /** Where the pilot is; nothing in a room, a race, a lesson, a mission or a replay. */
  place(): Place | undefined;
  /** Another panel is in front: the balloon waits behind it. */
  covered(): boolean;
  control(): Control;
  small(): boolean;
  /** Whether any of these can be shown, opening Opciones if need be. */
  available(targets: readonly string[]): boolean;
  /** Nobody who has saved progress is asked. */
  firstTimer(): boolean;
  /** An aircraft that asks a lot of a beginner. */
  hardAircraft(): boolean;
  drawer: boolean;
  /** Go to where a tutorial takes place, leaving a mission behind. */
  goTo(place: Place): void;
  landing(): void;
  lendRanger(): void;
  /** The pilot's own aircraft again, if another was lent. */
  giveBack(): void;
}

const PLACES: Readonly<Record<TutorialId, Place>> = {
  'first-flight': 'flight', menus: 'flight', garage: 'garage', activities: 'activities',
};
/** Time for the eye to find the balloon before a stick can dismiss its pause, seconds. */
const READ_AT_LEAST = .6;

interface Run {
  readonly id: TutorialId;
  readonly tour: Tour;
  readonly flight?: FirstFlight;
}

/**
 * Leads the pilot through one tutorial at a time: asks once, shows one balloon after another, pauses to let
 * him read and gives everything back when it ends, is skipped, or he simply goes somewhere else.
 */
export class Guide {
  private run: Run | undefined;
  private question: Place | undefined;
  private arrived: Place | undefined;
  private shown: Shown | undefined;
  private visible = false;
  /** The flight is stopped for this balloon, and since how long, seconds. */
  private reading: { hands: Hands; time: number } | undefined;
  private failed = false;
  private pausedBefore = false;
  private pausedHere = false;
  private help: { assist: Assist; hands: Hands } | undefined;
  private helped = false;
  private before = 0;

  constructor(
    private readonly page: GuidePage,
    private readonly cockpit: Cockpit,
    private readonly view: GuideView,
    private readonly memory: TutorialMemory,
  ) {}

  get active(): boolean { return this.run !== undefined || this.question !== undefined; }
  get id(): TutorialId | undefined { return this.run?.id; }
  /** The help has the sticks. */
  get assisting(): boolean { return this.help !== undefined; }

  /** The pilot has just gone out to fly on his own. */
  freeFlight(): void {
    if (this.active || !this.page.firstTimer() || this.memory.offered('first-flight')) return;
    this.pausedBefore = this.cockpit.paused;
    this.hold();
    this.invite('¡Hola!', FIRST_TIME + (this.page.hardAircraft() ? ' ' + HARD_AIRCRAFT : ''));
  }

  /** From the list in Práctica, as often as the pilot likes. */
  start(id: TutorialId | 'landing'): void {
    this.stop();
    if (id === 'landing') {
      this.page.landing();
      return;
    }
    this.memory.remember(id);
    this.page.goTo(PLACES[id]);
    this.pausedBefore = this.cockpit.paused;
    this.page.drawer = false;
    if (id !== 'first-flight' || !this.page.hardAircraft()) return this.begin(id);
    this.hold();
    this.invite('Primer vuelo', HARD_AIRCRAFT);
  }

  /** The first flight's own question. */
  private invite(title: string, text: string): void {
    const answer = (action: () => void) => () => { this.settle('first-flight'); action(); };
    const go = answer(() => this.begin('first-flight'));
    const no: Choice = { label: 'Ahora no', run: answer(() => this.release()) };
    this.ask('flight', title, text, this.page.hardAircraft() ? [
      { label: 'Sí, con el Ranger', run: answer(() => { this.page.lendRanger(); this.begin('first-flight'); }) },
      { label: 'Sí, con este avión', run: go }, no,
    ] : [{ label: 'Sí, vamos', run: go }, no]);
  }

  /** End what is running and give everything back. */
  stop(): void {
    if (this.question) {
      this.question = undefined;
      this.release();
    }
    if (!this.run) return;
    this.finish();
    this.release();
    this.page.giveBack();
  }

  /** Escape answers for the balloon in front. */
  handleKey(code: string): boolean {
    if (code !== 'Escape' || !this.shown || !this.visible) return false;
    this.shown.buttons.at(-1)!.run();
    return true;
  }

  /** What the aircraft is given: the pilot's own sticks, or the help's until he touches them. */
  steer(controls: ControlInputs): ControlInputs {
    if (!this.help) return controls;
    if (this.help.hands.moved(controls)) {
      this.help = undefined;
      return controls;
    }
    const steered = this.help.assist.steer(controls);
    this.cockpit.setThrottle(steered.throttle);
    this.help.hands.lever(this.cockpit.controls().throttle);
    return steered;
  }

  /** Once per picture. `now` in milliseconds. */
  frame(now: number): void {
    const dt = Math.max(0, Math.min(.25, (now - this.before) / 1000));
    this.before = now;
    const place = this.page.place();
    const came = place !== this.arrived;
    this.arrived = place;
    if (this.question && place !== this.question) {
      this.question = undefined;
      this.pausedHere = false;
      this.hide();
    }
    if (this.run && place !== PLACES[this.run.id]) this.left(place);
    if (!this.active && came && (place === 'garage' || place === 'activities')) this.offer(place);
    if (!this.active) return;
    if (this.page.covered()) {
      if (this.visible) this.view.hide();
      this.visible = false;
      return;
    }
    if (this.run) this.lead(this.run, dt);
    if (this.shown && !this.visible) {
      this.visible = true;
      this.view.show(this.shown);
    }
  }

  private offer(place: 'garage' | 'activities'): void {
    if (!this.page.firstTimer() || this.memory.offered(place)) return;
    const answer = (action: () => void) => () => { this.settle(place); action(); };
    this.ask(place, place === 'garage' ? 'Taller' : 'Actividades', SHOW_ME, [
      { label: 'Sí, vamos', run: answer(() => { this.pausedBefore = this.cockpit.paused; this.begin(place); }) },
      { label: 'Ahora no', run: answer(() => {}) },
    ]);
  }

  private ask(place: Place, title: string, text: string, buttons: readonly Choice[]): void {
    this.question = place;
    this.arrived = place;
    this.display({ title, text, buttons, targets: [], waits: true });
  }

  /** The question was answered, one way or the other. */
  private settle(id: TutorialId): void {
    this.memory.remember(id);
    this.question = undefined;
    this.hide();
  }

  private begin(id: TutorialId): void {
    this.arrived = PLACES[id];
    const { page } = this;
    const tour = new Tour(TUTORIALS[id], balloon => {
      // The way back is only drawn while its own step lasts.
      const targets = targetsOf(balloon, page.control(), page.small());
      return id === 'first-flight' || page.available(targets);
    });
    if (!tour.balloon) return this.release();
    this.run = { id, tour, ...(id === 'first-flight' ? { flight: new FirstFlight(this.cockpit) } : {}) };
    this.open();
  }

  private lead(run: Run, dt: number): void {
    const { balloon } = run.tour;
    if (!balloon) return;
    const { cockpit, page } = this;
    if (balloon.drawer && !page.drawer) page.drawer = true;
    if (balloon.assist) this.assist();
    if (run.id === 'menus' && cockpit.flight.crashed) return this.left(PLACES.menus);
    if (this.reading) {
      this.reading.time += dt;
      const taken = this.reading.time > READ_AT_LEAST && this.reading.hands.moved(cockpit.controls());
      if (cockpit.paused && !taken) return;
      this.resume();
    }
    if (balloon.id === 'options' && page.drawer) return this.next();
    if (balloon.closing && (page.drawer || cockpit.flight.crashed)) return this.next();
    if (!run.flight) {
      // The pilot changed the aircraft or the view, and there is nothing left to point at.
      if (!page.available(targetsOf(balloon, page.control(), page.small()))) this.next();
      return;
    }
    if (this.failed) {
      // Space, R or the button of the bar are as good an answer as the balloon's own.
      if (!cockpit.paused) this.shown!.buttons[0]!.run();
      return;
    }
    const outcome = run.flight.advance(dt);
    if (outcome === 'done') this.next();
    else if (outcome === 'again') this.fail(run.flight);
  }

  private fail(flight: FirstFlight): void {
    this.failed = true;
    this.unassist();
    this.hold();
    this.display({
      title: NEVER_MIND, text: ONCE_MORE, targets: [], waits: true, ...this.count(),
      buttons: [{ label: 'Otra vez', run: () => {
        this.failed = false;
        flight.again();
        this.open(false);
      } }, this.skip()],
    });
  }

  private next(): void {
    const run = this.run!;
    run.tour.next();
    if (run.tour.balloon) return this.open();
    const chained = run.id === 'first-flight' && this.arrived === 'flight' && !this.cockpit.flight.crashed;
    this.finish(true, chained);
    // The menus follow the first flight, in the same air and with the same help.
    if (chained) return this.begin('menus');
    this.release();
    this.page.giveBack();
  }

  /** Show the balloon the tour is at, and stop the flight for it if it is to be read first. */
  private open(entering = true): void {
    const { tour, flight, id } = this.run!;
    const balloon = tour.balloon!;
    const { page, cockpit } = this;
    if (entering) flight?.enter(balloon.id);
    // Open before the balloon looks for its target, and shut when the next one is out of it.
    if (balloon.drawer) page.drawer = true;
    else if (id !== 'menus') page.drawer = false;
    const read = !!flight && !balloon.assist && balloon.id !== 'throttle';
    if (read) {
      this.hold();
      this.reading = { hands: new Hands(cockpit.controls()), time: 0 };
    } else {
      this.reading = undefined;
      if (flight) this.release();
    }
    this.display(this.compose(balloon, read));
  }

  private compose(balloon: Balloon, read: boolean): Shown {
    const { page } = this;
    const { flight, tour } = this.run!;
    const control = page.control();
    const buttons: Choice[] = [];
    if (balloon.closing) {
      buttons.push({ label: 'Entendido', run: () => this.next() },
        { label: 'Practicar aterrizaje', run: () => this.land() });
    } else if (!flight) buttons.push({ label: tour.last ? 'Listo' : 'Siguiente', run: () => this.next() });
    else if (balloon.id === 'sticks') buttons.push({ label: 'Entendido', run: () => this.next() });
    else if (read) buttons.push({ label: 'Entendido', run: () => this.resume() });
    if (!balloon.closing) buttons.push(this.skip());
    const how = balloon.how?.[control];
    return {
      title: balloon.title, text: balloon.text, ...(how ? { how } : {}), ...this.count(), buttons,
      targets: targetsOf(balloon, control, page.small()), waits: read || !flight,
    };
  }

  private count(): { count?: string } {
    const { number, total } = this.run!.tour;
    return number === undefined ? {} : { count: `${number} de ${total}` };
  }

  private skip(): Choice { return { label: 'Saltar tutorial', run: () => this.stop() }; }

  /** The aircraft that was lent stays for the landing, as in any activity that lends it. */
  private land(): void {
    this.finish();
    this.release();
    this.page.landing();
  }

  /** He has read it: the same balloon stays, without its button, while he does it. */
  private resume(): void {
    this.reading = undefined;
    this.release();
    const balloon = this.run?.tour.balloon;
    if (balloon) this.display(this.compose(balloon, false));
  }

  /** The pilot went elsewhere by himself: what he opened keeps its own pause. */
  private left(place: Place | undefined): void {
    this.finish(false);
    this.pausedHere = this.pausedBefore = false;
    if (place === 'garage') this.page.giveBack();
  }

  private finish(here = true, keepHelp = false): void {
    const run = this.run;
    this.run = undefined;
    this.reading = undefined;
    this.failed = false;
    run?.flight?.end(here);
    if (!keepHelp) this.unassist();
    if (run?.id === 'menus' && here) this.page.drawer = false;
    this.hide();
  }

  private assist(): void {
    const { flight } = this.cockpit;
    if (this.help) {
      if (Assist.canHold(flight)) return;
      this.help = undefined;
      this.helped = true;
      this.hold();
      return;
    }
    if (this.helped) return;
    this.helped = true;
    const { airborne, groundSpeed } = flight.readings();
    if (Assist.canHold(flight)) this.help = { assist: new Assist(flight), hands: new Hands(this.cockpit.controls()) };
    // Neither flying well nor standing still: stop it while he reads.
    else if (airborne || groundSpeed > 1) this.hold();
  }

  private unassist(): void {
    this.help = undefined;
    this.helped = false;
  }

  private hold(): void {
    if (this.cockpit.paused) return;
    this.cockpit.paused = true;
    this.pausedHere = true;
  }

  /** Undo the guide's own pause, and never the pilot's. */
  private release(): void {
    if (this.pausedHere && this.cockpit.paused) this.cockpit.paused = false;
    this.pausedHere = false;
    if (!this.run && !this.question && this.pausedBefore) {
      this.cockpit.paused = true;
      this.pausedBefore = false;
    }
  }

  private display(shown: Shown): void {
    this.shown = shown;
    this.visible = !this.page.covered();
    if (this.visible) this.view.show(shown);
  }

  private hide(): void {
    this.shown = undefined;
    if (this.visible) this.view.hide();
    this.visible = false;
  }
}
