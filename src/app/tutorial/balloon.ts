/** What the pilot flies with. A radio and a console share mode 2 and its words. */
export type Control = 'keyboard' | 'touch' | 'console';

/** The drawn aircraft, which is no element of the page. */
export const AIRCRAFT_TARGET = '@aircraft';

export interface Balloon {
  readonly id: string;
  readonly title: string;
  /** `**bold**` marks a control. */
  readonly text: string;
  /** How it is done with each control. */
  readonly how?: Readonly<Record<Control, string>>;
  /** Selectors of what it points at. The first one gets the arrow. */
  readonly targets?: readonly string[] | Readonly<Record<Control, readonly string[]>>;
  /** Used instead where the screen is narrow. */
  readonly narrow?: readonly string[];
  /** What it points at is inside the Opciones panel, which it opens. */
  readonly drawer?: boolean;
  /** The aircraft is held level while it is read in the air. */
  readonly assist?: boolean;
  /** After the last step: it has no number. */
  readonly closing?: boolean;
}

export function targetsOf({ targets, narrow }: Balloon, control: Control, small: boolean): readonly string[] {
  if (small && narrow) return narrow;
  return targets === undefined ? [] : 'keyboard' in targets ? targets[control] : targets;
}

/** An ordered walk through the balloons that apply to this aircraft and situation. */
export class Tour {
  private readonly balloons: readonly Balloon[];
  private index = 0;

  constructor(balloons: readonly Balloon[], applies: (balloon: Balloon) => boolean) {
    this.balloons = balloons.filter(applies);
  }

  get balloon(): Balloon | undefined { return this.balloons[this.index]; }
  get total(): number { return this.balloons.filter(({ closing }) => !closing).length; }
  get number(): number | undefined { return this.balloon && !this.balloon.closing ? this.index + 1 : undefined; }
  get last(): boolean { return this.index === this.balloons.length - 1; }
  next(): void { this.index++; }
}
