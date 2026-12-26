// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What is stuck on a page of your copy, and where (1.2, F24), in the page's own points. A sticky
 * note lies anywhere on the page. A tab or a strip keeps to an edge, partly past it, so it shows
 * beside the page. A finger moves them on the UI thread, so the moving is a worklet.
 */
import { LEAF } from './book3d';
import type { Room, Stroke } from './drawing';
import type { Stationery, StationeryKind } from './stationery';

export type Side = 'right' | 'top' | 'bottom';
type Note = Extract<Stationery, { kind: 'note' }>;
type Edged = Exclude<Stationery, { kind: 'note' }>;

/** What the reader wrote and drew on a note, the drawing in `NOTE_ROOM`'s points. */
export interface Writing {
  text?: string;
  drawing?: Stroke[];
}
export type StuckNote = {
  id: string;
  item: Note;
  /** The middle of the note. */
  x: number;
  y: number;
} & Writing;
export type Stuck =
  | StuckNote
  /** `at`: how far along the edge, from 0 to 1. */
  | { id: string; item: Edged; side: Side; at: number };

/** Each as it is drawn: a tab points right and a strip up. `out` is how much is past the edge. */
export const STUCK_SIZE = {
  note: { width: 66, height: 63.4, out: 0 },
  tab: { width: 29, height: 18, out: 17 },
  strip: { width: 19.7, height: 100, out: 20 },
} as const;

/**
 * A note's own points: two to each of the page's, so a pen is finer on a note than on the page. It
 * holds little enough for many notes to be painted and sent with a page.
 */
export const NOTE_ROOM: Room = {
  width: STUCK_SIZE.note.width * 2,
  height: STUCK_SIZE.note.height * 2,
  strokes: 120,
  points: 1500,
};
/** The most letters a note holds. */
export const NOTE_LETTERS = 200;

/** The first letters a note has room for, never half of an emoji. */
export const fitsNote = (text: string): string =>
  text.slice(0, NOTE_LETTERS).replace(/[\uD800-\uDBFF]$/, '');

/** A note with this on it; a part left empty isn't kept. */
export function written(
  note: StuckNote,
  { text = '', drawing = [] }: Writing,
): StuckNote {
  const { id, item, x, y } = note;
  return {
    id,
    item,
    x,
    y,
    ...(text.trim() ? { text: fitsNote(text) } : {}),
    ...(drawing.length > 0 ? { drawing } : {}),
  };
}

/** Without what is written on it: where it is, and how it looks from afar. */
export const unwritten = (stuck: Stuck): Stuck =>
  'x' in stuck ? written(stuck, {}) : stuck;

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
  const tab = stuck.item.kind === 'tab';
  const { width, height, out } = STUCK_SIZE[stuck.item.kind];
  const inside = (tab ? width : height) / 2 - out;
  const upright = tab ? -90 : 0;
  if (stuck.side === 'right') return { x: x - inside, y, roll: upright + 90 };
  if (stuck.side === 'top') return { x, y: y + inside, roll: upright };
  return { x, y: y - inside, roll: upright + 180 };
}

/** A new one, clear of those of its kind already there. */
export function stickOn(
  here: readonly Stuck[],
  item: Stationery,
  id: string,
): Stuck {
  const kind: StationeryKind = item.kind;
  const n = here.filter(s => s.item.kind === kind).length;
  if (item.kind === 'note')
    return movedTo({ id, item, x: 0, y: 0 }, 136, 110 + (n % 4) * 34);
  return item.kind === 'tab'
    ? { id, item, side: 'right', at: (0.2 + n * 0.19) % 1 }
    : { id, item, side: 'top', at: (((0.96 - n * 0.19) % 1) + 1) % 1 };
}
