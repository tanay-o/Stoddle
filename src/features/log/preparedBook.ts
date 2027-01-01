// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The 3D book of the one in the middle of Reading now, painted once Shelf is still (1.2), so a tap
 * finds it ready to fly. Any other book flies as its flat cover and turns once it has landed.
 */
import { useEffect, useMemo } from 'react';

import { backWords } from '../../domain/backWords';
import type { BackWords } from '../../domain/backWords';
import { lendersCopy, wearsCopy } from '../../domain/bookCopy';
import type { BookCopy } from '../../domain/bookCopy';
import { shapeOf } from '../../domain/editionFacts';
import type { BookShape } from '../../domain/editionFacts';
import type { LibraryBook } from '../../domain/library';
import { borrowedOn } from '../../domain/loans';
import { quotedPick } from '../../domain/picks';
import { useBookCopies } from '../../stores/bookCopies';
import { useLibrary } from '../../stores/library';
import { lentCopyOf } from '../../stores/loanFiles';
import { useLoans } from '../../stores/loans';
import { useProfiles } from '../../stores/profiles';
import { sharpOf, useSharpFronts } from '../../stores/sharpFronts';
import { partsFor } from '../../ui/bookPartsKept';
import type { BookLook } from '../../ui/bookPartsKept';

/** Painting takes the main thread for a moment, so not while a finger may still be turning Shelf. */
const STILL_MS = 700;

/** The printed shape of a book, when it is known. */
const bookShape = (bookId: string): BookShape =>
  shapeOf(useLibrary.getState().details[bookId]?.edition?.size);

/** The same, for a page that shows the book. */
export function useBookShape(bookId: string): BookShape {
  const size = useLibrary(state => state.details[bookId]?.edition?.size);
  return useMemo(() => shapeOf(size), [size]);
}

/** What the back of its 3D book says while it isn't photographed. */
export function useBackWords(bookId: string): BackWords {
  const book = useLibrary(state => state.books.find(b => b.id === bookId));
  const details = useLibrary(state => state.details[bookId]);
  const isbn = book?.isbn ?? null;
  const olWork = book?.olWork ?? null;
  return useMemo(
    () => backWords({ isbn, olWork }, details),
    [isbn, olWork, details],
  );
}

/** How a copy looks in 3D; null without a cover of its own. */
export function lookOf(
  book: LibraryBook,
  copy: BookCopy | null,
  /** The reader's name, for the back of a Stoddle pick. */
  name: string,
  shape: BookShape,
  /** What a back with no photo says. */
  words: BackWords,
  /** The picture on its front: the sharper one, when there is one. */
  front: string | null = copy?.front ?? null,
): BookLook | null {
  if (!copy || !front) return null;
  return {
    title: book.title,
    author: book.author,
    front,
    spine: copy.spine,
    back: copy.back,
    pages: book.totalPages,
    wide: shape.wide,
    thick: shape.thick,
    condition: copy.condition,
    seed: book.id,
    pickFor: book.stoddle ? name : null,
    ...words,
  };
}

export function usePreparedBook(bookId: string | null): void {
  const cover = useLibrary(state =>
    bookId ? state.covers[bookId] : undefined,
  );
  useEffect(() => {
    if (!bookId || !cover) return;
    let live = true;
    const prepare = async () => {
      await Promise.all([
        useBookCopies.getState().load(bookId),
        useSharpFronts.getState().load(bookId),
      ]);
      const book = useLibrary.getState().books.find(b => b.id === bookId);
      const loan =
        book?.borrowed && borrowedOn(useLoans.getState().loans, bookId);
      const pick = quotedPick(book) !== null;
      // A Stoddle pick has no copy of its own: its front is the cover it wears (1.2).
      const copy = pick
        ? lendersCopy(bookId, cover, null)
        : loan
        ? lendersCopy(bookId, cover, await lentCopyOf(loan.id))
        : useBookCopies.getState().copies[bookId] ?? null;
      if (!live || !book) return;
      const name = useProfiles.getState().active()?.name ?? '';
      if (!wearsCopy(book.owned || !!loan || pick, copy, cover)) return;
      const front =
        copy?.front && copy.frontSource !== 'photo'
          ? sharpOf(useSharpFronts.getState().fronts[bookId], copy.front)
          : undefined;
      const look = lookOf(
        book,
        copy,
        name,
        bookShape(bookId),
        backWords(book, useLibrary.getState().details[bookId]),
        front,
      );
      if (look) partsFor(look);
    };
    const still = setTimeout(() => {
      prepare().catch(error => console.warn('[book3d]', error));
    }, STILL_MS);
    return () => {
      live = false;
      clearTimeout(still);
    };
  }, [bookId, cover]);
}
