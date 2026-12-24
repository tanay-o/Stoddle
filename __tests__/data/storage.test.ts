// SPDX-License-Identifier: AGPL-3.0-or-later
import { storageSummary } from '../../src/data/storage';
import { migratedMemoryDb } from '../../test-support/memoryDb';

test('a new phone holds nothing, in a database with a size', async () => {
  const { bytes, ...counts } = await storageSummary(await migratedMemoryDb());
  expect(bytes).toBeGreaterThan(0);
  expect(counts).toEqual({
    books: 0, sessions: 0, words: 0, covers: 0, messages: 0, circles: 0, people: 0,
  });
});

test('a cover kept twice, as a book’s own and as an unlock, counts once', async () => {
  const db = await migratedMemoryDb();
  await db.execute("INSERT INTO book_covers (book_id, image) VALUES ('b1', 'data:a')");
  await db.execute(
    "INSERT INTO cover_unlocks (book_id, cover_id, tier, read_number, unlocked_at, image) VALUES ('b1', NULL, NULL, 1, 0, 'data:a'), ('b1', 2, NULL, 1, 0, 'data:b')",
  );
  // Your copy (1.2): the same front again counts once, its spine is one more.
  await db.execute(
    "INSERT INTO book_copies (book_id, front, spine, updated_at) VALUES ('b1', 'data:a', 'data:s', 0)",
  );
  await db.execute("INSERT INTO rooms (id, name, joined_at, last_read) VALUES ('r', 'R', 0, 0)");
  const summary = await storageSummary(db);
  expect(summary.covers).toBe(3);
  expect(summary.circles).toBe(1);
});
