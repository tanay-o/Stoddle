// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A circle's books. The book a circle was made with stays where 0.8 keeps it (`meta.book`, and
 * each member's `now`, `sessions`, `weeks` and `days`) under the fixed id `main`, so phones still
 * on 0.8 keep working. Books an admin adds later live in the `room` doc's `books` collection, and
 * members log them in collections named after the book's id.
 */
import { isBindingName, resolveBinding } from './bindings';
import type { BindingName } from './bindings';
import {
  DAYS_COLLECTION,
  META_COLLECTION,
  NOW_COLLECTION,
  PALETTE_KEY,
  SESSIONS_COLLECTION,
  WEEKS_COLLECTION,
} from './docs';
import { asJson, collection, isObject, unwrap } from './docJson';
import { normalise } from './importCsv';
import { toIsbn13 } from './isbn';
import type { MemberLog } from './stats';
import type { BookMeta } from './types';

export const MAIN_BOOK = 'main';
export const BOOKS_COLLECTION = 'books';

export interface CircleBook {
  id: string;
  book: BookMeta;
  binding: BindingName;
  /** When an admin added it; 0 for the main book. */
  addedAt: number;
}

/** What the `books` collection stores per book. */
export interface StoredCircleBook {
  book: BookMeta;
  binding?: BindingName;
  addedAt: number;
}

export interface BookCollections {
  now: string;
  sessions: string;
  weeks: string;
  days: string;
}

export function bookCollections(bookId: string): BookCollections {
  if (bookId === MAIN_BOOK) {
    return {
      now: NOW_COLLECTION,
      sessions: SESSIONS_COLLECTION,
      weeks: WEEKS_COLLECTION,
      days: DAYS_COLLECTION,
    };
  }
  return {
    now: `${NOW_COLLECTION}.${bookId}`,
    sessions: `${SESSIONS_COLLECTION}.${bookId}`,
    weeks: `${WEEKS_COLLECTION}.${bookId}`,
    days: `${DAYS_COLLECTION}.${bookId}`,
  };
}

export function isBookMeta(value: unknown): value is BookMeta {
  return (
    isObject(value) &&
    typeof value.title === 'string' &&
    typeof value.author === 'string' &&
    typeof value.totalPages === 'number' &&
    value.totalPages > 0 &&
    typeof value.wordsPerPage === 'number' &&
    typeof value.startDate === 'string' &&
    typeof value.targetFinish === 'string'
  );
}

/** The book whose pages guard a chat's spoilers: its own, or the main book for the circle's chat. */
export function chatGuardBook(bookId: string | null): string {
  return bookId ?? MAIN_BOOK;
}

/** Every book of a circle from its `room` doc: the main book first, then the others oldest first. */
export function circleBooksFromDoc(doc: unknown): CircleBook[] {
  const books: CircleBook[] = [];
  const meta = collection(doc, META_COLLECTION);
  const main = isObject(meta) ? asJson(meta.book) : null;
  if (isBookMeta(main)) {
    const palette = isObject(meta) ? unwrap(meta[PALETTE_KEY]) : undefined;
    books.push({
      id: MAIN_BOOK,
      book: main,
      binding: resolveBinding(palette, main.title),
      addedAt: 0,
    });
  }
  const added = collection(doc, BOOKS_COLLECTION);
  const others: CircleBook[] = [];
  if (isObject(added)) {
    for (const [id, value] of Object.entries(added)) {
      if (id === MAIN_BOOK) continue;
      const stored = asJson(value);
      if (!isObject(stored) || !isBookMeta(stored.book)) continue;
      others.push({
        id,
        book: stored.book,
        binding: isBindingName(stored.binding)
          ? stored.binding
          : resolveBinding(undefined, stored.book.title),
        addedAt: typeof stored.addedAt === 'number' ? stored.addedAt : 0,
      });
    }
  }
  others.sort((a, b) => a.addedAt - b.addedAt || (a.id < b.id ? -1 : 1));
  return [...books, ...others];
}

/**
 * When a newly added book counts as added: now, or just after the newest book, so two books added
 * in the same millisecond (or after the clock went back) keep the order they were added in.
 */
export function nextAddedAt(
  books: Pick<CircleBook, 'addedAt'>[],
  now: number,
): number {
  const newest = Math.max(0, ...books.map(b => b.addedAt));
  return Math.max(now, newest + 1);
}

/**
 * The furthest page anyone in the circle has logged of a book, so an edit never makes the book
 * shorter than someone's progress.
 */
export function highestLoggedPage(logs: MemberLog[]): number {
  let highest = 0;
  for (const log of logs) {
    highest = Math.max(highest, log.page, log.pageFloor);
    for (const session of log.sessions)
      highest = Math.max(highest, session.endPage);
  }
  return highest;
}

/** What an admin can change on a circle book. */
export interface CircleBookEdit {
  title: string;
  author: string;
  /** A valid ISBN-13, or undefined to have none. */
  isbn?: string;
  totalPages: number;
  startDate: string;
  targetFinish: string;
}

/**
 * The circle book after an admin's edit. Everything the edit doesn't name stays: the words per
 * page, and anything a newer app version added to the book.
 */
export function editedBookMeta(
  before: BookMeta,
  edit: CircleBookEdit,
): BookMeta {
  const kept: BookMeta = { ...before };
  delete kept.isbn;
  return {
    ...kept,
    title: edit.title.trim(),
    author: edit.author.trim(),
    ...(edit.isbn ? { isbn: edit.isbn } : {}),
    totalPages: edit.totalPages,
    startDate: edit.startDate,
    targetFinish: edit.targetFinish,
  };
}

/** A shelf book that is, or may be, a circle's book. */
export interface ShelfMatch<B> {
  /** `same`: the page counts agree too. `ask`: they differ or one is missing, so the reader says. */
  kind: 'same' | 'ask';
  book: B;
}

/**
 * The library book a circle book is, when you already have it and it isn't linked to that circle
 * yet (1.1): the same ISBN, else the same title and author, whatever their case, accents and
 * punctuation. A copy with the same page count wins. Null means a new one.
 */
export function matchLibraryBook<
  B extends {
    id: string;
    isbn: string | null;
    title: string;
    author: string;
    totalPages: number;
  },
>(
  books: B[],
  links: { bookId: string; circleId: string }[],
  circleId: string | null,
  circleBook: {
    title: string;
    author: string;
    isbn?: string;
    totalPages: number;
  },
): ShelfMatch<B> | null {
  const free = books.filter(
    b => !links.some(l => l.bookId === b.id && l.circleId === circleId),
  );
  const isbn = circleBook.isbn ? toIsbn13(circleBook.isbn) : null;
  const title = normalise(circleBook.title);
  const author = normalise(circleBook.author);
  const found = [
    ...free.filter(b => isbn !== null && b.isbn === isbn),
    ...free.filter(
      b =>
        title !== '' &&
        normalise(b.title) === title &&
        normalise(b.author) === author,
    ),
  ];
  const same = found.find(b => b.totalPages === circleBook.totalPages);
  if (same) return { kind: 'same', book: same };
  return found[0] ? { kind: 'ask', book: found[0] } : null;
}

/** You read a circle book: you have logged in it, or have a page in it. */
export function readsCircleBook(log: MemberLog | null): boolean {
  return !!log && (log.sessions.length > 0 || log.page > 0);
}

/** Which of a circle's books one member reads, with their page and last session in each. */
export interface MemberReading {
  /** In the circle's book order. */
  bookIds: string[];
  pages: Record<string, number>;
  /** When their latest kept session of each book ended, or null when none is kept. */
  lastEnded: Record<string, number | null>;
}

/**
 * Who reads what, from logs that already sync: a member reads a book once their log of it has a
 * session or a page above 0. `logs` is by address, then by circle book id.
 */
export function readingOf(
  books: { id: string }[],
  logs: Record<string, Record<string, MemberLog>>,
): Record<string, MemberReading> {
  const out: Record<string, MemberReading> = {};
  for (const [address, byBook] of Object.entries(logs)) {
    const reading: MemberReading = { bookIds: [], pages: {}, lastEnded: {} };
    for (const { id } of books) {
      const log = byBook[id];
      if (!log || (log.sessions.length === 0 && log.page <= 0)) continue;
      reading.bookIds.push(id);
      reading.pages[id] = log.page;
      reading.lastEnded[id] =
        log.sessions.length > 0
          ? Math.max(...log.sessions.map(s => s.endedAt))
          : null;
    }
    out[address] = reading;
  }
  return out;
}
