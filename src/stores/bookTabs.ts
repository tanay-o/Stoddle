// SPDX-License-Identifier: AGPL-3.0-or-later
/** The tabs that stick out of your closed copies (1.2), read without the pages they are on. */
import { useEffect, useMemo } from 'react';

import { bookTabs } from '../domain/bookTabs';
import type { BookTab } from '../domain/bookTabs';
import { useBookPages } from './bookPages';
import { useLibrary } from './library';
import { useLoanFiles } from './loanFiles';
import { useLoans } from './loans';

const NONE: readonly BookTab[] = [];
/** Covers and books often change together: one read for all of it. */
const SETTLE_MS = 200;

/** Reads them for Shelf, and again when a book, its owner or its cover changes. */
export function useLoadTabs(): void {
  const books = useLibrary(state => state.books);
  const covers = useLibrary(state => state.covers);
  // What a lender sends comes in bit by bit.
  const files = useLoanFiles(state => state.files);
  const loans = useLoans(state => state.loans);
  const any = books.some(book => book.owned || book.borrowed);
  useEffect(() => {
    if (!any) return;
    const settled = setTimeout(() => {
      useBookPages
        .getState()
        .loadStuck()
        .catch(error => console.warn('[bookTabs]', error));
    }, SETTLE_MS);
    return () => clearTimeout(settled);
  }, [books, covers, files, loans, any]);
}

/** One book's tabs. */
export function useBookTabs(bookId: string): readonly BookTab[] {
  const stuck = useBookPages(state => state.stuck[bookId]);
  const total = useLibrary(
    state => state.books.find(book => book.id === bookId)?.totalPages ?? 0,
  );
  return useMemo(
    () => (stuck ? bookTabs(stuck.pages, total) : NONE),
    [stuck, total],
  );
}

/** Each book's tabs that Shelf shows: only of a book that wears its own copy's cover, or its lender's. */
export function useShelfTabs(): Record<string, readonly BookTab[]> {
  const stuck = useBookPages(state => state.stuck);
  const books = useLibrary(state => state.books);
  return useMemo(() => {
    const tabs: Record<string, readonly BookTab[]> = {};
    for (const { id, totalPages, owned, borrowed } of books) {
      const one = stuck[id];
      if ((owned || borrowed) && one?.worn)
        tabs[id] = bookTabs(one.pages, totalPages);
    }
    return tabs;
  }, [stuck, books]);
}
