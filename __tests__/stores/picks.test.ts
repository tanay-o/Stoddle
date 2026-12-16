// SPDX-License-Identifier: AGPL-3.0-or-later
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { putSession } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import { choosePicks } from '../../src/domain/picks';
import { PICKS_CATALOG } from '../../src/domain/picksCatalog';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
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

const library = () => useLibrary.getState();
/** The genres these tests add picks for, and the catalog books they choose. */
const GENRES = ['Horror', 'Poetry'];
const CHOSEN = choosePicks(GENRES, PICKS_CATALOG);
const N = CHOSEN.length;

test('the catalog is checked and whole: every genre, every book with its ID, ISBN and cover', () => {
  expect(PICKS_CATALOG.length).toBeGreaterThan(150);
  for (const pick of PICKS_CATALOG) {
    expect(pick.workId).toMatch(/^OL\d+W$/);
    expect(pick.isbn).toMatch(/^97[89]\d{10}$/);
    expect(pick.coverId).toBeGreaterThan(0);
    expect(pick.totalPages).toBeGreaterThan(0);
  }
  // Every genre has some: the books Open Library couldn't confirm are left out (2026-12-16).
  for (const genre of new Set(PICKS_CATALOG.map(p => p.genre)))
    expect(choosePicks([genre], PICKS_CATALOG).length).toBeGreaterThanOrEqual(4);
  expect(new Set(PICKS_CATALOG.map(p => p.genre)).size).toBe(20);
  expect(choosePicks([], PICKS_CATALOG)).toHaveLength(50);
});

test('adding the picks puts the genres\' books on their shelves, marked, with no sessions', async () => {
  const result = await library().addPicks(GENRES);
  expect(result).toEqual({ added: N, already: 0, missingCovers: N });
  expect(library().books.every(b => b.pick)).toBe(true);
  expect(library().books.map(b => b.title).sort()).toEqual(CHOSEN.map(p => p.title).sort());
  // Each keeps its ISBN and Open Library ID.
  const first = library().books.find(b => b.title === CHOSEN[0]!.title)!;
  expect(first).toMatchObject({ isbn: CHOSEN[0]!.isbn, olWork: CHOSEN[0]!.workId });
  expect(library().books.filter(b => b.status === 'reading')).toHaveLength(4);
  expect(library().sessions).toEqual([]);
  expect(asked).toEqual([]);
  // Adding them again adds nothing.
  expect(await library().addPicks(GENRES)).toMatchObject({ added: 0, already: N });
});

test('covers come by cover id, once each, and stay for the next time', async () => {
  await library().addPicks(GENRES);
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: N,
    missing: 0,
  });
  expect([...asked].sort()).toEqual(CHOSEN.map(p => p.coverId).sort());
  const first = library().books.find(b => b.title === CHOSEN[0]!.title)!;
  expect(library().covers[first.id]).toBe(`data:image/jpeg;base64,${CHOSEN[0]!.coverId}`);

  // Removed and added again: the covers are back without a download.
  await library().removePicks();
  asked = [];
  const again = await library().addPicks(GENRES);
  expect(again.missingCovers).toBe(0);
  expect(await library().fetchMissingCovers()).toEqual({
    fetched: 0,
    missing: 0,
  });
  expect(asked).toEqual([]);
});

test('a cover that cannot be had waits, and comes when looked for again', async () => {
  lookupCovers(false);
  await library().addPicks(GENRES);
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
  await library().addPicks(GENRES);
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
