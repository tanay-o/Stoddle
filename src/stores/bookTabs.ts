// SPDX-License-Identifier: AGPL-3.0-or-later
/** The tabs that stick out of your closed copies (1.2), read without the pages they are on. */
import { useEffect, useMemo } from 'react';

import { bookTabs } from '../domain/bookTabs';
import type { BookTab } from '../domain/bookTabs';
import { useBookPages } from './bookPages';
import { useLibrary } from './library';

const NONE: readonly BookTab[] = [];
/** Books often change several times in a row: one read for all of it. */
const SETTLE_MS = 200;

/** Reads them for Shelf, and again when a book or its owner changes. */
export function useLoadTabs(): void {
  const books = useLibrary(state => state.books);
  const anyOwned = books.some(book => book.owned);
  useEffect(() => {
    if (!anyOwned) return;
    const settled = setTimeout(() => {
      useBookPages
        .getState()
        .loadStuck()
        .catch(error => console.warn('[bookTabs]', error));
    }, SETTLE_MS);
    return () => clearTimeout(settled);
  }, [books, anyOwned]);
}

/** One book's tabs. */
export function useBookTabs(bookId: string): readonly BookTab[] {
  const stuck = useBookPages(state => state.stuck[bookId]);
  const total = useLibrary(
    state => state.books.find(book => book.id === bookId)?.totalPages ?? 0,
  );
  return useMemo(() => (stuck ? bookTabs(stuck, total) : NONE), [stuck, total]);
}

/** Each owned book's tabs, which Shelf shows whichever cover the book wears. */
export function useShelfTabs(): Record<string, readonly BookTab[]> {
  const stuck = useBookPages(state => state.stuck);
  const books = useLibrary(state => state.books);
  return useMemo(() => {
    const tabs: Record<string, readonly BookTab[]> = {};
    for (const { id, totalPages, owned } of books) {
      const one = stuck[id];
      if (owned && one) tabs[id] = bookTabs(one, totalPages);
    }
    return tabs;
  }, [stuck, books]);
}
