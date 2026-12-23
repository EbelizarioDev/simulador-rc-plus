const KEY = 'simulador-rc-plus:volume-v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** How loud the pilot wants the sound, 0 to 100, remembered by the browser when it can. 100 is the mix as designed. */
export class VolumeChoice {
  private level = 100;

  private readonly store: Store | undefined;

  constructor(store?: Store) {
    this.store = store;
    try {
      const saved: unknown = JSON.parse((store ?? globalThis.localStorage).getItem(KEY) ?? '100');
      if (typeof saved === 'number' && saved >= 0 && saved <= 100) this.level = saved;
    } catch { /* Private browsing or an invalid preference: the sound as designed. */ }
  }

  get percent(): number { return this.level; }

  /** What the mix is multiplied by. Squared, because the ear hears half the gain as well over half as loud. */
  get gain(): number { return (this.level / 100) ** 2; }

  set(percent: number): void {
    if (!Number.isFinite(percent)) return;
    this.level = Math.min(100, Math.max(0, percent));
    try {
      (this.store ?? globalThis.localStorage).setItem(KEY, JSON.stringify(this.level));
    } catch { /* This visit can still use it. */ }
  }
}
