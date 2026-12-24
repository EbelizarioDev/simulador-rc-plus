const KEY = 'simulador-rc-plus:tutorials-v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export type TutorialId = 'first-flight' | 'menus' | 'garage' | 'activities';

/** Which tutorials the pilot has already been asked about, remembered by the browser when it can. */
export class TutorialMemory {
  private readonly answered = new Set<string>();

  constructor(private readonly store?: Store) {
    try {
      const saved: unknown = JSON.parse((store ?? globalThis.localStorage).getItem(KEY) ?? '[]');
      if (Array.isArray(saved)) for (const id of saved) if (typeof id === 'string') this.answered.add(id);
    } catch { /* Private browsing or an invalid record: ask again. */ }
  }

  offered(id: TutorialId): boolean { return this.answered.has(id); }

  remember(id: TutorialId): void {
    this.answered.add(id);
    try {
      (this.store ?? globalThis.localStorage).setItem(KEY, JSON.stringify([...this.answered]));
    } catch { /* It still holds while the page is open. */ }
  }
}
