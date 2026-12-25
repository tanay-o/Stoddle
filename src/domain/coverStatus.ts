// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Which books still show their binding, and why (Settings → Covers, user's decision 2026-12-15:
 * "a binding is never appreciated; it should always have a cover"). Every book counts, Stoddle
 * picks included, and a binding is never "done": each one says why it has no cover yet. Pure.
 *
 * Which book is looked for first, and when a book that found nothing is looked for again (user's
 * decisions 2026-12-16): Shelf's books first, pile by pile, and no book is ever given up on.
 */
import { isbnOfImport } from './importCsv';
import { PILE_PREVIEW, picksShelf, pileOf } from './library';
import type { BookStatus, LibraryBook } from './library';

/**
 * What the last cover lookup for a book did, in this launch. `notFound` only when Open Library
 * answered that it has no image for the book; a cover too slow to download, or one that failed,
 * is `unreachable` (2026-12-16). `limited`: Open Library's request limit was reached;
 * `isbnLimited`: the covers server's limit for covers by ISBN (2026-12-16).
 */
export type CoverOutcome =
  | 'notFound'
  | 'unreachable'
  | 'limited'
  | 'isbnLimited';

/**
 * Why a book still shows its binding (2026-12-16: always said). `noIsbn`: Open Library has no
 * cover under its title, and it has no ISBN to look up by.
 */
export type BindingReason = CoverOutcome | 'noIsbn' | 'waiting';

/** What `bindings` needs of a book. */
export type BindingBook = Pick<
  LibraryBook,
  'id' | 'title' | 'author' | 'isbn' | 'importKey'
>;

export interface Binding {
  id: string;
  title: string;
  author: string;
  reason: BindingReason;
}

/**
 * Why one book with no cover still shows its binding. A book never shows it because the reader
 * took its cover off (2026-12-16): another cover always goes on.
 */
export function bindingReason(
  book: BindingBook,
  outcomes: Readonly<Record<string, CoverOutcome>>,
): BindingReason {
  const outcome = outcomes[book.id];
  if (outcome === 'notFound' && !(book.isbn ?? isbnOfImport(book)))
    return 'noIsbn';
  return outcome ?? 'waiting';
}

/** Each book with no cover, in library order, with why. */
export function bindings(
  books: readonly BindingBook[],
  covers: Readonly<Record<string, string>>,
  outcomes: Readonly<Record<string, CoverOutcome>>,
): Binding[] {
  return books
    .filter(book => !covers[book.id])
    .map(book => ({
      id: book.id,
      title: book.title,
      author: book.author,
      reason: bindingReason(book, outcomes),
    }));
}

/** The reason as the Covers page shows it under the book. */
export function bindingReasonText(
  reason: BindingReason,
  never: boolean,
): string {
  switch (reason) {
    case 'notFound':
      return 'Open Library has no cover for this one yet. Stoddle looks again tomorrow.';
    case 'noIsbn':
      return 'Open Library has no cover under this title. Adding the ISBN in Edit book may help.';
    case 'unreachable':
      return "Open Library didn't answer. Stoddle keeps trying.";
    case 'limited':
      return 'Open Library asked for a short break. Stoddle tries again in a few minutes.';
    case 'isbnLimited':
      return 'Open Library asked for a short break. Stoddle tries again in a few minutes.';
    case 'waiting':
      return never ? 'Internet lookups is set to Never.' : 'Waiting its turn.';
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
 * The books Shelf shows without See all: all of Reading now, which has none (user's decision
 * 2026-12-26), then the top of the Stoddle picks shelf and of each pile below.
 */
export function shownOnShelf<B extends LibraryBook>(books: readonly B[]): B[] {
  return COVER_PILES.flatMap((status, i) => {
    const pile = pileOf([...books], status) as B[];
    return i === 0
      ? [...pile, ...(picksShelf([...books]) as B[]).slice(0, PILE_PREVIEW)]
      : pile.slice(0, PILE_PREVIEW);
  });
}

/**
 * Books in the order their covers are looked for (user's decision 2026-12-16): the books Shelf
 * shows first (all of Reading now, then the first `PILE_PREVIEW` of each pile below it, pile by
 * pile), then the rest of each pile in the same order. Each pile keeps Shelf's own order. Of the
 * books Shelf shows, `first` go before the others, in their own order: the covers that drift
 * across an import's page (1.1).
 */
export function coverOrder<B extends LibraryBook>(
  books: readonly B[],
  first: ReadonlySet<string> = new Set(),
): B[] {
  const shown = shownOnShelf(books);
  const placed = new Set(shown.map(b => b.id));
  const rest = COVER_PILES.flatMap(status =>
    (pileOf([...books], status) as B[]).filter(b => !placed.has(b.id)),
  );
  for (const b of rest) placed.add(b.id);
  return [
    ...[...first].flatMap(id => shown.find(b => b.id === id) ?? []),
    ...shown.filter(b => !first.has(b.id)),
    ...rest,
    ...books.filter(b => !placed.has(b.id)),
  ];
}

/**
 * A book Open Library has no cover for (by its ISBN, or its title and author) is paused: looked
 * for again at most once a day, when the app opens (user's decision 2026-12-16), or at once when
 * its ISBN, title or author changes or the reader taps Find missing covers. A book Open Library
 * couldn't be reached for is never paused: it is tried again until it gets an answer.
 */
export const NOT_FOUND_PAUSE_MS = 24 * 60 * 60 * 1000;

/** Whether a book last found nothing so recently that it waits; `missedAt` is that time. */
export function coverPaused(
  missedAt: number | undefined,
  now: number,
): boolean {
  return missedAt !== undefined && now - missedAt < NOT_FOUND_PAUSE_MS;
}
