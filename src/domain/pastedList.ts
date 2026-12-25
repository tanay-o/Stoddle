// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Paste a list (1.1, user's decisions 2026-12-20): each line of a pasted list as a book, what was
 * found for it on Open Library, and the shelf the reader puts it on. Pure: the lookups are in
 * `stores/pastedList.ts`.
 */
import { matchesBook } from './bookLookup';
import type { FoundBook } from './bookLookup';
import { looksLikeAppExport } from './exportData';
import { readPastedList } from './importAny';
import { bookHere, importKeyOf, normalise } from './importCsv';
import { joinsSomething, knownIsbns } from './joined';
import type { ImportedBook } from './importCsv';
import type { BookStatus, LibraryBook } from './library';

/**
 * `waiting`: not looked up yet. `notFound`: Open Library has nothing that surely is it. `typed`:
 * it wasn't looked up (lookups are off, say). `here`: already in the library, so not added.
 */
export type PastedState = 'waiting' | 'found' | 'notFound' | 'typed' | 'here';

export interface PastedBook {
  /** Its place in the list, which never changes. */
  key: number;
  typed: ImportedBook;
  state: PastedState;
  /** What it is taken to be; null keeps it as typed. */
  match: FoundBook | null;
  /** Everything the lookup offered, for Choose another match. */
  matches: FoundBook[];
  /** The shelf it goes on: Want to read until the reader says otherwise. */
  status: BookStatus;
  /** Left out by the reader. */
  out: boolean;
  /** The library book it already is. */
  hereId: string | null;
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
): { ok: true; books: PastedBook[] } | { ok: false; error: PasteError } {
  if (looksLikeAppExport(text)) return { ok: false, error: 'STODDLE_EXPORT' };
  const read = readPastedList(text, timeZone, now);
  if (read.length === 0) return { ok: false, error: 'EMPTY' };
  return {
    ok: true,
    books: read.map((typed, key) =>
      placed(
        {
          key,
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
  // `matchesBook` compares Latin letters and digits; a title without any is compared whole.
  const latin = /[a-z0-9]/i.test(title.normalize('NFD'));
  return (
    hits.find(hit =>
      latin
        ? matchesBook(hit, title, author)
        : normalise(hit.title) === normalise(title),
    ) ?? null
  );
}

/** The book once Open Library has answered with `hits`, best first. */
export function settle(
  book: PastedBook,
  hits: readonly FoundBook[],
  library: readonly LibraryBook[],
  asked: { title: string; author: string } = book.typed,
): PastedBook {
  // An ISBN names its book: whatever it finds is it.
  const match = book.typed.isbn
    ? hits[0] ?? null
    : sureMatch(hits, asked.title, asked.author);
  return placed(
    {
      ...book,
      match,
      matches: [...hits],
      state: match ? 'found' : 'notFound',
    },
    library,
  );
}

/** The book when it wasn't looked up: it stays as typed. */
export function withoutAnswer(book: PastedBook): PastedBook {
  return book.state === 'waiting' ? { ...book, state: 'typed' } : book;
}

/** The book as the match the reader chose, or as typed with null. */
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

/** The books Add saves: not those already here, nor those left out. */
export function booksToAdd(books: readonly PastedBook[]): ImportedBook[] {
  return books.filter(b => b.state !== 'here' && !b.out).map(toImport);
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
