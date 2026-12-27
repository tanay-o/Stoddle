// SPDX-License-Identifier: AGPL-3.0-or-later
import { putPage } from '../../src/data/bookPages';
import { addBloom } from '../../src/data/bloom';
import {
  applyRestore,
  gatherExport,
  readPhoneState,
} from '../../src/data/exportData';
import { kvSet } from '../../src/data/kv';
import {
  insertBook,
  insertRead,
  putCover,
  putSession,
} from '../../src/data/library';
import { listUnlocks } from '../../src/data/unlocks';
import { getCopy, putCopy } from '../../src/data/bookCopies';
import { addToList, createList } from '../../src/data/lists';
import { putFile } from '../../src/data/loanFiles';
import { upsertLoan } from '../../src/data/loans';
import {
  activeProfileId,
  circleProfile,
  insertProfile,
  listProfiles,
} from '../../src/data/profiles';
import { addCircle } from '../../src/data/circles';
import { saveQuote } from '../../src/data/quotes';
import { saveWord } from '../../src/data/words';
import {
  planRestore,
  readAppExport,
  restoreIsEmpty,
  toAppExport,
} from '../../src/domain/exportData';
import { fileNameOf, lentPage } from '../../src/domain/loanFiles';
import type { LibraryBook } from '../../src/domain/library';
import type { ReaderProfile } from '../../src/domain/profiles';
import { migratedMemoryDb } from '../../test-support/memoryDb';

jest.mock('@react-native-documents/picker', () => ({}));
jest.mock('../../src/native/exportFile', () => ({}));

const book: LibraryBook = {
  id: 'b1',
  isbn: '9780441172719',
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 604,
  binding: null,
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: 2,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  owned: true,
};

const profile: ReaderProfile = {
  id: 'p1',
  label: 'Me',
  name: 'Reader',
  handle: 'reader',
  about: 'Hi',
  picture: 'initials',
  symbol: null,
  colour: 'oxblood',
  genres: [],
  formats: [],
  pace: null,
  languages: [],
  interests: [],
  favourites: [],
  shares: {} as ReaderProfile['shares'],
  createdAt: 3,
};

async function filledPhone() {
  const db = await migratedMemoryDb();
  await insertBook(db, book);
  await insertRead(db, 'b1', {
    startedAt: null,
    finishedAt: 10,
    stoppedPage: null,
    rating: 4,
    review: 'Before',
    reason: null,
  });
  await putSession(
    db,
    'b1',
    {
      id: 's1',
      startPage: 0,
      endPage: 30,
      minutes: 25,
      endedAt: 20,
      source: 'timer',
    },
    {
      chapter: null,
      feeling: null,
      note: 'Sand',
      quote: 'Fear is the mind-killer.',
      quotePage: 8,
    },
  );
  await saveWord(db, {
    id: 'w1',
    bookId: 'b1',
    word: 'kanly',
    meaning: 'a feud',
    page: 12,
    createdAt: 30,
  });
  await saveQuote(db, {
    id: 'q1',
    bookId: 'b1',
    text: 'The sleeper must awaken.',
    page: 14,
    createdAt: 31,
  });
  await putCover(db, 'b1', 'data:image/jpeg;base64,AAAA');
  await putCopy(db, {
    bookId: 'b1',
    front: 'data:image/jpeg;base64,FFFF',
    frontSource: 'photo',
    spine: 'data:image/jpeg;base64,SSSS',
    back: null,
    cameFrom: 'A gift',
    condition: 'read',
    updatedAt: 6,
  });
  await putPage(db, {
    id: 'pg1',
    bookId: 'b1',
    page: 8,
    kind: 'photo',
    text: '',
    marks: [],
    stuck: [],
    drawing: [],
    photo: 'data:image/jpeg;base64,PPPP',
    createdAt: 32,
    updatedAt: 33,
  });
  await createList(db, { id: 'l1', name: 'Desert', createdAt: 40 });
  await addToList(db, 'l1', 'b1', 41);
  await addBloom(db, [
    {
      key: 'welcome',
      amount: 50,
      kind: 'welcome',
      ref: null,
      day: '2026-11-01',
      createdAt: 50,
    },
  ]);
  await kvSet(db, 'reading.goal', '12');
  await kvSet(db, 'reading.goals', '{"authors":3,"minutes":20}');
  await insertProfile(db, profile);
  return db;
}

test('a Stoddle export restores whole onto an empty phone, and only once', async () => {
  const from = await filledPhone();
  const file = JSON.stringify(
    toAppExport(await gatherExport(from, ['p1']), 100, '0.16.0'),
  );
  const read = readAppExport(file);
  if (!read.ok) throw new Error(read.error);

  const to = await migratedMemoryDb();
  await applyRestore(to, planRestore(await readPhoneState(to), read.data));

  const before = await gatherExport(from, ['p1']);
  const after = await gatherExport(to, ['p1']);
  expect(after.books).toEqual(before.books);
  expect(after.reads).toEqual(before.reads);
  expect(after.sessions).toEqual(before.sessions);
  expect(after.words).toEqual(before.words);
  expect(after.quotes).toEqual(before.quotes);
  expect(after.quotes).toHaveLength(1);
  expect(after.covers).toEqual(before.covers);
  expect(after.copies).toEqual(before.copies);
  expect(after.copies).toHaveLength(1);
  expect(after.pages).toEqual(before.pages);
  expect(after.pages).toHaveLength(1);
  expect(after.lists.map(l => l.name)).toEqual(['Desert']);
  expect(after.listPlaces).toEqual(before.listPlaces);
  expect(after.bloom).toEqual(before.bloom);
  expect(after.readingGoal).toBe(12);
  expect(after.readingGoals).toEqual({ authors: 3, days: null, minutes: 20 });
  expect((await listProfiles(to)).map(p => p.handle)).toEqual(['reader']);

  // Restoring the same file again changes nothing.
  expect(restoreIsEmpty(planRestore(await readPhoneState(to), read.data))).toBe(
    true,
  );
});

test('a restore adds a book’s missing sessions and words without touching its own', async () => {
  const from = await filledPhone();
  const read = readAppExport(
    JSON.stringify(toAppExport(await gatherExport(from, []), 100, '0.16.0')),
  );
  if (!read.ok) throw new Error(read.error);

  const to = await migratedMemoryDb();
  await insertBook(to, { ...book, id: 'mine', status: 'want', rating: 2 });
  await applyRestore(to, planRestore(await readPhoneState(to), read.data));

  const after = await gatherExport(to, []);
  expect(after.books).toHaveLength(1);
  expect(after.books[0]).toMatchObject({
    id: 'mine',
    status: 'want',
    rating: 2,
  });
  expect(after.sessions.map(s => [s.bookId, s.notes.quote])).toEqual([
    ['mine', 'Fear is the mind-killer.'],
  ]);
  expect(after.words.map(w => w.bookId)).toEqual(['mine']);
  expect(after.quotes.map(q => q.bookId)).toEqual(['mine']);
  expect(after.reads.map(r => r.bookId)).toEqual(['mine']);
  expect(after.listPlaces.map(p => p.bookId)).toEqual(['mine']);
});

test('a restore fills in your copy without losing the note already there', async () => {
  const from = await filledPhone();
  const read = readAppExport(
    JSON.stringify(toAppExport(await gatherExport(from, []), 100, '1.2.0')),
  );
  if (!read.ok) throw new Error(read.error);
  const to = await migratedMemoryDb();
  await insertBook(to, book);
  await putCopy(to, {
    ...(await getCopy(from, 'b1'))!,
    front: 'data:image/jpeg;base64,MINE',
    spine: null,
    cameFrom: 'The market',
    condition: 'good',
  });
  await applyRestore(to, planRestore(await readPhoneState(to), read.data));
  expect(await getCopy(to, 'b1')).toMatchObject({
    front: 'data:image/jpeg;base64,MINE',
    spine: 'data:image/jpeg;base64,SSSS',
    cameFrom: 'The market\nA gift',
    condition: 'good',
  });
  expect(restoreIsEmpty(planRestore(await readPhoneState(to), read.data))).toBe(
    true,
  );
});

test('drafts stay drafts, and a page that waits for a yes is not lost', async () => {
  const from = await migratedMemoryDb();
  await insertBook(from, book);
  const page = {
    id: 'half',
    bookId: 'b1',
    page: 12,
    kind: 'written' as const,
    text: 'Half',
    marks: [],
    stuck: [],
    drawing: [],
    photo: null,
    createdAt: 1,
    updatedAt: 1,
  };
  await putPage(from, { ...page, draft: true });
  await saveQuote(from, {
    id: 'q1',
    bookId: 'b1',
    text: 'She is ',
    page: null,
    createdAt: 1,
    draft: true,
  });
  await upsertLoan(from, {
    id: 'L1',
    bookId: 'b1',
    role: 'lender',
    peer: { address: 'off1ana', name: 'Ana', emoji: '', colour: '' },
    profileId: 'p1',
    edition: {
      isbn: '9780441172719',
      title: book.title,
      author: book.author,
      totalPages: 604,
      published: null,
      publisher: null,
      coverId: null,
    },
    state: 'returned',
    returnBy: null,
    progress: null,
    progressAt: null,
    extras: null,
    coverFileId: null,
    restored: false,
    createdAt: 1,
    closedAt: 5,
  });
  await putFile(from, {
    loanId: 'L1',
    name: fileNameOf('L1', 'left', 'p9'),
    way: 'in',
    kind: 'left',
    label: '',
    place: 5,
    body: JSON.stringify(
      lentPage({ ...page, id: 'p9', page: 88, text: 'Hers' }),
    ),
    size: 1,
    done: false,
  });
  const read = readAppExport(
    JSON.stringify(toAppExport(await gatherExport(from, []), 100, '1.2.0')),
  );
  if (!read.ok) throw new Error(read.error);
  const to = await migratedMemoryDb();
  await applyRestore(to, planRestore(await readPhoneState(to), read.data));
  const after = await gatherExport(to, []);
  expect(after.pages.map(p => [p.page, p.draft, p.leftBy?.name])).toEqual([
    [12, true, undefined],
    [88, undefined, 'Ana'],
  ]);
  expect(after.quotes).toMatchObject([{ id: 'q1', draft: true }]);
});

test('an older export wearing an unlocked cover gives the copy its own one', async () => {
  const from = await filledPhone();
  await from.execute('DELETE FROM book_copies');
  await from.execute(
    `INSERT INTO cover_unlocks (book_id, cover_id, tier, read_number, unlocked_at, image)
     VALUES ('b1', NULL, NULL, 1, 5, 'data:image/jpeg;base64,OWNN'),
            ('b1', 7, 'rare', 1, 6, 'data:image/jpeg;base64,AAAA')`,
  );
  const read = readAppExport(
    JSON.stringify(toAppExport(await gatherExport(from, []), 100, '1.1.0')),
  );
  if (!read.ok) throw new Error(read.error);
  const to = await migratedMemoryDb();
  await applyRestore(to, planRestore(await readPhoneState(to), read.data));
  expect((await getCopy(to, 'b1'))?.front).toBe('data:image/jpeg;base64,OWNN');
  // Rarities went in 1.2; what an old cover had is kept, and nothing shows it.
  expect((await listUnlocks(to)).map(u => [u.coverId, u.tier])).toEqual([
    [null, null],
    [7, 'rare'],
  ]);
});

/** The old profile in a file, and a phone just set up again with a new one. */
async function resetPhone() {
  const from = await filledPhone();
  const read = readAppExport(
    JSON.stringify(
      toAppExport(await gatherExport(from, ['p1']), 100, '0.16.0'),
    ),
  );
  if (!read.ok) throw new Error(read.error);
  const to = await migratedMemoryDb();
  await insertProfile(to, { ...profile, id: 'new', createdAt: 90 });
  return { to, data: read.data };
}

const looks = async (db: Awaited<ReturnType<typeof migratedMemoryDb>>) =>
  (await listProfiles(db)).map(p => [p.id, p.label, p.handle]);

test('after a reset, the restored profile becomes the main one and the one you’re on', async () => {
  const { to, data } = await resetPhone();
  const plan = planRestore(await readPhoneState(to), data);
  await applyRestore(to, plan);
  expect(await looks(to)).toEqual([
    ['p1', 'Me', 'reader'],
    ['new', 'Me 2', 'reader_2'],
  ]);
  expect(await activeProfileId(to)).toBe('p1');
  const colours = (await listProfiles(to)).map(p => p.colour);
  expect(new Set(colours).size).toBe(2);
});

test('a profile a circle sees is known to be in use', async () => {
  const { to } = await resetPhone();
  expect((await readPhoneState(to)).profiles[0].inUse).toBe(false);
  await addCircle(to, 'c1', 'Sunday', 1);
  expect((await readPhoneState(to)).profiles[0].inUse).toBe(true);
});

test('a restore that fails partway leaves the profiles as they were', async () => {
  const { to, data } = await resetPhone();
  await addCircle(to, 'c1', 'Sunday', 1);
  const plan = planRestore(await readPhoneState(to), data, 'p1');
  const before = await looks(to);
  const failing = {
    execute: (sql: string, params?: unknown[]) =>
      // The last thing a restore writes.
      sql.includes('profile_active') || params?.includes('profile_active')
        ? Promise.reject(new Error('disk full'))
        : to.execute(sql, params as never),
  };
  await expect(applyRestore(failing as typeof to, plan)).rejects.toThrow(
    'disk full',
  );
  expect(await looks(to)).toEqual(before);
  expect(await circleProfile(to, 'c1')).toBeNull();
  expect((await gatherExport(to, [])).books).toEqual([]);
});

test('a Stoddle pick you read stays one after a restore, beside your own copy', async () => {
  const from = await filledPhone();
  const pick: LibraryBook = {
    ...book,
    id: 'pick',
    owned: false,
    importKey: 'dune|frank herbert',
    stoddle: 'spread',
  };
  await insertBook(from, pick);
  const read = readAppExport(
    JSON.stringify(toAppExport(await gatherExport(from, ['p1']), 100, '1.2.0')),
  );
  if (!read.ok) throw new Error(read.error);
  const to = await migratedMemoryDb();
  await applyRestore(to, planRestore(await readPhoneState(to), read.data));
  const { books } = await readPhoneState(to);
  expect(books.find(b => b.id === 'pick')).toMatchObject({
    stoddle: 'spread',
    owned: false,
  });
  expect(books.find(b => b.id === 'b1')).toMatchObject({ owned: true });
  expect(books.find(b => b.id === 'b1')?.stoddle).toBeUndefined();
});
