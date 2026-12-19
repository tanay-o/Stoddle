// SPDX-License-Identifier: AGPL-3.0-or-later
/** Quotes kept from books on their own (1.1): one list per book, on this phone only. */
import { useEffect, useMemo } from 'react';
import { ulid } from 'ulid';
import { create } from 'zustand';

import { deleteQuote, listQuotes, saveQuote } from '../data/quotes';
import { cleanQuote, sortQuotes } from '../domain/quotes';
import type { BookQuote, QuoteError, QuoteInput } from '../domain/quotes';
import { services } from './services';

interface QuotesState {
  quotes: BookQuote[];
  loaded: boolean;
  load(): Promise<void>;
  /** Adds a quote to a book, or says what's wrong with it. */
  add(
    bookId: string,
    input: QuoteInput,
    totalPages: number,
  ): Promise<QuoteError | null>;
  edit(
    id: string,
    input: QuoteInput,
    totalPages: number,
  ): Promise<QuoteError | null>;
  remove(id: string): Promise<void>;
  /** Puts back a quote just removed (Undo). */
  restore(quote: BookQuote): Promise<void>;
}

export const useQuotes = create<QuotesState>()((set, get) => ({
  quotes: [],
  loaded: false,

  async load() {
    const quotes = await listQuotes(await services().db);
    set({ quotes, loaded: true });
  },

  async add(bookId, input, totalPages) {
    const cleaned = cleanQuote(input, totalPages);
    if (!cleaned.ok) return cleaned.error;
    const now = Date.now();
    const quote: BookQuote = {
      id: ulid(now, Math.random),
      bookId,
      ...cleaned.quote,
      createdAt: now,
    };
    await saveQuote(await services().db, quote);
    set({ quotes: [quote, ...get().quotes] });
    return null;
  },

  async edit(id, input, totalPages) {
    const cleaned = cleanQuote(input, totalPages);
    if (!cleaned.ok) return cleaned.error;
    const kept = get().quotes.find(q => q.id === id);
    if (!kept) return null;
    const changed = { ...kept, ...cleaned.quote };
    await saveQuote(await services().db, changed);
    set({ quotes: get().quotes.map(q => (q.id === id ? changed : q)) });
    return null;
  },

  async remove(id) {
    await deleteQuote(await services().db, id);
    set({ quotes: get().quotes.filter(q => q.id !== id) });
  },

  async restore(quote) {
    await saveQuote(await services().db, quote);
    set({ quotes: sortQuotes([...get().quotes, quote]) });
  },
}));

/** A book's own quotes, newest first, loading them the first time. */
export function useBookQuotes(bookId: string): BookQuote[] {
  const quotes = useQuotes(state => state.quotes);
  const loaded = useQuotes(state => state.loaded);
  useEffect(() => {
    if (!loaded)
      useQuotes
        .getState()
        .load()
        .catch(() => {});
  }, [loaded]);
  return useMemo(
    () => quotes.filter(q => q.bookId === bookId),
    [quotes, bookId],
  );
}
