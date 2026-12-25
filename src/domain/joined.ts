// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What a book keeps of the copies joined into it (1.2, user's request, 2026-12-26): their ISBN and
 * page count, and when. Until then the second ISBN was lost.
 */
import { isbnOfImport } from './importCsv';
import { toIsbn13 } from './isbn';
import type { LibraryBook } from './library';

export interface JoinedCopy {
  /** Null for a copy that had none. */
  isbn: string | null;
  /** 0 when it wasn't known. */
  pages: number;
  joinedAt: number;
}

type Copy = Pick<LibraryBook, 'isbn' | 'importKey' | 'totalPages' | 'joined'>;

/** The ISBN a book goes by: its own, else the one its import gave. */
export const isbnOf = (book: Pick<LibraryBook, 'isbn' | 'importKey'>) =>
  book.isbn ?? isbnOfImport(book);

/** Every ISBN a book is known by, its joined copies' too. */
export function knownIsbns(book: Omit<Copy, 'totalPages'>): string[] {
  return [
    book.isbn,
    isbnOfImport(book),
    ...(book.joined ?? []).map(copy => copy.isbn),
  ].filter((isbn): isbn is string => isbn !== null);
}

const oneEach = (copies: JoinedCopy[]): JoinedCopy[] =>
  copies.filter(
    (copy, i) =>
      copies.findIndex(
        c =>
          c.isbn === copy.isbn && (c.isbn !== null || c.pages === copy.pages),
      ) === i,
  );

/**
 * The ISBN and the joined copies of `keep` once `other` is joined into it. A book without an ISBN
 * takes the other's, and then it is its own old copy that is listed.
 */
export function joinCopies(
  keep: Copy,
  other: Copy,
  now: number,
): { isbn: string | null; joined: JoinedCopy[] } {
  const takes = keep.isbn === null && other.isbn !== null;
  const listed = takes ? keep : other;
  return {
    isbn: keep.isbn ?? other.isbn,
    joined: oneEach([
      ...(keep.joined ?? []),
      { isbn: isbnOf(listed), pages: listed.totalPages, joinedAt: now },
      ...(other.joined ?? []),
    ]),
  };
}

/** Another edition's code and page count, as a copy to join: its ISBN is the book's own only when that has none. */
export const editionToJoin = (
  book: Copy,
  edition: { isbn: string | null; pages: number },
): Copy => ({
  isbn: isbnOf(book) === null ? edition.isbn : null,
  importKey: edition.isbn,
  totalPages: edition.pages,
});

/** Whether joining this edition would tell the book anything it doesn't know. */
export function joinsSomething(
  book: Copy,
  edition: { isbn: string | null; pages: number },
): boolean {
  if (edition.isbn !== null) return !knownIsbns(book).includes(edition.isbn);
  return (
    edition.pages > 0 &&
    edition.pages !== book.totalPages &&
    !(book.joined ?? []).some(copy => copy.pages === edition.pages)
  );
}

const MOST = 50;

/** Joined copies as saved or exported; anything odd is left out. */
export function readJoined(value: unknown): JoinedCopy[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MOST).flatMap((each: unknown) => {
    if (typeof each !== 'object' || each === null) return [];
    const { isbn, pages, joinedAt } = each as Record<string, unknown>;
    if (
      typeof pages !== 'number' ||
      !Number.isFinite(pages) ||
      typeof joinedAt !== 'number' ||
      !Number.isFinite(joinedAt)
    )
      return [];
    return [
      {
        isbn: typeof isbn === 'string' ? toIsbn13(isbn) : null,
        pages: Math.max(0, Math.floor(pages)),
        joinedAt,
      },
    ];
  });
}

/** The same, from the text a phone keeps them as. */
export function parseJoined(text: string): JoinedCopy[] {
  try {
    return readJoined(JSON.parse(text));
  } catch {
    return [];
  }
}
