// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The 3D book of the one in the middle of Reading now, painted once Shelf is still (1.2), so a tap
 * finds it ready to fly. Any other book flies as its flat cover and turns once it has landed.
 */
import { useEffect } from 'react';

import { lendersCopy, wearsCopy } from '../../domain/bookCopy';
import type { BookCopy } from '../../domain/bookCopy';
import type { LibraryBook } from '../../domain/library';
import { borrowedOn } from '../../domain/loans';
import { quotedPick } from '../../domain/picks';
import { useBookCopies } from '../../stores/bookCopies';
import { useLibrary } from '../../stores/library';
import { lentCopyOf } from '../../stores/loanFiles';
import { useLoans } from '../../stores/loans';
import { useProfiles } from '../../stores/profiles';
import { partsFor } from '../../ui/bookPartsKept';
import type { BookLook } from '../../ui/bookPartsKept';

/** Painting takes the main thread for a moment, so not while a finger may still be turning Shelf. */
const STILL_MS = 700;

/** How a copy looks in 3D; null without a cover of its own. */
export function lookOf(
  book: LibraryBook,
  copy: BookCopy | null,
  /** The reader's name, for the back of a Stoddle pick. */
  name: string,
): BookLook | null {
  if (!copy?.front) return null;
  return {
    title: book.title,
    author: book.author,
    front: copy.front,
    spine: copy.spine,
    back: copy.back,
    pages: book.totalPages,
    condition: copy.condition,
    seed: book.id,
    pickFor: book.stoddle ? name : null,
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
      await useBookCopies.getState().load(bookId);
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
      const look = lookOf(book, copy, name);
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
