// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Swipes in from the screen's edge (1.2, F19): the left edge goes back on a page you opened, and on
 * a tab's first page the edges change tabs in the dial's order. These are the rules; `ui/EdgeSwipe`
 * is the gesture. Worklets, so it can decide on the UI thread.
 */

export type Edge = 'left' | 'right';

/** How wide the strip at each edge is, in points. Between the two, every swipe is the page's own. */
export const EDGE_WIDTH = 24;
/** How much of the screen's width a slow swipe must cross to count. */
const FAR_ENOUGH = 0.25;
/** A flick counts sooner: this fast (points a second), once it is more than a twitch. */
const FLICK_SPEED = 500;
const FLICK_DISTANCE = 16;
/** The furthest the page follows the thumb, in points. */
export const PULL_MOST = 56;
/** The furthest it gives at the first or last tab, where nothing comes next. */
export const END_GIVE = 22;
/** The next tab sliding in, once the thumb lets go. */
export const SLIDE_MS = 380;
/**
 * Where a swipe changes tabs. Android may keep both edges for its own Back, so it stays off there
 * until it is tried on a phone (user, 2026-12-26).
 */
const TAB_SWIPE_ON: readonly string[] = ['ios'];

/** The edge a touch starts at, or null when it is the page's own. */
export function edgeAt(x: number, width: number): Edge | null {
  'worklet';
  if (x <= EDGE_WIDTH) return 'left';
  return x >= width - EDGE_WIDTH ? 'right' : null;
}

/** Whether a swipe counts when the thumb lets go. `moved` and `speed` are to the right. */
export function settles(swipe: {
  edge: Edge;
  moved: number;
  speed: number;
  width: number;
}): boolean {
  'worklet';
  const inward = swipe.edge === 'left' ? 1 : -1;
  const moved = swipe.moved * inward;
  const speed = swipe.speed * inward;
  // Flicked back to the edge: called off.
  if (speed <= -FLICK_SPEED) return false;
  return (
    moved >= swipe.width * FAR_ENOUGH ||
    (moved >= FLICK_DISTANCE && speed >= FLICK_SPEED)
  );
}

/** How far the page moves for a thumb that has moved this far: a little, and less and less. */
export function follow(moved: number, edge: Edge, most = PULL_MOST): number {
  'worklet';
  const inward = edge === 'left' ? moved : -moved;
  if (inward <= 0) return 0;
  const pulled = most * (1 - Math.exp(-inward / (most * 2)));
  return edge === 'left' ? pulled : -pulled;
}

/** The tab a swipe from this edge brings, in the dial's order, or null at either end. */
export function tabAfter<T extends string>(
  order: readonly T[],
  current: T,
  edge: Edge,
): T | null {
  'worklet';
  const at = order.indexOf(current);
  if (at < 0) return null;
  return order[edge === 'right' ? at + 1 : at - 1] ?? null;
}

/** Whether the edges change tabs now: only on a tab's first page, with the dial shown and at rest. */
export function edgesChangeTabs(now: {
  platform: string;
  /** The open tab is on the dial. */
  onDial: boolean;
  firstPage: boolean;
  dialHidden: boolean;
  dialOpen: boolean;
  /** Log reading is up, not put away. */
  logUp: boolean;
  walkthrough: boolean;
}): boolean {
  return (
    TAB_SWIPE_ON.includes(now.platform) &&
    now.onDial &&
    now.firstPage &&
    !now.dialHidden &&
    !now.dialOpen &&
    !now.logUp &&
    !now.walkthrough
  );
}
