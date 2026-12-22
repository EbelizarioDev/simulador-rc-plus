const KEY = 'simulador-rc-plus:hud-v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Only display preferences persist, never the open drawer or temporary warnings. */
export class HudChoices {
  private readonly selected = new Set<string>();

  constructor(private readonly store?: Store) {
    try {
      const saved: unknown = JSON.parse((store ?? globalThis.localStorage).getItem(KEY) ?? '[]');
      if (Array.isArray(saved)) {
        for (const name of saved) if (typeof name === 'string') this.selected.add(name);
      }
    } catch { /* Private browsing or an invalid preference: start with the arrow alone. */ }
  }

  has(name: string): boolean { return this.selected.has(name); }

  set(name: string, visible: boolean): void {
    if (visible) this.selected.add(name);
    else this.selected.delete(name);
    try {
      (this.store ?? globalThis.localStorage).setItem(KEY, JSON.stringify([...this.selected]));
    } catch { /* The current flight can still use the selection. */ }
  }
}
