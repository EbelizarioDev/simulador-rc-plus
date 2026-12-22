/**
 * The factory Ranger 1220 the school and the rooms are flown with, and the pilot's own
 * aircraft given back when he leaves them.
 */
import { DEFAULT_SELECTOR_STATE, aircraftFor, type SelectorPanel, type SelectorState } from './selector';

export class StandardLoan {
  private own: SelectorState | undefined;

  constructor(private readonly selector: Pick<SelectorPanel, 'choice' | 'choose'>) {}

  get active(): boolean { return this.own !== undefined; }

  /** Put the factory Ranger on, unless it already is: that would restart the flight for nothing. */
  take(): void {
    const { choice } = this.selector;
    if (aircraftFor(choice) === aircraftFor(DEFAULT_SELECTOR_STATE)) return;
    this.own ??= choice;
    this.selector.choose(DEFAULT_SELECTOR_STATE);
  }

  giveBack(): void {
    const { own } = this;
    this.own = undefined;
    if (own !== undefined) this.selector.choose(own);
  }

  /** The pilot picked another aircraft himself: there is nothing left to give back. */
  end(): void {
    this.own = undefined;
  }
}
