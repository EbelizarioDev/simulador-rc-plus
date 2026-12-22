import { BAG_COUNT, BAG_TARGET, type BagResult } from '../sim/bag-drop';
import { BagDropView } from '../render/bag-drop';
import { BagPractice, BAG_KEY } from './bag-practice';
import type { AppFlight } from './flight';
import type { FlightHistory } from './history';

const el = (id: string) => document.getElementById(id)!;
function write(id: string, value: string): void {
  const node = el(id);
  if (node.textContent !== value) node.textContent = value;
}

const KEY_LABEL = BAG_KEY.at(-1)!;

function recordLabel(record: BagResult | undefined): string {
  if (!record || record.score === 0) return 'Mejor sesión · Sin marca';
  return 'Mejor sesión · ' + record.score + ' pts';
}

/** Distance and cardinal direction from the aircraft to the diana. */
export function bagHint(state: AppFlight['state']): string {
  const north = BAG_TARGET.x - state.position.x;
  const east = BAG_TARGET.east - state.position.y;
  const distance = Math.hypot(north, east);
  if (distance < 1) return 'Diana justo debajo · ' + KEY_LABEL + ' para soltar';
  const direction = Math.abs(north) >= Math.abs(east)
    ? (north > 0 ? 'al norte' : 'al sur')
    : (east > 0 ? 'al este' : 'al oeste');
  return 'Diana a ' + Math.round(distance) + ' m · ' + direction + ' · ' + KEY_LABEL + ' para soltar';
}

/** Flight overlay and the diana in the scene share the mission's lifetime. */
export class BagPanel {
  readonly practice: BagPractice;
  readonly view = new BagDropView();

  constructor(private flight: AppFlight, history: FlightHistory) {
    this.practice = new BagPractice(flight, history);
  }

  start(): void {
    this.practice.start();
    this.view.show();
    el('bag-release').hidden = false;
    this.update();
  }

  /** Drop a bag from the key or the touch button. False outside the mission. */
  release(): boolean {
    const released = this.practice.release();
    if (released) this.update();
    return released;
  }

  /** Called after each physics step. Returns true when a bag landed. */
  observe(now: number): boolean {
    const run = this.practice.run;
    const before = run ? run.drops.length : 0;
    const landed = this.practice.observe();
    if (landed && run) {
      const drop = run.drops[before];
      if (drop) this.view.land(drop, now);
    }
    return landed;
  }

  /** Advance the falling bag and the dust puffs with the host's clock. */
  animate(now: number): void {
    const bag = this.practice.run?.falling;
    this.view.fall(bag ? { x: bag.position.x, y: bag.position.y, z: bag.position.z } : undefined);
    this.view.animate(now);
  }

  rewind(): void {
    this.practice.rewind();
    const run = this.practice.run;
    if (!run) return;
    this.view.restore(run.drops);
    this.update();
  }

  close(): void {
    this.practice.close();
    this.view.hide();
    el('bag-card').hidden = true;
    el('bag-release').hidden = true;
  }

  update(): void {
    const run = this.practice.run;
    if (!run) return;
    const crashed = this.flight.crashed;
    el('bag-card').hidden = false;
    el('bag-release').hidden = false;
    write('bag-title', crashed ? 'Impacto' : run.done ? '¡Misión cumplida!' : 'Bombardeo de saquito');
    write('bag-live', run.remaining + ' / ' + BAG_COUNT);
    const last = run.last;
    write('bag-detail', last
      ? 'Último saquito · ' + last.distance.toFixed(1) + ' m · ' + last.points + ' pts'
      : run.falling ? 'Saquito en el aire' : 'Sin lanzamientos');
    write('bag-extra', 'Total ' + run.score + ' pts · ' + recordLabel(this.practice.best)
      + (this.practice.improved ? ' · ¡Mejor marca!' : '')
      + (this.practice.assisted ? ' · Sin récord' : ''));
    if (crashed) {
      write('bag-target', 'Impacto · ' + run.score + ' pts · Vuelve a intentarlo');
      return;
    }
    if (run.done) {
      write('bag-target', 'Misión cumplida · ' + run.score + ' pts');
      return;
    }
    write('bag-target', bagHint(this.flight.state));
  }
}
