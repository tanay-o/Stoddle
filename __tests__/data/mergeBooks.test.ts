// SPDX-License-Identifier: AGPL-3.0-or-later
/** Two copies of a book made one, in the real database (1.1). */
import { putSharpFront } from '../../src/data/sharpFronts';
import {
  insertBook,
  insertRead,
  listBooks,
  listCovers,
  listReads,
  listSessions,
  mergeBooks,
  putCover,
  putDetails,
  putLink,
  putSession,
  updateBook,
} from '../../src/data/library';
import { addBloom, listBloom } from '../../src/data/bloom';
import { getCopy, putCopy } from '../../src/data/bookCopies';
import { putPage } from '../../src/data/bookPages';
import { putPick } from '../../src/data/bookPicks';
import { addToList, createList } from '../../src/data/lists';
import type { Db } from '../../src/data/schema';
import { keepCover, listUnlocks, putEditions } from '../../src/data/unlocks';
import { saveQuote } from '../../src/data/quotes';
import { listWords, saveWord } from '../../src/data/words';
import { balance, demoRow } from '../../src/domain/bloom';
import type { LibraryBook } from '../../src/domain/library';
import type { MergePlan } from '../../src/domain/mergeBooks';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const book = (id: string, over: Partial<LibraryBook> = {}): LibraryBook => ({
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
  ...over,
});

const read = {
  startedAt: null,
  finishedAt: 50,
  stoppedPage: null,
  rating: 4,
  review: null,
  reason: null,
};

/** In a chat, `book_id` is a circle's book, not a library one. */
const CIRCLE_BOOK_TABLES = ['messages', 'chat_reads'];

async function bookTables(db: Db): Promise<string[]> {
  const { rows } = await db.execute(
    `SELECT m.name FROM sqlite_master m JOIN pragma_table_info(m.name) c
     WHERE m.type = 'table' AND c.name = 'book_id'`,
  );
  return rows
    .map(r => String(r.name))
    .filter(name => !CIRCLE_BOOK_TABLES.includes(name));
}

const countIn = async (db: Db, table: string, id: string) =>
  Number(
    (
      await db.execute(`SELECT COUNT(*) AS n FROM ${table} WHERE book_id = ?`, [
        id,
      ])
    ).rows[0]!.n,
  );

/** Gives a book a row in every table that points at one. */
async function fill(db: Db, id: string, n: number): Promise<void> {
  await putSession(db, id, {
    id: `s-${id}`,
    startPage: 0,
    endPage: 10 * n,
    minutes: 20,
    endedAt: n,
    source: 'manual',
  });
  await putLink(db, { bookId: id, circleId: `c-${id}`, circleBookId: 'main' });
  await insertRead(db, id, { ...read, finishedAt: n });
  await putCover(db, id, `data:worn-${id}`);
  await putSharpFront(db, id, { worn: 'w', image: `large-${id}` });
  await putDetails(db, id, {
    publisher: id,
    published: null,
    subjects: [],
    description: null,
    fetchedAt: 1,
  });
  await putEditions(
    db,
    id,
    [{ editionKey: `e-${id}`, coverId: n, year: null }],
    1,
  );
  await keepCover(db, id, `data:kept-${id}`, 1);
  await db.execute(
    `INSERT INTO unlock_tokens (book_id, read_number, milestone, better_odds, earned_at)
     VALUES (?, 1, 'scan', 0, 1)`,
    [id],
  );
  await addToList(db, 'list', id, n);
  await saveWord(db, {
    id: `w-${id}`,
    bookId: id,
    word: `word ${id}`,
    meaning: null,
    page: 3,
    createdAt: n,
  });
  await saveQuote(db, {
    id: `q-${id}`,
    bookId: id,
    text: `quote ${id}`,
    page: 3,
    createdAt: n,
  });
  await db.execute('INSERT INTO covers_removed (book_id) VALUES (?)', [id]);
  await db.execute(
    `INSERT INTO loans (id, book_id, role, peer, profile_id, edition, state, created_at)
     VALUES (?, ?, 'lender', '{}', 'p1', '{}', 'returned', 1)`,
    [`l-${id}`, id],
  );
  await putCopy(db, {
    bookId: id,
    front: `data:front-${id}`,
    frontSource: 'guess',
    spine: null,
    back: null,
    cameFrom: `from ${id}`,
    condition: null,
    updatedAt: n,
  });
  await putPick(db, {
    bookId: id,
    kind: 'word',
    ref: `w-${id}`,
    createdAt: n,
  });
  await putPage(db, {
    id: `p-${id}`,
    bookId: id,
    page: n,
    kind: 'written',
    text: `page ${id}`,
    marks: [],
    stuck: [],
    drawing: [],
    photo: null,
    createdAt: n,
    updatedAt: n,
  });
}

const plan = (over: Partial<MergePlan> = {}): MergePlan => ({
  keepId: 'a',
  dropId: 'b',
  book: book('a', { isbn: '9780441172719', owned: true }),
  reads: [
    { ...read, finishedAt: 1 },
    { ...read, finishedAt: 2 },
  ],
  dropSessions: [],
  wearsDropped: false,
  settled: [],
  ...over,
});

let db: Db;
beforeEach(async () => {
  db = await migratedMemoryDb();
  await createList(db, { id: 'list', name: 'Summer', createdAt: 1 });
  await insertBook(db, book('a'));
  await insertBook(db, book('b'));
});

test('every table that points at a book moves to the copy that stays', async () => {
  await fill(db, 'a', 1);
  await fill(db, 'b', 2);
  const tables = await bookTables(db);
  // A new table needs a row in `fill`, and its place in `mergeBooks`.
  for (const table of tables)
    expect([table, await countIn(db, table, 'b')]).toEqual([table, 1]);

  await mergeBooks(db, plan(), 100);

  for (const table of tables)
    expect([table, await countIn(db, table, 'b')]).toEqual([table, 0]);
  const kept = Object.fromEntries(
    await Promise.all(
      tables.map(async t => [t, await countIn(db, t, 'a')] as const),
    ),
  );
  expect(kept).toEqual({
    book_sessions: 2,
    book_links: 2,
    book_reads: 2,
    book_words: 2,
    book_quotes: 2,
    book_pages: 2,
    book_picks: 2,
    loans: 2,
    // Both kept covers, the one the other copy wore, and the front it had.
    cover_unlocks: 4,
    // One each, the staying copy's.
    book_covers: 1,
    book_details: 1,
    sharp_fronts: 1,
    book_editions: 1,
    unlock_tokens: 1,
    list_books: 1,
    covers_removed: 1,
    book_copies: 1,
  });
  expect(await listBooks(db)).toMatchObject([
    { id: 'a', isbn: '9780441172719', owned: true },
  ]);
  expect(await listCovers(db)).toEqual({ a: 'data:worn-a' });
  expect((await listUnlocks(db)).map(u => u.image)).toContain('data:worn-b');
});

test('your copy keeps both notes, a photographed front, and the other front as a cover', async () => {
  await fill(db, 'a', 1);
  await fill(db, 'b', 2);
  await putCopy(db, {
    ...(await getCopy(db, 'b'))!,
    front: 'data:photo',
    frontSource: 'photo',
    spine: 'data:spine',
  });
  await mergeBooks(db, plan(), 100);
  expect(await getCopy(db, 'a')).toMatchObject({
    front: 'data:photo',
    frontSource: 'photo',
    spine: 'data:spine',
    cameFrom: 'from a\nfrom b',
  });
  expect((await listUnlocks(db)).map(u => u.image)).toContain('data:front-a');
});

test('a copy with nothing of its own takes everything the other had', async () => {
  await fill(db, 'b', 2);
  await mergeBooks(db, plan({ reads: [{ ...read, finishedAt: 2 }] }), 100);
  for (const table of await bookTables(db))
    expect([table, await countIn(db, table, 'a')]).toEqual([table, 1]);
  expect(await listCovers(db)).toEqual({ a: 'data:worn-b' });
});

test('every word stays, the same cover once, and a doubled session goes', async () => {
  const word = { meaning: null, page: 3, createdAt: 1 };
  await saveWord(db, { ...word, id: 'w1', bookId: 'a', word: 'Melange' });
  await saveWord(db, { ...word, id: 'w2', bookId: 'b', word: 'melange' });
  await saveWord(db, {
    ...word,
    id: 'w3',
    bookId: 'b',
    word: 'melange',
    page: 9,
  });
  for (const id of ['a', 'b']) {
    await keepCover(db, id, 'data:same', 1);
    await putCover(db, id, 'data:same');
    await putSession(db, id, {
      id: `s-${id}`,
      startPage: 0,
      endPage: 10,
      minutes: 20,
      endedAt: 1,
      source: 'manual',
    });
  }
  await mergeBooks(db, plan({ reads: [], dropSessions: ['s-b'] }), 100);
  expect((await listWords(db)).map(w => w.id).sort()).toEqual([
    'w1',
    'w2',
    'w3',
  ]);
  expect(await listUnlocks(db)).toHaveLength(1);
  expect((await listSessions(db)).map(s => s.id)).toEqual(['s-a']);
});

test('settled rows keep the balance as it was', async () => {
  const paid = {
    key: 'read:b:1:scan',
    amount: 10,
    kind: 'reading' as const,
    ref: 'b',
    day: '2026-12-01',
    createdAt: 1,
  };
  await addBloom(db, [paid]);
  const settled = demoRow(
    { kind: 'reading', bookId: 'a', readNumber: 1, milestone: 'scan' },
    5,
    'UTC',
  );
  await mergeBooks(db, plan({ reads: [], settled: [settled] }), 100);
  const rows = await listBloom(db);
  expect(rows.map(r => r.key)).toEqual(['read:b:1:scan', 'read:a:1:scan']);
  expect(balance(rows)).toBe(10);
});

test.each(['UPDATE OR IGNORE loans', 'DELETE FROM books', 'COMMIT'])(
  'a write that fails (%s) leaves both copies as they were',
  async failing => {
    await fill(db, 'a', 1);
    await fill(db, 'b', 2);
    const snapshot = async () =>
      JSON.stringify([
        await listBooks(db),
        await listSessions(db),
        await listReads(db),
        await listUnlocks(db),
        await listCovers(db),
        await listWords(db),
      ]);
    const before = await snapshot();
    const broken: Db = {
      execute: (sql, params) =>
        sql.startsWith(failing)
          ? Promise.reject(new Error('disk full'))
          : db.execute(sql, params),
    };
    await expect(mergeBooks(broken, plan(), 100)).rejects.toThrow('disk full');
    expect(await snapshot()).toBe(before);
  },
);

test('a copy removed meanwhile changes nothing', async () => {
  await db.execute("DELETE FROM books WHERE id = 'b'");
  await expect(mergeBooks(db, plan(), 100)).rejects.toThrow();
  expect(await listBooks(db)).toMatchObject([{ id: 'a', isbn: null }]);
});

test('what was joined into a book is kept, through a merge and any later edit', async () => {
  const joined = [{ isbn: '9780340960196', pages: 604, joinedAt: 9 }];
  await mergeBooks(
    db,
    plan({ book: book('a', { isbn: '9780441172719', joined }) }),
    100,
  );
  const [kept] = await listBooks(db);
  expect(kept!.joined).toEqual(joined);
  await updateBook(db, { ...kept!, title: 'Dune!' });
  expect((await listBooks(db))[0]!.joined).toEqual(joined);
});

describe('which cover the joined book wears (2026-12-26)', () => {
  beforeEach(async () => {
    await fill(db, 'a', 1);
    await fill(db, 'b', 2);
  });
  const worn = async () => (await listCovers(db)).a;
  const kept = async () =>
    (await listUnlocks(db)).filter(u => u.bookId === 'a').map(u => u.image);

  test("the ISBN's cover goes on, and the one before is kept", async () => {
    await mergeBooks(db, { ...plan(), wearsDropped: true }, 100);
    expect(await worn()).toBe('data:worn-b');
    expect(await kept()).toContain('data:worn-a');
  });

  test('a cover the reader photographed stays on', async () => {
    await putCopy(db, {
      ...(await getCopy(db, 'a'))!,
      front: 'data:worn-a',
      frontSource: 'photo',
    });
    await mergeBooks(db, { ...plan(), wearsDropped: true }, 100);
    expect(await worn()).toBe('data:worn-a');
    expect(await kept()).toContain('data:worn-b');
  });
});
