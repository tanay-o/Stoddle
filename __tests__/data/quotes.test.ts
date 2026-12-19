// SPDX-License-Identifier: AGPL-3.0-or-later
import { deleteBook } from '../../src/data/library';
import { deleteQuote, listQuotes, saveQuote } from '../../src/data/quotes';
import { wipeDb } from '../../src/data/schema';
import type { BookQuote } from '../../src/domain/quotes';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const quote = (id: string, bookId: string, createdAt: number): BookQuote => ({
  id,
  bookId,
  text: `“${id}”, she said.\nAnd left.`,
  page: id === 'a' ? 12 : null,
  createdAt,
});

test('quotes keep their text and page, newest first, and can be edited and removed', async () => {
  const db = await migratedMemoryDb();
  await saveQuote(db, quote('a', 'b1', 1));
  await saveQuote(db, quote('b', 'b1', 2));
  expect(await listQuotes(db)).toEqual([
    quote('b', 'b1', 2),
    quote('a', 'b1', 1),
  ]);
  await saveQuote(db, { ...quote('a', 'b1', 1), text: 'better' });
  expect((await listQuotes(db))[1]?.text).toBe('better');
  await deleteQuote(db, 'b');
  expect((await listQuotes(db)).map(q => q.id)).toEqual(['a']);
});

test("deleting a book deletes its quotes, not other books', and a reset deletes all", async () => {
  const db = await migratedMemoryDb();
  await saveQuote(db, quote('a', 'b1', 1));
  await saveQuote(db, quote('b', 'b2', 2));
  await deleteBook(db, 'b1');
  expect((await listQuotes(db)).map(q => q.id)).toEqual(['b']);
  await wipeDb(db);
  expect(await listQuotes(db)).toEqual([]);
});
