// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Paste a list (1.1; one page since 1.2, user-approved pictures 2026-12-26): each title typed or
 * pasted as a book, the matches Open Library has for it, which the reader ticks or crosses one after
 * another, and the shelf it goes on. Pure: the lookups are in `stores/pastedList.ts`.
 */
import { matchesBook } from './bookLookup';
import type { FoundBook } from './bookLookup';
import { looksLikeAppExport } from './exportData';
import { readPastedList } from './importAny';
import {
  bookHere,
  importKeyOf,
  isPlaceholderTitle,
  normalise,
} from './importCsv';
import { joinsSomething, knownIsbns } from './joined';
import type { ImportedBook } from './importCsv';
import type { BookStatus, LibraryBook } from './library';

/**
 * `waiting`: not looked up yet. `found`: `match` is shown, to tick or cross. `notFound`: Open
 * Library has none, or each was crossed. `typed`: it stays as typed. `here`: already in the library,
 * so not added.
 */
export type PastedState = 'waiting' | 'found' | 'notFound' | 'typed' | 'here';

export interface PastedBook {
  /** Its place in the list, which never changes. */
  key: number;
  typed: ImportedBook;
  state: PastedState;
  /** What it is taken to be, once ticked; null keeps it as typed. */
  match: FoundBook | null;
  /** Everything the lookup offered, for Choose another match. */
  matches: FoundBook[];
  /** The shelf it goes on: Want to read until the reader says otherwise. */
  status: BookStatus;
  /** Left out by the reader. */
  out: boolean;
  /** The library book it already is. */
  hereId: string | null;
  /** Its match was ticked. */
  right?: boolean;
  /** The matches crossed, which aren't shown again. */
  wrong?: FoundBook[];
  /** The reader has given the author (or an ISBN's title), the last resort: not asked twice. */
  told?: boolean;
  /** It was never looked up: offline, or lookups are off. */
  unasked?: boolean;
  /** Its ISBN and page count go on that book when the list is added (1.2). */
  joins?: boolean;
}

export type PasteError = 'EMPTY' | 'STODDLE_EXPORT';

/** The books in a pasted text, each waiting to be looked up unless it is already here. */
export function pasteList(
  text: string,
  library: readonly LibraryBook[],
  timeZone: string,
  now: number,
  /** The first book's key, when there is a list already. */
  from = 0,
): { ok: true; books: PastedBook[] } | { ok: false; error: PasteError } {
  if (looksLikeAppExport(text)) return { ok: false, error: 'STODDLE_EXPORT' };
  const read = readPastedList(text, timeZone, now);
  if (read.length === 0) return { ok: false, error: 'EMPTY' };
  return {
    ok: true,
    books: read.map((typed, i) =>
      placed(
        {
          key: from + i,
          typed,
          state: 'waiting',
          match: null,
          matches: [],
          status: typed.status,
          out: false,
          hereId: null,
        },
        library,
      ),
    ),
  };
}

/** The book as `here` when the library has it, else as it is. */
function placed(book: PastedBook, library: readonly LibraryBook[]): PastedBook {
  const here = bookHere(library, toImport(book));
  return here ? { ...book, state: 'here', hereId: here.id } : book;
}

/** The first hit that surely is the book typed, or null. */
export function sureMatch(
  hits: readonly FoundBook[],
  title: string,
  author: string,
): FoundBook | null {
  const sure = hits.find(hit => matchesBook(hit, title, author));
  if (sure || /[a-z0-9]/i.test(title.normalize('NFD'))) return sure ?? null;
  // Open Library often has the author of such a title in Latin letters: the title alone will do.
  const wanted = normalise(title);
  return hits.find(hit => normalise(hit.title) === wanted) ?? null;
}

const sameNames = (a: FoundBook, b: FoundBook) =>
  normalise(a.title) === normalise(b.title) &&
  normalise(a.author) === normalise(b.author);

/** The next match to show: the surest, then in Open Library's order, and never one crossed. */
function nextMatch(
  hits: readonly FoundBook[],
  wrong: readonly FoundBook[],
  asked: { title: string; author: string },
): FoundBook | null {
  const left = hits.filter(hit => !wrong.some(no => sameNames(no, hit)));
  return sureMatch(left, asked.title, asked.author) ?? left[0] ?? null;
}

/** The book with this match to tick or cross, or with none left. */
function showing(
  book: PastedBook,
  match: FoundBook | null,
  library: readonly LibraryBook[],
): PastedBook {
  const { typed } = book;
  // With the author known there is nothing more to ask: it stays as typed.
  const none = book.told ? 'typed' : 'notFound';
  const next: PastedBook = {
    ...book,
    match,
    state: match ? 'found' : none,
    hereId: null,
    right: false,
    joins: false,
  };
  // An ISBN alone is no title to find on the shelf.
  return match || !isPlaceholderTitle(typed.title)
    ? placed(next, library)
    : next;
}

/** The book once Open Library has answered with `hits`, best first. */
export function settle(
  book: PastedBook,
  hits: readonly FoundBook[],
  library: readonly LibraryBook[],
  asked: { title: string; author: string } = book.typed,
): PastedBook {
  return showing(
    { ...book, matches: [...hits], unasked: false },
    nextMatch(hits, book.wrong ?? [], asked),
    library,
  );
}

/** The reader ticked the match shown. */
export const tick = (book: PastedBook): PastedBook =>
  book.state === 'found' ? { ...book, right: true } : book;

/** The reader crossed the match shown: the next one, or none. */
export function cross(
  book: PastedBook,
  library: readonly LibraryBook[],
): PastedBook {
  if (book.state !== 'found' || !book.match) return book;
  const wrong = [...(book.wrong ?? []), book.match];
  return showing(
    { ...book, wrong },
    nextMatch(book.matches, wrong, book.typed),
    library,
  );
}

/** What the reader is asked to type for a book, as the last resort, or null. */
export function asksFor(book: PastedBook): 'author' | 'title' | null {
  if (book.out || book.told) return null;
  const nameless = isPlaceholderTitle(book.typed.title);
  if (book.state === 'notFound')
    return nameless ? 'title' : book.typed.author === '' ? 'author' : null;
  // Never looked up: it may still have its author. An ISBN is looked up later by itself.
  return book.state === 'typed' &&
    book.unasked &&
    !nameless &&
    book.typed.author === ''
    ? 'author'
    : null;
}

/** The book with the author, or an ISBN's title, as the reader typed it: looked up once more. */
export function tell(book: PastedBook, words: string): PastedBook {
  const said = words.trim();
  const what = asksFor(book);
  if (said === '' || what === null) return book;
  const title = what === 'title' ? said : book.typed.title;
  const author = what === 'author' ? said : book.typed.author;
  return {
    ...book,
    typed: {
      ...book.typed,
      title,
      author,
      importKey: importKeyOf(title, author, book.typed.isbn),
    },
    state: 'waiting',
    matches: [],
    told: true,
  };
}

/** Whether the book still needs a tick or a cross, or its answer. */
export const isOpen = (book: PastedBook): boolean =>
  !book.out &&
  (book.state === 'waiting' || (book.state === 'found' && !book.right));

/** The book when it wasn't looked up: it stays as typed. */
export function withoutAnswer(book: PastedBook): PastedBook {
  return book.state === 'waiting'
    ? { ...book, state: 'typed', unasked: true }
    : book;
}

/** The book as the match the reader chose from all of them, or as typed with null. */
export function pickMatch(
  book: PastedBook,
  match: FoundBook | null,
  library: readonly LibraryBook[],
): PastedBook {
  return placed(
    {
      ...book,
      match,
      state: match ? 'found' : 'typed',
      right: match !== null,
      told: true,
      hereId: null,
      joins: false,
    },
    library,
  );
}

/** The book as the import takes it. A typed list has no dates, so none are made up. */
export function toImport(book: PastedBook): ImportedBook {
  const { match, status } = book;
  // Dates copied with a table belong to the pile they came with.
  const typed =
    status === book.typed.status
      ? book.typed
      : { ...book.typed, status, startedAt: null, finishedAt: null };
  if (!match) return typed;
  const author = match.author || typed.author;
  return {
    ...typed,
    title: match.title,
    author,
    totalPages: match.totalPages ?? typed.totalPages,
    importKey: importKeyOf(match.title, author, typed.isbn),
  };
}

/** The books Add saves: not those already here, left out, or still to tick or cross. */
export function booksToAdd(books: readonly PastedBook[]): ImportedBook[] {
  return books
    .filter(b => b.state !== 'here' && !b.out && !isOpen(b))
    .map(toImport);
}

const editionOf = (book: PastedBook) => {
  const { isbn, totalPages } = toImport(book);
  return { isbn, pages: totalPages };
};

/** What stands between a pasted book and the copy of it on the shelf (1.2). */
export type JoinState =
  /** Its ISBN or page count can go on your copy. */
  | 'offered'
  /** They will, once the list is added. */
  | 'chosen'
  /** Your copy has this ISBN from a copy joined before. */
  | 'before'
  | null;

export function joinState(
  book: PastedBook,
  here: LibraryBook | undefined,
): JoinState {
  // A friend's copy is never made one with anything.
  if (book.state !== 'here' || !here || here.borrowed) return null;
  if (book.joins) return 'chosen';
  const edition = editionOf(book);
  if (joinsSomething(here, edition)) return 'offered';
  return (here.joined ?? []).some(
    copy => copy.isbn !== null && copy.isbn === edition.isbn,
  )
    ? 'before'
    : null;
}

/** Whether your copy would then have an ISBN more than it has. */
export const joinsIsbn = (book: PastedBook, here: LibraryBook): boolean => {
  const { isbn } = editionOf(book);
  return (
    isbn !== null &&
    knownIsbns(here).length > 0 &&
    !knownIsbns(here).includes(isbn)
  );
};

/** What Add joins with books on the shelf. */
export function copiesToJoin(
  books: readonly PastedBook[],
): { bookId: string; isbn: string | null; pages: number }[] {
  return books.flatMap(book =>
    book.joins && book.state === 'here' && book.hereId !== null && !book.out
      ? [{ bookId: book.hereId, ...editionOf(book) }]
      : [],
  );
}
