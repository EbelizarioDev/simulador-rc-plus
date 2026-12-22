/**
 * The start board, the activities screen and the flight menu (T2, S1–S3, S9).
 *
 * `HomeNavigation` is the pure screen state, `leaveFlight` is the one cleanup
 * rule shared by "Volver al inicio" and "Actividades" from flight, and the
 * three small classes below wire the page's own elements to those rules. The
 * board itself is `index.html`; this file never keeps a second copy of the
 * activities (they live in `activities.ts`).
 */
import {
  ACTIVITY_SECTIONS,
  type ActivityId,
  type ActivitySectionId,
} from './activities';

export type HomeScreenName = 'home' | 'activities';

/** The five entries of the in-flight menu, in the approved order. */
export const FLIGHT_MENU_ITEMS = [
  'Continuar',
  'Volver a la pista',
  'Cambiar avión',
  'Actividades',
  'Volver al inicio',
] as const;

/** Pure navigation between the board and the activities screen. */
export class HomeNavigation {
  private screen: HomeScreenName = 'home';
  private activeSection: ActivitySectionId = 'training';

  get current(): HomeScreenName {
    return this.screen;
  }

  get section(): ActivitySectionId {
    return this.activeSection;
  }

  openActivities(section: ActivitySectionId = 'training'): void {
    if (!ACTIVITY_SECTIONS.some((candidate) => candidate.id === section)) {
      throw new Error(`unknown activity section "${String(section)}"`);
    }
    this.activeSection = section;
    this.screen = 'activities';
  }

  home(): void {
    this.screen = 'home';
  }
}

/**
 * The clean exit from flight: every overlay, lesson, mission and room ends,
 * the flight is reset and paused state is handed back so the next launch works.
 */
export interface FlightLeaveHost {
  closeOverlays(): void;
  lessonActive(): boolean;
  abortLesson(): void;
  selectPractice(): void;
  closeMissions(): void;
  leaveRoom(): void;
  resetFlight(): void;
  resetPause(): void;
  preview(enabled: boolean): void;
}

export function leaveFlight(host: FlightLeaveHost, target: HomeScreenName): void {
  host.closeOverlays();
  if (host.lessonActive()) host.abortLesson();
  host.selectPractice();
  host.closeMissions();
  host.leaveRoom();
  host.resetFlight();
  host.resetPause();
  host.preview(target === 'home');
}

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (found === null) {
    throw new Error(`index.html is missing #${id}`);
  }
  return found;
}

function focus(element_: HTMLElement): void {
  element_.focus({ preventScroll: true });
}

/** The board and the activities screen: show one, hide the other, wire the buttons. */
export interface StartScreenHost {
  onFreeFlight(): void;
  onOpenHangar(): void;
  onOpenControl(): void;
  onActivity(id: ActivityId): void;
}

export class StartScreen {
  private readonly home = element('home');
  private readonly activities = element('activities');
  private readonly navigation = new HomeNavigation();

  constructor(private readonly host: StartScreenHost) {
    const onClick = (id: string, action: () => void): void => {
      const button = element(id);
      button.addEventListener('click', () => {
        button.blur();
        action();
      });
    };
    onClick('home-free-flight', () => this.host.onFreeFlight());
    onClick('home-taller', () => this.host.onOpenHangar());
    onClick('home-control', () => this.host.onOpenControl());
    onClick('activities-back', () => this.showHome());

    for (const tile of Array.from(this.home.querySelectorAll<HTMLElement>('[data-home-activities]'))) {
      tile.addEventListener('click', () => {
        tile.blur();
        this.showActivities(tile.dataset.homeActivities as ActivitySectionId);
      });
    }
    for (const button of Array.from(
      this.activities.querySelectorAll<HTMLElement>('[data-activity]'),
    )) {
      button.addEventListener('click', () => {
        button.blur();
        this.host.onActivity(button.dataset.activity as ActivityId);
      });
    }
  }

  get screen(): HomeScreenName {
    return this.navigation.current;
  }

  get section(): ActivitySectionId {
    return this.navigation.section;
  }

  showHome(focusFirst = true): void {
    this.navigation.home();
    this.activities.hidden = true;
    this.home.hidden = false;
    if (focusFirst) focus(element('home-free-flight'));
  }

  showActivities(section: ActivitySectionId = 'training'): void {
    this.navigation.openActivities(section);
    this.home.hidden = true;
    this.activities.hidden = false;
    const heading = this.activities.querySelector<HTMLElement>(
      `[data-activity-section="${section}"]`,
    );
    if (heading !== null) {
      heading.scrollIntoView?.({ block: 'start' });
      heading.focus({ preventScroll: true });
    }
  }

  hide(): void {
    this.home.hidden = true;
    this.activities.hidden = true;
  }
}

export interface FlightMenuHost {
  onContinue(): void;
  onRunway(): void;
  onChangeAircraft(): void;
  onActivities(): void;
  onHome(): void;
}

/** The flight's ☰ Menú dialog: the five actions and their predictable keys. */
export class FlightMenu {
  private readonly root: HTMLElement;
  private readonly runwayButton: HTMLButtonElement;
  private readonly aircraftButton: HTMLButtonElement;
  private readonly opacityLock = new Set<HTMLElement>();

  constructor(private readonly host: FlightMenuHost) {
    this.root = element('flight-menu');
    this.runwayButton = element('menu-runway') as HTMLButtonElement;
    this.aircraftButton = element('menu-change-aircraft') as HTMLButtonElement;
    const bind = (id: string, action: () => void): void => {
      const button = element(id) as HTMLButtonElement;
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', () => {
        button.blur();
        action();
      });
    };
    bind('menu-continue', () => this.host.onContinue());
    bind('menu-runway', () => this.host.onRunway());
    bind('menu-change-aircraft', () => this.host.onChangeAircraft());
    bind('menu-activities', () => this.host.onActivities());
    bind('menu-home', () => this.host.onHome());
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(locked: { runway: boolean; aircraft: boolean } = { runway: false, aircraft: false }): void {
    this.runwayButton.disabled = locked.runway;
    this.aircraftButton.disabled = locked.aircraft;
    this.root.hidden = false;
    focus(element('menu-continue'));
  }

  close(): void {
    this.root.hidden = true;
  }
}

/** The two ring practices live behind the single "Aros de práctica" activity. */
export class RingsChoice {
  private readonly root: HTMLElement;

  constructor(onLevel: () => void, onSlalom: () => void) {
    this.root = element('rings-choice');
    const bind = (id: string, action: () => void): void => {
      const button = element(id) as HTMLButtonElement;
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', () => {
        button.blur();
        this.close();
        action();
      });
    };
    bind('rings-level', onLevel);
    bind('rings-slalom', onSlalom);
    const cancel = element('rings-cancel') as HTMLButtonElement;
    cancel.addEventListener('click', () => {
      cancel.blur();
      this.close();
    });
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(): void {
    this.root.hidden = false;
    focus(element('rings-level'));
  }

  close(): void {
    this.root.hidden = true;
  }
}
