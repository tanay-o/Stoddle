// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  importBooks,
  deleteBook,
  deleteLinksForCircle,
  deleteSessionRow,
  insertBook,
  setOlWork,
  listBooks,
  listCovers,
  listLinks,
  listSessions,
  putCover,
  putLink,
  insertRead,
  listReads,
  putSession,
  updateBook,
  setOwned,
  clearPick,
  removePicks,
  listPickCovers,
  putPickCover,
  nextCover,
  wearKeptCovers,
} from '../../src/data/library';
import {
  keepCover,
  listEditionImages,
  markEditionMissing,
  putEditionImage,
  putEditions,
} from '../../src/data/unlocks';
import { copyFront } from '../../src/data/bookCopies';
import { addToList } from '../../src/data/lists';
import { migrate, wipeDb } from '../../src/data/schema';
import { saveWord } from '../../src/data/words';
import type { LibraryBook } from '../../src/domain/library';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import { memoryDb, migratedMemoryDb } from '../../test-support/memoryDb';

const book = (id: string, addedAt: number): LibraryBook => ({
  id,
  isbn: null,
  title: `Book ${id}`,
  author: 'Someone',
  totalPages: 300,
  binding: 'oxblood',
  status: 'reading',
  addedAt,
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

const session = (id: string, endedAt: number) => ({
  id,
  startPage: 0,
  endPage: 10,
  minutes: 20,
  endedAt,
  source: 'manual' as const,
});

test('books round-trip, newest first, and finish', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book('a', 1));
  await insertBook(db, {
    ...book('b', 2),
    isbn: '9780441172719',
    binding: null,
    pageFloor: 40,
  });
  expect((await listBooks(db)).map(b => b.id)).toEqual(['b', 'a']);
  expect((await listBooks(db))[0]).toMatchObject({
    isbn: '9780441172719',
    binding: null,
    pageFloor: 40,
  });
  await updateBook(db, { ...book('a', 1), status: 'finished', finishedAt: 9 });
  expect((await listBooks(db))[1]).toMatchObject({
    status: 'finished',
    finishedAt: 9,
  });
});

test('a book keeps its Open Library ID; a lookup never replaces one (2026-12-16)', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, { ...book('a', 1), olWork: 'OL45804W' });
  await insertBook(db, book('b', 2));
  const byId = async () =>
    Object.fromEntries((await listBooks(db)).map(b => [b.id, b.olWork]));
  expect(await byId()).toEqual({ a: 'OL45804W', b: undefined });
  await setOlWork(db, 'a', 'OL1W', true);
  await setOlWork(db, 'b', 'OL2W', true);
  expect(await byId()).toEqual({ a: 'OL45804W', b: 'OL2W' });
  // The reader's own edit replaces and clears it.
  await updateBook(db, { ...book('a', 1), olWork: null });
  expect(await byId()).toEqual({ a: undefined, b: 'OL2W' });
});

test('the 0.9.2 fields round-trip, and an unknown status reads as Reading', async () => {
  const db = await migratedMemoryDb();
  const full: LibraryBook = {
    ...book('a', 1),
    status: 'dnf',
    totalPages: 0,
    finishedAt: 50,
    startedAt: 10,
    rating: 3.5,
    review: 'Slow\nthen good',
    stoppedPage: 120,
    dnfReason: 'Too slow',
    importKey: '9780441172719',
  };
  await insertBook(db, full);
  expect((await listBooks(db))[0]).toEqual(full);
  await db.execute("UPDATE books SET status = 'shelved' WHERE id = 'a'");
  expect((await listBooks(db))[0].status).toBe('reading');
});

test('earlier reads are kept once each, with their own rating, review and stop page, and go with their book', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book('a', 1));
  const finished = {
    startedAt: 1,
    finishedAt: 5,
    stoppedPage: null,
    rating: 4.5,
    review: 'Loved it',
    reason: null,
  };
  await insertRead(db, 'a', finished);
  await insertRead(db, 'a', finished);
  const stopped = {
    startedAt: null,
    finishedAt: 3,
    stoppedPage: 40,
    rating: null,
    review: null,
    reason: 'Lost interest',
  };
  await insertRead(db, 'a', stopped);
  expect(await listReads(db)).toEqual([
    { bookId: 'a', ...stopped },
    { bookId: 'a', ...finished },
  ]);
  await deleteBook(db, 'a');
  expect(await listReads(db)).toEqual([]);
});

test('a session’s notes round-trip, and a write without notes keeps them', async () => {
  const db = await migratedMemoryDb();
  const notes = {
    chapter: 'Part two',
    feeling: 'calm' as const,
    note: 'A thought',
    quote: 'A quote',
    quotePage: 7,
  };
  await putSession(db, 'a', session('s1', 10), notes);
  expect((await listSessions(db))[0].notes).toEqual(notes);
  await putSession(db, 'a', { ...session('s1', 10), endPage: 12 });
  expect((await listSessions(db))[0]).toMatchObject({ endPage: 12, notes });
  await putSession(db, 'a', session('s1', 10), NO_NOTES);
  expect((await listSessions(db))[0].notes).toEqual(NO_NOTES);
  await db.execute("UPDATE book_sessions SET feeling = 'meh'");
  expect((await listSessions(db))[0].notes.feeling).toBeNull();
});

test('sessions are stored per book and replaced by id', async () => {
  const db = await migratedMemoryDb();
  await putSession(db, 'a', session('s2', 20));
  await putSession(db, 'a', session('s1', 10));
  await putSession(db, 'a', { ...session('s1', 10), endPage: 25 });
  const all = await listSessions(db);
  expect(all.map(s => s.id)).toEqual(['s1', 's2']);
  expect(all[0]).toMatchObject({ bookId: 'a', endPage: 25 });
  await deleteSessionRow(db, 's2');
  expect(await listSessions(db)).toHaveLength(1);
});

test('a circle book links to one library book; deleting a book drops its sessions and links', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book('a', 1));
  await putSession(db, 'a', session('s1', 10));
  await putLink(db, { bookId: 'x', circleId: 'c1', circleBookId: 'main' });
  await putLink(db, { bookId: 'a', circleId: 'c1', circleBookId: 'main' });
  await putLink(db, { bookId: 'a', circleId: 'c2', circleBookId: 'main' });
  expect(await listLinks(db)).toHaveLength(2);
  await deleteLinksForCircle(db, 'c2');
  expect(await listLinks(db)).toEqual([
    { bookId: 'a', circleId: 'c1', circleBookId: 'main' },
  ]);
  await deleteBook(db, 'a');
  expect(await listBooks(db)).toEqual([]);
  expect(await listSessions(db)).toEqual([]);
  expect(await listLinks(db)).toEqual([]);
});

test('a cover is kept per book, replaced, and goes with its book', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book('a', 1));
  await insertBook(db, book('b', 2));
  await putCover(db, 'a', 'data:image/jpeg;base64,AAAA');
  await putCover(db, 'a', 'data:image/jpeg;base64,BBBB');
  await putCover(db, 'b', 'data:image/jpeg;base64,CCCC');
  expect(await listCovers(db)).toEqual({
    a: 'data:image/jpeg;base64,BBBB',
    b: 'data:image/jpeg;base64,CCCC',
  });
  await deleteBook(db, 'a');
  expect(await listCovers(db)).toEqual({ b: 'data:image/jpeg;base64,CCCC' });
});

test("a book on its binding wears a cover the phone already has: unlocked, then a circle's", async () => {
  const db = await migratedMemoryDb();
  for (const [id, at] of [
    ['a', 1],
    ['b', 2],
    ['c', 3],
    ['d', 4],
    ['e', 5],
  ] as const)
    await insertBook(db, book(id, at));
  // a: two unlocked covers kept, the newest goes on.
  await keepCover(db, 'a', 'data:old', 10);
  await keepCover(db, 'a', 'data:new', 20);
  // b: already wears a cover; it is never replaced.
  await putCover(db, 'b', 'data:worn');
  await keepCover(db, 'b', 'data:other', 30);
  // c: only its circle's cover.
  await putLink(db, { bookId: 'c', circleId: 'r1', circleBookId: 'cb1' });
  await db.execute(
    `INSERT INTO circle_covers (room_id, circle_book_id, isbn, image) VALUES ('r1', 'cb1', '', 'data:circle')`,
  );
  // d: the reader took its cover off once (2026-12-05): it is dressed all the same (2026-12-16).
  await keepCover(db, 'd', 'data:off', 40);
  await db.execute("INSERT INTO covers_removed (book_id) VALUES ('d')");
  // e: nothing on the phone.
  expect(await wearKeptCovers(db)).toBe(3);
  expect(await listCovers(db)).toEqual({
    a: 'data:new',
    b: 'data:worn',
    c: 'data:circle',
    d: 'data:off',
  });
  expect(await wearKeptCovers(db)).toBe(0);
});

test('an owned book dressed from a cover the phone holds has its copy’s front, so it is 3D', async () => {
  const db = await migratedMemoryDb();
  for (const [id, at] of [
    ['a', 1],
    ['b', 2],
    ['c', 3],
  ] as const)
    await insertBook(db, { ...book(id, at), owned: id !== 'c' });
  await keepCover(db, 'a', 'data:kept', 10);
  await keepCover(db, 'c', 'data:kept', 10);
  // One left without a front before.
  await putCover(db, 'b', 'data:worn');
  await db.execute("UPDATE book_copies SET front = NULL WHERE book_id = 'b'");
  await wearKeptCovers(db);
  expect(await copyFront(db, 'a')).toBe('data:kept');
  expect(await copyFront(db, 'b')).toBe('data:worn');
  expect(await copyFront(db, 'c')).toBeNull();
});

test("the next cover after one taken off: the newest other kept, else the circle's, else none (2026-12-16)", async () => {
  const db = await migratedMemoryDb();
  for (const [id, at] of [
    ['a', 1],
    ['c', 2],
    ['e', 3],
  ] as const)
    await insertBook(db, book(id, at));
  await keepCover(db, 'a', 'data:old', 10);
  await keepCover(db, 'a', 'data:new', 20);
  expect(await nextCover(db, 'a', 'data:new')).toBe('data:old');
  expect(await nextCover(db, 'a', 'data:old')).toBe('data:new');
  await putLink(db, { bookId: 'c', circleId: 'r1', circleBookId: 'cb1' });
  await db.execute(
    `INSERT INTO circle_covers (room_id, circle_book_id, isbn, image) VALUES ('r1', 'cb1', '', 'data:circle')`,
  );
  await keepCover(db, 'c', 'data:mine', 10);
  expect(await nextCover(db, 'c', 'data:mine')).toBe('data:circle');
  expect(await nextCover(db, 'c', 'data:circle')).toBe('data:mine');
  await keepCover(db, 'e', 'data:only', 10);
  expect(await nextCover(db, 'e', 'data:only')).toBeNull();
});

test('edition covers on the phone: ready by book unless worn, dressing a bare book, gone with the last book (2026-12-16)', async () => {
  const db = await migratedMemoryDb();
  for (const id of ['a', 'b']) await insertBook(db, book(id, 1));
  const editions = [1, 2, 3].map(coverId => ({
    editionKey: `e${coverId}`,
    coverId,
    year: 2000 + coverId,
  }));
  await putEditions(db, 'a', editions, 1);
  await putEditions(db, 'b', editions.slice(0, 1), 1);
  await putEditionImage(db, 1, 'data:1');
  await putEditionImage(db, 2, 'data:2');
  await markEditionMissing(db, 3, 5);
  // A bare book wears its first edition cover on the phone.
  expect(await wearKeptCovers(db)).toBe(2);
  expect((await listCovers(db)).a).toBe('data:1');
  const images = await listEditionImages(db);
  expect(images.downloaded.sort()).toEqual([1, 2]);
  expect(images.missing).toEqual([3]);
  // The worn one isn't offered: opening it would change nothing.
  expect(images.ready).toEqual({ a: [2] });
  await deleteBook(db, 'a');
  expect((await listEditionImages(db)).downloaded).toEqual([1]);
  await deleteBook(db, 'b');
  expect((await listEditionImages(db)).downloaded).toEqual([]);
});

test('a reset wipes the library', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book('a', 1));
  await putSession(db, 'a', session('s1', 10));
  await putCover(db, 'a', 'data:image/jpeg;base64,AAAA');
  await wipeDb(db);
  expect(await listBooks(db)).toEqual([]);
  expect(await listSessions(db)).toEqual([]);
  expect(await listCovers(db)).toEqual({});
});

test('an import adds books and their reads at once, and never overwrites one already here', async () => {
  const db = await migratedMemoryDb();
  const mine = { ...book('a', 1), importKey: '9780441172719', rating: 5 };
  await insertBook(db, mine);
  const read = {
    startedAt: null,
    finishedAt: 7,
    stoppedPage: null,
    rating: null,
    review: null,
    reason: null,
  };
  const added = await importBooks(
    db,
    [
      { ...book('b', 2), importKey: '9780441172719', rating: 1 },
      { ...book('c', 3), importKey: 'title:c|someone' },
    ],
    [
      { bookId: 'b', ...read },
      { bookId: 'c', ...read },
    ],
  );
  expect(added).toEqual(['c']);
  const books = await listBooks(db);
  expect(books.map(b => b.id).sort()).toEqual(['a', 'c']);
  expect(books.find(b => b.id === 'a')).toEqual(mine);
  expect(await listReads(db)).toEqual([{ bookId: 'c', ...read }]);
});

test('an import fills books already here, with their reads, in the same go', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, { ...book('a', 1), author: '', status: 'finished' });
  const read = {
    startedAt: null,
    finishedAt: 5,
    stoppedPage: null,
    rating: null,
    review: null,
    reason: null,
  };
  const added = await importBooks(
    db,
    [book('n', 2)],
    [],
    [
      {
        bookId: 'a',
        book: {
          ...book('a', 1),
          author: 'Frank Herbert',
          status: 'finished',
          importKey: '9780441172719',
        },
        reads: [read],
        fields: ['author', 'isbn', 'dates'],
      },
    ],
  );
  expect(added).toEqual(['n']);
  const a = (await listBooks(db)).find(b => b.id === 'a');
  expect(a).toMatchObject({
    author: 'Frank Herbert',
    importKey: '9780441172719',
  });
  expect(await listReads(db)).toEqual([{ bookId: 'a', ...read }]);
});

test('a fill that fails rolls the new books back too', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, { ...book('a', 1), author: '' });
  const broken = { ...book('a', 1), title: null as unknown as string };
  await expect(
    importBooks(
      db,
      [book('n', 2)],
      [],
      [{ bookId: 'a', book: broken, reads: [], fields: ['author'] }],
    ),
  ).rejects.toThrow();
  expect((await listBooks(db)).map(b => [b.id, b.author])).toEqual([['a', '']]);
});

test('an import that fails part way adds nothing', async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book('a', 1));
  await expect(
    importBooks(db, [book('b', 2), book('a', 3)], []),
  ).rejects.toThrow();
  expect((await listBooks(db)).map(b => b.id)).toEqual(['a']);
});

describe('owned books (0.11.0)', () => {
  test('a book you scanned is owned; one you typed in is not, until you say so', async () => {
    const db = await migratedMemoryDb();
    // Left out, owning follows the scan.
    await insertBook(db, {
      ...book('scanned', 1),
      isbn: '9780441172719',
      owned: undefined,
    });
    await insertBook(db, { ...book('typed', 2), owned: undefined });
    await insertBook(db, {
      ...book('imported', 3),
      owned: undefined,
      isbn: '9780441172719',
      importKey: '9780441172719',
    });
    const owned = async () =>
      Object.fromEntries((await listBooks(db)).map(b => [b.id, b.owned]));
    expect(await owned()).toEqual({
      scanned: true,
      typed: false,
      imported: false,
    });
    await setOwned(db, 'typed', true);
    await setOwned(db, 'scanned', false);
    expect(await owned()).toEqual({
      scanned: false,
      typed: true,
      imported: false,
    });
  });
});

describe('Stoddle picks', () => {
  test('a pick reads back marked; clearing it makes it a plain book', async () => {
    const db = await migratedMemoryDb();
    await insertBook(db, { ...book('p', 1), pick: true });
    await insertBook(db, book('own', 2));
    expect((await listBooks(db)).find(b => b.id === 'p')?.pick).toBe(true);
    expect((await listBooks(db)).find(b => b.id === 'own')).toEqual(
      book('own', 2),
    );
    await clearPick(db, 'p');
    expect((await listBooks(db)).find(b => b.id === 'p')?.pick).toBeUndefined();
  });

  test('removePicks removes only untouched picks, with their covers', async () => {
    const db = await migratedMemoryDb();
    await insertBook(db, { ...book('p1', 1), pick: true });
    await insertBook(db, { ...book('p2', 2), pick: true });
    await insertBook(db, book('own', 3));
    await putCover(db, 'p1', 'data:image/jpeg;base64,AA');
    await putSession(db, 'p2', session('s1', 5), NO_NOTES);
    await clearPick(db, 'p2');
    expect(await removePicks(db)).toBe(1);
    expect((await listBooks(db)).map(b => b.id).sort()).toEqual(['own', 'p2']);
    expect(await listCovers(db)).toEqual({});
    expect(await listSessions(db)).toHaveLength(1);
  });

  test('pick covers are kept by cover id and survive removing the picks', async () => {
    const db = await migratedMemoryDb();
    await putPickCover(db, 42, 'data:image/jpeg;base64,AA');
    await putPickCover(db, 42, 'data:image/jpeg;base64,BB');
    await insertBook(db, { ...book('p', 1), pick: true });
    await removePicks(db);
    expect(await listPickCovers(db)).toEqual(
      new Map([[42, 'data:image/jpeg;base64,BB']]),
    );
  });
});

test('anything of the reader’s own on a pick makes it their book', async () => {
  const db = await migratedMemoryDb();
  const ids = ['session', 'edit', 'owned', 'link', 'word', 'list'];
  for (const [i, id] of ids.entries())
    await insertBook(db, { ...book(id, i), pick: true });
  await putSession(db, 'session', session('s1', 5));
  await updateBook(db, { ...book('edit', 1), rating: 4 });
  await setOwned(db, 'owned', true);
  await putLink(db, { bookId: 'link', circleId: 'c', circleBookId: 'cb' });
  await saveWord(db, {
    id: 'w',
    bookId: 'word',
    word: 'sietch',
    meaning: null,
    page: null,
    createdAt: 5,
  });
  await addToList(db, 'l', 'list', 5);
  expect((await listBooks(db)).filter(b => b.pick)).toEqual([]);
  expect(await removePicks(db)).toBe(0);
});

test('the page you set is kept, and a book from before migration 030 has none (1.1)', async () => {
  const db = memoryDb();
  await migrate(db, 29);
  await db.execute(
    "INSERT INTO books (id, title, author, total_pages, status, added_at, page_floor) VALUES ('old', 'Old', 'A', 300, 'reading', 1, 12)",
  );
  await migrate(db);
  const [old] = await listBooks(db);
  expect(old).toMatchObject({ id: 'old', pageFloor: 12 });
  expect(old!.pageSet).toBeUndefined();
  await updateBook(db, { ...old!, pageSet: 0, pageSetAt: 5 });
  expect((await listBooks(db))[0]).toMatchObject({ pageSet: 0, pageSetAt: 5 });
  await insertBook(db, { ...book('new', 2), pageSet: 40, pageSetAt: 6 });
  expect((await listBooks(db)).find(b => b.id === 'new')).toMatchObject({
    pageSet: 40,
    pageSetAt: 6,
  });
});
