import type { ControlInputs } from '../core/forces';

function slew(current: number, target: number, seconds: number): number {
  // Full travel takes 260 ms. The return spring is faster than the outward throw.
  const delta = Math.max(0, seconds) / (target === 0 ? .135 : .26);
  return current + Math.max(-delta, Math.min(delta, target - current));
}

/** The extra response is a keyboard option, after key arbitration and before
 * the physics step. Real control surfaces still obey the aircraft's own throws. */
export class KeyboardPractice {
  progressive = false;
  private trimPercent = 0;
  private elevator = 0;
  private aileron = 0;
  private rudder = 0;

  get trim(): number { return this.trimPercent; }

  setTrim(percent: number): void {
    if (Number.isFinite(percent)) this.trimPercent = Math.max(-20, Math.min(20, Math.round(percent)));
  }

  release(): void {
    this.aileron = this.elevator = this.rudder = 0;
  }

  advance(controls: Pick<ControlInputs, 'elevator' | 'aileron' | 'rudder'>, seconds: number): void {
    if (!this.progressive) return;
    this.elevator = slew(this.elevator, controls.elevator, seconds);
    this.aileron = slew(this.aileron, controls.aileron, seconds);
    this.rudder = slew(this.rudder, controls.rudder, seconds);
  }

  output(controls: ControlInputs): ControlInputs {
    if (!this.progressive && !this.trimPercent) return controls;
    const position = this.progressive ? this.elevator : controls.elevator;
    // Move the neutral point while keeping both stops reachable.
    const elevator = position + this.trimPercent * .01 * (1 - Math.abs(position));
    return { ...controls, elevator,
      aileron: this.progressive ? this.aileron : controls.aileron,
      rudder: this.progressive ? this.rudder : controls.rudder };
  }

  shortcut(code: string, throttle: (value: number) => void): boolean {
    if (/^(Digit|Numpad)[0-9]$/.test(code)) throttle(Number(code.at(-1)) / 10);
    else if (code === 'PageUp') this.setTrim(this.trim + 1);
    else if (code === 'PageDown') this.setTrim(this.trim - 1);
    else if (code === 'Home') this.setTrim(0);
    else return false;
    return true;
  }
}

const byId = (id: string) => document.getElementById(id)!;
export class KeyboardPanel {
  readonly feel = new KeyboardPractice();
  private readonly trim = byId('elevator-trim') as HTMLInputElement;
  private readonly mode = byId('key-slew') as HTMLButtonElement;
  private readonly reset = byId('key-neutral') as HTMLButtonElement;
  private prior = '';

  constructor() {
    this.trim.addEventListener('input', () => this.feel.setTrim(this.trim.valueAsNumber));
    this.trim.addEventListener('pointerup', () => this.trim.blur());
    this.mode.addEventListener('click', () => {
      this.mode.blur();
      this.feel.progressive = !this.feel.progressive;
      this.feel.release();
    });
    this.reset.addEventListener('click', () => {
      this.reset.blur();
      this.feel.setTrim(0);
    });
  }

  update(locked: boolean, reduced: boolean): void {
    const { trim, progressive } = this.feel;
    const key = [locked, reduced, trim, progressive].join(',');
    if (key === this.prior) return;
    this.prior = key;
    this.trim.disabled = this.mode.disabled = this.reset.disabled = locked;
    this.mode.setAttribute('aria-pressed', String(progressive));
    this.trim.value = String(trim);
    const value = (trim > 0 ? '+' : '') + trim + '%';
    byId('key-trim-value').textContent = value;
    const info = byId('key-status');
    const parts = [reduced ? '40%' : '', progressive ? 'Progresivo' : '', trim ? 'Trim ' + value : ''].filter(Boolean);
    info.hidden = locked || !parts.length;
    info.textContent = parts.join(' · ');
    byId('key-blocked').hidden = !locked;
  }
}
