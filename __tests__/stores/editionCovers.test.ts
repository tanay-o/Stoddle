// SPDX-License-Identifier: AGPL-3.0-or-later
import { LookupError, setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { insertBook, listCovers, putCover } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import { listEditionImages, putEditions } from '../../src/data/unlocks';
import type { LibraryBook } from '../../src/domain/library';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useAppearance } from '../../src/stores/appearance';
import {
  resetEditionCovers,
  useEditionCovers,
} from '../../src/stores/editionCovers';
import { sweepCovers, useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { useUnlocks } from '../../src/stores/unlocks';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const base: LibraryBook = {
  id: 'b1',
  isbn: null,
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 880,
  binding: 'oxblood',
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
};

let db: Db;
let cover: jest.Mock;

const editions = [1, 2, 3, 4, 5].map(coverId => ({
  editionKey: `e${coverId}`,
  coverId,
  year: 1990 + coverId,
}));

function lookup(answer: (id: number) => Promise<string | null>) {
  cover = jest.fn(answer);
  setBookLookup({
    online: async () => true,
    cover,
    coverFor: async () => null,
  } as unknown as BookLookup);
}

const findMore = () => useEditionCovers.getState().findMore('b1');

beforeEach(async () => {
  resetEditionCovers();
  db = await migratedMemoryDb();
  await insertBook(db, base);
  await putCover(db, 'b1', 'data:mine');
  await putEditions(db, 'b1', editions, 1);
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  useAppearance.setState({ internet: 'ask' });
  await useLibrary.getState().refresh();
  await useUnlocks.getState().refresh();
  lookup(async id => `data:${id}`);
});

test('a tap downloads three locked covers, one at a time, and they are ready to open', async () => {
  expect(await findMore()).toBe('done');
  expect(cover.mock.calls.map(c => c[0])).toEqual([1, 2, 3]);
  expect(useUnlocks.getState().ahead.ready.b1).toEqual([1, 2, 3]);
  expect(useEditionCovers.getState().finding).toEqual({});
  // Three are there: another tap sends nothing.
  expect(await findMore()).toBe('done');
  expect(cover).toHaveBeenCalledTimes(3);
});

test('nothing downloads on its own: a cover sweep with every book dressed fetches no edition', async () => {
  await sweepCovers();
  expect(cover).not.toHaveBeenCalled();
  expect((await listEditionImages(db)).downloaded).toEqual([]);
});

test('a cover Open Library has no picture for is skipped for the next edition', async () => {
  lookup(async id => (id === 2 ? null : `data:${id}`));
  expect(await findMore()).toBe('done');
  expect(cover.mock.calls.map(c => c[0])).toEqual([1, 2, 3, 4]);
  expect(useUnlocks.getState().ahead.ready.b1).toEqual([1, 3, 4]);
  expect(useUnlocks.getState().ahead.missing).toEqual([2]);
});

test('the bar moves as each cover comes in', async () => {
  const steps: unknown[] = [];
  const stop = useEditionCovers.subscribe(s => steps.push(s.finding.b1));
  await findMore();
  stop();
  expect(steps).toContainEqual({ done: 1, total: 3 });
  expect(steps).toContainEqual({ done: 2, total: 3 });
});

test('Internet Never sends nothing, and offline says so', async () => {
  useAppearance.setState({ internet: 'never' });
  expect(await findMore()).toBe('off');
  useAppearance.setState({ internet: 'always' });
  setBookLookup({
    online: async () => false,
    cover,
  } as unknown as BookLookup);
  expect(await findMore()).toBe('offline');
  expect(cover).not.toHaveBeenCalled();
});

test('two slow downloads stop it, and a busy Open Library stops at once', async () => {
  lookup(async () => {
    throw new LookupError('timeout', 'slow');
  });
  expect(await findMore()).toBe('failed');
  expect(cover).toHaveBeenCalledTimes(2);
  lookup(async () => {
    throw new LookupError('busy', 'busy');
  });
  expect(await findMore()).toBe('busy');
  expect(cover).toHaveBeenCalledTimes(1);
});

test('every edition missing: none to find', async () => {
  lookup(async () => null);
  expect(await findMore()).toBe('none');
  expect(cover).toHaveBeenCalledTimes(5);
});

test('a book on its binding wears one of them', async () => {
  await db.execute('DELETE FROM book_covers');
  await useLibrary.getState().refresh();
  expect(await findMore()).toBe('done');
  expect((await listCovers(db)).b1).toBe('data:1');
  // The worn one is no longer offered; the next is fetched so three stay ready.
  expect(useUnlocks.getState().ahead.ready.b1).toEqual([2, 3]);
  expect(await findMore()).toBe('done');
  expect(useUnlocks.getState().ahead.ready.b1).toEqual([2, 3, 4]);
});
