// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Stoddle picks: the starter books added in one tap, chosen from the genres on the reader's profile.
 * Since 1.2 (user's decisions 2026-12-26) each comes with a line from it (`quotedPicks.ts`), is a 3D
 * book with things stuck on that page (`pickPage.ts`), and goes on a shelf of its own or across the
 * reader's shelves.
 *
 * A pick always stays Stoddle's (`LibraryBook.stoddle`): it never counts as owned and is never lent
 * or shared, so scanning or importing the same book adds one of the reader's own beside it. Until
 * the reader logs, rates, moves or edits it, `pick` is on too: no stat counts it and Settings
 * removes it. Covers aren't bundled (Open Library's licence doesn't allow it), and a pick isn't shown
 * before its cover has been downloaded.
 *
 * `picksCatalog.ts` holds the books picks came from before 1.2. A phone may still have some, and
 * their covers are found by it.
 */
import { importKeyOf, planImport } from './importCsv';
import type { BookStatus, LibraryBook } from './library';
import { GENRES } from './profiles';
import { QUOTED_PICKS } from './quotedPicks';
import type { QuotedPick } from './quotedPicks';

/** One book of the catalog: a genre's list, best first. */
export interface CatalogPick {
  genre: (typeof GENRES)[number];
  /** Its place in the genre's list, 1 first. */
  rank: number;
  title: string;
  author: string;
  /** An English print edition's ISBN-13, filed under `workId` on Open Library. */
  isbn: string;
  /** Its Open Library work ID, `OL…W`. */
  workId: string;
  /** The Open Library cover id of the edition whose cover it wears. */
  coverId: number;
  totalPages: number;
}

/** A pick on its shelf. */
export interface Pick {
  title: string;
  author: string;
  isbn: string | null;
  workId: string | null;
  status: BookStatus;
  totalPages: number;
  coverId: number;
  /** Reading now: the page it's on. */
  page?: number;
  /** Finished: the rating, 0.5 to 5. */
  rating?: number;
  /** Didn't finish: the page it stopped on. */
  stoppedPage?: number;
}

/** How many picks one tap adds (user's decisions 2026-12-26). */
export const MAX_PICKS = 27;
export const MIN_PICKS = 14;

/** The most that go on each of Reading now, Finished and Didn't finish; the rest Want to read. */
export const PICKS_PER_SHELF = 4;

const known = (genres: readonly string[]) =>
  GENRES.filter(genre => genres.includes(genre));

const fits = (pick: QuotedPick, genres: readonly string[]) =>
  pick.genres.some(genre => genres.includes(genre));

/**
 * The books for `genres`: the first of each genre, then the second of each, and so on, up to
 * `MAX_PICKS`. When they come to fewer than `MIN_PICKS`, books from other genres make up the
 * number. No genre (an older profile) means every genre.
 */
export function choosePicks(
  genres: readonly string[],
  catalog: readonly QuotedPick[] = QUOTED_PICKS,
): QuotedPick[] {
  const wanted = known(genres);
  const order = wanted.length > 0 ? wanted : GENRES;
  const lists = order.map(genre =>
    catalog.filter(pick => pick.genres.includes(genre)),
  );
  const chosen = new Set<QuotedPick>();
  const longest = Math.max(0, ...lists.map(list => list.length));
  for (let place = 0; place < longest; place++)
    for (const list of lists) {
      const pick = list[place];
      if (pick && chosen.size < MAX_PICKS) chosen.add(pick);
    }
  for (const pick of catalog) {
    if (chosen.size >= MIN_PICKS) break;
    chosen.add(pick);
  }
  return [...chosen];
}

/** A number from 0 to 1 that a title always gets, so the made-up pages don't move. */
function share(text: string): number {
  // The same string hash as `bindingForSeed`.
  let hash = 0;
  for (const char of text)
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 2147483647;
  return hash / 2147483647;
}

/** Where picks go: the Stoddle picks shelf, or across the reader's shelves. */
export type PickPlace = 'shelf' | 'spread';

/**
 * The chosen books where they go. On their own shelf none is started. Spread, a few each are on
 * Reading now part way in, Finished and rated, and stopped; the rest are on Want to read.
 */
export function placePicks(
  chosen: readonly QuotedPick[],
  place: PickPlace,
): Pick[] {
  const each = Math.max(
    1,
    Math.min(PICKS_PER_SHELF, Math.floor((chosen.length - 2) / 3)),
  );
  return chosen.map((book, index) => {
    const base = {
      title: book.title,
      author: book.author,
      isbn: book.isbn,
      workId: book.workId,
      totalPages: book.totalPages,
      coverId: book.coverId,
    };
    const at = (from: number, to: number) =>
      Math.max(
        1,
        Math.min(
          book.totalPages - 1,
          Math.round(
            book.totalPages * (from + (to - from) * share(book.title)),
          ),
        ),
      );
    if (place === 'shelf') return { ...base, status: 'want' };
    const shelf = Math.floor(index / each);
    if (shelf === 0) return { ...base, status: 'reading', page: at(0.2, 0.8) };
    if (shelf === 1)
      return {
        ...base,
        status: 'finished',
        rating: [4, 4.5, 5][Math.floor(share(book.title) * 3)],
      };
    if (shelf === 2)
      return { ...base, status: 'dnf', stoppedPage: at(0.15, 0.4) };
    return { ...base, status: 'want' };
  });
}

const listed = (names: readonly string[]) =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/**
 * Where `chosen` came from, in words. Only genres with a book among them are named, and books that
 * aren't from the reader's genres are said to be from others.
 */
export function picksFrom(
  genres: readonly string[],
  chosen: readonly QuotedPick[],
): string {
  const liked = known(genres).filter(genre =>
    chosen.some(pick => pick.genres.includes(genre)),
  );
  if (liked.length === 0) return 'Books from many genres, to start you off.';
  const from =
    liked.length > 3
      ? `${liked.length} of the genres you like`
      : `${listed(liked)}, which you like`;
  const own = chosen.filter(pick => fits(pick, liked)).length;
  if (own === chosen.length) return `Chosen for you from ${from}.`;
  return `${own} ${
    own === 1 ? 'is' : 'are'
  } from ${from}. The others are from other genres.`;
}

/** The import key a pick is known by, so it is added once and its cover found again. */
export const pickKey = (pick: { title: string; author: string }) =>
  importKeyOf(pick.title, pick.author, null);

const byKey = new Map(QUOTED_PICKS.map(pick => [pickKey(pick), pick]));

/** A book's line and where it is, when it is a pick that has one. */
export function quotedPick(
  book: { stoddle?: PickPlace; importKey: string | null } | null | undefined,
): QuotedPick | null {
  return (book?.stoddle && byKey.get(book.importKey ?? '')) || null;
}

/**
 * A pick whose cover hasn't been downloaded yet: it isn't shown until it has one (user's decision
 * 2026-12-26).
 */
export const awaitsCover = (
  book: { id: string; pick?: boolean; stoddle?: PickPlace },
  covers: Readonly<Record<string, string>>,
): boolean => !!book.stoddle && !!book.pick && !covers[book.id];

/** A pick on the Stoddle picks shelf: it leaves when it is started or moved. */
export const onPicksShelf = (book: {
  stoddle?: PickPlace;
  status: BookStatus;
}): boolean => book.stoddle === 'shelf' && book.status === 'want';

/** A pick as a library book, added `now`, marked as a pick. */
export function pickAsBook(
  pick: Pick,
  id: string,
  now: number,
  place: PickPlace,
): LibraryBook {
  const done = pick.status === 'finished' || pick.status === 'dnf';
  return {
    id,
    isbn: pick.isbn,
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
    stoddle: place,
    ...(pick.workId && { olWork: pick.workId }),
  };
}

/** The picks not in `library` yet, as books, each with its cover id; the rest are counted. */
export function planPicks(
  library: LibraryBook[],
  picks: readonly Pick[],
  now: number,
  newId: () => string,
  place: PickPlace,
): { add: { book: LibraryBook; coverId: number }[]; already: number } {
  const wanted = new Map(picks.map(pick => [pickKey(pick), pick]));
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
      isbn: pick.isbn,
      importKey: pickKey(pick),
    })),
  );
  return {
    add: plan.add.map(found => {
      const pick = wanted.get(found.importKey)!;
      return {
        book: pickAsBook(pick, newId(), now, place),
        coverId: pick.coverId,
      };
    }),
    already: plan.already,
  };
}
