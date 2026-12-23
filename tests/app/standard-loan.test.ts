import { describe, expect, it } from 'vitest';

import { DEFAULT_SELECTOR_STATE, withAircraft, withPart, type SelectorState } from '../../src/app/selector';
import { StandardLoan } from '../../src/app/standard-loan';
import { EXTRA_ID, RANGER_1800_ID, RANGER_ID } from '../../src/data/aircraft/registry';

function garage(initial: SelectorState) {
  const seen: SelectorState[] = [];
  const selector = {
    choice: initial,
    choose(next: SelectorState) { this.choice = next; seen.push(next); },
  };
  return { selector, seen, loan: new StandardLoan(selector) };
}
const own = withPart(withAircraft(RANGER_1800_ID), 'power', 'nitro');

describe('the factory Ranger lent by the school and the rooms', () => {
  it('replaces any other aircraft or parts, and gives the pilot’s back once', () => {
    for (const choice of [own, withPart(DEFAULT_SELECTOR_STATE, 'power', 'nitro')]) {
      const { selector, seen, loan } = garage(choice);
      loan.take();
      loan.take();
      expect(selector.choice).toEqual(DEFAULT_SELECTOR_STATE);
      expect(loan.active).toBe(true);
      loan.giveBack();
      loan.giveBack();
      expect(selector.choice).toEqual(choice);
      expect(loan.active).toBe(false);
      expect(seen).toHaveLength(2);
    }
  });

  it('does not restart a flight that is already on the factory Ranger', () => {
    const { seen, loan } = garage(DEFAULT_SELECTOR_STATE);
    loan.take();
    loan.giveBack();
    expect(seen).toEqual([]);
  });

  it('ends when the pilot picks an aircraft himself', () => {
    const { selector, loan } = garage(own);
    loan.take();
    loan.end();
    loan.giveBack();
    expect(selector.choice).toEqual(DEFAULT_SELECTOR_STATE);
  });

  it('lends any other aircraft with its factory parts, and still gives the pilot’s own back', () => {
    const { selector, loan } = garage(own);
    loan.take(RANGER_1800_ID);
    expect(selector.choice).toEqual(withAircraft(RANGER_1800_ID));
    loan.take(EXTRA_ID);
    expect(selector.choice).toEqual(withAircraft(EXTRA_ID));
    loan.take(RANGER_ID);
    expect(selector.choice).toEqual(DEFAULT_SELECTOR_STATE);
    loan.giveBack();
    expect(selector.choice).toEqual(own);
  });
});
