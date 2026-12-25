// SPDX-License-Identifier: AGPL-3.0-or-later
/** An import's covers and details (1.1): Shelf's first, then the rest, also after a restart. */
import { LookupError, setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { kvGet, kvSet } from '../../src/data/kv';
import { insertBook } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import type { BookStatus, LibraryBook } from '../../src/domain/library';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useAppearance } from '../../src/stores/appearance';
import { importCounts, useImporting } from '../../src/stores/importing';
import {
  KV_IMPORT_DETAILS,
  clearCoverTries,
  forgetImport,
  stopCoverRetries,
  sweepCovers,
  useLibrary,
} from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const book = (
  id: string,
  status: BookStatus,
  addedAt: number,
  importKey: string | null = null,
): LibraryBook => ({
  id,
  isbn: null,
  title: id,
  author: 'Someone',
  totalPages: 0,
  binding: null,
  status,
  addedAt,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey,
});

let db: Db;
let asked: string[];
let coverFor: jest.Mock;
let findMany: jest.Mock;
const library = () => useLibrary.getState();
const importing = () => useImporting.getState();
const counts = () => importCounts(importing().now!);

beforeEach(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  clearCoverTries();
  forgetImport();
  useImporting.setState({ now: null, open: false });
  useAppearance.setState({ internet: 'always' });
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  asked = [];
  coverFor = jest.fn(async (b: { title: string }) => {
    asked.push(b.title);
    return `data:image/jpeg;base64,${b.title}`;
  });
  findMany = jest.fn(async (isbns: string[]) => {
    asked.push(...isbns);
    return Object.fromEntries(
      isbns.map(isbn => [
        isbn,
        {
          title: 'x',
          author: 'y',
          totalPages: 300,
          coverId: Number(isbn.slice(-5)),
        },
      ]),
    );
  });
  setBookLookup({
    online: async () => true,
    coverFor,
    findMany,
    cover: async (id: number) => `data:image/jpeg;base64,${id}`,
  } as unknown as BookLookup);
});

afterEach(() => {
  stopCoverRetries();
  jest.restoreAllMocks();
});

/** Twelve to read (Shelf shows ten), one finished and one on Reading now. */
async function fill() {
  for (let i = 1; i <= 12; i++)
    await insertBook(db, book(`want${String(i).padStart(2, '0')}`, 'want', i));
  await insertBook(db, book('done', 'finished', 1));
  await insertBook(db, book('now', 'reading', 1));
  await library().refresh();
}

const settled = () => library().fetchMissingCovers();

test("the page waits for Shelf's covers only, and the drifting books come first", async () => {
  await fill();
  expect(importing().begin(false)).toBe(true);
  expect(importing().open).toBe(true);
  expect(counts()).toEqual({
    shelfDone: 0,
    shelfTotal: 12,
    ready: false,
    restLeft: 2,
  });
  await settled();
  expect(asked.slice(0, 3)).toEqual(['now', 'done', 'want12']);
  expect(asked.slice(-2)).toEqual(['want02', 'want01']);
  expect(counts()).toEqual({
    shelfDone: 12,
    shelfTotal: 12,
    ready: true,
    restLeft: 0,
  });
  // Every cover is in, but the page stays until the reader opens the app.
  expect(importing().open).toBe(true);
  importing().close();
  expect(importing().now).toBeNull();
});

test('the reader can open the app while the rest come, and Shelf still knows how many', async () => {
  await fill();
  let release!: () => void;
  const gate = new Promise<void>(resolve => (release = resolve));
  coverFor.mockImplementation(async (b: { title: string }) => {
    if (b.title === 'want02') await gate;
    return `data:image/jpeg;base64,${b.title}`;
  });
  importing().begin(false);
  while (!counts().ready) await new Promise<void>(r => setTimeout(r, 0));
  importing().close();
  expect(counts()).toMatchObject({ ready: true, restLeft: 2 });
  importing().show();
  expect(importing().open).toBe(true);
  importing().close();
  release();
  await settled();
  expect(importing().now).toBeNull();
});

test('a book Open Library has no cover for counts as tried, and so does one deleted meanwhile', async () => {
  await insertBook(db, book('a', 'reading', 2));
  await insertBook(db, book('b', 'reading', 1));
  await library().refresh();
  coverFor.mockImplementation(async (b: { title: string }) => {
    if (b.title === 'a') await library().remove('b');
    return null;
  });
  importing().begin(false);
  await settled();
  expect(counts()).toMatchObject({ shelfDone: 2, ready: true });
});

test('picks further down a shelf are not waited for (2026-12-26)', () => {
  const { startImport } = library();
  const picks = Array.from({ length: 14 }, (_, i) => ({
    id: `p${String(i).padStart(2, '0')}`,
    title: `p${i}`,
    author: '',
    status: 'want',
    addedAt: 1,
    finishedAt: null,
    pick: true,
    stoddle: 'spread',
  }));
  useLibrary.setState({
    books: picks,
    covers: {},
    coverOutcomes: {},
    startImport: jest.fn(async () => {}),
  } as never);
  try {
    importing().begin(false);
    expect(importing().now!.shelf).toHaveLength(10);
    expect(importing().now!.rest).toHaveLength(4);
  } finally {
    useLibrary.setState({ startImport });
  }
});

test('with every cover here there is no page to wait on', async () => {
  await library().refresh();
  expect(importing().begin(false)).toBe(false);
  expect(importing().now).toBeNull();
});

test("details come with the covers: Shelf's books, then the rest, and each is asked about once", async () => {
  await fill();
  const isbn = (i: number) => `97800000${String(i).padStart(5, '0')}`;
  await insertBook(db, book('old', 'want', 0, isbn(1)));
  await insertBook(db, book('reading', 'reading', 5, isbn(2)));
  await library().refresh();
  importing().begin(true);
  await settled();
  expect(findMany.mock.calls.map(([isbns]) => isbns)).toEqual([
    [isbn(2)],
    [isbn(1)],
  ]);
  expect(asked.indexOf(isbn(1))).toBeGreaterThan(asked.indexOf('want03'));
  expect(library().books.find(b => b.id === 'old')?.totalPages).toBe(300);
  expect(await kvGet(db, KV_IMPORT_DETAILS)).toBe('[]');
});

test('without a yes, no page counts are asked for', async () => {
  await insertBook(db, book('reading', 'reading', 5, '9780000000002'));
  await library().refresh();
  importing().begin(false);
  await settled();
  expect(library().books[0].totalPages).toBe(0);
});

test('what a closed app left goes on at the next launch, without asking again', async () => {
  await insertBook(db, book('left', 'want', 1, '9780000000002'));
  await library().refresh();
  await kvSet(db, KV_IMPORT_DETAILS, '["left","gone"]');
  await sweepCovers();
  expect(library().books[0].totalPages).toBe(300);
  expect(await kvGet(db, KV_IMPORT_DETAILS)).toBe('[]');
});

test('when Open Library is busy, what is left is kept for later', async () => {
  await insertBook(db, book('left', 'want', 1, '9780000000002'));
  await library().refresh();
  const busy = async () => {
    throw new LookupError('busy', '429', 'limit');
  };
  findMany.mockImplementation(busy);
  coverFor.mockImplementation(busy);
  importing().begin(true);
  await new Promise<void>(r => setTimeout(r, 20));
  expect(await kvGet(db, KV_IMPORT_DETAILS)).toBe('["left"]');
  expect(counts().ready).toBe(true);
});

test('choosing Never in the middle stops it: nothing more is asked', async () => {
  await fill();
  coverFor.mockImplementation(async (b: { title: string }) => {
    asked.push(b.title);
    useAppearance.setState({ internet: 'never' });
    return null;
  });
  importing().begin(false);
  await settled();
  expect(asked).toEqual(['now']);
});
