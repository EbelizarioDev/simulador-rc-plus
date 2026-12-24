import type { GuideView, Shown } from './guide';
import { arrowBetween, overlap, placeBalloon, type Box } from './placement';
import './tutorial.css';

const SVG = 'http://www.w3.org/2000/svg';
const RING = 5;

/** What the balloon needs to know of the page it floats on. */
export interface Screen {
  measure(target: string): Box | undefined;
  /** What it keeps clear of when it can: the aircraft, the sticks, the bar. */
  avoid(): readonly Box[];
  /** Scroll a target into sight. */
  reveal(target: string): void;
}

/** `**bold**` in the texts, as elements: nothing is ever parsed as HTML. */
function rich(target: HTMLElement, text: string): void {
  target.replaceChildren(...text.split('**').map((part, i) => {
    if (i % 2 === 0) return document.createTextNode(part);
    const bold = document.createElement('b');
    bold.textContent = part;
    return bold;
  }));
}

const covered = (box: Box, items: readonly Box[]) => items.reduce((sum, item) => sum + overlap(box, item), 0);
const plain = (text: string) => text.replaceAll('**', '');

/** The balloon: a small dialog that never covers what it points at, and lets every click through to it. */
export class BalloonView implements GuideView {
  private readonly root = document.createElement('section');
  private readonly count = document.createElement('small');
  private readonly title = document.createElement('h2');
  private readonly text = document.createElement('p');
  private readonly how = document.createElement('p');
  private readonly footer = document.createElement('footer');
  private readonly live = document.createElement('div');
  private readonly aim = document.createElementNS(SVG, 'svg');
  private readonly dim = document.createElementNS(SVG, 'path');
  private readonly rings = document.createElementNS(SVG, 'path');
  private readonly arrow = document.createElementNS(SVG, 'path');
  private shown: Shown | undefined;
  private origin: Element | null = null;
  private layout = '';
  private turned = '';
  private drawn = '';
  private at: Box | undefined;
  /** What the balloon could not help covering where it is, square pixels. */
  private hidden = 0;

  constructor(private readonly screen: Screen) {
    this.root.id = 'tutorial';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'false');
    this.root.setAttribute('aria-labelledby', 'tutorial-title');
    this.root.setAttribute('aria-describedby', 'tutorial-text tutorial-how');
    this.title.id = 'tutorial-title';
    this.text.id = 'tutorial-text';
    this.how.id = 'tutorial-how';
    const header = document.createElement('header');
    header.append(this.title, this.count);
    const body = document.createElement('div');
    body.append(header, this.text, this.how);
    this.root.append(body, this.footer);
    this.live.className = 'sr-only';
    this.live.setAttribute('role', 'status');
    this.aim.id = 'tutorial-aim';
    this.aim.setAttribute('aria-hidden', 'true');
    this.dim.setAttribute('class', 'dim');
    this.rings.setAttribute('class', 'rings');
    this.arrow.setAttribute('class', 'arrow');
    this.aim.append(this.dim, this.rings, this.arrow);
    // A key held down must not run through the balloons.
    this.root.addEventListener('keydown', event => {
      if (event.repeat && (event.code === 'Enter' || event.code === 'Space')) event.preventDefault();
    });
    document.body.append(this.aim, this.root, this.live);
  }

  show(shown: Shown): void {
    const same = this.shown?.title === shown.title;
    if (!this.shown) this.origin = document.activeElement;
    this.shown = shown;
    this.title.textContent = shown.title;
    this.count.textContent = shown.count ?? '';
    rich(this.text, shown.text);
    rich(this.how, shown.how ?? '');
    this.how.hidden = !shown.how;
    const focused = this.root.contains(document.activeElement);
    this.footer.replaceChildren(...shown.buttons.map(({ label, run }, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      // The only button of a step being flown is the way out, never the main one.
      button.className = i === 0 && (shown.waits || shown.buttons.length > 1) ? 'cta' : 'ghost';
      // A second finger makes no click, with a thumb still on a stick. The click a first one would make is
      // cancelled: by then another balloon's button is under it.
      button.addEventListener('touchend', event => {
        event.preventDefault();
        const { clientX: x, clientY: y } = event.changedTouches[0]!;
        const { left, right, top, bottom } = button.getBoundingClientRect();
        if (x >= left && x <= right && y >= top && y <= bottom) run();
      });
      button.addEventListener('click', run);
      return button;
    }));
    this.root.hidden = false;
    this.root.classList.toggle('waits', shown.waits);
    this.aim.classList.toggle('waits', shown.waits);
    this.aim.style.display = '';
    if (shown.waits) {
      (this.footer.firstElementChild as HTMLElement).focus({ preventScroll: true });
      this.live.textContent = '';
    } else {
      // The sticks keep the keyboard while he does it. It is read aloud instead.
      if (focused) (document.activeElement as HTMLElement | null)?.blur();
      if (!same) this.live.textContent = [shown.count, shown.title, plain(shown.text), plain(shown.how ?? '')].filter(Boolean).join('. ');
    }
    if (!same && shown.targets[0]) this.screen.reveal(shown.targets[0]);
    this.layout = this.drawn = '';
    this.track();
  }

  hide(): void {
    if (!this.shown) return;
    const had = this.root.contains(document.activeElement);
    this.shown = undefined;
    this.root.hidden = true;
    this.aim.style.display = 'none';
    this.live.textContent = '';
    if (!had) return;
    (document.activeElement as HTMLElement).blur();
    if (this.origin instanceof HTMLElement && this.origin !== document.body && this.origin.checkVisibility()) {
      this.origin.focus({ preventScroll: true });
    }
  }

  /** Once per picture: follow the target, the screen's size and its turning. */
  track(): void {
    if (!this.shown) return;
    const { innerWidth: width, innerHeight: height } = window;
    const turned = `${width} ${height}`;
    if (this.turned !== turned && this.turned && this.shown.targets[0]) this.screen.reveal(this.shown.targets[0]);
    this.turned = turned;
    const targets = this.shown.targets.map(target => this.screen.measure(target)).filter(box => box !== undefined);
    const size = { width: this.root.offsetWidth, height: this.root.offsetHeight };
    // A few pixels of a moving target are not worth a jump of the text.
    const near = (value: number) => Math.round(value / 12);
    const layout = [width, height, size.width, size.height, ...targets.flatMap(box => [near(box.left), near(box.top), near(box.width)])].join();
    const avoid = this.screen.avoid();
    // The aircraft has flown behind the balloon, or the camera has moved.
    const hidden = this.at ? covered(this.at, avoid) : 0;
    if (layout !== this.layout || !this.at || hidden > this.hidden + 1200) {
      this.layout = layout;
      this.at = { ...placeBalloon(targets, size, { width, height }, avoid), ...size };
      this.hidden = covered(this.at, avoid);
      this.root.style.left = `${Math.round(this.at.left)}px`;
      this.root.style.top = `${Math.round(this.at.top)}px`;
    }
    const at = this.at;
    const ring = ({ left, top, width: w, height: h }: Box) => {
      const radius = Math.min(12, (Math.min(w, h) + 2 * RING) / 2);
      const x = left - RING, y = top - RING, right = left + w + RING, bottom = top + h + RING;
      const corner = (cx: number, cy: number) => `A${radius} ${radius} 0 0 1 ${cx} ${cy}`;
      return `M${x + radius} ${y}H${right - radius}${corner(right, y + radius)}V${bottom - radius}${corner(right - radius, bottom)}`
        + `H${x + radius}${corner(x, bottom - radius)}V${y + radius}${corner(x + radius, y)}Z`;
    };
    const rings = targets.map(ring).join('');
    const line = targets[0] && arrowBetween(at, { left: targets[0].left - RING, top: targets[0].top - RING,
      width: targets[0].width + 2 * RING, height: targets[0].height + 2 * RING });
    let arrow = '';
    if (line) {
      const { from, to } = line;
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const barb = (turn: number) => `${to.x - 13 * Math.cos(angle + turn)} ${to.y - 13 * Math.sin(angle + turn)}`;
      arrow = `M${from.x} ${from.y}L${to.x} ${to.y}M${barb(.55)}L${to.x} ${to.y}L${barb(-.55)}`;
    }
    const drawn = rings + arrow + width + height;
    if (drawn === this.drawn) return;
    this.drawn = drawn;
    this.dim.setAttribute('d', `M0 0H${width}V${height}H0Z${rings}`);
    this.rings.setAttribute('d', rings);
    this.arrow.setAttribute('d', arrow);
  }
}
