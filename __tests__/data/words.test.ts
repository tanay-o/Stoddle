// SPDX-License-Identifier: AGPL-3.0-or-later
import { deleteBook } from '../../src/data/library';
import { deleteWord, listWords, saveWord } from '../../src/data/words';
import type { BookWord } from '../../src/domain/words';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const word = (id: string, bookId: string, createdAt: number): BookWord => ({
  id,
  bookId,
  word: `w${id}`,
  meaning: id === 'a' ? 'a meaning' : null,
  page: id === 'a' ? 12 : null,
  createdAt,
});

test('words keep their meaning and page, newest first, and can be edited and removed', async () => {
  const db = await migratedMemoryDb();
  await saveWord(db, word('a', 'b1', 1));
  await saveWord(db, word('b', 'b1', 2));
  expect(await listWords(db)).toEqual([word('b', 'b1', 2), word('a', 'b1', 1)]);
  await saveWord(db, { ...word('a', 'b1', 1), meaning: 'better' });
  expect((await listWords(db))[1]?.meaning).toBe('better');
  await deleteWord(db, 'b');
  expect((await listWords(db)).map(w => w.id)).toEqual(['a']);
});

test("deleting a book deletes its words, not other books' words", async () => {
  const db = await migratedMemoryDb();
  await saveWord(db, word('a', 'b1', 1));
  await saveWord(db, word('b', 'b2', 2));
  await deleteBook(db, 'b1');
  expect((await listWords(db)).map(w => w.id)).toEqual(['b']);
});
