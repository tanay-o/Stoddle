// SPDX-License-Identifier: AGPL-3.0-or-later
/** The quotes and words picked as pages of your copies (1.2). They only point at what they show. */
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';

import { deletePick, listPicks, putPick } from '../data/bookPicks';
import {
  pickKey,
  pickableQuotes,
  pickableWords,
  pickedOf,
} from '../domain/bookPicks';
import type { BookPick, Pickable } from '../domain/bookPicks';
import { useLibrary } from './library';
import { useBookQuotes } from './quotes';
import { services } from './services';
import { useBookWords } from './words';

interface BookPicksState {
  picks: BookPick[];
  loaded: boolean;
  load(): Promise<void>;
  /** Puts one in the book or takes it out. It shows at once, and goes back if it can't be saved. */
  pick(
    bookId: string,
    one: Pick<BookPick, 'kind' | 'ref'>,
    on: boolean,
  ): Promise<void>;
}

export const useBookPicks = create<BookPicksState>()((set, get) => ({
  picks: [],
  loaded: false,

  async load() {
    set({ picks: await listPicks(await services().db), loaded: true });
  },

  async pick(bookId, { kind, ref }, on) {
    const key = pickKey({ kind, ref });
    const made = { bookId, kind, ref, createdAt: Date.now() };
    const others = get().picks.filter(p => pickKey(p) !== key);
    set({ picks: on ? [...others, made] : others });
    try {
      const db = await services().db;
      await (on ? putPick(db, made) : deletePick(db, made));
    } catch (error) {
      await get().load();
      throw error;
    }
  },
}));

/** A book's quotes and words, and which are pages of its copy. */
export function usePickables(bookId: string): {
  quotes: Pickable[];
  words: Pickable[];
  picked: Pickable[];
} {
  const sessions = useLibrary(state => state.sessions);
  const own = useBookQuotes(bookId);
  const kept = useBookWords(bookId);
  const picks = useBookPicks(state => state.picks);
  const loaded = useBookPicks(state => state.loaded);
  useEffect(() => {
    if (!loaded)
      useBookPicks
        .getState()
        .load()
        .catch(error => console.warn('[bookPicks]', error));
  }, [loaded]);
  return useMemo(() => {
    const quotes = pickableQuotes(
      sessions.filter(s => s.bookId === bookId),
      own,
    );
    const words = pickableWords(kept);
    return { quotes, words, picked: pickedOf([...quotes, ...words], picks) };
  }, [sessions, own, kept, picks, bookId]);
}
