// SPDX-License-Identifier: AGPL-3.0-or-later
/** The tabs that stick out of your closed copies (1.2), read without the pages they are on. */
import { useEffect, useMemo } from 'react';

import { bookTabs } from '../domain/bookTabs';
import type { BookTab } from '../domain/bookTabs';
import { useBookPages } from './bookPages';
import { useLibrary } from './library';

const NONE: readonly BookTab[] = [];
/** Covers and books often change together: one read for all of it. */
const SETTLE_MS = 200;

/** Reads them for Shelf, and again when a book, its owner or its cover changes. */
export function useLoadTabs(): void {
  const books = useLibrary(state => state.books);
  const covers = useLibrary(state => state.covers);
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
  }, [books, covers, anyOwned]);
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

/** Each book's tabs that Shelf shows: only of a book that wears its own copy's cover. */
export function useShelfTabs(): Record<string, readonly BookTab[]> {
  const stuck = useBookPages(state => state.stuck);
  const books = useLibrary(state => state.books);
  return useMemo(() => {
    const tabs: Record<string, readonly BookTab[]> = {};
    for (const { id, totalPages, owned } of books) {
      const one = stuck[id];
      if (owned && one?.worn) tabs[id] = bookTabs(one.pages, totalPages);
    }
    return tabs;
  }, [stuck, books]);
}
