// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The covers that drift across the Importing page (1.1, user's design 2026-12-20): two rows, the
 * top one left to right and the bottom one right to left, holding what you are reading, will read
 * next and finished last. A book joins once its cover is on the phone, and is only ever in one
 * row. Pure.
 */
import { PILE_PREVIEW, picksShelf, pileOf } from './library';
import type { LibraryBook } from './library';

/** Covers that must be in before the rows start to move. */
export const STREAM_FROM = 3;

/** The books the rows hold, in the order their covers are fetched. */
export function streamBooks(books: readonly LibraryBook[]): LibraryBook[] {
  const pile = (status: LibraryBook['status']) =>
    pileOf([...books], status).slice(0, PILE_PREVIEW);
  const wanted = [
    ...pile('reading'),
    ...picksShelf([...books]).slice(0, PILE_PREVIEW),
    ...pile('next'),
    ...pile('finished'),
  ];
  // A library of only books to read still has something to show.
  return wanted.length < STREAM_FROM ? [...wanted, ...pile('want')] : wanted;
}

/**
 * The top and the bottom row's books, from those whose covers are here in the order they came.
 * Taking turns keeps a book in its row for good. Two books with the same picture show it once.
 */
export function streamRows(
  arrived: readonly string[],
  covers: Readonly<Record<string, string>>,
): [string[], string[]] {
  const rows: [string[], string[]] = [[], []];
  const seen = new Set<string>();
  let turn = 0;
  for (const id of arrived) {
    const image = covers[id];
    if (!image || seen.has(image)) continue;
    seen.add(image);
    rows[turn++ % 2].push(id);
  }
  return rows;
}

/** Whether the rows move yet: a few covers are in, or all there are. */
export function streamStarts(arrived: number, total: number): boolean {
  return arrived > 0 && arrived >= Math.min(STREAM_FROM, total);
}

/**
 * Where a row dragged `by` points stands: back to the books that have passed, as far as the first
 * full `screen` of them, and never past `furthest`, where the next book hasn't come in yet.
 */
export function draggedTo(
  from: number,
  by: number,
  screen: number,
  furthest: number,
): number {
  'worklet';
  return Math.max(Math.min(screen, furthest), Math.min(furthest, from + by));
}

/**
 * The next book to come in at a row's edge: one not shown yet, else the one shown longest ago,
 * else null when every other is still on screen: the row shows `onScreen` at once, this one too.
 */
export function nextCover(
  row: readonly string[],
  shown: readonly (string | null)[],
  onScreen: number,
): string | null {
  const recent = new Set(shown.slice(-Math.max(1, onScreen - 1)));
  let best: string | null = null;
  let bestAt = Infinity;
  for (const id of row) {
    const at = shown.lastIndexOf(id);
    if (at === -1) return id;
    if (!recent.has(id) && at < bestAt) {
      best = id;
      bestAt = at;
    }
  }
  return best;
}
