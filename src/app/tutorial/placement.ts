/** Where a balloon goes on the screen, in CSS pixels. Pure: the page is measured by `view.ts`. */
export interface Size { readonly width: number; readonly height: number }
export interface Box extends Size { readonly left: number; readonly top: number }
export interface Point { readonly x: number; readonly y: number }

/** Kept free between a balloon and the edge of the screen. */
const EDGE = 8;
/** Between a balloon and what it points at: room for the arrow. */
const GAP = 22;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** The area two boxes share, square pixels. */
export function overlap(a: Box, b: Box): number {
  const width = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const height = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

/** How far one box is from the other, edge to edge. */
function apart(a: Box, b: Box): number {
  const x = Math.max(0, a.left - b.left - b.width, b.left - a.left - a.width);
  const y = Math.max(0, a.top - b.top - b.height, b.top - a.top - a.height);
  return Math.hypot(x, y);
}

/**
 * The place that covers least: first of its targets, then of what must stay in view (the aircraft, the
 * sticks), and among the clear ones the nearest to the first target. Without a target, high and centred.
 */
export function placeBalloon(targets: readonly Box[], size: Size, screen: Size, avoid: readonly Box[]): { left: number; top: number } {
  const maxLeft = Math.max(EDGE, screen.width - size.width - EDGE);
  const maxTop = Math.max(EDGE, screen.height - size.height - EDGE);
  const lefts = new Set([EDGE, (screen.width - size.width) / 2, maxLeft]);
  const tops = new Set([EDGE, (screen.height - size.height) / 2, maxTop]);
  for (const { left, top, width, height } of [...targets, ...avoid]) {
    for (const value of [left, left + (width - size.width) / 2, left + width - size.width, left - size.width - GAP, left + width + GAP]) {
      lefts.add(value);
    }
    for (const value of [top, top + (height - size.height) / 2, top + height - size.height, top - size.height - GAP, top + height + GAP]) {
      tops.add(value);
    }
    // Where the arrow's room is not to be had, touching is still not covering.
    for (const value of [top - size.height - 14, top + height + 14, top - size.height - 2, top + height + 2]) tops.add(value);
  }
  const [first] = targets;
  const goal = first
    ? { x: first.left + first.width / 2, y: first.top + first.height / 2 }
    : { x: screen.width / 2, y: 0 };
  let best = { left: EDGE, top: EDGE };
  let lowest = Infinity;
  for (const wantedLeft of lefts) for (const wantedTop of tops) {
    const left = clamp(wantedLeft, EDGE, maxLeft), top = clamp(wantedTop, EDGE, maxTop);
    const box = { left, top, ...size };
    const covered = targets.reduce((sum, target) => sum + overlap(box, target), 0);
    const hidden = avoid.reduce((sum, item) => sum + overlap(box, item), 0);
    // As near as leaves room for the arrow.
    const away = first ? Math.abs(apart(box, first) - GAP) : top;
    const skew = Math.abs(left + size.width / 2 - goal.x) + Math.abs(top + size.height / 2 - goal.y);
    const cost = covered * 1e6 + hidden * 1e3 + 3 * away + skew * .1;
    if (cost < lowest) { lowest = cost; best = { left, top }; }
  }
  return best;
}

/** From the balloon's edge to just short of the target's, or nothing when they touch. */
export function arrowBetween(balloon: Box, target: Box): { from: Point; to: Point } | undefined {
  if (overlap(balloon, target)) return undefined;
  const middle = (a: Box, b: Box, start: 'left' | 'top', length: 'width' | 'height') => {
    const low = Math.max(a[start], b[start]), high = Math.min(a[start] + a[length], b[start] + b[length]);
    if (low <= high) return [(low + high) / 2, (low + high) / 2] as const;
    return a[start] < b[start] ? [a[start] + a[length], b[start]] as const : [a[start], b[start] + b[length]] as const;
  };
  const [fromX, toX] = middle(balloon, target, 'left', 'width');
  const [fromY, toY] = middle(balloon, target, 'top', 'height');
  const length = Math.hypot(toX - fromX, toY - fromY);
  if (length < 6) return undefined;
  const short = Math.max(.5, (length - 5) / length);
  return { from: { x: fromX, y: fromY }, to: { x: fromX + (toX - fromX) * short, y: fromY + (toY - fromY) * short } };
}
