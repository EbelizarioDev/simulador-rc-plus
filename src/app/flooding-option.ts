/** «El nitro se puede ahogar» of Ajustes (S12): off until the pilot asks for it, and kept in this browser. */
import { FLOODING_SETTING } from './engine-status';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const KEY = `simulador-rc-plus:${FLOODING_SETTING.id}`;

export class FloodingOption {
  private value: boolean = FLOODING_SETTING.initial;

  /** Storage can be blocked, as on some file URLs: the option then lasts for the session. */
  constructor(private readonly storage: () => Store = () => globalThis.localStorage) {
    try {
      this.value = storage().getItem(KEY) === '1';
    } catch { /* Nothing to read. */ }
  }

  get on(): boolean { return this.value; }

  toggle(): void {
    this.value = !this.value;
    try {
      this.storage().setItem(KEY, this.value ? '1' : '0');
    } catch { /* The session still has it. */ }
  }
}
