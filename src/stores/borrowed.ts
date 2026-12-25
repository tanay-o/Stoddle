// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * A borrowed book while it is with you (1.2): its lender's copy is its 3D book and its only cover,
 * with what they sent inside.
 */
import { useMemo } from 'react';

import { lendersCopy } from '../domain/bookCopy';
import type { BookCopy } from '../domain/bookCopy';
import { lentPages } from '../domain/copyPages';
import type { CopyPage } from '../domain/copyPages';
import { borrowedOn, copyOf } from '../domain/loans';
import type { Loan } from '../domain/loans';
import { useOwnPages } from './bookPages';
import { useLibrary } from './library';
import { useLentCopy } from './loanFiles';
import { useLoans } from './loans';

export interface BorrowedCopy {
  loan: Loan;
  /** "Jonah's copy". */
  label: string;
  copy: BookCopy;
  pages: CopyPage[];
}

const NOTHING_LENT = { quotes: [], words: [], earlier: [], pages: [] };

/** Null for any other book, one that has gone back, and one lent before 1.2 that is the reader's own. */
export function useBorrowedCopy(bookId: string): BorrowedCopy | null {
  const borrowed = useLibrary(
    state => state.books.find(b => b.id === bookId)?.borrowed === true,
  );
  const worn = useLibrary(state => state.covers[bookId]);
  const loans = useLoans(state => state.loans);
  const loan = useMemo(
    () => (borrowed ? borrowedOn(loans, bookId) : null),
    [borrowed, loans, bookId],
  );
  const lent = useLentCopy(loan?.id ?? null);
  const own = useOwnPages(bookId);
  return useMemo(
    () =>
      loan && {
        loan,
        label: copyOf(loan),
        copy: lendersCopy(bookId, worn, lent),
        pages: lentPages(
          loan.peer.name || 'Your friend',
          lent ?? NOTHING_LENT,
          own,
        ),
      },
    [loan, bookId, worn, lent, own],
  );
}
