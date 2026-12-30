// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The Reading-now shelf's geometry: covers sit on a gentle arc, highest in the middle, like a
 * hand of cards held loosely. It is a slight bend, not a full ellipse. Each function is a
 * worklet, so the shelf runs it on the UI thread while it scrolls.
 */

export interface ShelfCurve {
  /** How far a cover one step from the middle drops, in points; it grows with the square. */
  lift: number;
  /** How far a cover one step from the middle leans, in degrees. */
  tilt: number;
  /** How much smaller a cover one step from the middle is. */
  shrink: number;
}

/** Past this many steps from the middle, covers stop bending further. */
export const SHELF_REACH = 2;

/**
 * Reading now's middle cover stands taller than the rest: `grow` is how much bigger it is (0.2 is
 * a fifth), and `spread` how far, in points, its neighbours stand back to make room. Both follow
 * the scroll, so a cover grows as it slides into the middle and shrinks as it leaves.
 */
export interface ShelfFocus {
  grow: number;
  spread: number;
}

export interface CoverPose {
  translateX: number;
  translateY: number;
  rotateDeg: number;
  scale: number;
}

/**
 * Where a cover sits, given how many cover-widths it is from the middle (negative to the left).
 * With `flat` (Reduce Motion), every cover stands straight in a row. With `focus` (Reading now),
 * the middle cover is bigger and its neighbours stand back.
 */
export function coverPose(
  offset: number,
  curve: ShelfCurve,
  flat = false,
  focus?: ShelfFocus,
): CoverPose {
  'worklet';
  if (flat) return { translateX: 0, translateY: 0, rotateDeg: 0, scale: 1 };
  const d = Math.max(-SHELF_REACH, Math.min(SHELF_REACH, offset));
  const bend = 1 - curve.shrink * Math.abs(d);
  if (!focus) {
    return {
      translateX: 0,
      translateY: curve.lift * d * d,
      rotateDeg: curve.tilt * d,
      scale: bend,
    };
  }
  // 1 in the middle, 0 a step away: the middle cover's extra size and its neighbours' push both
  // ride on it, so neither jumps as a cover lands.
  const near = Math.max(0, 1 - Math.abs(d));
  return {
    translateX: Math.sign(d) * focus.spread * Math.min(Math.abs(d), 1),
    translateY: curve.lift * d * d,
    rotateDeg: curve.tilt * d,
    scale: bend * (1 + focus.grow * near),
  };
}

/**
 * Where a cover is while a shelf's books come in, `out` from 1 to 0: books left of the middle come
 * from the left and the others from the right, along the shelf's own curve. The middle one comes from
 * `from`'s side. In cover-widths from the middle, like `offset`; `far` is how many it takes to be out
 * of sight.
 */
export function flyingOffset(
  offset: number,
  out: number,
  far: number,
  from: 1 | -1,
): number {
  'worklet';
  if (out === 0) return offset;
  const side = offset < -0.01 ? -1 : offset > 0.01 ? 1 : from;
  return offset + side * out * far;
}

/** The shelf's bend across `width`, as an SVG path: its ends at `y`, its middle `dip` lower. */
export function bendPath(width: number, y: number, dip: number): string {
  return `M0 ${y} Q ${width / 2} ${y + 2 * dip} ${width} ${y}`;
}

/** The value at place `at` of a row of them, part of the way between two places too. */
export function valueAt(values: readonly number[], at: number): number {
  'worklet';
  const last = values.length - 1;
  if (last < 0) return 0;
  const p = Math.max(0, Math.min(last, at));
  const i = Math.min(Math.max(0, last - 1), Math.floor(p));
  const next = values[Math.min(last, i + 1)]!;
  return values[i]! + (next - values[i]!) * (p - i);
}

/** The other way round: the place in a rising row where it reaches `value`. */
export function placeOf(values: readonly number[], value: number): number {
  'worklet';
  const last = values.length - 1;
  if (last <= 0 || value <= values[0]!) return 0;
  for (let i = 1; i <= last; i++) {
    const [from, to] = [values[i - 1]!, values[i]!];
    if (value <= to)
      return i - 1 + (to > from ? (value - from) / (to - from) : 1);
  }
  return last;
}

/**
 * Where the middle of each cover is along a shelf of books of their own widths, from the first
 * one's, with the same gap between every two (2026-12-31).
 */
export function shelfMiddles(widths: readonly number[], gap: number): number[] {
  const middles: number[] = [];
  widths.forEach((width, i) => {
    middles.push(
      i === 0 ? 0 : middles[i - 1]! + (widths[i - 1]! + width) / 2 + gap,
    );
  });
  return middles;
}

/** The cover in the middle of the shelf, from how far it has scrolled. */
export function centredIndex(
  scrollX: number,
  step: number,
  count: number,
): number {
  'worklet';
  if (count <= 0 || step <= 0) return 0;
  const index = Math.round(scrollX / step);
  return Math.max(0, Math.min(count - 1, index));
}

/** How far to scroll so that cover `index` sits in the middle. */
export function scrollFor(index: number, step: number): number {
  'worklet';
  return Math.max(0, index) * step;
}

/**
 * The book a pile's shelf starts on: the middle one, so a short pile sits centred as a group
 * (one book alone in the middle, three with the second in the middle).
 */
export function startIndex(count: number): number {
  'worklet';
  return count <= 0 ? 0 : Math.floor((count - 1) / 2);
}

/** How far ahead a fling's speed carries the shelf, in seconds of travel at that speed. */
const FLING_CARRY = 0.2;

/**
 * The cover a released shelf comes to rest on: from where it is now (`scrollX`, mid-flight or
 * not), carried on by `velocity` (points per second, positive toward later covers).
 */
export function settleIndex(
  scrollX: number,
  velocity: number,
  count: number,
  step: number,
): number {
  'worklet';
  return centredIndex(scrollX + velocity * FLING_CARRY, step, count);
}

/** Keeps a scroll between the first cover and the last of `count` in the middle. */
export function clampScroll(x: number, count: number, step: number): number {
  'worklet';
  return Math.max(0, Math.min(Math.max(0, count - 1) * step, x));
}

/**
 * How present the middle book's title is while the shelf turns: 1 with a cover at rest in the
 * middle, falling to 0 a quarter of the way to the next, so the title has gone before it changes
 * halfway. Ease-in on the way out, so a small nudge barely dims it. With `books` given, the slot
 * after the last book (Add a book) has no title: 0 while it is the middle one.
 */
export function shelfFocus(
  scrollX: number,
  step: number,
  books?: number,
): number {
  'worklet';
  if (step <= 0) return 1;
  const along = scrollX / step;
  if (books !== undefined && Math.round(along) >= books) return 0;
  const off = Math.abs(along - Math.round(along));
  const t = Math.min(1, off * 4);
  return 1 - t * t;
}
