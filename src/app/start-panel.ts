import type { Field } from '../render/fields';
import { StartChoice, startPoints } from './start-points';

const pickers = () => document.querySelectorAll<HTMLSelectElement>('[data-start]');

/** The start board's and the field menu's lists of start points: one choice, shown twice. */
export class StartPanel {
  readonly choice = new StartChoice();
  private field: Field | undefined;

  /** `moved` runs after a choice made from the menu in flight, not from the start board. */
  constructor(moved: () => void) {
    for (const picker of pickers()) {
      picker.addEventListener('change', () => {
        if (this.field === undefined) return;
        this.choice.pick(this.field, Number(picker.value));
        picker.blur();
        this.show();
        if (picker.dataset.start === 'flight') moved();
      });
    }
  }

  sync(field: Field): void {
    if (field !== this.field) {
      this.field = field;
      for (const picker of pickers()) {
        picker.replaceChildren(...startPoints(field).map(({ label }, index) => {
          const option = document.createElement('option');
          option.value = String(index);
          option.textContent = label;
          return option;
        }));
      }
    }
    this.show();
  }

  /** A room gives out its own places. */
  setLocked(locked: boolean): void {
    for (const picker of pickers()) picker.disabled = locked;
  }

  private show(): void {
    for (const picker of pickers()) picker.value = String(this.choice.index(this.field!));
  }
}
