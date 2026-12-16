// SPDX-License-Identifier: AGPL-3.0-or-later
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { insertBook } from '../../src/data/library';
import type { LibraryBook } from '../../src/domain/library';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const book: LibraryBook = {
  id: 'b1',
  isbn: '9780141439549',
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 880,
  binding: 'oxblood',
  status: 'want',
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

beforeEach(async () => {
  const db = await migratedMemoryDb();
  await insertBook(db, book);
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  useLibrary.setState({ detailsFetching: {}, detailsFailed: {} });
  await useLibrary.getState().refresh();
});

test('a lookup shows as in flight until it ends, then the details are there', async () => {
  let finish!: (value: unknown) => void;
  setBookLookup({
    details: () => new Promise(resolve => (finish = resolve)),
    editions: async () => [],
  } as unknown as BookLookup);
  const running = useLibrary.getState().fetchDetails('b1');
  await new Promise<void>(r => setImmediate(r));
  expect(useLibrary.getState().detailsFetching.b1).toBe(true);
  finish({
    publisher: 'Penguin',
    published: '1871',
    subjects: [],
    description: null,
  });
  await running;
  expect(useLibrary.getState().detailsFetching.b1).toBe(false);
  expect(useLibrary.getState().detailsFailed.b1).toBe(false);
  expect(useLibrary.getState().details.b1).toMatchObject({
    publisher: 'Penguin',
  });
});

test('a lookup that finds nothing, or fails, is marked failed', async () => {
  setBookLookup({
    details: async () => null,
    editions: async () => [],
  } as unknown as BookLookup);
  await useLibrary.getState().fetchDetails('b1');
  expect(useLibrary.getState().detailsFailed.b1).toBe(true);

  setBookLookup({
    details: async () => {
      throw new Error('unreachable');
    },
    editions: async () => [],
  } as unknown as BookLookup);
  await expect(useLibrary.getState().fetchDetails('b1')).rejects.toThrow();
  expect(useLibrary.getState().detailsFetching.b1).toBe(false);
  expect(useLibrary.getState().detailsFailed.b1).toBe(true);
});

test("a book with no cover gets the work's cover in the same lookup, and keeps its own", async () => {
  const cover = jest.fn(async (id: number) => `data:image/jpeg;base64,${id}`);
  setBookLookup({
    details: async () => ({
      publisher: null,
      published: null,
      subjects: [],
      description: null,
      coverId: 42,
    }),
    editions: async () => [
      { editionKey: '/books/OL1M', coverId: 7, year: null },
    ],
    cover,
  } as unknown as BookLookup);
  await useLibrary.getState().fetchDetails('b1');
  expect(cover).toHaveBeenCalledWith(42);
  expect(useLibrary.getState().covers.b1).toBe('data:image/jpeg;base64,42');
  expect(useLibrary.getState().details.b1).not.toHaveProperty('coverId');

  cover.mockClear();
  useLibrary.setState(state => ({
    covers: { ...state.covers, b1: 'data:image/jpeg;base64,MINE' },
  }));
  await useLibrary.getState().fetchDetails('b1');
  expect(cover).not.toHaveBeenCalled();
  expect(useLibrary.getState().covers.b1).toBe('data:image/jpeg;base64,MINE');
});

test('without a work cover, the first edition cover', async () => {
  setBookLookup({
    details: async () => null,
    editions: async () => [
      { editionKey: '/books/OL1M', coverId: 7, year: null },
    ],
    cover: async (id: number) => `data:image/jpeg;base64,${id}`,
  } as unknown as BookLookup);
  await useLibrary.getState().fetchDetails('b1');
  expect(useLibrary.getState().covers.b1).toBe('data:image/jpeg;base64,7');
});

describe('the Open Library ID (2026-12-16)', () => {
  const found = (workId: string | null) => ({
    publisher: null,
    published: null,
    subjects: [],
    description: null,
    coverId: null,
    workId,
  });
  const olWork = () => useLibrary.getState().books.find(b => b.id === 'b1')!.olWork;

  test('a lookup keeps the work it found, asks by it next time, and never replaces it', async () => {
    const details = jest.fn(async () => found('OL20949W'));
    const editions = jest.fn(async () => []);
    setBookLookup({ details, editions } as unknown as BookLookup);
    await useLibrary.getState().fetchDetails('b1');
    expect(olWork()).toBe('OL20949W');

    details.mockResolvedValue(found('OL999W'));
    await useLibrary.getState().fetchDetails('b1');
    expect(details).toHaveBeenLastCalledWith(
      expect.objectContaining({ olWork: 'OL20949W' }),
    );
    expect(editions).toHaveBeenLastCalledWith(
      expect.objectContaining({ olWork: 'OL20949W' }),
    );
    expect(olWork()).toBe('OL20949W');
  });

  test('a new ISBN lets go of the old ID, unless one was typed with it', async () => {
    setBookLookup({
      details: async () => found('OL20949W'),
      editions: async () => [],
    } as unknown as BookLookup);
    await useLibrary.getState().fetchDetails('b1');
    const edit = { title: 'Middlemarch', author: 'George Eliot', totalPages: 880, binding: null };
    await useLibrary.getState().editBook('b1', { ...edit, isbn: '9780140434880', olWork: 'OL5W' });
    expect(olWork()).toBe('OL5W');
    await useLibrary.getState().editBook('b1', { ...edit, isbn: '9780141439549' });
    expect(olWork()).toBeUndefined();
  });
});
