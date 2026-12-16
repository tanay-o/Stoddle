// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Which books still show their binding, and why (Settings → Covers, user's decision 2026-12-15:
 * "a binding is never appreciated; it should always have a cover"). Every book counts, Stoddle
 * picks included, and a binding is never "done": each one says why it has no cover yet. Pure.
 *
 * Which book is looked for first, and when a book that found nothing is looked for again (user's
 * decisions 2026-12-16): Shelf's books first, pile by pile, and no book is ever given up on.
 */
import { PILE_PREVIEW, pileOf } from './library';
import type { BookStatus, LibraryBook } from './library';

/** What the last cover lookup for a book did, in this launch. */
export type CoverOutcome = 'notFound' | 'unreachable';

export type BindingReason = CoverOutcome | 'takenOff' | 'waiting';

export interface Binding {
  id: string;
  title: string;
  author: string;
  reason: BindingReason;
}

/** Each book with no cover, in library order, with why. */
export function bindings(
  books: readonly { id: string; title: string; author: string }[],
  covers: Readonly<Record<string, string>>,
  outcomes: Readonly<Record<string, CoverOutcome>>,
  takenOff: ReadonlySet<string>,
): Binding[] {
  return books
    .filter(book => !covers[book.id])
    .map(book => ({
      id: book.id,
      title: book.title,
      author: book.author,
      reason: takenOff.has(book.id)
        ? 'takenOff'
        : outcomes[book.id] ?? 'waiting',
    }));
}

/** The reason as the Covers page shows it under the book. */
export function bindingReasonText(
  reason: BindingReason,
  never: boolean,
): string {
  switch (reason) {
    case 'takenOff':
      return 'You took its cover off.';
    case 'notFound':
      return 'Not on Open Library yet: Stoddle keeps looking.';
    case 'unreachable':
      return "Open Library couldn't be reached: Stoddle tries again.";
    case 'waiting':
      return never
        ? 'Internet lookups is set to Never.'
        : 'Waiting to be looked up.';
  }
}

/** Shelf's piles, top to bottom: covers are looked for in this order (2026-12-16). */
export const COVER_PILES: readonly BookStatus[] = [
  'reading',
  'next',
  'want',
  'finished',
  'dnf',
];

/**
 * Books in the order their covers are looked for (user's decision 2026-12-16): the books Shelf
 * shows first (all of Reading now, then the first `PILE_PREVIEW` of each pile below it, pile by
 * pile), then the rest of each pile in the same order. Each pile keeps Shelf's own order.
 */
export function coverOrder<B extends LibraryBook>(books: readonly B[]): B[] {
  const piles = COVER_PILES.map(status => pileOf([...books], status) as B[]);
  const shown = piles.flatMap((pile, i) =>
    i === 0 ? pile : pile.slice(0, PILE_PREVIEW),
  );
  const rest = piles.flatMap((pile, i) =>
    i === 0 ? [] : pile.slice(PILE_PREVIEW),
  );
  const placed = new Set([...shown, ...rest].map(b => b.id));
  return [...shown, ...rest, ...books.filter(b => !placed.has(b.id))];
}

/**
 * A book Open Library has no cover for (by its ISBN, or its title and author) is paused: looked
 * for again at most once a day, when the app opens (user's decision 2026-12-16), or at once when
 * its ISBN, title or author changes or the reader taps Find missing covers. A book Open Library
 * couldn't be reached for is never paused: it is tried again until it gets an answer.
 */
export const NOT_FOUND_PAUSE_MS = 24 * 60 * 60 * 1000;

/** Whether a book last found nothing so recently that it waits; `missedAt` is that time. */
export function coverPaused(missedAt: number | undefined, now: number): boolean {
  return missedAt !== undefined && now - missedAt < NOT_FOUND_PAUSE_MS;
}
