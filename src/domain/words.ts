// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * New words a reader keeps from a book: the word, what it means if they wrote it down, and the
 * page. One list per book, kept on this phone only.
 */

export interface BookWord {
  id: string;
  bookId: string;
  word: string;
  meaning: string | null;
  page: number | null;
  /** Epoch ms. */
  createdAt: number;
}

export type WordInput = Pick<BookWord, 'word' | 'meaning' | 'page'>;

export type WordError = 'WORD_REQUIRED' | 'PAGE_OUT_OF_RANGE';

export const MAX_WORD = 80;
export const MAX_MEANING = 1000;

const text = (value: string | null, max: number): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed.slice(0, max);
};

/** A word as typed, tidied: a word is needed, and a page must be within the book. */
export function cleanWord(
  input: WordInput,
  totalPages: number,
): { ok: true; word: WordInput } | { ok: false; error: WordError } {
  const word = text(input.word, MAX_WORD);
  if (word === null) return { ok: false, error: 'WORD_REQUIRED' };
  const page = input.page;
  if (
    page !== null &&
    (!Number.isInteger(page) || page < 1 || page > totalPages)
  )
    return { ok: false, error: 'PAGE_OUT_OF_RANGE' };
  return {
    ok: true,
    word: { word, meaning: text(input.meaning, MAX_MEANING), page },
  };
}

/** The web search the system browser opens for a word. The app itself sends nothing. */
export function searchUrl(word: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(
    `define ${word.trim()}`,
  )}`;
}

/** Newest first. */
export function sortWords(words: BookWord[]): BookWord[] {
  return [...words].sort((a, b) => b.createdAt - a.createdAt);
}
