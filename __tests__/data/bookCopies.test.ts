// SPDX-License-Identifier: AGPL-3.0-or-later
/** Your copy of an owned book (1.2, F27), in the real database. */
import {
  copyFront,
  getCopy,
  photographedBooks,
  putCopy,
  setCopySide,
} from '../../src/data/bookCopies';
import { KV_DEMO_MADE } from '../../src/data/demoMark';
import { kvSet } from '../../src/data/kv';
import {
  deleteBook,
  insertBook,
  putCover,
  setOwned,
} from '../../src/data/library';
import { migrate } from '../../src/data/schema';
import type { Db } from '../../src/data/schema';
import { keepCover } from '../../src/data/unlocks';
import type { CopySide } from '../../src/domain/bookCopy';
import type { LibraryBook } from '../../src/domain/library';
import { memoryDb, migratedMemoryDb } from '../../test-support/memoryDb';

const book = (id: string): LibraryBook => ({
  id,
  isbn: null,
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 412,
  binding: null,
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  owned: false,
});

const unlockEdition = (db: Db, id: string, image: string, at: number) =>
  db.execute(
    `INSERT INTO cover_unlocks (book_id, cover_id, tier, read_number, unlocked_at, image)
     VALUES (?, 7, 'normal', 1, ?, ?)`,
    [id, at, image],
  );

describe('which cover is your copy’s', () => {
  let db: Db;
  beforeEach(async () => {
    db = await migratedMemoryDb();
    await insertBook(db, book('a'));
  });

  test('marking a book as owned takes the cover it wears', async () => {
    await putCover(db, 'a', 'data:worn');
    expect(await getCopy(db, 'a')).toBeNull();
    await setOwned(db, 'a', true);
    expect(await getCopy(db, 'a')).toMatchObject({
      front: 'data:worn',
      frontSource: 'guess',
    });
  });

  test('wearing an unlocked edition, it is the earliest cover of its own', async () => {
    await keepCover(db, 'a', 'data:first', 10);
    await keepCover(db, 'a', 'data:second', 20);
    await unlockEdition(db, 'a', 'data:edition', 5);
    await putCover(db, 'a', 'data:edition');
    await setOwned(db, 'a', true);
    expect((await getCopy(db, 'a'))?.front).toBe('data:first');
  });

  test('with only an unlocked edition, it is that one', async () => {
    await unlockEdition(db, 'a', 'data:edition', 5);
    await putCover(db, 'a', 'data:edition');
    await setOwned(db, 'a', true);
    expect((await getCopy(db, 'a'))?.front).toBe('data:edition');
  });

  test('an owned book’s first cover, coming later, is its copy’s', async () => {
    await setOwned(db, 'a', true);
    expect((await getCopy(db, 'a'))?.front ?? null).toBeNull();
    await putCover(db, 'a', 'data:late');
    expect((await getCopy(db, 'a'))?.front).toBe('data:late');
  });

  test('another cover put on leaves the copy as it was', async () => {
    await putCover(db, 'a', 'data:worn');
    await setOwned(db, 'a', true);
    await putCover(db, 'a', 'data:other');
    expect((await getCopy(db, 'a'))?.front).toBe('data:worn');
  });

  test('a photographed front replaces the guess and stays', async () => {
    await putCover(db, 'a', 'data:worn');
    await setOwned(db, 'a', true);
    await setCopySide(db, 'a', 'front', 'data:photo', 9);
    await setOwned(db, 'a', false);
    await setOwned(db, 'a', true);
    expect(await getCopy(db, 'a')).toMatchObject({
      front: 'data:photo',
      frontSource: 'photo',
      updatedAt: 9,
    });
  });

  test('Not Owned deletes nothing', async () => {
    await setOwned(db, 'a', true);
    await setCopySide(db, 'a', 'spine', 'data:spine', 9);
    await setOwned(db, 'a', false);
    expect((await getCopy(db, 'a'))?.spine).toBe('data:spine');
  });

  test('only an owned book’s copy has a front to lend', async () => {
    await putCover(db, 'a', 'data:worn');
    expect(await copyFront(db, 'a')).toBeNull();
    await setOwned(db, 'a', true);
    await putCover(db, 'a', 'data:other');
    expect(await copyFront(db, 'a')).toBe('data:worn');
  });

  test('a copy reads back as it was written, and goes with its book', async () => {
    const copy = {
      bookId: 'a',
      front: 'data:f',
      frontSource: 'photo' as const,
      spine: 'data:s',
      back: 'data:b',
      cameFrom: 'A gift',
      condition: 'read' as const,
      updatedAt: 3,
    };
    await putCopy(db, copy);
    expect(await getCopy(db, 'a')).toEqual(copy);
    await deleteBook(db, 'a');
    expect(await getCopy(db, 'a')).toBeNull();
  });
});

test('migration 033 gives the books already owned their copy’s cover', async () => {
  const db = memoryDb();
  await migrate(db, 32);
  for (const id of ['worn', 'edition', 'bare', 'not']) {
    await db.execute(
      `INSERT INTO books (id, title, author, total_pages, status, added_at, owned)
       VALUES (?, 'T', 'A', 100, 'reading', 1, ?)`,
      [id, id === 'not' ? 0 : 1],
    );
    if (id !== 'bare')
      await db.execute(
        'INSERT INTO book_covers (book_id, image) VALUES (?, ?)',
        [id, `data:${id}`],
      );
  }
  await db.execute(
    `INSERT INTO cover_unlocks (book_id, cover_id, tier, read_number, unlocked_at, image)
     VALUES ('edition', NULL, NULL, 1, 8, 'data:own')`,
  );
  await unlockEdition(db, 'edition', 'data:edition', 9);
  await migrate(db);
  expect((await getCopy(db, 'worn'))?.front).toBe('data:worn');
  expect((await getCopy(db, 'edition'))?.front).toBe('data:own');
  expect(await getCopy(db, 'bare')).toBeNull();
  expect(await getCopy(db, 'not')).toBeNull();
});

test('a photographed book is owned, with a photo of its front, spine and back', async () => {
  const db = await migratedMemoryDb();
  const sides = async (id: string, ...taken: CopySide[]) => {
    await insertBook(db, book(id));
    await putCover(db, id, `data:${id}`);
    await setOwned(db, id, true);
    for (const side of taken) await setCopySide(db, id, side, 'data:photo', 9);
  };
  await sides('whole', 'back', 'spine', 'front');
  await sides('demo', 'front', 'spine', 'back');
  await sides('guessed', 'spine', 'back');
  await sides('no-spine', 'front', 'back');
  await sides('no-back', 'front', 'spine');
  await sides('not-owned', 'front', 'spine', 'back');
  await setOwned(db, 'not-owned', false);
  await kvSet(db, KV_DEMO_MADE, JSON.stringify({ books: ['demo'] }));
  expect(await photographedBooks(db)).toEqual(['whole']);
});
