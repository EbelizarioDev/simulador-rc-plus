/**
 * The factory aircraft the school and the rooms are flown with, and the pilot's own given back
 * when he leaves them. The school flies the Ranger 1220; a room, whichever the pilot picks.
 */
import { DEFAULT_SELECTOR_STATE, aircraftFor, withAircraft, type SelectorPanel, type SelectorState } from './selector';

export class StandardLoan {
  private own: SelectorState | undefined;

  constructor(private readonly selector: Pick<SelectorPanel, 'choice' | 'choose'>) {}

  get active(): boolean { return this.own !== undefined; }

  /** Put a factory aircraft on, unless it already is: that would restart the flight for nothing. */
  take(aircraftId = DEFAULT_SELECTOR_STATE.aircraftId): void {
    const next = withAircraft(aircraftId);
    const { choice } = this.selector;
    if (aircraftFor(choice) === aircraftFor(next)) return;
    this.own ??= choice;
    this.selector.choose(next);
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
