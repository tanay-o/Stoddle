// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  deleteBook,
  insertBook,
  insertRead,
  listBooks,
  listCovers,
  listReads,
  putCover,
  listRemovedCovers,
  markCoverRemoved,
} from '../../src/data/library';
import { addBloom, listBloom } from '../../src/data/bloom';
import { migrate } from '../../src/data/schema';
import type { Db } from '../../src/data/schema';
import {
  keepCover,
  listEditions,
  listTokens,
  listUnlocks,
  putEditions,
  spendBloomAndUnlock,
} from '../../src/data/unlocks';
import { balance, unlockRow } from '../../src/domain/bloom';
import type { LibraryBook } from '../../src/domain/library';
import { memoryDb, migratedMemoryDb } from '../../test-support/memoryDb';

const book = (id: string, over: Partial<LibraryBook> = {}): LibraryBook => ({
  id,
  isbn: null,
  title: `Book ${id}`,
  author: 'Someone',
  totalPages: 300,
  binding: 'oxblood',
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: 5,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  ...over,
});

test('migration 010 keeps every book, read and cover, and keeps each chosen cover as "Your cover"', async () => {
  const db = memoryDb();
  await migrate(db, 9);
  const finished = book('f', {
    status: 'finished',
    finishedAt: 900,
    rating: 4.5,
    review: 'Good',
    totalPages: 0,
  });
  await insertBook(db, book('r'));
  await insertBook(db, finished);
  await putCover(db, 'f', 'data:image/jpeg;base64,AAA');
  await insertRead(db, 'f', {
    startedAt: 10,
    finishedAt: 20,
    stoppedPage: null,
    rating: 3,
    review: 'First',
    reason: null,
  });
  const before = {
    books: await listBooks(db),
    reads: await listReads(db),
    covers: await listCovers(db),
  };

  await migrate(db);

  expect(await listBooks(db)).toEqual(before.books);
  expect(await listReads(db)).toEqual(before.reads);
  expect(await listCovers(db)).toEqual(before.covers);
  expect(await listUnlocks(db)).toEqual([
    {
      bookId: 'f',
      coverId: null,
      tier: null,
      readNumber: 1,
      unlockedAt: 0,
      image: 'data:image/jpeg;base64,AAA',
    },
  ]);
  expect(await listTokens(db)).toEqual([]);
});

/** A 1.0.0 unlock token, written straight into its table. */
async function seedToken(db: Db, bookId: string) {
  await db.execute(
    `INSERT INTO unlock_tokens (book_id, read_number, milestone, better_odds, earned_at)
     VALUES (?, 1, 'scan', 0, 1)`,
    [bookId],
  );
}

test('editions are kept per book, replaced as a whole', async () => {
  const db = await migratedMemoryDb();
  await putEditions(
    db,
    'b',
    [
      { editionKey: 'OL1M', coverId: 11, year: 1965 },
      { editionKey: 'OL2M', coverId: 12, year: null },
    ],
    50,
  );
  await putEditions(
    db,
    'b',
    [{ editionKey: 'OL3M', coverId: 13, year: 2001 }],
    60,
  );
  expect(await listEditions(db)).toEqual({
    b: [{ editionKey: 'OL3M', coverId: 13, year: 2001 }],
  });
});

test('an edition keeps its publisher, language, pages and ISBN', async () => {
  const db = await migratedMemoryDb();
  const full = {
    editionKey: 'OL1M',
    coverId: 11,
    year: 1965,
    publisher: 'Chilton',
    language: 'eng',
    pages: 412,
    isbn: '9780441172719',
  };
  await putEditions(
    db,
    'b',
    [full, { editionKey: 'OL2M', coverId: 12, year: null }],
    50,
  );
  expect(await listEditions(db)).toEqual({
    b: [full, { editionKey: 'OL2M', coverId: 12, year: null }],
  });
});

test('removing a book from the library takes its unlocks, tokens and editions', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book('b'));
  await seedToken(db, 'b');
  await putEditions(
    db,
    'b',
    [{ editionKey: 'OL1M', coverId: 1, year: null }],
    1,
  );
  await deleteBook(db, 'b');
  expect(await listTokens(db)).toEqual([]);
  expect(await listEditions(db)).toEqual({});
});

test('the cover a book wears is kept as Your cover before another goes on, once', async () => {
  const db = await migratedMemoryDb();
  await keepCover(db, 'b', 'data:mine', 5);
  await keepCover(db, 'b', 'data:mine', 6);
  expect(await listUnlocks(db)).toEqual([
    {
      bookId: 'b',
      coverId: null,
      tier: null,
      readNumber: 1,
      unlockedAt: 5,
      image: 'data:mine',
    },
  ]);
  // An unlocked cover already kept is not kept twice.
  await addBloom(db, [
    { key: 'welcome', amount: 50, kind: 'welcome', ref: null, day: '2026-11-21', createdAt: 1 },
  ]);
  await spendBloomAndUnlock(db, {
    bookId: 'b',
    coverId: 3,
    tier: 'common',
    readNumber: 1,
    image: 'data:3',
    cost: unlockRow('b', 3, 7, 'UTC'),
  });
  await keepCover(db, 'b', 'data:3', 8);
  expect(await listUnlocks(db)).toHaveLength(2);
});

describe('spendBloomAndUnlock', () => {
  const pay = (coverId: number, now = 30) => ({
    bookId: 'b',
    coverId,
    tier: 'rare' as const,
    readNumber: 1,
    image: `data:image/jpeg;base64,C${coverId}`,
    cost: unlockRow('b', coverId, now, 'UTC'),
  });
  const fund = async (amount: number) => {
    const db = await migratedMemoryDb();
    await insertBook(db, book('b'));
    await addBloom(db, [
      { key: 'welcome', amount, kind: 'welcome', ref: null, day: '2026-11-21', createdAt: 1 },
    ]);
    return db;
  };

  test('exactly 20 Bloom pays for a cover and leaves 0', async () => {
    const db = await fund(20);
    expect(await spendBloomAndUnlock(db, pay(7))).toBe('ok');
    expect(balance(await listBloom(db))).toBe(0);
    expect(await listUnlocks(db)).toHaveLength(1);
  });

  test('a book on its binding wears the cover it unlocks; a worn cover stays', async () => {
    const db = await fund(40);
    await markCoverRemoved(db, 'b');
    expect(await spendBloomAndUnlock(db, pay(7))).toBe('ok');
    expect(await listCovers(db)).toEqual({ b: 'data:image/jpeg;base64,C7' });
    expect(await listRemovedCovers(db)).toEqual(new Set());
    expect(await spendBloomAndUnlock(db, pay(8, 31))).toBe('ok');
    expect(await listCovers(db)).toEqual({ b: 'data:image/jpeg;base64,C7' });
  });

  test('19 Bloom is short and nothing is written', async () => {
    const db = await fund(19);
    expect(await spendBloomAndUnlock(db, pay(7))).toBe('short');
    expect(balance(await listBloom(db))).toBe(19);
    expect(await listBloom(db)).toHaveLength(1);
    expect(await listUnlocks(db)).toHaveLength(0);
  });

  test('two unlocks at once on 20 Bloom: one pays, the other is short', async () => {
    const db = await fund(20);
    // One connection cannot hold two transactions: the second starts when the first is done.
    const first = spendBloomAndUnlock(db, pay(7));
    const second = first.then(() => spendBloomAndUnlock(db, pay(8)));
    const results = await Promise.all([first, second]);
    expect([...results].sort()).toEqual(['ok', 'short']);
    expect(balance(await listBloom(db))).toBe(0);
    expect(await listUnlocks(db)).toHaveLength(1);
  });

  test('the same cover twice is taken, and is charged once', async () => {
    const db = await fund(60);
    expect(await spendBloomAndUnlock(db, pay(7))).toBe('ok');
    expect(await spendBloomAndUnlock(db, pay(7, 40))).toBe('taken');
    expect(balance(await listBloom(db))).toBe(40);
    expect(await listUnlocks(db)).toHaveLength(1);
  });
});
