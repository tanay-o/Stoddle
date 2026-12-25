// SPDX-License-Identifier: AGPL-3.0-or-later
import { LookupError, setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import type { Db } from '../../src/data/schema';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { useAppearance } from '../../src/stores/appearance';
import { useLibrary } from '../../src/stores/library';
import { usePastedList } from '../../src/stores/pastedList';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const hit = (title: string, author: string, coverId: number | null = 7) => ({
  title,
  author,
  totalPages: 200,
  coverId,
});
const list = () => usePastedList.getState();
const states = () => list().books.map(b => b.state);

let db: Db;
let search: jest.Mock;
let findMany: jest.Mock;
let cover: jest.Mock;

beforeEach(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  useAppearance.setState({ internet: 'always' });
  await useLibrary.getState().refresh();
  search = jest.fn(async (title: string, author: string) => [
    hit(title, author || 'Someone'),
  ]);
  findMany = jest.fn(async () => ({
    '9780441172719': hit('Dune', 'Frank Herbert', 9),
  }));
  cover = jest.fn(async (id: number) => `data:image/jpeg;base64,${id}`);
  setBookLookup({
    online: async () => true,
    search,
    findMany,
    cover,
  } as unknown as BookLookup);
});

afterEach(() => jest.restoreAllMocks());

test('looks each book up and adds each to the shelf chosen for it, with its cover', async () => {
  expect(
    list().read('Kindred by Octavia Butler\n9780441172719\nEmma'),
  ).toBeNull();
  await list().find();
  expect(states()).toEqual(['found', 'found', 'found']);
  expect(findMany).toHaveBeenCalledWith(['9780441172719']);
  expect(search.mock.calls).toEqual([
    ['Kindred', 'Octavia Butler'],
    ['Emma', ''],
  ]);
  list().setStatus(0, 'finished');
  list().setStatus(1, 'reading');
  expect(await list().add()).toEqual({ added: 3, joined: 0 });
  const { books, covers } = useLibrary.getState();
  const of = (title: string) => books.find(b => b.title === title)!;
  expect([of('Kindred').status, of('Dune').status, of('Emma').status]).toEqual([
    'finished',
    'reading',
    'want',
  ]);
  expect(of('Dune').totalPages).toBe(200);
  expect(of('Kindred').finishedAt).toBeNull();
  expect(covers[of('Dune').id]).toBe('data:image/jpeg;base64,9');

  // The same list again: every book is here, so nothing is asked and nothing is added.
  search.mockClear();
  list().read('Kindred by Octavia Butler\n9780441172719\nEmma');
  expect(states()).toEqual(['here', 'here', 'here']);
  await list().find();
  expect(search).not.toHaveBeenCalled();
  expect(await list().add()).toEqual({ added: 0, joined: 0 });
});

test('"Title, Author" is tried as both when the title alone finds nothing', async () => {
  search.mockImplementation(async (title: string) =>
    title === 'Dune' ? [hit('Dune', 'Frank Herbert')] : [],
  );
  list().read('Dune, Frank Herbert\nGoats, Boats & Notes');
  await list().find();
  expect(list().books[0]).toMatchObject({
    state: 'found',
    match: { author: 'Frank Herbert' },
  });
  expect(states()[1]).toBe('notFound');
});

test('another match brings its own cover; a book left out is not added', async () => {
  search.mockResolvedValue([
    hit('Emma', 'Jane Austen', 1),
    hit('Emma', 'Kate Beaton', 2),
  ]);
  list().read('Emma\nKindred');
  await list().find();
  list().choose(0, list().books[0].matches[1]);
  await new Promise<void>(r => setImmediate(r));
  expect(list().covers[0]).toBe('data:image/jpeg;base64,2');
  list().setOut(1, true);
  expect(await list().add()).toEqual({ added: 1, joined: 0 });
  expect(useLibrary.getState().books.map(b => b.author)).toEqual([
    'Kate Beaton',
  ]);
});

test('busy or offline stops, keeps the rest as typed, and Try Again goes on with them', async () => {
  search
    .mockResolvedValueOnce([hit('One', 'A')])
    .mockRejectedValueOnce(new LookupError('busy', '429', 'limit'));
  list().read('One\nTwo\nThree');
  await list().find();
  expect(states()).toEqual(['found', 'typed', 'typed']);
  expect(list().stopped?.kind).toBe('busy');
  expect(search).toHaveBeenCalledTimes(2);
  await list().retry();
  expect(states()).toEqual(['found', 'found', 'found']);
  expect(search).toHaveBeenCalledTimes(4);
  expect(list().stopped).toBeNull();
});

test('one slow book does not hold up the others', async () => {
  search.mockRejectedValueOnce(new LookupError('timeout', 'slow'));
  list().read('One\nTwo');
  await list().find();
  expect(states()).toEqual(['typed', 'found']);
  expect(list().stopped).toBeNull();
});

test('leaving stops the lookups; not looking up leaves every book as typed, still with a shelf', async () => {
  list().read('One\nTwo\nThree');
  search.mockImplementation(async (title: string) => {
    list().leave();
    return [hit(title, 'A')];
  });
  await list().find();
  expect(search).toHaveBeenCalledTimes(1);

  list().read('One\nTwo');
  list().skip();
  expect(states()).toEqual(['typed', 'typed']);
  list().setStatus(0, 'next');
  expect(await list().add()).toEqual({ added: 2, joined: 0 });
  expect(useLibrary.getState().books.find(b => b.title === 'One')?.status).toBe(
    'next',
  );
});

test('a joined edition puts its ISBN on the book on the shelf, and adds nothing', async () => {
  const mine = '9780441172719';
  const other = '9780340960196';
  list().read(mine);
  list().skip();
  await list().add();
  const { id } = useLibrary.getState().books[0]!;
  await useLibrary
    .getState()
    .joinEditions([{ bookId: id, isbn: other, pages: 604 }]);
  // Twice changes nothing.
  await useLibrary
    .getState()
    .joinEditions([{ bookId: id, isbn: other, pages: 604 }]);
  const { books } = useLibrary.getState();
  expect(books).toHaveLength(1);
  expect(books[0]!.joined).toEqual([
    { isbn: other, pages: 604, joinedAt: expect.any(Number) },
  ]);
  // Pasting that ISBN later finds the book.
  list().read(other);
  expect(list().books[0]).toMatchObject({ state: 'here', hereId: id });
});
