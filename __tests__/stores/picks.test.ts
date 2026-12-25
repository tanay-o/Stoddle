// SPDX-License-Identifier: AGPL-3.0-or-later
import { PILE_PREVIEW } from '../../src/domain/library';
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { putSession, setOwned } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import { picksShelf, pileOf } from '../../src/domain/library';
import { choosePicks } from '../../src/domain/picks';
import { PICKS_CATALOG } from '../../src/domain/picksCatalog';
import type { ImportedBook } from '../../src/domain/importCsv';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { importCounts, useImporting } from '../../src/stores/importing';
import { clearCoverTries, useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let asked: number[];

function lookupCovers(found = true) {
  asked = [];
  setBookLookup({
    cover: async (coverId: number) => {
      asked.push(coverId);
      return found ? `data:image/jpeg;base64,${coverId}` : null;
    },
    coverFor: async () => null,
  } as unknown as BookLookup);
}

beforeEach(async () => {
  clearCoverTries();
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  await useLibrary.getState().refresh();
  lookupCovers();
});

const IMPORTED: ImportedBook = {
  title: '',
  author: '',
  totalPages: 0,
  status: 'want',
  addedAt: 1,
  startedAt: null,
  finishedAt: null,
  rating: null,
  review: null,
  earlierReads: [],
  isbn: null,
  importKey: '',
};

const library = () => useLibrary.getState();
/** The genres these tests add picks for, and the catalog books they choose. */
const GENRES = ['Horror', 'Poetry'];
const CHOSEN = choosePicks(GENRES);
const N = CHOSEN.length;

test('the catalog is checked and whole: every genre, every book with its ID, ISBN and cover', () => {
  expect(PICKS_CATALOG.length).toBeGreaterThan(150);
  for (const pick of PICKS_CATALOG) {
    expect(pick.workId).toMatch(/^OL\d+W$/);
    expect(pick.isbn).toMatch(/^97[89]\d{10}$/);
    expect(pick.coverId).toBeGreaterThan(0);
    expect(pick.totalPages).toBeGreaterThan(0);
  }
  expect(new Set(PICKS_CATALOG.map(p => p.genre)).size).toBe(20);
});

test("adding the picks puts the genres' books on their shelves, marked, with no sessions", async () => {
  const result = await library().addPicks(GENRES, 'spread');
  expect(result).toEqual({ added: N, already: 0, missingCovers: N });
  expect(library().books.every(b => b.pick)).toBe(true);
  expect(
    library()
      .books.map(b => b.title)
      .sort(),
  ).toEqual(CHOSEN.map(p => p.title).sort());
  // Each keeps its ISBN and Open Library ID.
  const first = library().books.find(b => b.title === CHOSEN[0]!.title)!;
  expect(first).toMatchObject({
    isbn: CHOSEN[0]!.isbn,
    olWork: CHOSEN[0]!.workId,
  });
  expect(library().books.filter(b => b.status === 'reading')).toHaveLength(4);
  expect(library().sessions).toEqual([]);
  expect(asked).toEqual([]);
  // Adding them again adds nothing.
  expect(await library().addPicks(GENRES, 'spread')).toMatchObject({
    added: 0,
    already: N,
  });
});

test('covers come by cover id, once each, and stay for the next time', async () => {
  await library().addPicks(GENRES, 'spread');
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: N,
    missing: 0,
  });
  expect([...asked].sort()).toEqual(CHOSEN.map(p => p.coverId).sort());
  const first = library().books.find(b => b.title === CHOSEN[0]!.title)!;
  expect(library().covers[first.id]).toBe(
    `data:image/jpeg;base64,${CHOSEN[0]!.coverId}`,
  );

  // Removed and added again: the covers are back without a download.
  await library().removePicks();
  asked = [];
  const again = await library().addPicks(GENRES, 'spread');
  expect(again.missingCovers).toBe(0);
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: 0,
    missing: 0,
  });
  expect(asked).toEqual([]);
});

test('a cover that cannot be had waits, and comes when looked for again', async () => {
  lookupCovers(false);
  await library().addPicks(GENRES, 'spread');
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: 0,
    missing: N,
  });
  lookupCovers(true);
  // Found nothing: it waits a day, unless Find missing covers asks again now.
  expect((await library().fetchMissingCovers()).fetched).toBe(0);
  clearCoverTries();
  expect((await library().fetchMissingCovers()).fetched).toBe(N);
});

test('Remove leaves a pick the reader has read or moved', async () => {
  await library().addPicks(GENRES, 'spread');
  const dune = library().books.find(b => b.status === 'reading')!;
  const hobbit = library().books.find(b => b.status === 'want')!;
  await putSession(db, dune.id, {
    id: 's1',
    startPage: dune.pageFloor,
    endPage: dune.pageFloor + 1,
    minutes: 20,
    endedAt: Date.now(),
    source: 'manual',
  });
  await library().move(hobbit.id, 'reading');
  expect(await library().removePicks()).toBe(N - 2);
  expect(
    library()
      .books.map(b => b.title)
      .sort(),
  ).toEqual([dune.title, hobbit.title].sort());
  expect(library().books.some(b => b.pick)).toBe(false);
});

describe('on their own shelf', () => {
  const add = () => library().addPicks(GENRES, 'shelf');

  test('all of them are there, in the order chosen, and none is started', async () => {
    await add();
    expect(picksShelf(library().books).map(b => b.title)).toEqual(
      CHOSEN.map(p => p.title),
    );
    expect(pileOf(library().books, 'want')).toEqual([]);
  });

  test('one leaves for good when it is started, or moved to Want to read', async () => {
    await add();
    const [first, second] = picksShelf(library().books);
    await library().move(first!.id, 'reading');
    await library().move(second!.id, 'want');
    await library().move(first!.id, 'want');
    expect(picksShelf(library().books)).toHaveLength(N - 2);
    expect(
      pileOf(library().books, 'want')
        .map(b => b.id)
        .sort(),
    ).toEqual([first!.id, second!.id].sort());
    // Still Stoddle's, though it now counts.
    expect(library().books.find(b => b.id === first!.id)).toMatchObject({
      stoddle: 'spread',
    });
  });

  test('a pick is never owned, whatever asks', async () => {
    await add();
    const { id } = library().books[0]!;
    await library().setOwned(id, true);
    await setOwned(db, id, true);
    await library().refresh();
    expect(library().books.some(b => b.owned)).toBe(false);
  });

  test("the reader's own copy of the same book comes in beside the pick", async () => {
    await add();
    const pick = library().books[0]!;
    const own: ImportedBook = {
      ...IMPORTED,
      title: pick.title,
      author: pick.author,
      isbn: pick.isbn,
      importKey: pick.importKey!,
    };
    expect((await library().importBooks([own])).added).toBe(1);
    expect((await library().importBooks([own])).added).toBe(0);
    const same = library().books.filter(b => b.title === pick.title);
    expect(same.map(b => b.stoddle).sort()).toEqual(['shelf', undefined]);
  });
});

test('the waiting page waits only for the picks Shelf shows without See all', async () => {
  await library().addPicks([], 'shelf');
  const all = library().books.length;
  expect(useImporting.getState().begin(false)).toBe(true);
  expect(importCounts(useImporting.getState().now!)).toMatchObject({
    shelfTotal: PILE_PREVIEW,
    restLeft: all - PILE_PREVIEW,
  });
  await library().fetchMissingCovers();
  expect(importCounts(useImporting.getState().now!).ready).toBe(true);
  useImporting.getState().close();
});
