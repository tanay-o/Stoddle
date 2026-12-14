// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Stoddle picks (user's decisions 2026-11-28 and 2026-12-03): a starter library an empty
 * library can add in one tap, a few books on each shelf, to show what Stoddle looks like full.
 *
 * Picks are examples, not the reader's reading: they don't count in stats (`countedBooks`) and
 * Settings → Reading removes them. Reading now shows progress through `pageFloor`, so there are
 * no made-up sessions. Once the reader logs, rates, moves or edits a pick it becomes their own
 * book. Covers aren't bundled (Open Library's licence doesn't allow it): each pick names its Open
 * Library cover id, found once by hand, and the cover is downloaded when the picks are added.
 */
import { importKeyOf, planImport } from './importCsv';
import type { BookStatus, LibraryBook } from './library';

export interface Pick {
  title: string;
  author: string;
  status: BookStatus;
  totalPages: number;
  /** The Open Library cover id of the edition whose cover it wears. */
  coverId: number;
  /** Reading now: the page it's on. */
  page?: number;
  /** Finished: the rating, 0.5 to 5. */
  rating?: number;
  /** Didn't finish: the page it stopped on. */
  stoppedPage?: number;
}

export const STODDLE_PICKS: readonly Pick[] = [
  // Reading now
  {
    title: 'Dune',
    author: 'Frank Herbert',
    status: 'reading',
    totalPages: 688,
    page: 288,
    coverId: 11481354,
  },
  {
    title: 'The Left Hand of Darkness',
    author: 'Ursula K. Le Guin',
    status: 'reading',
    totalPages: 304,
    page: 195,
    coverId: 10618463,
  },
  {
    title: 'The Idiot',
    author: 'Elif Batuman',
    status: 'reading',
    totalPages: 423,
    page: 118,
    coverId: 8054401,
  },
  {
    title: 'Parable of the Sower',
    author: 'Octavia E. Butler',
    status: 'reading',
    totalPages: 345,
    page: 276,
    coverId: 10466266,
  },
  // Want to read
  {
    title: 'The Count of Monte Cristo',
    author: 'Alexandre Dumas',
    status: 'want',
    totalPages: 1276,
    coverId: 14643529,
  },
  {
    title: 'Catch-22',
    author: 'Joseph Heller',
    status: 'want',
    totalPages: 463,
    coverId: 6468653,
  },
  {
    title: 'The Hobbit',
    author: 'J.R.R. Tolkien',
    status: 'want',
    totalPages: 310,
    coverId: 14627509,
  },
  {
    title: 'The Handmaid’s Tale',
    author: 'Margaret Atwood',
    status: 'want',
    totalPages: 352,
    coverId: 8231851,
  },
  {
    title: 'Project Hail Mary',
    author: 'Andy Weir',
    status: 'want',
    totalPages: 496,
    coverId: 11200092,
  },
  // Finished
  {
    title: 'Frankenstein',
    author: 'Mary Shelley',
    status: 'finished',
    totalPages: 240,
    rating: 5,
    coverId: 12356249,
  },
  {
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    status: 'finished',
    totalPages: 351,
    rating: 4.5,
    coverId: 14858485,
  },
  {
    title: 'The Bell Jar',
    author: 'Sylvia Plath',
    status: 'finished',
    totalPages: 261,
    rating: 5,
    coverId: 8477115,
  },
  {
    title: 'A Room of One’s Own',
    author: 'Virginia Woolf',
    status: 'finished',
    totalPages: 143,
    rating: 4.5,
    coverId: 6559057,
  },
  // Didn't finish
  {
    title: 'Infinite Jest',
    author: 'David Foster Wallace',
    status: 'dnf',
    totalPages: 1079,
    stoppedPage: 205,
    coverId: 8237639,
  },
  {
    title: 'Atlas Shrugged',
    author: 'Ayn Rand',
    status: 'dnf',
    totalPages: 1168,
    stoppedPage: 140,
    coverId: 362277,
  },
  {
    title: 'Neuromancer',
    author: 'William Gibson',
    status: 'dnf',
    totalPages: 271,
    stoppedPage: 92,
    coverId: 283860,
  },
  {
    title: 'The Feminine Mystique',
    author: 'Betty Friedan',
    status: 'dnf',
    totalPages: 352,
    stoppedPage: 160,
    coverId: 95389,
  },
];

/** The import key a pick is known by, so it is added once and its cover found again. */
export const pickKey = (pick: Pick) =>
  importKeyOf(pick.title, pick.author, null);

/** A pick as a library book, added `now`, marked as a pick. */
export function pickAsBook(pick: Pick, id: string, now: number): LibraryBook {
  const done = pick.status === 'finished' || pick.status === 'dnf';
  return {
    id,
    isbn: null,
    title: pick.title,
    author: pick.author,
    totalPages: pick.totalPages,
    binding: null,
    status: pick.status,
    addedAt: now,
    finishedAt: done ? now : null,
    pageFloor: pick.status === 'reading' ? pick.page ?? 0 : 0,
    startedAt: pick.status === 'want' ? null : now,
    rating: pick.status === 'finished' ? pick.rating ?? null : null,
    review: null,
    stoppedPage: pick.status === 'dnf' ? pick.stoppedPage ?? null : null,
    dnfReason: null,
    importKey: pickKey(pick),
    pick: true,
  };
}

/** The picks not in `library` yet, as books, each with its cover id; the rest are counted. */
export function planPicks(
  library: LibraryBook[],
  picks: readonly Pick[],
  now: number,
  newId: () => string,
): { add: { book: LibraryBook; coverId: number }[]; already: number } {
  const byKey = new Map(picks.map(pick => [pickKey(pick), pick]));
  const plan = planImport(
    library,
    picks.map(pick => ({
      title: pick.title,
      author: pick.author,
      totalPages: pick.totalPages,
      status: pick.status,
      addedAt: now,
      startedAt: null,
      finishedAt: null,
      rating: null,
      review: null,
      earlierReads: [],
      isbn: null,
      importKey: pickKey(pick),
    })),
  );
  return {
    add: plan.add.map(found => {
      const pick = byKey.get(found.importKey)!;
      return { book: pickAsBook(pick, newId(), now), coverId: pick.coverId };
    }),
    already: plan.already,
  };
}
