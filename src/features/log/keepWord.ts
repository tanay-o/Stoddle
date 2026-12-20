// SPDX-License-Identifier: AGPL-3.0-or-later
import type { WordError } from '../../domain/words';
import { useWords } from '../../stores/words';

/** Keeps a word with a book, once: one it already has stays as it is. */
export async function keepWord(
  bookId: string,
  word: string,
  page: number | null,
  totalPages: number,
): Promise<WordError | null> {
  const { words, loaded, load } = useWords.getState();
  if (!loaded) await load();
  const all = loaded ? words : useWords.getState().words;
  const known = all.some(
    w => w.bookId === bookId && w.word.toLowerCase() === word.toLowerCase(),
  );
  if (known) return null;
  return useWords
    .getState()
    .add(bookId, { word, meaning: null, page }, totalPages);
}
