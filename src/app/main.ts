/**
 * `npm run dev`: the wiring of the 3D viewer, in the browser.
 *
 * The core's step is driven by `FixedStepClock`, the stick comes from the
 * keyboard, the model is placed from the state the core returned, and the HUD
 * reads the same state. There is exactly one physics path here —
 * `flight.stepOnce()` — and it is called once per whole fixed step of real time,
 * so the viewer can never outrun the clock or integrate twice.
 *
 * **Why the real time is injected.** `tests/unit/simulation.test.ts` walks every
 * `.ts` file under `src/` and fails if one reads a clock: the flight core, the
 * telemetry and the replay are all supposed to be importable, testable and
 * reproducible without one. That rule is the reason `src/` is trustworthy, so this
 * file does not bend it — it receives `now()` and `scheduleFrame()` from the host
 * page (`index.html`), which is the only place in the program that knows what time
 * it is. Everything below is a function of the seconds the host hands in.
 *
 * Nothing here, and nothing in `src/render/`, changes the model. If the model is
 * wrong the honest answer is to calibrate it, not to lean on the stick in the
 * renderer: the takeoff rotation is the known MISS of
 * `docs/calibration/ranger-v2-1220.md` §7.8 and is shown as it is.
 *
 * Keys are the terminal demo's (`W`/`S` throttle, arrows for elevator and aileron,
 * `A`/`D` rudder and nose wheel, `F` flaps, `B` brakes, `G` wind, `R` reset) plus
 * `,` for the gear of an aircraft that folds it, `C` for the camera cycle, `M` for the garage and `P` for the frame-time
 * sampler. `F` steps the flap lever one
 * declared setting per press, and on the Ranger — which has no flaps — it does
 * nothing at all. `M` opens the garage (`src/app/hangar.ts`), the one place that changes
 * the airframe or its parts: the flight goes back to the strip at rest with the new one,
 * the model is rebuilt from its dimensions, and the flap lever re-reads its stops. What the browser adds is
 * the release: `keyup` springs a stick back to centre, which is why `input.ts` owns
 * a discrete, spring-loaded stick and the elevator's sign. Key repeats are dropped:
 * the throttle lever's ramp already covers a held key, counting the browser's
 * repeats as well would double it, and a repeated `F` would skip a flap setting.
 *
 * **The sound is the same state, one graph away.** `src/app/audio.ts` is handed this
 * file's per-frame airspeed and lever and turns them into motor, propeller and wind
 * levels; it is unlocked from the two gestures the page already hears, because a
 * browser will not start audio without one, and it is silenced on `R` and retuned on
 * an aircraft change beside the flight and the model. Nothing here computes a frequency or a level:
 * the derivations are in `src/core/audio.ts` and the shaft rate is the propeller's
 * own (`propellerRevolutionsPerSecond` in `src/render/airframe.ts`), so the picture
 * and the sound cannot drift.
 *
 * **The wind is heard from wherever the camera is listening.** Once the frame has
 * rendered — which is the call that places the camera — this file asks the rig how
 * far that view's listener sits from the model (`CameraRig.listenerDistanceTo`) and
 * hands that one number to the sound, so the following view keeps the wind the owner
 * accepts, the cockpit is at the model and hears all of it, and the
 * lateral/ground-observer view is the quieter one. There is no view name in the audio
 * path and no per-view gain here: a camera change is a different distance, and the
 * rig's existing envelope smooths it. It costs one `Vector3` distance per frame and
 * no DOM work.
 *
 * The mouse belongs to the `free` camera and to nothing else: left-drag orbits,
 * the wheel changes the distance, right-drag pans the focus. The handlers live
 * here, beside the keyboard, because `src/render/cameras.ts` is pure arithmetic —
 * it is handed pixel and notch deltas and never sees an event. The keyboard keeps
 * flying the aircraft in every view, including this one: the mouse chooses where to
 * look, never what the model does.
 *
 * **A radio or a console controller flies beside the keyboard.** The browser's own
 * `navigator.getGamepads` is not called here: the host page hands this function in
 * as `gamepads()`, the same way it hands in `now()` and `scheduleFrame`, so `src/`
 * never touches a browser global for it. It is asked **once per animation frame**,
 * before the fixed steps, and every step of that frame then reads that same
 * snapshot: a frame of flight cannot be split across two device states, and the
 * console's virtual ratchet advances by `FIXED_STEP_SECONDS` per physics step rather
 * than by the frame's duration. `readGamepads` turns a missing callback, a browser
 * without the API and a refused request (`SecurityError`) into the same thing: no
 * device. The keyboard arbitration lives in `Pilot` (`src/app/input.ts`), the device
 * adapters in `src/io/gamepad.ts`, and the only devices read are the ones a supplied
 * profile names — there is no universal controller mapping here.
 *
 * **A device that goes mid-flight is a failsafe, and the HUD says so** (S7). The
 * pilot sees it on the next poll — one frame, no debounce — centres the sticks,
 * closes the lever and clears the keys that were holding channels, and holds one
 * announcement naming the device. That text is handed to the HUD rows below on every
 * tick until `R` or `M` clears it: the announcement outlives a reattach, so it cannot
 * slip between two 25 Hz updates, and it needs no panel, no overlay and no clock of
 * its own. Nothing here computes any of it — the failsafe is the pilot's and the row
 * is the HUD's.
 *
 * **`P` measures, and this file only wires it.** S7's 60 fps at 1080p is a
 * measurement of a browser drawing this scene on the owner's machine, and no test
 * in this repository can take it: `tools/fit` shades on the CPU and knows nothing
 * of a display or a GPU. `P` therefore starts the sampler in
 * `src/app/perf.ts` — a declared 8 s protocol, real frame intervals, nearest-rank
 * percentiles — and the three rows it reports are appended to the rows the HUD
 * already builds, at the HUD's own 25 Hz, so the page gains no panel and the
 * sampling path gains no DOM work. The time it measures is the `now()` this frame
 * already read from the host, never the clamped `elapsed` the physics is given: a
 * 400 ms stall is a stall here, not a 250 ms frame.
 *
 * The measurement is cancelled by anything that changes what is being drawn — a
 * window resize, `M`, or `R` — and a completed result is not: it stays on screen,
 * labelled with the aircraft it measured, until the next `P`.
 *
 * **`I` calibrates the device that is plugged in, and the page keeps flying while it
 * does** (S4). The panel is `src/app/calibration.ts`: it guides the owner through the
 * device class, each channel's raw axis index, its inversion and its captured
 * endpoints, then hands a validated registration to the pilot — through the same
 * keyboard/device arbitration the page already shares, so the device starts flying on
 * the next frame. It is fed at the HUD's existing 25 Hz from the same host gamepads
 * the flight polls, so it adds no animation frame, no clock and no poll of its own; it
 * never pauses the loop, the HUD or the disconnect failsafe. Copies saved explicitly
 * require review and application on each visit. Cancel restores the previous pilot.
 *
 * **The free flight explains itself on the HUD** (M8, S5). At 4 Hz — a tenth of the HUD's cadence —
 * the five diagnosis rules read the flight's own five-second buffer and whatever fired becomes a
 * flagged row, at most three, earliest cause first. It is a reading of the recording and nothing
 * more: no timer of its own, no clock it reads (the host's `now` orders the evaluations as it orders
 * the HUD), and nothing the pilot has to dismiss. A graded lesson attempt gets no such rows — its
 * debrief owns the explanation — so the HUD never talks over the lesson the pilot is flying.
 *
 * **The lesson progress outlives the page** (M9, T3). One `ProgressKeeper` owns the page's record
 * and the store `createProgressStore()` picked: IndexedDB when the browser allows it, memory with a
 * notice when it does not. Its load is started here and the arc is hydrated when it resolves — a
 * pass stored by an earlier page opens the next lesson before anything is flown — and the lesson
 * session reports every finished, graded attempt to it (pass or fail, with the revision it was
 * graded under), which it folds into the record and writes. Nothing about it can stop the flight:
 * the load, the saves and their failures happen behind the loop, and what the pilot needs to know
 * arrives as one flagged `Progreso` row in the HUD. What is stored is the lessons and their best
 * attempts, never the aircraft, the configuration, the camera or the wind the page is flying.
 *
 * **The lesson menu shows that record** (M9 T4). The list is handed `keeper.progress` and the
 * summary element above it, and it is redrawn when the load resolves and once the record holds a
 * finished attempt — through the same `renderLesson` the session's `changed` already uses, so the
 * menu gains no timer and no second path. The flight never waits for the redraw or the write.
 *
 * **The record travels as a file** (M9 T5). `Exportar progreso` serializes the same record and
 * downloads it through a `Blob` and an anchor; `Importar progreso` reads a chosen file with the
 * strict parser and, after an in-page confirmation naming both sides, replaces the record through
 * the keeper and the arc through `LessonArc.replace`. The date in the file name is the host page's
 * (`dateStamp`), never a clock this file reads, and no import touches anything until the pilot
 * presses `Reemplazar`. Importing is refused while an attempt is running.
 */

import { Multiplayer } from './multiplayer';
import { Guide, type Place } from './tutorial/guide';
import { TutorialMemory, type TutorialId } from './tutorial/memory';
import { BalloonView } from './tutorial/view';
import { aircraftBox } from './tutorial/aircraft-box';
import { AIRCRAFT_TARGET } from './tutorial/balloon';
import { EASY_AIRCRAFT } from './tutorial/texts';
import type { Box } from './tutorial/placement';
import { AutoProfile, XBOX_PROFILE_NAME, withDeadzone } from './xbox-profile';
import { DeviceProfiles } from './device-profiles';
import { FieldPanel } from './field-panel';
import type { Fault } from './emergencies';
import { PracticePanel } from './practice-panel';
import { flyExample, type Example } from './instructor';
import { DEFAULT_CONFIGURATION_ID } from '../data/config';
import { propellerLever } from './engine-status';
import { StartPanel } from './start-panel';
import { PilotEditor } from './pilot-editor';
import { LookChoice } from './pilot-look';
import { HudChoices } from './hud-choices';
import { FloodingOption } from './flooding-option';
import { missionPlacement } from './mission-start';
import { StandardLoan } from './standard-loan';
import { VolumeChoice } from './volume';
import { Hangar } from './hangar';
import { GaragePhoto } from './garage-photo';
import { PilotPanel } from './pilot-panel';
import { ParkingPanel } from './parking-panel';
import { IntroPanel } from './intro-panel';
import { ReplayPanel } from './replay-panel';
import { configurationEntryOf } from './configuration';
import { FlightDeck } from './deck';
import { ObserverPanel } from './observer-panel';
import { KeyboardPanel } from './keyboard-practice';
import { FlightHistory, type Checkpoint } from './history';
import cruise from '../lessons/definitions/straight-and-level.json' with { type: 'json' };
import { BalloonPanel } from './balloon-panel';
import { balloonReach, balloonStart } from './balloon-practice';
import { BagPanel } from './bag-panel';
import { BAG_KEY, bagStart } from './bag-practice';
import { LandingPanel } from './landing-panel';
import { LimboPanel } from './limbo-panel';
import { limboAirframeHalfHeight, limboStart } from './limbo-practice';
import { RingPanel } from './ring-panel';
import { ringStart } from './ring-practice';
import type { Circuit } from '../sim/rings';
import { countdownLabel } from '../sim/time-trial';
import { RACE_START_NORTH_M } from '../sim/race';
import { EXTRA_ID, F16_ID, T28_ID, J3_ID, MUSTANG_1450_ID, MUSTANG_800_ID, TWIN_OTTER_ID, PA18_ID, PA18_V2_ID, RANGER_1800_ID, RANGER_850_ID, RANGER_ID } from '../data/aircraft/registry';
import approach from '../lessons/definitions/approach-and-landing.json' with { type: 'json' };
import { FIXED_STEP_SECONDS } from '../core/simulation';
import { aircraftById, defaultAircraft, type AircraftEntry } from '../data/aircraft/registry';
import { readGamepads, type GamepadRegistration, type GamepadSource } from '../io/gamepad';
import { Viewer, type FreeArea } from '../render/viewer';
import { AudioRig, browserAudioContext } from './audio';
import {
  CALIBRATION_KEY,
  CalibrationOverlay,
  CalibrationScreen,
  adoptedPilot,
} from './calibration';
import { DEFAULT_SELECTOR_STATE, SelectorPanel } from './selector';
import { AppFlight, STRIP_HEADING_RAD } from './flight';
import { lessonFlightHost } from './lesson-flight';
import { LessonList } from './lesson-menu';
import { PRACTICE_ID, LessonSession, lockedDuringAttempt } from './lesson-session';
import { HudOverlay, HudStrip, diagnosisRows, flightStatusRow, hudRows, progressRow } from './hud';
import { ProgressKeeper } from './progress-keeper';
import { ProgressPanel } from './progress-panel';
import { Menus } from './menus';
import { OnboardingOverlay, OnboardingScreen, answered } from './onboarding';
import { cycleDialogFocus } from './dialog-focus';
import { activityById, requiresRanger, type ActivityId } from './activities';
import { FlightMenu, RingsChoice, StartScreen, leaveFlight } from './home';
import { canRetract, hasRetracts } from '../core/gear';
import { AIRCRAFT_KEY, CAMERA_KEY, GEAR_KEY, KEY_ACTIONS, LIGHTS_KEY, Pilot } from './input';
import { FixedStepClock } from './loop';
import { FrameSampler, PERF_KEY, perfRows } from './perf';
import { diagnose } from '../diagnosis/engine';
import type { Finding } from '../diagnosis/types';
import { createProgressStore, passedLessonIds } from '../persistence';

/** How often the HUD is rewritten: 25 Hz, the terminal demo's display rate. */
export const HUD_RATE_HZ = 25;

const HUD_PERIOD_MS = 1000 / HUD_RATE_HZ;
const RESTART_NOTICE_MS = 2000;

/**
 * How often the free-flight diagnosis is evaluated: 4 Hz. Its input is a five-second buffer, so
 * four readings a second is far more than the buffer can change its mind; the HUD's own 25 Hz would
 * re-evaluate five rules over five hundred frames six times more often for the same rows.
 */
export const DIAGNOSIS_RATE_HZ = 4;

const DIAGNOSIS_PERIOD_MS = 1000 / DIAGNOSIS_RATE_HZ;

/** The most real time one frame may hand the model, seconds. */
const MAX_FRAME_SECONDS = 0.25;

/** No mouse button is dragging the free camera. */
const NO_DRAG = -1;

/** A wheel notch's `deltaY` where the browser reports pixels. */
const WHEEL_NOTCH_PIXELS = 100;

/** One wheel line in pixels, where the browser reports lines instead. */
const WHEEL_LINE_PIXELS = 33;

/**
 * The devices this page can read: a browser pad `id`, its class and the profile its
 * owner calibrated for it.
 *
 * It starts empty. When a pad connects and nothing is active, `AutoProfile`
 * (`src/app/xbox-profile.ts`) adopts the copy the pilot saved for that pad or, for
 * a browser "standard" pad, the built-in Xbox Mode 2 profile. Choosing the keyboard
 * on the panel `I` opens keeps the pad off for the session; calibrating there
 * replaces whatever was adopted.
 */
const GAMEPAD_PROFILES: readonly GamepadRegistration[] = [];

/**
 * The host page's half of the viewer: the clock, the frame queue, the pads and the date.
 *
 * `now()` is monotonic real time in milliseconds; `scheduleFrame` asks for the
 * next animation frame and calls back with nothing, so the loop asks `now()` again
 * and there is only ever one source of time. `gamepads` is the browser's own
 * `navigator.getGamepads`, handed in rather than reached for, and called with no
 * receiver; a host without pads omits it, which is a page with no device.
 * `dateStamp()` is the date `AAAA-MM-DD` that names an exported progress file (M9,
 * T5). It is a function of the same clock this file is forbidden to read, so the
 * only place a date is taken is the host page; `src/` never asks what day it is.
 */
export interface FrameHost {
  now(): number;
  scheduleFrame(callback: () => void): void;
  gamepads?: GamepadSource;
  dateStamp(): string;
}

function showError(element: HTMLElement, message: string): void {
  element.textContent = message;
  element.style.display = 'block';
}

/** Mount the viewer on the page and start the loop. */
export function startViewer(host: FrameHost): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#view');
  const hudElement = document.querySelector<HTMLElement>('#hud');
  const errorElement = document.querySelector<HTMLElement>('#error');
  const calibrationElement = document.querySelector<HTMLElement>('#calibration');
  if (canvas === null || hudElement === null || errorElement === null) {
    throw new Error('index.html is missing #view, #hud or #error');
  }
  if (calibrationElement === null) {
    throw new Error('index.html is missing #calibration');
  }

  // The airframe the page opens on, and the one it is flying: the outermost edge's
  // choice, made once here and handed down to the flight, the keyboard, the model
  // and the HUD. Nothing below reads a default of its own.
  let selected: AircraftEntry = defaultAircraft();
  const flight = new AppFlight(false, selected.aircraft);
  // The active pilot belongs to this page. Saving a profile never changes it.
  let registration: GamepadRegistration | undefined;
  let pilot = new Pilot(selected.aircraft, GAMEPAD_PROFILES);
  const menuElement = (id: string): HTMLElement => {
    const found = document.querySelector<HTMLElement>(id);
    if (found === null) {
      throw new Error(`index.html is missing ${id}`);
    }
    return found;
  };
  const hud = new HudOverlay(hudElement, {
    instruments: menuElement('#hud-instruments'),
    aircraft: menuElement('#hud-aircraft'),
  });
  const perf = new FrameSampler();

  // The page's progress (M9, T3): one keeper owning the live record and the store it is written
  // through. The store is the one this browser gives us — IndexedDB when it allows it, memory with a
  // notice when it does not (S7) — and it is picked here, where the page wires everything else. The
  // keeper is created before anything can record, and its load is started once the menu knows its
  // arc (below), so a stored pass can open a lesson before the page has flown anything.
  const keeper = new ProgressKeeper({ storage: createProgressStore() });

  // The calibration guide, and the one seam it owns into the flight: `adopt` puts a
  // validated registration on the pilot that flies from now on, carrying the state
  // the previous one had so a calibration is never a reset.
  const autoProfile = new AutoProfile(new DeviceProfiles());
  const adoptRegistration = (next: GamepadRegistration | undefined): void => {
    registration = next;
    const precision = pilot.precision;
    pilot = adoptedPilot(pilot, flight.aircraft, next);
    // A centred keyboard must not latch the last absolute radio position.
    if (!next) {
      pilot.setStick('aileron', 0);
      pilot.setStick('elevator', 0);
      pilot.setStick('rudder', 0);
    }
    keyboard.feel.release();
    keyboard.feel.setTrim(0);
    pilot.touch = deck.sticks;
    pilot.setPrecision(precision);
  };
  const calibration = new CalibrationScreen({
    current: () => registration,
    adopt: (next) => {
      if (!next) autoProfile.decline();
      adoptRegistration(next);
    },
  });

  let viewer: Viewer;
  try {
    viewer = new Viewer(canvas, flight.aircraft, () => flight.atmosphere);
  } catch (error) {
    showError(
      errorElement,
      'No se pudo iniciar la vista 3D. Comprueba que el navegador admite WebGL 2 ' +
        'y que la aceleración gráfica está activa. Después, recarga la página.\n\n' +
        String(error),
    );
    return;
  }

  flight.obstacleTest = (before,after) => viewer.fields.obstacles.contacts(before,after,viewer.airframe.dimensions,flight.damage.lost);
  const panel = new CalibrationOverlay(calibrationElement, calibration);

  // Readings are independent choices, not mutually exclusive menus. The input menu is the calibration panel, which `I` and `Esc`
  // also open and close, so its button follows `calibration.isOpen` on every tick.
  const choices = new HudChoices();
  const menus = new Menus(
    menuElement('#toolbar'),
    {
      instruments: menuElement('#menu-instruments'),
      controls: menuElement('#legend'),
      lesson: menuElement('#menu-lesson'),
    },
    (name, open) => {
      if (name === 'controls' || name === 'instruments') choices.set(name, open);
      if (name === 'input') {
        panel.toggle(readGamepads(host.gamepads));
      }
      if (name === 'lesson' && !open) lessonGoesOn();
    },
  );
  // Closing the panel is only looking away from it: a running attempt keeps going, and says so.
  const lessonGoesOn = (): void => {
    if (lesson.active) deck.notify('La lección sigue en curso', host.now());
  };

  // The device choice (M10, T2; S3/S4): the page opens on one question and three big
  // buttons, so a newcomer knows which way in before he has read anything. It is a screen
  // in its own right (`src/app/onboarding.ts`) — the model owns the choices, the focus and
  // the keys, the overlay owns the DOM, and `answered` is the only thing that reaches the
  // page — and nothing is stored: the question is asked again on every page load. The page
  // behind it is already the default configuration in free flight.
  const deck = new FlightDeck(() => pilot, viewer.fields);
  const observer = new ObserverPanel(viewer);
  const keyboard = new KeyboardPanel();
  pilot.touch = deck.sticks;
  const history = new FlightHistory();
  let paused = false;
  let slow = false;
  let lastDraw = Number.NEGATIVE_INFINITY;
  let previous = host.now();
  let screen: 'home' | 'activities' | 'flight' = 'home';
  let startScreen: StartScreen | undefined;
  let flightMenu: FlightMenu | undefined;
  let ringsChoice: RingsChoice | undefined;
  const hudStrip = new HudStrip(
    menuElement('#hud-strip'),
    menuElement('#hud-more-toggle') as HTMLButtonElement,
    menuElement('#hud-more-panel'),
  );
  const drawer = menuElement('#hud-more-panel');
  for (const box of drawer.querySelectorAll<HTMLInputElement>('input[data-reading]')) {
    const name = box.dataset.reading!;
    const reading = menuElement('#' + name);
    box.checked = choices.has(name);
    reading.hidden = !box.checked;
    box.addEventListener('change', () => {
      reading.hidden = !box.checked;
      choices.set(name, box.checked);
    });
  }
  drawer.addEventListener('click', event => {
    if ((event.target as Element).closest('button')) hudStrip.set(false);
  });
  const strip = menuElement('#hud-strip');
  new ResizeObserver(() => {
    menuElement('#inflight').style.setProperty('--readings-height', `${strip.offsetHeight}px`);
  }).observe(strip);
  const setControlLabel = (label: string): void => {
    menuElement('#home-device').textContent = label;
  };
  if (deck.touch) setControlLabel('Táctil');
  const enterFlightScreen = (): void => {
    screen = 'flight';
    hudStrip.set(false);
    for (const name of ['controls', 'instruments'] as const) menus.set(name, choices.has(name));
    menuElement('#home').hidden = true;
    menuElement('#activities').hidden = true;
    menuElement('#onboarding').hidden = true;
    menuElement('#inflight').hidden = false;
    viewer.preview = false;
    lastDraw = -Infinity;
    viewer.cameras.setMode('chase');
    previous = host.now();
  };
  const onboarding = new OnboardingScreen(false);
  const onboardingPanel = new OnboardingOverlay(
    menuElement('#onboarding'),
    onboarding,
    (outcome) => {
      // From a multiplayer room the device choice is the last step before flying;
      // from the start board's header it only records which control is in use and
      // leaves the pilot on the board (or opens calibration).
      if (multiplayer.connected) enterFlightScreen();
      setControlLabel(outcome.kind === 'calibrate'
        ? outcome.deviceClass === 'console' ? 'Mando' : 'Radio'
        : deck.touch ? 'Táctil' : 'Teclado');
      answered(outcome, {
        // "Teclado" changes nothing about the flight: in flight it only puts the key
        // legend on screen, because the pilot is about to use it.
        revealKeys: () => { if (screen === 'flight') menus.set('controls', true); },
        // "Mando" and "Radio" are the calibration panel with that class already chosen:
        // a device still has to be measured, and the answer says what kind of device it is.
        calibrate: (kind) => panel.openWith(kind, readGamepads(host.gamepads)),
      });
      if (deck.touch || multiplayer.connected) menus.set('controls', choices.has('controls'));
    },
  );
  viewer.preview = true;
  if (deck.touch) {
    menuElement('.onboarding__escape').textContent = 'Izquierda para potencia y timón · Derecha para alerones y elevador';
    menuElement('[data-onboarding-choice="keyboard"] .onboarding__hint').textContent = 'Palancas en pantalla';
  }
  if (deck.touch) menuElement('[data-onboarding-choice="keyboard"] .onboarding__label').textContent = 'Táctil';

  const resize = (): void => {
    lastDraw = -Infinity;
    viewer.resize(window.innerWidth, window.innerHeight);
    // The frame size just changed under a run in flight: its numbers would be a
    // mixture of two sizes, so the run is dropped rather than averaged across them.
    perf.cancel('resize');
  };
  window.addEventListener('resize', resize);
  resize();

  // The sound, built for the airframe the page opened on and started by the first
  // real gesture. A page without Web Audio gets a rig that reports itself
  // unavailable and does nothing at all; the flight is not affected either way.
  const audio = new AudioRig(selected.aircraft, { createContext: browserAudioContext });

  window.addEventListener('pointerdown', () => {
    audio.unlock();
  });

  // One seam for every airframe change, whether the garage, a lesson or a room asked
  // for it: the flight (back on the strip, at rest, with the new airframe), the
  // keyboard (the flap stops are the new airframe's), the model (rebuilt from the new
  // dimensions) and the sound (the new airframe's own rpm and blade count, from
  // silence) are all told, and a measurement in flight is dropped — it would be
  // measuring the other model's frames and labelled with the one that just left.
  // A completed result is left alone: it keeps the label of what it measured.
  const selectorElement = document.querySelector<HTMLElement>('#selector');
  if (selectorElement === null) {
    throw new Error('index.html is missing #selector');
  }
  let restartNoticeUntil = 0;
  /** The aircraft the pilot left in their second paint. */
  const repainted = new Set<string>();
  const selector: SelectorPanel = new SelectorPanel(
    selectorElement,
    DEFAULT_SELECTOR_STATE,
    (state, aircraft, own) => {
      if (own) loan.end();
      // The garage keeps the flight in pause and puts the new airframe on its stage.
      const onStage = viewer.inspecting;
      if (onStage) viewer.leaveStudio();
      slow = false;
      paused = false;
      deck.sticks.release();
      deck.practice(false);
      selected = aircraftById(state.aircraftId);
      menuElement('#preview-name').textContent = selected.id === PA18_ID
        ? 'Super Cub · 1700 mm'
        : selected.id === EXTRA_ID ? 'Extra 300 · 2000 mm' : selected.id === RANGER_ID ? 'Ranger V2 · 1220 mm' : selected.label;
      const kitCub = selected.id === PA18_V2_ID;
      menuElement('#paint-classic').textContent = kitCub ? 'Amarillo y negro' : 'Amarillo y azul';
      menuElement('#cub-paint').classList.toggle('black-trim', kitCub);
      flight.selectAircraft(aircraft);
      keyboard.feel.release();
      keyboard.feel.setTrim(0);
      restartNoticeUntil = 0;
      pilot.useAircraft(aircraft);
      pilot.centre();
      viewer.setAircraft(aircraft);
      viewer.setSecondPaint(repainted.has(selected.id));
      audio.setAircraft(aircraft);
      perf.cancel('aircraft');
      if (onStage) {
        hangar.show(aircraft);
        pause(true);
      }
    },
  );

  // The school and the activities marked «Solo Ranger» are flown with the factory Ranger, and a room with the
  // factory version of whichever aircraft the pilot takes there.
  const loan: StandardLoan = new StandardLoan(selector);
  const setWind = (on: boolean): void => {
    pilot.windOn = on;
    flight.setWind(on);
  };
  for (const [aircraftId, factory, second] of [
    [F16_ID, 'paint-grey', 'paint-display'],
    [PA18_V2_ID, 'paint-alaska', 'paint-classic'], [EXTRA_ID, 'paint-sunburst', 'paint-flame'],
  ] as const) for (const id of [factory, second]) {
    deck.bind(id, () => {
      if (id === second) repainted.add(aircraftId);
      else repainted.delete(aircraftId);
      viewer.setSecondPaint(id === second);
      menuElement('#' + factory).setAttribute('aria-pressed', String(id === factory));
      menuElement('#' + second).setAttribute('aria-pressed', String(id === second));
      lastDraw = -Infinity;
    });
  }
  const restartFree = (): void => {
    // `R` restarts a mission from its own start, so there the choice waits for free flight.
    if (!limbo.practice.run && !balloons.practice.run && !bag.practice.run && !landing.contest.open) pilot.press('KeyR');
  };
  const starts = new StartPanel(restartFree);
  const charge = menuElement('#start-charge') as HTMLSelectElement;
  flight.startUsed = () => flight.inRoom ? 0 : 1 - Number(charge.value);
  charge.addEventListener('change', () => { charge.blur(); restartFree(); });
  const fields = new FieldPanel(viewer.fields, mode => viewer.setDaylight(mode), () => { lastDraw = -Infinity; }, starts);
  flight.startPoint = () => multiplayer.startPoint() ?? starts.choice.at(fields.own);
  viewer.fields.spots.station = () => multiplayer.station ?? starts.choice.at(viewer.fields.current).station;
  const look = new LookChoice();
  const multiplayer: Multiplayer = new Multiplayer(viewer, flight, (field, aircraftId) => {
    flight.inRoom = true;
    loan.take(aircraftId);
    selector.setLocked(true);
    fields.join(field);
    viewer.fields.spots.enterRoom(true);
    starts.setLocked(true);
    flight.reset();
    lastDraw = -Infinity;
  }, {
    aircraft: () => selected.id,
    look: () => look.look,
    lend: (id) => loan.take(id),
    giveBack: () => loan.giveBack(),
    leave: () => leaveTo('home'),
  }, {
    place: ({ north, east }) => {
      clearCountdown();
      clearContestPause();
      clearLimboPause();
      landing.close();
      rings.close();
      limbo.close();
      balloons.close();
      bag.close();
      pilot.centre();
      pilot.setThrottle(0);
      slow = false;
      flight.restAt({ north: RACE_START_NORTH_M + north, east, headingDeg: 0 });
      pilot.setThrottle(flight.controls.throttle);
      viewer.cameras.setMode('chase');
      reposition();
      lastDraw = -Infinity;
    },
    hold: () => { if (!paused) pause(true); },
    release: () => {
      pilot.centre();
      pilot.setThrottle(0);
      pause(false);
    },
  });

  // Leaving a room for the start board happens without reloading.
  const leaveRoom = (): void => {
    if (!multiplayer.connected) return;
    multiplayer.exit();
    flight.inRoom = false;
    fields.leave();
    viewer.fields.spots.enterRoom(false);
    starts.setLocked(false);
    selector.setLocked(false);
    lastDraw = -Infinity;
  };
  // The pilot's own figure is dressed from the start board, or from the lobby before a room.
  const editor = new PilotEditor(viewer, look, () => { lastDraw = -Infinity; }, (origin) => {
    menuElement(origin === 'home' ? '#home-pilot' : '#lobby-pilot').focus({ preventScroll: true });
  });
  for (const [id, origin] of [['#home-pilot', 'home'], ['#lobby-pilot', 'lobbies']] as const) {
    menuElement(id).addEventListener('click', () => editor.open(origin));
  }
  menuElement('#online-mode').addEventListener('click', () => {
    const lobby = menuElement('#lobbies');
    if (!lobby.hidden) {
      menuElement('#home').hidden = true;
      menuElement('#activities').hidden = true;
    }
  });
  menuElement('#solo-mode').addEventListener('click', () => {
    if (!menuElement('#lobbies').hidden || startScreen === undefined) return;
    if (screen === 'home') startScreen.showHome();
    else if (screen === 'activities') startScreen.showActivities(startScreen.section);
  });
  menuElement('#devices').addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('button') : null;
    if (target === null || !multiplayer.connected) return;
    onboarding.open();
    onboardingPanel.render();
  }, true);
  const lessonTitle = menuElement('#lesson-title');
  const lessonSummary = menuElement('#lesson-summary');
  const lessonLines = menuElement('#lesson-lines');
  const lessonStart = menuElement('#lesson-start');
  const lessonFinish = menuElement('#lesson-finish');
  const lessonAbort = menuElement('#lesson-abort');
  const lessonBrief = menuElement('#lesson-brief');
  const renderLesson = (): void => {
    fields.lesson(lesson.active);
    menuElement('#attempt').hidden = !lesson.active;
    menuElement('#attempt-title').textContent = lesson.selectedLesson?.title ?? '';
    lessonTitle.textContent = lesson.selectedLesson?.title ?? 'Práctica libre';
    lessonLines.replaceChildren(...lesson.lines.map((text) => {
      const line = document.createElement('div');
      line.textContent = text;
      return line;
    }));
    lessonStart.hidden = lesson.active || lesson.hasReport || lesson.selectedLesson === undefined;
    lessonFinish.hidden = !lesson.active;
    lessonAbort.hidden = !lesson.active;
    lessonBrief.hidden = !lesson.hasReport;
    lessonList.render();
  };
  // The arc and its session-only pass state live in `lesson` (a `LessonArc` inside); the flight
  // wiring enters every lesson in the default configuration (S2) and gives practice back after it.
  const lesson: LessonSession = new LessonSession({
    ...lessonFlightHost({
      flight,
      selector,
      aircraftId: () => selected.id,
      setWind,
      // The lesson host places the aircraft and the keyboard together: the pilot owns the throttle on
      // every step, so a cruise start is a lever position the pilot holds too.
      setThrottle: (position) => pilot.setThrottle(position),
      cameras: () => viewer.cameras,
      changed: () => {
        renderLesson();
        menus.set('lesson', true); // Reveal an automatic crash/invalid-attempt debrief too.
      },
    }),
    // A finished, graded attempt becomes progress (M9, T3). It is deliberately not awaited by the
    // flight: the write happens behind it, and a failing save is the keeper's notice, not the
    // pilot's. The menu is redrawn once the record holds the attempt (T4), through the same
    // `renderLesson` the session's `changed` uses, so there is no timer and no second draw path.
    record: (lessonId, summary) => {
      void keeper.record(lessonId, summary).then(renderLesson);
    },
  });
  const lessonList = new LessonList(menuElement('#lesson-list'), lesson, {
    progress: () => keeper.progress,
    summary: lessonSummary,
  });
  // The export and the import (M9, T5): the two buttons, the page's file input and the in-page
  // confirmation that stands in for `window.confirm`. The date in the exported file's name comes
  // from the host page; the panel replaces the record through the keeper and the passes through
  // the arc, then asks for the redraw the menu already has. Nothing here decides what a file
  // means: `progress-transfer.ts` is the strict reading and `progress-panel.ts` is the DOM.
  const progressPanel = new ProgressPanel(
    {
      exportButton: menuElement('#progress-export'),
      importButton: menuElement('#progress-import'),
      fileInput: menuElement('#progress-file') as HTMLInputElement,
      status: menuElement('#progress-status'),
      confirm: {
        root: menuElement('#progress-confirm'),
        current: menuElement('#progress-confirm-current'),
        file: menuElement('#progress-confirm-file'),
        warning: menuElement('#progress-confirm-warning'),
        replace: menuElement('#progress-replace'),
        cancel: menuElement('#progress-cancel'),
        exportFirst: menuElement('#progress-export-first'),
      },
    },
    {
      keeper,
      session: lesson,
      changed: renderLesson,
      dateStamp: () => host.dateStamp(),
    },
  );
  for (const [button, action] of [
    [lessonStart, () => {
      if (multiplayer.connected) return;
      lesson.start();
      if (lesson.active) {
        pilot.setPrecision(false);
        keyboard.feel.release();
        keyboard.feel.setTrim(0);
        menus.set('lesson', false);
      }
    }],
    [lessonFinish, () => lesson.finish()],
    [lessonAbort, () => lesson.abort()],
    [lessonBrief, () => lesson.brief()],
  ] as const) {
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => { button.blur(); action(); });
  }
  renderLesson();

  // The stored progress arrives after the page is already flying: IndexedDB is asynchronous, and the
  // page must not wait on it. When it resolves, the arc is hydrated with the passes the record holds
  // and the menu is redrawn, so a pass stored by an earlier page opens the next lesson without a
  // flight; until then the menu shows the arc as it is. A load that failed changes nothing here —
  // the keeper is session-only and the notice it produces is drawn by the HUD.
  void keeper.load().then(() => {
    lesson.arc.restore(passedLessonIds(keeper.progress));
    renderLesson();
  });

  const releaseKeys = (): void => {
    for (const code of Object.keys(KEY_ACTIONS)) pilot.release(code);
    keyboard.feel.release();
    deck.sticks.release();
    dragButton = NO_DRAG;
  };
  const pause = (value: boolean): void => {
    paused = value;
    previous = host.now();
    clock.reset();
    releaseKeys();
    audio.reset();
    lastHud = -Infinity;
  };
  const hangar = new Hangar(canvas, viewer, {
    enter: () => {
      if (lesson.active || calibration.isOpen || progressPanel.confirming) return undefined;
      pause(true);
      menus.set('lesson', false);
      deck.practice(false);
      return flight.aircraft;
    },
    redraw: () => {
      lastDraw = -Infinity;
      lastHud = -Infinity;
    },
    heading: () => selector.heading,
    locked: () => selector.isLocked,
    step: (direction) => selector.step(direction),
    fly: (origin, changed) => {
      if (origin === 'home') {
        enterFreeFlight();
        return;
      }
      menuElement('#inflight').hidden = false;
      // A changed aircraft is already back on the strip; a broken one goes there now.
      if (!changed && flight.crashed) pilot.press('KeyR');
      if (!multiplayer.raceCountdown) pause(false);
    },
    back: (origin) => {
      if (origin === 'flight') {
        menuElement('#inflight').hidden = false;
        return;
      }
      startScreen?.showHome(false);
      menuElement('#home-taller').focus({ preventScroll: true });
    },
    home: (origin) => {
      if (origin === 'flight') leaveTo('home');
      else {
        startScreen?.showHome(false);
        menuElement('#home-taller').focus({ preventScroll: true });
      }
    },
  });
  // On an upright phone the board leaves a free strip for the live aircraft, and the
  // canvas behind it follows the scroll. Elsewhere the strip has no size.
  const board = menuElement('#home .board');
  board.addEventListener('scroll', () => {
    canvas.style.setProperty('--home-scroll', `${-board.scrollTop}px`);
  }, { passive: true });
  const homeStage = (): FreeArea | undefined => {
    const { left, top, width, height } = menuElement('#home-stage').getBoundingClientRect();
    return width > 0 && height > 0 ? { left, top: top + board.scrollTop, width, height } : undefined;
  };
  const tallerPhoto = new GaragePhoto(menuElement('#taller-photo') as HTMLCanvasElement, viewer);
  let wasPaused = false;
  const station = new PilotPanel(viewer,flight,() => {
    menuElement('#inflight').hidden = false;
    pause(wasPaused || document.hidden);
    lastDraw = -Infinity;
  });
  const movePilot = (): void => {
    if (lesson.active || calibration.isOpen || progressPanel.confirming || viewer.inspecting ||
        replay.active || onboarding.isOpen || station.active) return;
    wasPaused = paused;
    pause(true);
    deck.practice(false);
    menus.set('lesson', false);
    menuElement('#inflight').hidden = true;
    station.open();
  };
  deck.bind('pilot-open',movePilot);
  window.addEventListener('resize', () => station.invalidate());
  const parking = new ParkingPanel(() => { lastDraw = -Infinity; }, () => {
    menuElement('#inflight').hidden = false;
    pause(true);
    lastDraw = -Infinity;
  });
  deck.bind('parking-open', () => {
    if (lesson.active || calibration.isOpen || progressPanel.confirming || viewer.inspecting || replay.active) return;
    pause(true);
    deck.practice(false);
    menuElement('#inflight').hidden = true;
    parking.open();
  });
  const intro = new IntroPanel(viewer, host.gamepads, () => {
    if (screen === 'flight') menuElement('#inflight').hidden = false;
    pause(screen !== 'flight' || document.hidden);
    lastDraw = -Infinity;
  });
  const learn = (): void => {
    if (lesson.active || calibration.isOpen || progressPanel.confirming ||
        viewer.inspecting || replay.active || parking.active) return;
    if (screen !== 'flight') enterFlightScreen();
    pause(true);
    deck.practice(false);
    menuElement('#inflight').hidden = true;
    menuElement('#onboarding').hidden = true;
    intro.open(flight.aircraft, registration, false);
  };
  deck.bind('learn-controls', learn);
  deck.bind('learn-again', learn);
  const reposition = (): void => {
    pause(true);
    restartNoticeUntil = 0;
    lastDiagnosis = -Infinity;
    viewer.cameras.setMode(viewer.cameras.mode);
    perf.cancel('reset');
    deck.practice(false);
    history.observe(flight, pilot.brakesOn);
  };
  const landing = new LandingPanel(flight, history);
  const rings = new RingPanel(flight, history);
  const limbo = new LimboPanel(flight, history,
    () => viewer.fields.invalidateObstacles(),
    () => limboAirframeHalfHeight(viewer.airframe.dimensions));
  const balloons = new BalloonPanel(flight, history,
    () => balloonReach(viewer.airframe.dimensions));
  const bag = new BagPanel(flight, history);
  viewer.scene.add(landing.guide.group, rings.guide.group, limbo.bar.group, balloons.view.group, bag.view.group);
  let contestNextAt: number | undefined;
  let contestResumeAt: number | undefined;
  let contestDone = false;
  let limboNextAt: number | undefined;
  let limboResumeAt: number | undefined;
  let limboDone = false;
  const CONTEST_RESTART_PAUSE_MS = 1200;
  const CONTEST_START_PAUSE_MS = 700;
  const LIMBO_NEXT_PAUSE_MS = 1200;
  const LIMBO_START_PAUSE_MS = 700;
  const clearContestPause = (): void => {
    contestNextAt = undefined;
    contestResumeAt = undefined;
  };
  const clearLimboPause = (): void => {
    limboNextAt = undefined;
    limboResumeAt = undefined;
  };
  let countdownEnd: number | undefined;
  let yaUntil: number | undefined;
  const clearCountdown = (): void => {
    countdownEnd = undefined;
    yaUntil = undefined;
    rings.countdown = undefined;
  };
  const missionSpeeds: Record<string, number> = {
    [RANGER_ID]: 13.5,
    [RANGER_850_ID]: 12.4,
    [RANGER_1800_ID]: 16.1,
    [PA18_ID]: 16.1,
    [PA18_V2_ID]: 16.1,
    [J3_ID]: 10.9,
    [T28_ID]: 19.4,
    [EXTRA_ID]: 23.3,
    [F16_ID]: 24.3,
    [MUSTANG_1450_ID]: 19.8,
    [MUSTANG_800_ID]: 13.6,
    [TWIN_OTTER_ID]: 16,
  };
  const missionStart = <T extends { airspeedMs: number }>(start: T): T =>
    missionPlacement(start, flight.aircraft, missionSpeeds[selected.id]);
  const startRings = (course: Circuit): boolean => {
    if (lesson.active) return false;
    clearCountdown();
    clearContestPause();
    clearLimboPause();
    landing.close();
    limbo.close();
    balloons.close();
    bag.close();
    pilot.centre();
    flight.startAt(missionStart(ringStart(selected.id === PA18_V2_ID)));
    pilot.setThrottle(flight.controls.throttle);
    viewer.cameras.setMode('chase');
    reposition();
    rings.start(course);
    lastDraw = -Infinity;
    return true;
  };
  const beginSprint = (): void => {
    if (!startRings('sprint')) return;
    countdownEnd = host.now() + 3000;
    yaUntil = undefined;
    rings.countdown = countdownLabel(3000);
    rings.update();
  };
  for (const kind of ['level', 'slalom'] as const) deck.bind('fly-' + kind, () => { startRings(kind); });
  deck.bind('mission-sprint', beginSprint);
  deck.bind('ring-again', () => {
    const run = rings.practice.run;
    if (!run) return;
    if (run.course === 'sprint') beginSprint();
    else startRings(run.course);
  });
  deck.bind('ring-close', () => {
    clearCountdown();
    rings.close();
  });
  const startTraining = (): void => {
    if (lesson.active) return;
    clearCountdown();
    clearContestPause();
    clearLimboPause();
    rings.close();
    landing.close();
    limbo.close();
    balloons.close();
    bag.close();
    pilot.centre();
    flight.startPractice('final', approach.start);
    pilot.setThrottle(flight.controls.throttle);
    viewer.cameras.setMode('chase');
    reposition();
    landing.start();
    lastDraw = -Infinity;
  };
  const beginContest = (): void => {
    if (lesson.active) return;
    clearContestPause();
    clearCountdown();
    clearLimboPause();
    rings.close();
    landing.close();
    limbo.close();
    balloons.close();
    bag.close();
    pilot.centre();
    flight.startPractice('final', approach.start);
    pilot.setThrottle(flight.controls.throttle);
    pilot.windOn = flight.windOn;
    viewer.cameras.setMode('chase');
    reposition();
    landing.beginContest();
    contestDone = false;
    contestResumeAt = host.now() + CONTEST_START_PAUSE_MS;
    lastDraw = -Infinity;
  };
  const nextContestAttempt = (): void => {
    if (!landing.contest.open || landing.contest.completed) return;
    landing.contest.applyConditions();
    pilot.windOn = flight.windOn;
    pilot.centre();
    flight.startPractice('final', approach.start);
    pilot.setThrottle(flight.controls.throttle);
    viewer.cameras.setMode('chase');
    reposition();
    landing.beginContestAttempt();
    contestResumeAt = host.now() + CONTEST_START_PAUSE_MS;
    lastDraw = -Infinity;
  };
  const beginLimbo = (): void => {
    if (lesson.active) return;
    clearLimboPause();
    clearContestPause();
    clearCountdown();
    landing.close();
    rings.close();
    limbo.close();
    balloons.close();
    bag.close();
    pilot.centre();
    flight.startAt(missionStart(limboStart(selected.id === PA18_V2_ID)));
    pilot.setThrottle(flight.controls.throttle);
    pilot.windOn = flight.windOn;
    viewer.cameras.setMode('chase');
    reposition();
    limbo.start();
    limboDone = false;
    limboResumeAt = host.now() + LIMBO_START_PAUSE_MS;
    lastDraw = -Infinity;
  };
  const nextLimboAttempt = (): void => {
    if (!limbo.practice.run) return;
    pilot.centre();
    flight.startAt(missionStart(limboStart(selected.id === PA18_V2_ID)));
    pilot.setThrottle(flight.controls.throttle);
    pilot.windOn = flight.windOn;
    viewer.cameras.setMode('chase');
    reposition();
    limbo.nextLevel();
    limboResumeAt = host.now() + LIMBO_START_PAUSE_MS;
    lastDraw = -Infinity;
  };
  deck.bind('guided-final', startTraining);
  deck.bind('landing-again', startTraining);
  deck.bind('mission-landing', beginContest);
  deck.bind('contest-again', beginContest);
  deck.bind('landing-close', () => { clearContestPause(); landing.close(); });
  deck.bind('contest-close', () => { clearContestPause(); landing.close(); });
  deck.bind('mission-limbo', beginLimbo);
  deck.bind('limbo-again', beginLimbo);
  deck.bind('limbo-close', () => { clearLimboPause(); limbo.close(); });
  const beginBalloons = (): void => {
    if (lesson.active) return;
    clearLimboPause();
    clearContestPause();
    clearCountdown();
    landing.close();
    rings.close();
    limbo.close();
    balloons.close();
    bag.close();
    pilot.centre();
    flight.startAt(missionStart(balloonStart(selected.id === PA18_V2_ID)));
    pilot.setThrottle(flight.controls.throttle);
    pilot.windOn = flight.windOn;
    viewer.cameras.setMode('chase');
    reposition();
    balloons.start();
    pause(false);
    lastDraw = -Infinity;
  };
  const beginBag = (): void => {
    if (lesson.active) return;
    clearLimboPause();
    clearContestPause();
    clearCountdown();
    landing.close();
    rings.close();
    limbo.close();
    balloons.close();
    bag.close();
    pilot.centre();
    flight.startAt(missionStart(bagStart(selected.id === PA18_V2_ID)));
    pilot.setThrottle(flight.controls.throttle);
    pilot.windOn = flight.windOn;
    viewer.cameras.setMode('chase');
    reposition();
    bag.start();
    pause(false);
    lastDraw = -Infinity;
  };
  deck.bind('mission-balloons', beginBalloons);
  deck.bind('balloon-again', beginBalloons);
  deck.bind('balloon-close', () => balloons.close());
  deck.bind('mission-bag', beginBag);
  deck.bind('bag-again', beginBag);
  deck.bind('bag-close', () => bag.close());
  deck.bind('bag-release', () => { bag.release(); });

  const changeFault = (mode: Exclude<Fault,'armed'>): void => {
    if (lesson.active || calibration.isOpen || flight.crashed) return;
    flight.setEmergency(mode === flight.emergency ? 'normal' : mode);
    history.observe(flight,pilot.brakesOn,true);
    deck.practice(false);
    lastHud = lastDraw = -Infinity;
  };
  for (const mode of ['cut','limited','ailerons','left','right'] as const) {
    deck.bind('fault-' + mode, () => changeFault(mode));
  }
  deck.bind('fault-clear', () => changeFault('normal'));
  deck.bind('glide', () => {
    if (lesson.active || calibration.isOpen) return;
    clearCountdown();
    clearContestPause();
    clearLimboPause();
    landing.close();
    rings.close();
    limbo.close();
    balloons.close();
    bag.close();
    pilot.centre();
    flight.startGlide();
    pilot.setThrottle(flight.commanded.throttle);
    viewer.cameras.setMode('chase');
    reposition();
    lastDraw = -Infinity;
  });

  const rewind = (point?: Checkpoint): void => {
    if (lesson.active || multiplayer.rewindBlocked) return;
    const guided = landing.practice.active;
    const contesting = landing.contest.active && landing.contest.run !== undefined;
    const racing = rings.practice.active;
    const limboing = limbo.practice.active && limbo.practice.run !== undefined;
    const ballooning = balloons.practice.active && balloons.practice.run !== undefined;
    const bagging = bag.practice.active && bag.practice.run !== undefined;
    const sample = history.rewind(flight, point);
    if (!sample) return;
    pilot.restore(sample);
    reposition();
    if (guided || contesting) landing.rewind();
    if (racing) rings.rewind();
    if (limboing) { clearLimboPause(); limbo.rewind(); }
    if (ballooning) balloons.rewind();
    if (bagging) bag.rewind();
  };
  const changeRate = (): void => {
    if (!lesson.active) slow = !slow;
  };
  const switchLights = (): void => {
    if (lesson.active) return;
    if (viewer.hasLights) viewer.lightsOn = !viewer.lightsOn;
    deck.notify(!viewer.hasLights ? 'Este avión no tiene luces' : viewer.lightsOn ? 'Luces encendidas' : 'Luces apagadas', host.now());
    lastDraw = lastHud = -Infinity;
  };
  deck.bind('lights', switchLights);
  const switchGear = (): void => {
    if (flight.crashed) return;
    const { aircraft, state } = flight;
    if (!hasRetracts(aircraft)) return deck.notify('El tren de este avión es fijo', host.now());
    // Down is always allowed. Up waits for the wheels to be off the ground.
    if (!pilot.gearUp && !canRetract(aircraft, state)) return deck.notify('En tierra el tren no se recoge', host.now());
    pilot.gearUp = !pilot.gearUp;
    lastHud = -Infinity;
  };
  deck.bind('gear', switchGear);
  const keyboardLocked = (): boolean => lesson.active || pilot.gamepadActive || deck.touch;
  let muted = false;
  let economy = false;
  const mute = (): void => {
    muted = !muted;
    menuElement('#mute').setAttribute('aria-pressed', String(muted));
    if (muted) audio.reset();
  };
  const precision = (): void => {
    if (!keyboardLocked()) pilot.setPrecision(!pilot.precision);
  };
  deck.bind('mute', mute);
  const volume = new VolumeChoice();
  const volumeSlider = menuElement('#volume') as HTMLInputElement;
  const showVolume = (): void => {
    volumeSlider.value = String(volume.percent);
    menuElement('#volume-value').textContent = `${volume.percent} %`;
    audio.setVolume(volume.gain);
  };
  volumeSlider.addEventListener('input', () => { volume.set(Number(volumeSlider.value)); showVolume(); });
  // Left focused, the slider would take the arrows from the elevator.
  volumeSlider.addEventListener('change', () => volumeSlider.blur());
  showVolume();
  deck.bind('precision', precision);
  deck.bind('economy', () => {
    economy = !economy;
    menuElement('#economy').setAttribute('aria-pressed', String(economy));
    viewer.setEconomy(economy);
    resize();
  });
  const flooding = new FloodingOption();
  /** Only the pilot's own free flight: the school, the lessons and the rooms never stop an engine. */
  const syncFlooding = (): void => {
    const forced = lesson.active || multiplayer.connected || loan.active;
    const button = menuElement('#nitro-flooding') as HTMLButtonElement;
    button.disabled = forced;
    charge.disabled = forced;
    button.setAttribute('aria-pressed', String(flooding.on && !forced));
    flight.setFlooding(flooding.on && !forced);
  };
  deck.bind('nitro-flooding', () => {
    flooding.toggle();
    syncFlooding();
  });
  deck.bind('quick-finish', () => { if (lesson.active) lesson.finish(); });
  deck.bindTouch('pause', () => pause(!paused));
  deck.bind('slow', changeRate);
  deck.bind('rewind', rewind);
  const stock = (): boolean => configurationEntryOf(flight.aircraft)?.configuration.id === DEFAULT_CONFIGURATION_ID;
  const replay = new ReplayPanel(viewer, () => host.dateStamp(), (point, demo) => {
    if (demo) {
      if (point) {
        loan.take();
        clearLimboPause();
        landing.close();
        rings.close();
        limbo.close();
        balloons.close();
        bag.close();
        flight.restore(point);
        pilot.restore(point);
        viewer.cameras.setMode('chase');
        reposition();
        if (demo.rings) rings.start(demo.rings.course, demo.rings);
      } else if (!stock()) viewer.setAircraft(flight.aircraft);
    } else if (point) rewind(point);
    pause(true);
    lastDraw = -Infinity;
    if (demo) menuElement('#practice-toggle').blur();
    else menuElement('#review').blur();
  });
  const review = (atContact = false): void => {
    if (lesson.active || calibration.isOpen || progressPanel.confirming || viewer.inspecting) return;
    const frames = history.replay(flight, pilot.brakesOn);
    if (frames.length < 2) return;
    pause(true);
    deck.practice(false);
    landing.guide.show(undefined);
    rings.guide.hide();
    balloons.close();
    bag.close();
    perf.cancel('reset');
    const report = landing.practice.reviewable ? landing.practice.report : undefined;
    replay.open(frames, selected.id, configurationEntryOf(flight.aircraft)?.configuration.id ?? 'serie',
      { report, atContact, rings: rings.practice.active ? rings.practice.run : undefined });
  };
  deck.bind('review', review);
  deck.bind('landing-review', () => review(true));
  deck.bind('ring-review', review);
  deck.bind('open-replay', review);
  const example = (kind: Example): void => {
    if (lesson.active || calibration.isOpen || progressPanel.confirming || viewer.inspecting || replay.active) return;
    pause(true);
    deck.practice(false);
    landing.guide.show(undefined);
    rings.guide.hide();
    balloons.close();
    bag.close();
    perf.cancel('reset');
    const demo = flyExample(kind);
    const base = defaultAircraft();
    if (!stock()) viewer.setAircraft(base.aircraft);
    replay.open(demo.frames, base.id, DEFAULT_CONFIGURATION_ID, { demo });
  };
  for (const kind of ['landing', 'loop', 'roll', 'slalom'] as const) deck.bind('demo-' + kind, () => example(kind));
  const practice = new PracticePanel(flight, setWind, mode => {
    viewer.cameras.setMode(mode);
    lastDraw = -Infinity;
  }, () => lesson.active);
  let autoFrame = true;
  const toggleScope = (): void => {
    if (lesson.active) return;
    observer.enabled = !observer.enabled;
    menuElement('#scope-toggle').setAttribute('aria-pressed', String(observer.enabled));
    lastDraw = -Infinity;
  };
  deck.bind('scope-toggle', toggleScope);
  deck.bind('practice-dismiss', () => deck.practice(false));
  deck.bind('ground-frame', () => {
    if (lesson.active) return;
    viewer.keepGround = !viewer.keepGround;
    menuElement('#ground-frame').setAttribute('aria-pressed', String(viewer.keepGround));
    lastDraw = -Infinity;
  });
  deck.bind('auto-frame', () => {
    if (lesson.active) return;
    autoFrame = !autoFrame;
    menuElement('#auto-frame').setAttribute('aria-pressed', String(autoFrame));
    lastDraw = -Infinity;
  });
  window.addEventListener('resize', () => replay.invalidate());
  deck.bind('camera', () => { if (!lesson.active) viewer.cycleCamera(); });
  const toRunway = (): void => {
    if (!lesson.active) pilot.press('KeyR');
    deck.practice(false);
  };
  deck.bind('runway', toRunway);
  deck.bindTouch('respawn', toRunway);
  for (const [id, placement] of [['cruise', cruise.start], ['final', approach.start]] as const) {
    deck.bind(id, () => {
      if (lesson.active) return;
      pilot.centre();
      flight.startPractice(id, placement);
      pilot.setThrottle(flight.controls.throttle);
      reposition();
    });
  }
  deck.bind('ground-effect', () => {
    if (lesson.active) return;
    flight.wingAboveCg = flight.wingAboveCg === undefined ? viewer.airframe.dimensions.wing.midPlaneY : undefined;
    lastHud = -Infinity;
  });
  deck.bind('wind', () => { if (!lesson.active) setWind(!flight.windOn); });
  for (const [id, code] of [['brake', 'KeyB'], ['flap', 'KeyF']] as const) {
    deck.bind(id, () => { pilot.press(code); pilot.release(code); });
  }
  const closeFlightOverlays = (): void => {
    flightMenu?.close();
    ringsChoice?.close();
    if (replay.active) menuElement('#replay-close').click();
    if (intro.active) menuElement('#intro-close').click();
    if (station.active) menuElement('#pilot-cancel').click();
    if (parking.active) menuElement('#parking-close').click();
    if (viewer.inspecting) hangar.close();
    if (calibration.isOpen) panel.cancel();
  };

  const closeMissions = (): void => {
    clearCountdown();
    clearContestPause();
    clearLimboPause();
    landing.close();
    rings.close();
    limbo.close();
    balloons.close();
    bag.close();
    contestDone = false;
    limboDone = false;
  };

  const leaveTo = (target: 'home' | 'activities'): void => {
    leaveFlight({
      closeOverlays: closeFlightOverlays,
      lessonActive: () => lesson.active,
      abortLesson: () => lesson.abort(),
      selectPractice: () => {
        if (lesson.selectedId !== PRACTICE_ID) lesson.select(PRACTICE_ID);
      },
      closeMissions,
      leaveRoom: () => {
        leaveRoom();
        loan.giveBack();
      },
      resetFlight: () => {
        releaseKeys();
        keyboard.feel.release();
        keyboard.feel.setTrim(0);
        pilot.centre();
        flight.reset();
        history.observe(flight, pilot.brakesOn);
        audio.reset();
        viewer.smoke.reset();
        perf.cancel('reset');
        viewer.cameras.setMode('chase');
      },
      resetPause: () => {
        slow = false;
        pause(false);
        paused = false;
        previous = host.now();
        clock.reset();
        lastDraw = -Infinity;
        lastHud = -Infinity;
        lastDiagnosis = -Infinity;
        deck.practice(false);
        menus.set('lesson', false);
      },
      preview: (enabled) => {
        viewer.preview = enabled;
        lastDraw = -Infinity;
      },
    }, target);
    screen = target;
    menuElement('#inflight').hidden = true;
    if (target === 'home') startScreen?.showHome();
    else startScreen?.showActivities(startScreen?.section ?? 'training');
  };

  const enterFreeFlight = (): void => {
    enterFlightScreen();
    pilot.centre();
    flight.reset();
    pilot.setThrottle(flight.controls.throttle);
    viewer.cameras.setMode('chase');
    history.observe(flight, pilot.brakesOn);
    pause(false);
    lastDraw = -Infinity;
    lastHud = -Infinity;
    lastDiagnosis = -Infinity;
    void keeper.load().then(() => { if (guidePlace() === 'flight') guide.freeFlight(); });
  };

  // --- the tutorials ------------------------------------------------------------
  /** Where a tutorial may run: never in a room, a race, a lesson, a mission or a replay. */
  const guidePlace = (): Place | undefined => {
    if (multiplayer.connected || !menuElement('#lobbies').hidden || editor.active) return undefined;
    if (viewer.inspecting) return 'garage';
    if (intro.active || station.active || parking.active || replay.active) return undefined;
    if (screen !== 'flight') return startScreen?.screen;
    return lesson.active || landing.practice.run || landing.contest.open || rings.practice.run || limbo.practice.run
      || balloons.practice.run || bag.practice.run ? undefined : 'flight';
  };
  const onScreen = (target: string): Element | undefined => {
    const found = document.querySelector(target);
    return found?.checkVisibility() && found.getBoundingClientRect().height > 4 ? found : undefined;
  };
  const measure = (target: string): Box | undefined => {
    const { innerWidth, innerHeight } = window;
    if (target === AIRCRAFT_TARGET) {
      return aircraftBox(flight.state, viewer.airframe.dimensions.wing.span, viewer.cameras.camera, innerWidth, innerHeight);
    }
    const rect = onScreen(target)?.getBoundingClientRect();
    if (!rect) return undefined;
    const left = Math.max(0, rect.left), top = Math.max(0, rect.top);
    const width = Math.min(innerWidth, rect.right) - left, height = Math.min(innerHeight, rect.bottom) - top;
    return width > 0 && height > 0 ? { left, top, width, height } : undefined;
  };
  const balloonView = new BalloonView({
    measure,
    avoid: () => {
      if (viewer.inspecting) {
        const stage = measure('#garage-stage');
        return stage ? [{ ...stage, left: stage.left + stage.width * .22, width: stage.width * .56 }] : [];
      }
      if (screen !== 'flight') return [];
      return [AIRCRAFT_TARGET, '#left-stick', '#right-stick', '#flight-bar', '#banner'].map(measure).filter(box => box !== undefined);
    },
    reveal: (target) => { if (target !== AIRCRAFT_TARGET) onScreen(target)?.scrollIntoView({ block: 'center', inline: 'nearest' }); },
  });
  let lentByGuide = false;
  const guide: Guide = new Guide({
    place: guidePlace,
    covered: () => !menuElement('#starts').hidden || !!flightMenu?.isOpen || !!ringsChoice?.isOpen || calibration.isOpen
      || onboarding.isOpen || (screen === 'flight' && menus.isOpen('lesson')),
    control: () => pilot.gamepadActive ? 'console' : deck.touch ? 'touch' : 'keyboard',
    small: () => Math.min(window.innerWidth, window.innerHeight) < 600 || window.innerWidth < 960,
    available: (targets) => {
      if (targets.some(onScreen)) return true;
      if (hudStrip.expanded || screen !== 'flight') return false;
      hudStrip.set(true);
      const found = targets.some(onScreen);
      hudStrip.set(false);
      return found;
    },
    firstTimer: () => keeper.progress.lessons.length === 0 && !keeper.storedUnreadable,
    hardAircraft: () => !EASY_AIRCRAFT.has(selected.id),
    get drawer() { return hudStrip.expanded; },
    set drawer(open: boolean) { hudStrip.set(open); },
    goTo: (place) => {
      deck.practice(false);
      if (place === 'garage') hangar.open('flight');
      else if (place === 'activities') leaveTo('activities');
      else {
        closeMissions();
        menus.set('lesson', false);
      }
    },
    landing: startTraining,
    lendRanger: () => { if (!loan.active) { loan.take(); lentByGuide = loan.active; } },
    giveBack: () => {
      if (!lentByGuide || !loan.active) return;
      lentByGuide = false;
      loan.giveBack();
      deck.notify('De vuelta en la pista con tu avión', host.now());
    },
  }, {
    flight,
    controls: () => pilot.controls(),
    setThrottle: (position) => pilot.setThrottle(position),
    put: (place, throttle) => {
      pilot.centre();
      place(flight);
      pilot.setThrottle(throttle ?? flight.controls.throttle);
      restartNoticeUntil = 0;
      lastDiagnosis = lastDraw = -Infinity;
      clock.reset();
      viewer.cameras.setMode(viewer.cameras.mode);
      perf.cancel('reset');
      audio.reset();
      history.observe(flight, pilot.brakesOn);
    },
    get paused() { return paused; },
    set paused(value: boolean) {
      if (value) {
        pause(true);
        return;
      }
      // The key or the stick that ends the pause is already the pilot's.
      paused = false;
      previous = host.now();
      clock.reset();
      lastHud = -Infinity;
    },
    get soft() { return pilot.precision; },
    set soft(on: boolean) {
      pilot.setPrecision(on);
      deck.sticks.gain = on ? .6 : 1;
    },
    get wind() { return flight.windOn; },
    set wind(on: boolean) { setWind(on); },
    get camera() { return viewer.cameras.mode; },
    set camera(mode) { viewer.cameras.setMode(mode); lastDraw = -Infinity; },
    get offerReturn() { return deck.offerReturn; },
    set offerReturn(on: boolean) { deck.offerReturn = on; },
    get stranded() { return deck.stranded; },
    pilotSpot: () => viewer.fields.pilotSpot,
  }, balloonView, new TutorialMemory());
  const waitForFreeFlight = (): void => deck.notify('Los tutoriales te esperan en el vuelo libre', host.now());
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-tutorial]')) {
    button.addEventListener('click', () => {
      button.blur();
      if (lesson.active || multiplayer.connected) return waitForFreeFlight();
      guide.start(button.dataset.tutorial as TutorialId | 'landing');
    });
  }
  deck.bindTouch('flight-help', () => {
    if (guide.active) return;
    if (guidePlace() === 'flight') guide.start('menus');
    else waitForFreeFlight();
  });
  // A mission or a lesson chosen halfway starts with the pilot's own wind and aircraft, so the tutorial
  // gives them back before the button does its work.
  document.addEventListener('click', (event) => {
    if (guide.id !== undefined && event.target instanceof Element
      && event.target.closest('#starts .mission:not([data-tutorial]), #menu-lesson button')) guide.stop();
  }, true);

  const launchRing = (kind: 'level' | 'slalom'): void => {
    enterFlightScreen();
    menuElement(kind === 'level' ? '#fly-level' : '#fly-slalom').click();
  };

  const launchActivity = (id: ActivityId): void => {
    if (requiresRanger(activityById(id))) loan.take();
    if (id === 'rings') {
      ringsChoice?.open();
      return;
    }
    if (id === 'multiplayer-race') {
      menuElement('#online-mode').click();
      return;
    }
    enterFlightScreen();
    const click = (selectorId: string): void => { menuElement(selectorId).click(); };
    switch (id) {
      case 'learn-controls': click('#learn-controls'); break;
      case 'lessons':
        pause(false);
        deck.practice(false);
        menus.set('lesson', true);
        break;
      case 'school':
        pause(false);
        practice.openPane('school');
        deck.practice(true);
        break;
      case 'guided-landing': click('#guided-final'); break;
      case 'emergencies': click('#glide'); break;
      case 'limbo': click('#mission-limbo'); break;
      case 'balloons': click('#mission-balloons'); break;
      case 'bag': click('#mission-bag'); break;
      case 'sprint': click('#mission-sprint'); break;
      case 'landing-contest': click('#mission-landing'); break;
    }
  };

  ringsChoice = new RingsChoice(
    () => { launchRing('level'); },
    () => { launchRing('slalom'); },
  );

  const openFlightMenu = (): void => {
    if (screen !== 'flight' || viewer.inspecting || replay.active) return;
    pause(true);
    flightMenu?.open({
      runway: lesson.active,
      aircraft: lesson.active || multiplayer.connected,
    });
  };

  flightMenu = new FlightMenu({
    onContinue: () => {
      flightMenu?.close();
      if (!document.hidden) pause(false);
      lastDraw = -Infinity;
    },
    onRunway: () => {
      flightMenu?.close();
      if (lesson.active) return;
      menuElement('#runway').click();
      deck.practice(false);
    },
    onChangeAircraft: () => {
      flightMenu?.close();
      if (lesson.active || multiplayer.connected) return;
      hangar.open('flight');
    },
    onActivities: () => {
      flightMenu?.close();
      leaveTo('activities');
    },
    onHome: () => {
      flightMenu?.close();
      leaveTo('home');
    },
  });

  const menuButton = menuElement('#menu-open') as HTMLButtonElement;
  menuButton.addEventListener('mousedown', (event) => event.preventDefault());
  menuButton.addEventListener('click', () => {
    menuButton.blur();
    openFlightMenu();
  });

  startScreen = new StartScreen({
    onFreeFlight: enterFreeFlight,
    onOpenHangar: () => {
      hangar.open('home');
    },
    onOpenControl: () => {
      menuElement('#onboarding').inert = false;
      onboarding.open();
      onboardingPanel.render();
      onboardingPanel.focusCurrent();
    },
    onActivity: launchActivity,
  });
  startScreen.showHome();

  window.addEventListener('blur', () => {
    releaseKeys();
    if (intro.active) intro.release();
    if (station.active) station.release();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && intro.active) intro.release();
    if (document.hidden && station.active) {
      station.release();
      wasPaused = true;
    }
    if (document.hidden && screen === 'flight' && !onboarding.isOpen) {
      pause(true);
      replay.pause();
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement && drawer.contains(event.target) && event.code === 'Space') return;
    if (guide.handleKey(event.code)) { event.preventDefault(); return; }
    if (hudStrip.expanded && event.key === 'Escape') { hudStrip.set(false); return; }
    // Before the repeat check, because a held key is still a gesture and this is
    // idempotent: the graph is built once and only a suspended context resumes.
    audio.unlock();
    if (editor.active) return editor.handleKey(event);
    if (multiplayer.handleKey(event)) return;
    if (multiplayer.raceCountdown) return;
    if (flightMenu?.isOpen) {
      if (event.code === 'Escape') {
        event.preventDefault();
        flightMenu.close();
        if (!document.hidden) pause(false);
        lastDraw = -Infinity;
      } else if (event.code === 'Tab') {
        cycleDialogFocus(menuElement('#flight-menu'), event);
      }
      return;
    }
    if (ringsChoice?.isOpen) {
      if (event.code === 'Escape') {
        event.preventDefault();
        ringsChoice.close();
      } else if (event.code === 'Tab') {
        cycleDialogFocus(menuElement('#rings-choice'), event);
      }
      return;
    }
    if (intro.active) {
      intro.key(event);
      return;
    }
    if (station.active) {
      station.key(event);
      return;
    }
    if (event.repeat) {
      return;
    }
    if (parking.active) {
      parking.key(event);
      return;
    }
    // The device choice answers first while it is on screen (M10, T2): the arrows walk its
    // three buttons, Enter, Space and Escape answer it, and every other key is reported as
    // inert — the panel owns the keyboard, so a flight key cannot also move a surface
    // behind it. Once it is closed it reports nothing and the keys are the flight's again,
    // unaltered.
    if (onboardingPanel.handleKey(event.key, event.shiftKey)) {
      if (
        event.key.startsWith('Arrow') ||
        event.key === ' ' ||
        event.key === 'Enter' ||
        event.key === 'Tab'
      ) {
        event.preventDefault();
      }
      return;
    }
    if (viewer.inspecting) {
      hangar.key(event);
      return;
    }
    if (event.code === 'KeyE' && !event.ctrlKey && !event.altKey && !event.metaKey &&
        !(event.target instanceof Element && event.target.closest('input, select, textarea'))) {
      learn();
      return;
    }
    if (screen !== 'flight') return;
    // `Esc` closes the import confirmation and changes nothing (M9, T5). With no confirmation open
    // it falls through to the flight exactly as before.
    if (replay.active) {
      replay.key(event);
      return;
    }
    if (calibration.isOpen && event.code === 'Escape') {
      event.preventDefault();
      panel.cancel();
      return;
    }
    if (event.code === 'KeyH' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      hangar.open('flight');
      return;
    }
    if (progressPanel.handleKey(event.code)) {
      event.preventDefault();
      return;
    }
    if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (!keyboardLocked() && !calibration.isOpen && keyboard.feel.shortcut(event.code, value => pilot.setThrottle(value))) {
      event.preventDefault();
      return;
    }
    if (event.code === 'Space') {
      if (event.target instanceof Element && event.target.closest('button, summary, input, select')) return;
      event.preventDefault();
      if (!flight.crashed) pause(!paused);
      return;
    }
    if (event.code === 'KeyY') return changeFault(flight.emergency === 'normal' ? 'cut' : 'normal');
    if (event.code === 'KeyK') return movePilot();
    if (event.code === 'KeyL') return review();
    if (event.code === 'KeyO') return toggleScope();
    if (event.code === 'KeyJ' && !lesson.active) {
      viewer.cameras.setMode(viewer.cameras.mode === 'pilot-station' ? 'chase' : 'pilot-station');
      lastDraw = -Infinity;
      return;
    }
    if (event.code === 'KeyZ') return rewind();
    if (event.code === 'KeyV') return precision();
    if (event.code === 'KeyU') return mute();
    if (event.code === 'KeyX') return changeRate();
    if (event.code === 'Escape') {
      deck.practice(false);
      if (menus.isOpen('lesson')) {
        menus.set('lesson', false);
        lessonGoesOn();
      }
    }
    if (lesson.active && lockedDuringAttempt(event.code)) {
      return;
    }
    if (event.code === LIGHTS_KEY) return switchLights();
    if (event.code === GEAR_KEY) return switchGear();
    if (event.code === BAG_KEY && bag.release()) return;
    if (event.code === CAMERA_KEY) {
      viewer.cycleCamera();
      return;
    }
    if (event.code === AIRCRAFT_KEY) {
      // The garage is the one place that changes the aircraft. A room keeps the one the pilot came in with.
      if (!multiplayer.connected) hangar.open('flight');
      return;
    }
    if (event.code === PERF_KEY) {
      // P is not a flight control — it is not in `KEY_ACTIONS` and the pilot never
      // sees it — so it is handled here, before the stick is handed anything.
      perf.start(host.now(), selected.label, {
        cssWidth: window.innerWidth,
        cssHeight: window.innerHeight,
        bufferWidth: canvas.width,
        bufferHeight: canvas.height,
      });
      return;
    }
    if (event.code === CALIBRATION_KEY) {
      if (!calibration.isOpen) {
        menus.set('lesson', false);
      }
      // `I` is not a flight control either: it opens or closes the calibration panel
      // and the pilot never sees the key. The panel is opened on the pads the flight
      // is about to poll, so its first paint already names the device.
      panel.toggle(readGamepads(host.gamepads));
      return;
    }
    pilot.press(event.code);
    if (pilot.windOn !== flight.windOn) {
      flight.setWind(pilot.windOn);
    }
    // Arrow keys scroll the page otherwise, and a flying page is not a document.
    if (event.code.startsWith('Arrow') || event.code === 'Space') {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    if (intro.active) return intro.release(event.code);
    if (station.active) return station.release(event.code);
    pilot.release(event.code);
  });

  // --- the free camera's mouse ------------------------------------------------
  // Left button orbits, right button pans, the wheel zooms. Every gesture is
  // reported as a delta in pixels (the wheel as notches), which is all that
  // `CameraRig` knows how to take.
  let dragButton = NO_DRAG;
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener('mousedown', (event) => {
    if (viewer.inspecting || viewer.cameras.mode !== 'free' || (event.button !== 0 && event.button !== 2)) {
      return;
    }
    dragButton = event.button;
    lastX = event.clientX;
    lastY = event.clientY;
    // No text selection from the left button, no menu from the right.
    event.preventDefault();
  });

  canvas.addEventListener('mousemove', (event) => {
    if (dragButton === NO_DRAG) {
      return;
    }
    if (viewer.inspecting || viewer.cameras.mode !== 'free') {
      // `C` mid-drag: drop the gesture rather than hand it to another view.
      dragButton = NO_DRAG;
      return;
    }
    const deltaX = event.clientX - lastX;
    const deltaY = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    if (dragButton === 0) {
      viewer.cameras.orbitDrag(deltaX, deltaY);
    } else {
      // The pan scale is derived from the viewport height the camera's aspect uses.
      viewer.cameras.orbitPan(deltaX, deltaY, window.innerHeight);
    }
    event.preventDefault();
  });

  window.addEventListener('mouseup', (event) => {
    if (event.button === dragButton) {
      dragButton = NO_DRAG;
    }
  });

  canvas.addEventListener(
    'wheel',
    (event) => {
      if (viewer.inspecting || viewer.cameras.mode !== 'free') {
        return;
      }
      // A flying page must not scroll under the model.
      event.preventDefault();
      const pixels =
        event.deltaMode === event.DOM_DELTA_LINE
          ? event.deltaY * WHEEL_LINE_PIXELS
          : event.deltaMode === event.DOM_DELTA_PAGE
            ? event.deltaY * window.innerHeight
            : event.deltaY;
      // The wheel's forward roll comes towards the focus, one notch at a time.
      viewer.cameras.orbitZoom(-pixels / WHEEL_NOTCH_PIXELS);
    },
    // Without this, Chrome treats a wheel listener on a canvas as passive and
    // `preventDefault` is a no-op.
    { passive: false },
  );

  canvas.addEventListener('contextmenu', (event) => {
    // The right button is the pan gesture; the menu would steal the drag.
    event.preventDefault();
  });

  const syncContest = (now: number): void => {
    const contest = landing.contest;
    if (!contest.open) {
      clearContestPause();
      contestDone = false;
      return;
    }
    if (lesson.active || !contest.active) {
      clearContestPause();
      contestDone = false;
      landing.close();
      return;
    }
    if (contest.completed) {
      if (!contestDone) {
        contestDone = true;
        clearContestPause();
        pause(true);
        landing.update();
      }
      return;
    }
    if (!contest.run && contestNextAt === undefined && contestResumeAt === undefined) {
      pause(true);
      contestNextAt = now + CONTEST_RESTART_PAUSE_MS;
      landing.update();
      return;
    }
    if (contestResumeAt !== undefined && now >= contestResumeAt) {
      contestResumeAt = undefined;
      if (contest.run) {
        pause(false);
        landing.update();
      }
    }
    if (contestNextAt !== undefined && now >= contestNextAt) {
      contestNextAt = undefined;
      nextContestAttempt();
    }
  };

  const syncLimbo = (now: number): void => {
    const practice = limbo.practice;
    if (!practice.run) {
      clearLimboPause();
      limboDone = false;
      return;
    }
    if (lesson.active || !practice.active) {
      clearLimboPause();
      limboDone = false;
      limbo.close();
      return;
    }
    if (flight.crashed || practice.run.done) {
      if (!limboDone) {
        limboDone = true;
        clearLimboPause();
        pause(true);
        limbo.update();
      }
      return;
    }
    limboDone = false;
    if (practice.awaitingNext) {
      if (limboNextAt === undefined && limboResumeAt === undefined) {
        pause(true);
        limboNextAt = now + LIMBO_NEXT_PAUSE_MS;
        limbo.update();
      }
      if (limboNextAt !== undefined && now >= limboNextAt) {
        limboNextAt = undefined;
        nextLimboAttempt();
      }
      return;
    }
    if (limboResumeAt !== undefined && now >= limboResumeAt) {
      limboResumeAt = undefined;
      pause(false);
      limbo.update();
    }
  };

  const clock = new FixedStepClock();
  let lastHud = Number.NEGATIVE_INFINITY;
  let lastDiagnosis = Number.NEGATIVE_INFINITY;
  // The findings of the last evaluation, kept between HUD ticks so the rows do not change
  // between two readings of a buffer that has not moved.
  let diagnosis: readonly Finding[] = [];

  const frame = (): void => {
    const now = host.now();
    const ringsActive = rings.practice.run !== undefined && rings.practice.active;
    if (countdownEnd !== undefined) {
      if (!ringsActive) clearCountdown();
      else if (!paused) {
        clearCountdown();
        rings.update();
      } else if (now >= countdownEnd) {
        countdownEnd = undefined;
        yaUntil = now + 1000;
        rings.countdown = '¡Ya!';
        pause(false);
        rings.update();
      } else {
        const label = countdownLabel(countdownEnd - now);
        if (rings.countdown !== label) {
          rings.countdown = label;
          rings.update();
        }
      }
    }
    if (yaUntil !== undefined) {
      if (now >= yaUntil || !ringsActive) {
        yaUntil = undefined;
        rings.countdown = undefined;
        if (rings.practice.run) rings.update();
      } else if (rings.countdown !== '¡Ya!') {
        rings.countdown = '¡Ya!';
        rings.update();
      }
    }
    multiplayer.tick(now, screen === 'flight' && !onboarding.isOpen && !viewer.inspecting &&
      !replay.active && !intro.active && !station.active && !parking.active);
    lentByGuide &&= loan.active;
    guide.frame(now);
    balloonView.track();
    const running = !paused && screen === 'flight' && !onboarding.isOpen && !document.hidden && !replay.active &&
      !viewer.inspecting;
    const wallSeconds = (now - previous) / 1000;
    const elapsed = running ? Math.min(MAX_FRAME_SECONDS, wallSeconds) * (slow ? 0.5 : 1) : 0;
    previous = now;

    if (intro.active) {
      if (!document.hidden) intro.draw(Math.min(MAX_FRAME_SECONDS,Math.max(0,wallSeconds)));
    } else if (station.active) {
      if (!document.hidden) station.draw(Math.min(.1,Math.max(0,wallSeconds)));
    } else if (parking.active) {
      if (!document.hidden && now - lastDraw >= 150) {
        parking.draw(viewer, flight);
        lastDraw = now;
      }
    } else {
      // The sampler is fed the timestamp this frame already read, before the frame
      // does any work: it measures the interval between consecutive frames, not the
      // clamped `elapsed` the physics is handed.
      perf.sample(now);

      // One snapshot of the pads per frame, adopted before the fixed steps: every step
      // below reads this same one, so the device cannot change halfway through a
      // frame's worth of physics. Polling here rather than inside the step is what
      // keeps a console's ratchet on the physics clock instead of the frame rate.
      const pads = readGamepads(host.gamepads);
      const automatic = calibration.isOpen ? undefined : autoProfile.choose(pads, registration);
      if (automatic) adoptRegistration(automatic);
      pilot.pollGamepads(withDeadzone(pads,
        registration?.profile.name === XBOX_PROFILE_NAME ? registration.padId : undefined));
      const keyboardOnly = !keyboardLocked();
      pilot.keyboard = keyboardOnly ? keyboard.feel : undefined;
      if (!keyboardOnly) {
        keyboard.feel.release();
        keyboard.feel.setTrim(0);
      }

      if (!lesson.active) history.observe(flight, pilot.brakesOn);
      clock.advance(elapsed, () => {
        if (flight.crashed) return;
        pilot.tick(FIXED_STEP_SECONDS);
        flight.controls = guide.steer(pilot.controls());
        flight.brakes = pilot.brakes;
        flight.stepOnce();
        if (flight.crashed) {
          audio.reset();
          hudStrip.set(false); // The drawer would cover the way back.
        }
        if (!lesson.active) {
          multiplayer.observeRace();
          const contact = landing.practice.observe();
          const crossing = rings.practice.observe();
          const limboCrossing = limbo.practice.observe();
          const balloonPop = balloons.observe(now);
          const bagLanding = bag.observe(now);
          history.observe(flight, pilot.brakesOn, contact || crossing || limboCrossing || balloonPop || bagLanding);
        }
        lesson.observe();
      });

      if (pilot.takeReset()) {
        if (!lesson.active) {
          if (limbo.practice.run) {
            beginLimbo();
          } else if (balloons.practice.run) {
            beginBalloons();
          } else if (bag.practice.run) {
            beginBag();
          } else if (landing.contest.open) {
            beginContest();
          } else {
            flight.reset();
            pause(false);
            viewer.cameras.setMode(viewer.cameras.mode);
            lastDiagnosis = -Infinity;
            history.observe(flight, false);
            restartNoticeUntil = now + RESTART_NOTICE_MS;
            pilot.centre();
            // `R` is not a transient: the flight is back on the strip at rest, so the
            // sound is at rest on this frame rather than spooling down over eighty ms.
            audio.reset();
            // And a measurement in flight is measuring a flight that no longer exists.
            perf.cancel('reset');
          }
        }
      }
      if (landing.contest.open && !replay.active) syncContest(now);
      if (limbo.practice.run && !replay.active) syncLimbo(now);
      if (pilot.windOn !== flight.windOn) {
        flight.setWind(pilot.windOn);
      }

      // One reading per frame, shared by the sound and the HUD: the airspeed the
      // owner hears is the airspeed the instruments show, derived once.
      const readings = flight.readings();

      if ((landing.practice.run || landing.contest.open) && !replay.active) {
        const landingActive = landing.practice.run !== undefined
          ? landing.practice.active : landing.contest.active;
        if (lesson.active || !landingActive) landing.close();
        else if (now - lastHud >= HUD_PERIOD_MS) landing.update();
      }
      if (rings.practice.run && !replay.active) {
        if (lesson.active || !rings.practice.active) rings.close();
        else if (now - lastHud >= HUD_PERIOD_MS) rings.update();
      }
      if (limbo.practice.run && !replay.active) {
        if (lesson.active || !limbo.practice.active) { clearLimboPause(); limbo.close(); }
        else if (now - lastHud >= HUD_PERIOD_MS) limbo.update();
      }
      if (balloons.practice.run && !replay.active) {
        if (lesson.active || !balloons.practice.active) balloons.close();
        else if (now - lastHud >= HUD_PERIOD_MS) balloons.update();
      }
      if (bag.practice.run && !replay.active) {
        if (lesson.active || !bag.practice.active) bag.close();
        else if (now - lastHud >= HUD_PERIOD_MS) bag.update();
      }
      balloons.animate(now);
      bag.animate(now);

      // The model is placed from the core's state every frame; real time only drives
      // the propeller and the wheels, so it is clamped as the physics clock clamps it.
      // Keep polling devices while idle, but avoid rendering a motionless scene
      // at full frame rate. Free-camera drags still repaint immediately.
      if (replay.active) {
        replay.draw(document.hidden ? 0 : Math.max(0, Math.min(wallSeconds, MAX_FRAME_SECONDS)));
      } else if ((running && (!flight.crashed || viewer.falling || multiplayer.connected)) || viewer.cameras.mode === 'free' || now - lastDraw >= 150) {
        lastDraw = now;
        viewer.autoFrame = autoFrame && !lesson.active;
        multiplayer.draw(now);
        if (viewer.inspecting) hangar.frame(wallSeconds);
        else if (screen === 'home') {
          tallerPhoto.refresh(flight.aircraft, multiplayer.paint);
          viewer.previewArea = homeStage();
        } else viewer.previewArea = undefined;
        viewer.render(
          flight.state,
          Math.min(Math.max(elapsed, 0), MAX_FRAME_SECONDS),
          flight.controls,
          flight.damage,
        );
        multiplayer.labels();
        observer.draw(flight.state, !lesson.active && !economy && !deck.touch && !calibration.isOpen);
      }

      // With the propeller gone only the wind remains. Otherwise use the engine's own lever,
      // the one the drawn propeller turns at, and the air-relative speed above. The adapter
      // clamps a stalled frame itself.
      //
      // Its loudness follows the listener too, and the listener is the point the
      // render above has just attributed to this view — so the distance is read
      // *after* it, and read once into a named number. It changes no input of the
      // flight: it is a measurement of where the picture is seen from.
      const listenerDistance = viewer.cameras.listenerDistanceTo(flight.state);
      const lever = propellerLever(flight, readings.airspeed, flight.propellerLost);
      if (!flight.crashed && running && !muted) {
        audio.update(lever, readings.airspeed, listenerDistance, elapsed, flight.state.leftShare);
      }

      if (now - lastHud >= HUD_PERIOD_MS) {
        lastHud = now;
        menuElement('#open-garage').toggleAttribute('disabled', lesson.active);
        menuElement('#cub-paint').hidden = (selected.id !== PA18_ID && selected.id !== PA18_V2_ID) || lesson.active;
        menuElement('#f16-paint').hidden = selected.id !== F16_ID || lesson.active;
        menuElement('#extra-paint').hidden = selected.id !== EXTRA_ID || lesson.active;
        syncFlooding();
        deck.update(flight, readings, pilot, history, paused, slow, lesson.active, now);
        // The balloon says why the flight is stopped, and has its own way back from a crash.
        if (guide.id === 'first-flight' && (flight.crashed || deck.stranded || (paused && !deck.offerReturn))) {
          menuElement('#banner').hidden = true;
        }
        const lamps = menuElement('#lights') as HTMLButtonElement;
        lamps.disabled = lesson.active;
        lamps.setAttribute('aria-pressed', String(viewer.hasLights && viewer.lightsOn));
        if (multiplayer.rewindBlocked) (menuElement('#rewind') as HTMLButtonElement).disabled = true;
        keyboard.update(keyboardLocked(), pilot.precision);
        practice.update(viewer.cameras.mode);
        menuElement('#inflight').classList.toggle('in-cockpit', viewer.cameras.mode === 'cockpit');
        menuElement('#open-replay').toggleAttribute('disabled', lesson.active || !history.available(flight));
        // The diagnosis runs on the flight's own five-second buffer at 4 Hz — never per animation
        // frame and never on a clock of its own — and only in free flight: during a graded attempt
        // the debrief owns the explanations, and a lesson's rules are the ones it declares. A row
        // needs no timer to expire: it is gone as soon as its cause leaves the buffer.
        if (lesson.active) {
          // The debrief owns the explanation during a graded attempt, and clearing here rather than
          // at the next evaluation means an attempt never opens under a stale free-flight row.
          if (diagnosis.length > 0) diagnosis = [];
        } else if (now - lastDiagnosis >= DIAGNOSIS_PERIOD_MS) {
          lastDiagnosis = now;
          diagnosis = diagnose(
            flight.telemetry.frames(),
            { aircraft: flight.aircraft, runwayHeadingRad: STRIP_HEADING_RAD },
          );
        }
        const status = (flight.crashed || deck.stranded) && !lesson.active ? undefined :
          flightStatusRow(flight.crashed, now < restartNoticeUntil, flight.propellerLost, !!flight.aircraft.prop.fan);
        hud.update([
          ...(status === undefined ? [] : [status]),
          // What the progress keeper has to say (M9, T3): a browser that keeps nothing, a write that
          // failed, or a stored record this page will not write over. One flagged row when there is
          // something to say, and no row at all otherwise.
          ...progressRow(keeper.notice),
          // What the rules make of the last five seconds, above the instruments because it explains
          // them: flagged rows, at most three, in the order the causes happened.
          ...diagnosisRows(diagnosis),
          // The pilot's disconnect announcement (S7) is a row like any other: the
          // failsafe has already centred the sticks and closed the lever by the time
          // this frame's readings were taken, and the notice stays until `R` or `M`
          // clears it, so a pad that reattaches between two ticks cannot hide it.
          ...hudRows(readings, viewer.cameras.mode, flight.aircraft, pilot.deviceNotice),
          // At most three rows, and none at all until a run, a result or a
          // cancellation exists. At the HUD's cadence, never at frame rate.
          ...perfRows(perf.snapshot()),
        ]);

        // The calibration panel draws from this same frame, at this same cadence, and
        // only while it is open: no animation frame of its own, no second clock, and the
        // host is not asked for pads when there is no panel to show them. It reads the
        // same callback the flight polls, and it can only ever change its own rows — the
        // HUD, the physics and the failsafe above are untouched by it.
        menus.set('input', calibration.isOpen);
        if (calibration.isOpen) {
          calibration.observe(readGamepads(host.gamepads));
          panel.render();
        }
      }
    }

    host.scheduleFrame(frame);
  };

  host.scheduleFrame(frame);
}
