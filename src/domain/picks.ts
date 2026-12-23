/**
 * Stoddle picks (user's decisions 2026-11-28, 2026-12-03 and 2026-12-16): a starter library an
 * empty library can add in one tap, curated for the reader from the genres on their profile, and
 * spread over the shelves to show what Stoddle looks like full.
 *
 * Picks are examples, not the reader's reading: they don't count in stats (`countedBooks`) and
 * Settings removes them. Reading now shows progress through `pageFloor`, so there are
 * no made-up sessions. Once the reader logs, rates, moves or edits a pick it becomes their own
 * book. Covers aren't bundled (Open Library's licence doesn't allow it): each pick names its Open
 * Library cover id, and the cover is downloaded when the picks are added. The catalog
 * (`picksCatalog.ts`) is made by `scripts/resolve-picks.py`, which checks every book's work ID,
 * ISBN, cover and page count against Open Library first.
 */
import { importKeyOf, planImport } from './importCsv';
import type { BookStatus, LibraryBook } from './library';
import { GENRES } from './profiles';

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

/** The most picks one tap adds (user's decision 2026-12-16). */
export const MAX_PICKS = 50;

/** How many picks go on Reading now, then Finished, then Didn't finish; the rest Want to read. */
export const PICKS_PER_SHELF = 4;

/**
 * The catalog books for `genres`: the first of each genre, then the second of each, and so on,
 * until `max`. A book in two genres comes once. No genre (an older profile) means every genre.
 */
export function choosePicks(
  genres: readonly string[],
  catalog: readonly CatalogPick[],
  max = MAX_PICKS,
): CatalogPick[] {
  const wanted = GENRES.filter(g => genres.includes(g));
  const order = wanted.length > 0 ? wanted : GENRES;
  const lists = order.map(genre =>
    catalog.filter(p => p.genre === genre).sort((a, b) => a.rank - b.rank),
  );
  const chosen: CatalogPick[] = [];
  const seen = new Set<string>();
  const longest = Math.max(0, ...lists.map(list => list.length));
  for (let place = 0; place < longest && chosen.length < max; place++) {
    for (const list of lists) {
      const pick = list[place];
      if (!pick || chosen.length >= max) continue;
      const key = pick.workId || pickKey(pick);
      if (seen.has(key)) continue;
      seen.add(key);
      chosen.push(pick);
    }
  }
  return chosen;
}

/** A number from 0 to 1 that a title always gets, so the made-up pages don't move. */
function share(text: string): number {
  // The same string hash as `bindingForSeed`.
  let hash = 0;
  for (const char of text)
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 2147483647;
  return hash / 2147483647;
}

/**
 * The chosen books on shelves, as Stoddle picks always were: four on Reading now part way in,
 * four Finished and rated, four stopped, the rest on Want to read. Fewer books fill the shelves
 * in that order.
 */
export function spreadPicks(chosen: readonly CatalogPick[]): Pick[] {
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
    const shelf = Math.floor(index / PICKS_PER_SHELF);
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

/** The genres named in words: three at most, else how many. */
function genreWords(genres: readonly string[]): string {
  const known = GENRES.filter(g => genres.includes(g));
  if (known.length === 0 || known.length === GENRES.length)
    return 'every genre';
  if (known.length > 3) return `your ${known.length} genres`;
  if (known.length === 1) return known[0]!;
  return `${known.slice(0, -1).join(', ')} and ${known[known.length - 1]}`;
}

/** What Add Stoddle picks says before it adds `count` books curated from `genres`. */
export function picksMessage(genres: readonly string[], count: number): string {
  return `${count} ${count === 1 ? 'book' : 'books'} from ${genreWords(
    genres,
  )}, to look around with. They don't count in your stats, and you can remove them in Settings.`;
}

/** The import key a pick is known by, so it is added once and its cover found again. */
export const pickKey = (pick: Pick | CatalogPick) =>
  importKeyOf(pick.title, pick.author, null);

/** A pick as a library book, added `now`, marked as a pick. */
export function pickAsBook(pick: Pick, id: string, now: number): LibraryBook {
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
    ...(pick.workId && { olWork: pick.workId }),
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
      isbn: pick.isbn,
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
