// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The printed size of a book on this phone (2026-12-31): its owner's for a borrowed one, else what a
 * library said, else what its circle was told. Null where nobody knows.
 */
import { useCallback } from 'react';
import { useShallow } from 'zustand/react/shallow';

import type { PrintedSize } from '../domain/editionFacts';
import { isOpen } from '../domain/loans';
import { sameEdition } from './bookSizes';
import { useCircles } from './circles';
import { useLibrary } from './library';
import { useLoans } from './loans';

type Library = Pick<
  ReturnType<typeof useLibrary.getState>,
  'books' | 'details' | 'links'
>;
type Loans = ReturnType<typeof useLoans.getState>['loans'];
type Circles = ReturnType<typeof useCircles.getState>['circles'];

function sizeIn(
  bookId: string,
  { books, details, links }: Library,
  loans: Loans,
  circles: Circles,
): PrintedSize | null {
  const lent = loans.find(
    l => l.bookId === bookId && l.role === 'borrower' && isOpen(l),
  )?.edition.size;
  const own = lent ?? details[bookId]?.edition?.size;
  if (own) return own;
  const isbn = books.find(b => b.id === bookId)?.isbn;
  for (const link of links) {
    if (link.bookId !== bookId) continue;
    const there = circles
      .find(c => c.id === link.circleId)
      ?.books.find(b => b.id === link.circleBookId);
    if (there?.size && sameEdition(isbn, there.isbn)) return there.size;
  }
  return null;
}

export const printedSizeOf = (bookId: string): PrintedSize | null =>
  sizeIn(
    bookId,
    useLibrary.getState(),
    useLoans.getState().loans,
    useCircles.getState().circles,
  );

/** Asks for the size of any book, for a page that shows several. */
export function usePrintedSizes(): (bookId: string) => PrintedSize | null {
  const library = useLibrary(
    useShallow(({ books, details, links }) => ({ books, details, links })),
  );
  const loans = useLoans(state => state.loans);
  const circles = useCircles(state => state.circles);
  return useCallback(
    bookId => sizeIn(bookId, library, loans, circles),
    [library, loans, circles],
  );
}

export function usePrintedSize(bookId: string): PrintedSize | null {
  const loans = useLoans(state => state.loans);
  const circles = useCircles(state => state.circles);
  // Read again as either changes, but the same size is the same object to what draws the cover.
  return useLibrary(useShallow(state => sizeIn(bookId, state, loans, circles)));
}
