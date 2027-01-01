// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The printed size of a circle's books goes to its members (2026-12-31), so each is as large on every
 * phone. Admins write it, as they do the book: when they add it from their shelf, and once for a book
 * the circle had already.
 */
import {
  BOOK_SIZES_COLLECTION,
  circleBooksFromDoc,
} from '../domain/circleBooks';
import { CIRCLE_DOC, toJsonValue } from '../domain/docs';
import type { PrintedSize } from '../domain/editionFacts';
import { toIsbn13 } from '../domain/isbn';
import { useLibrary } from './library';
import { services } from './services';

/** What a library said of this book on the reader's shelf. */
export const librarySize = (
  bookId: string | null | undefined,
): PrintedSize | undefined =>
  (bookId && useLibrary.getState().details[bookId]?.edition?.size) || undefined;

/** Writes it, without the flush. */
export const writeBookSize = (
  circle: string,
  bookId: string,
  size: PrintedSize,
): Promise<void> =>
  services().mesh.mapSet(
    circle,
    CIRCLE_DOC,
    BOOK_SIZES_COLLECTION,
    bookId,
    toJsonValue(size),
  );

/** Whether two books are the same edition, as far as their ISBNs say. */
export const sameEdition = (a?: string | null, b?: string | null): boolean =>
  !a || !b || (toIsbn13(a) ?? a) === (toIsbn13(b) ?? b);

/** For an admin: gives the circle the sizes this phone knows of the books it has none for. */
export async function giveBookSizes(circle: string): Promise<void> {
  const { mesh } = services();
  const books = circleBooksFromDoc(await mesh.docJson(circle, CIRCLE_DOC));
  const { links, books: shelf } = useLibrary.getState();
  let gave = false;
  for (const { id, book, size } of books) {
    if (size) continue;
    const link = links.find(
      l => l.circleId === circle && l.circleBookId === id,
    );
    const mine = link && shelf.find(b => b.id === link.bookId);
    const known = librarySize(mine?.id);
    if (!known || !sameEdition(mine?.isbn, book.isbn)) continue;
    await writeBookSize(circle, id, known);
    gave = true;
  }
  if (gave) mesh.flush(circle, CIRCLE_DOC);
}
