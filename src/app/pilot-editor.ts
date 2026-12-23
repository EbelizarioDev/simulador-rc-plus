import { unpackLook } from '../../multiplayer/looks.mjs';
import type { Viewer } from '../render/viewer';
import { LOOK_PARTS, type LookChoice } from './pilot-look';

const byId = (id: string) => document.getElementById(id)!;
const STEP = Math.PI / 8;

export type EditorOrigin = 'home' | 'lobbies';

/** The page where the pilot dresses his own figure. Each choice is seen, worn and kept at once. */
export class PilotEditor {
  private readonly root = byId('look-editor');
  private readonly stage = byId('look-stage');
  private readonly near = byId('look-near');
  private origin: EditorOrigin = 'home';
  private finger: { id: number; x: number } | undefined;

  /** `changed` asks for another picture; `closed` runs back on the page the editor was opened from. */
  constructor(private readonly viewer: Viewer, private readonly choice: LookChoice,
    private readonly changed: () => void, private readonly closed: (origin: EditorOrigin) => void) {
    viewer.pilot.wear(choice.look);
    byId('look-options').replaceChildren(...LOOK_PARTS.map(({ field, title, options }) => {
      const group = document.createElement('fieldset');
      const legend = document.createElement('legend');
      const now = document.createElement('span');
      legend.append(title, now);
      group.append(legend);
      const worn = unpackLook(choice.look)[field];
      for (const { value, name, colour } of options) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        const text = document.createElement('span');
        input.type = 'radio';
        input.name = 'look-' + field;
        input.value = String(value);
        input.checked = value === worn;
        if (input.checked && colour) now.textContent = name;
        text.textContent = name;
        label.append(input, text);
        if (colour) {
          label.className = 'dot';
          label.title = name;
          label.style.setProperty('--dot', colour);
        }
        input.addEventListener('change', () => {
          if (colour) now.textContent = name;
          choice.choose(field, value);
          viewer.pilot.wear(choice.look);
          viewer.portrait?.wear(choice.look);
          this.changed();
        });
        group.append(label);
      }
      return group;
    }));
    byId('look-options').addEventListener('submit', event => event.preventDefault());
    byId('look-left').addEventListener('click', () => this.turn(-STEP));
    byId('look-right').addEventListener('click', () => this.turn(STEP));
    this.near.addEventListener('click', () => this.zoom(this.near.getAttribute('aria-pressed') !== 'true'));
    byId('look-done').addEventListener('click', () => this.close());
    this.stage.addEventListener('pointerdown', event => {
      if (this.finger || event.button !== 0) return;
      this.stage.setPointerCapture(event.pointerId);
      this.finger = { id: event.pointerId, x: event.clientX };
    });
    this.stage.addEventListener('pointermove', event => {
      if (this.finger?.id !== event.pointerId) return;
      this.turn((event.clientX - this.finger.x) * .012);
      this.finger.x = event.clientX;
    });
    this.stage.addEventListener('lostpointercapture', () => { this.finger = undefined; });
    window.addEventListener('resize', () => this.frame());
  }

  get active(): boolean { return !this.root.hidden; }

  open(origin: EditorOrigin): void {
    if (this.active) return;
    this.origin = origin;
    byId(origin).hidden = true;
    this.root.hidden = false;
    this.viewer.openPortrait(this.choice.look);
    this.zoom(false);
    this.frame();
    byId('look-options').scrollTop = 0;
    byId('look-title').focus({ preventScroll: true });
  }

  close(): void {
    this.root.hidden = true;
    this.viewer.closePortrait();
    byId(this.origin).hidden = false;
    this.changed();
    this.closed(this.origin);
  }

  /** The browser moves between the choices by itself; only the figure and the way out need keys. */
  handleKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') this.close();
    if (event.target !== this.stage || event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    this.turn(event.key === 'ArrowLeft' ? -STEP : STEP);
  }

  private turn(by: number): void {
    this.viewer.portrait?.rotate(by);
    this.changed();
  }

  private zoom(close: boolean): void {
    this.near.setAttribute('aria-pressed', String(close));
    if (this.viewer.portrait) this.viewer.portrait.close = close;
    this.changed();
  }

  private frame(): void {
    if (!this.active || !this.viewer.portrait) return;
    const { left, top, width, height } = this.stage.getBoundingClientRect();
    this.viewer.portrait.area = { left, top, width, height };
    this.changed();
  }
}
