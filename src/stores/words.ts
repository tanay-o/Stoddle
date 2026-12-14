// SPDX-License-Identifier: AGPL-3.0-or-later
/** New words kept from books (0.13.0): one list per book, on this phone only. */
import { useEffect, useMemo } from 'react';
import { ulid } from 'ulid';
import { create } from 'zustand';

import { deleteWord, listWords, saveWord } from '../data/words';
import { cleanWord, sortWords } from '../domain/words';
import type { BookWord, WordError, WordInput } from '../domain/words';
import { services } from './services';

interface WordsState {
  words: BookWord[];
  loaded: boolean;
  load(): Promise<void>;
  /** Adds a word to a book, or says what's wrong with it. */
  add(
    bookId: string,
    input: WordInput,
    totalPages: number,
  ): Promise<WordError | null>;
  remove(id: string): Promise<void>;
  /** Puts back a word just removed (Undo). */
  restore(word: BookWord): Promise<void>;
}

export const useWords = create<WordsState>()((set, get) => ({
  words: [],
  loaded: false,

  async load() {
    const words = await listWords(await services().db);
    set({ words, loaded: true });
  },

  async add(bookId, input, totalPages) {
    const cleaned = cleanWord(input, totalPages);
    if (!cleaned.ok) return cleaned.error;
    const word: BookWord = {
      id: ulid(Date.now(), Math.random),
      bookId,
      ...cleaned.word,
      createdAt: Date.now(),
    };
    await saveWord(await services().db, word);
    set({ words: [word, ...get().words] });
    return null;
  },

  async remove(id) {
    set({ words: get().words.filter(w => w.id !== id) });
    await deleteWord(await services().db, id);
  },

  async restore(word) {
    await saveWord(await services().db, word);
    set({ words: sortWords([...get().words, word]) });
  },
}));

/** A book's words, newest first, loading them the first time. */
export function useBookWords(bookId: string): BookWord[] {
  const words = useWords(state => state.words);
  const loaded = useWords(state => state.loaded);
  useEffect(() => {
    if (!loaded)
      useWords
        .getState()
        .load()
        .catch(() => {});
  }, [loaded]);
  return useMemo(() => words.filter(w => w.bookId === bookId), [words, bookId]);
}
