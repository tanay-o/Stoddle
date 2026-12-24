// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What is stuck on a page of your copy, and where (1.2, F24), in the page's own points. A sticky
 * note lies anywhere on the page. A tab or a strip keeps to an edge, partly past it, so it shows
 * beside the page. A finger moves them on the UI thread, so the moving is a worklet.
 */
import { LEAF } from './book3d';
import type { Product, ProductKind } from './products';

export type Side = 'right' | 'top' | 'bottom';
type Note = Extract<Product, { kind: 'note' }>;
type Edged = Exclude<Product, { kind: 'note' }>;

export type Stuck =
  /** `x`, `y`: the middle of the note. */
  | { id: string; product: Note; x: number; y: number }
  /** `at`: how far along the edge, from 0 to 1. */
  | { id: string; product: Edged; side: Side; at: number };

/** Each as it is drawn: a tab points right and a strip up. `out` is how much is past the edge. */
export const STUCK_SIZE = {
  note: { width: 66, height: 63.4, out: 0 },
  tab: { width: 29, height: 18, out: 17 },
  strip: { width: 19.7, height: 100, out: 20 },
} as const;

/** The ends of an edge, where the paper is worn and nothing sticks. */
const END = 14;
/** How much of a note may hang over the edge of the page. */
const HANGS = 20;

const between = (low: number, high: number, x: number) => {
  'worklet';
  return Math.max(low, Math.min(high, x));
};
const along = (at: number, long: number) => {
  'worklet';
  return END + at * (long - END * 2);
};

/** The point a finger moves it by: a note's middle, or where it crosses the edge. */
export function gripOf(stuck: Stuck): { x: number; y: number } {
  'worklet';
  if ('x' in stuck) return { x: stuck.x, y: stuck.y };
  const { side, at } = stuck;
  if (side === 'right') return { x: LEAF.width, y: along(at, LEAF.height) };
  return {
    x: along(at, LEAF.width),
    y: side === 'top' ? 0 : LEAF.height,
  };
}

/** It, moved so its grip is as near `x`, `y` as it may be. */
export function movedTo(stuck: Stuck, x: number, y: number): Stuck {
  'worklet';
  if ('x' in stuck) {
    const { width, height } = STUCK_SIZE.note;
    return {
      ...stuck,
      x: between(width / 2 - HANGS, LEAF.width - width / 2 + HANGS, x),
      y: between(height / 2 - HANGS, LEAF.height - height / 2 + HANGS, y),
    };
  }
  const right = LEAF.width - x;
  const bottom = LEAF.height - y;
  const side =
    right <= y && right <= bottom ? 'right' : y <= bottom ? 'top' : 'bottom';
  const long = side === 'right' ? LEAF.height : LEAF.width;
  const from = side === 'right' ? y : x;
  return {
    ...stuck,
    side,
    at: between(0, 1, (from - END) / (long - END * 2)),
  };
}

/** Where its middle is, and how many degrees it is turned from the way it is drawn. */
export function lies(stuck: Stuck): { x: number; y: number; roll: number } {
  'worklet';
  if ('x' in stuck) return { x: stuck.x, y: stuck.y, roll: 0 };
  const { x, y } = gripOf(stuck);
  const tab = stuck.product.kind === 'tab';
  const { width, height, out } = STUCK_SIZE[stuck.product.kind];
  const inside = (tab ? width : height) / 2 - out;
  const upright = tab ? -90 : 0;
  if (stuck.side === 'right') return { x: x - inside, y, roll: upright + 90 };
  if (stuck.side === 'top') return { x, y: y + inside, roll: upright };
  return { x, y: y - inside, roll: upright + 180 };
}

/** A new one, clear of those of its kind already there. */
export function stickOn(
  here: readonly Stuck[],
  product: Product,
  id: string,
): Stuck {
  const kind: ProductKind = product.kind;
  const n = here.filter(s => s.product.kind === kind).length;
  if (product.kind === 'note')
    return movedTo({ id, product, x: 0, y: 0 }, 136, 110 + (n % 4) * 34);
  return product.kind === 'tab'
    ? { id, product, side: 'right', at: (0.2 + n * 0.19) % 1 }
    : { id, product, side: 'top', at: (((0.96 - n * 0.19) % 1) + 1) % 1 };
}
