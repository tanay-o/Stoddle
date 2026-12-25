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
  /** Those still being typed (1.2): kept apart, so nothing else lists, lends or shares one. */
  drafts: BookQuote[];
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
  /** Keeps what is typed of a draft, a new one without `id`. One left empty goes. */
  keepDraft(
    bookId: string,
    id: string | null,
    input: QuoteInput,
  ): Promise<string | null>;
  /** A draft becomes a quote, or says what's wrong with it. */
  finish(id: string, totalPages: number): Promise<QuoteError | null>;
  /** Puts back a quote just removed (Undo). */
  restore(quote: BookQuote): Promise<void>;
}

export const useQuotes = create<QuotesState>()((set, get) => ({
  quotes: [],
  drafts: [],
  loaded: false,

  async load() {
    const all = await listQuotes(await services().db);
    set({
      quotes: all.filter(q => !q.draft),
      drafts: all.filter(q => q.draft),
      loaded: true,
    });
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
    set({
      quotes: get().quotes.filter(q => q.id !== id),
      drafts: get().drafts.filter(q => q.id !== id),
    });
  },

  async keepDraft(bookId, id, { text, page }) {
    const others = get().drafts.filter(q => q.id !== id);
    if (text.trim() === '') {
      if (id) await get().remove(id);
      return null;
    }
    const now = Date.now();
    const draft: BookQuote = {
      id: id ?? ulid(now, Math.random),
      bookId,
      // As typed: it is tidied and checked once it is finished.
      text,
      page,
      createdAt: get().drafts.find(q => q.id === id)?.createdAt ?? now,
      draft: true,
    };
    await saveQuote(await services().db, draft);
    set({ drafts: sortQuotes([...others, draft]) });
    return draft.id;
  },

  async finish(id, totalPages) {
    const kept = get().drafts.find(q => q.id === id);
    if (!kept) return null;
    const cleaned = cleanQuote(kept, totalPages);
    if (!cleaned.ok) return cleaned.error;
    const { bookId, createdAt } = kept;
    const quote: BookQuote = { id, bookId, ...cleaned.quote, createdAt };
    await saveQuote(await services().db, quote);
    set({
      quotes: sortQuotes([...get().quotes, quote]),
      drafts: get().drafts.filter(q => q.id !== id),
    });
    return null;
  },

  async restore(quote) {
    await saveQuote(await services().db, quote);
    set({ quotes: sortQuotes([...get().quotes, quote]) });
  },
}));

/** A book's own quotes, newest first, loading them the first time. */
export const useBookQuotes = (bookId: string) => useOfBook(bookId, 'quotes');

/** Those of a book still being typed, newest first. */
export const useDraftQuotes = (bookId: string) => useOfBook(bookId, 'drafts');

function useOfBook(bookId: string, which: 'quotes' | 'drafts'): BookQuote[] {
  const quotes = useQuotes(state => state[which]);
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
