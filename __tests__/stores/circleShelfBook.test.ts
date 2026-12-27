// SPDX-License-Identifier: AGPL-3.0-or-later
/** A circle's book and your own copy of it (1.1): the shelf holds it once. */
import { addDays, localDate } from '../../src/domain/week';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { attachCircle, useCircle } from '../../src/stores/circle';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import { useLog } from '../../src/stores/log';
import { configureServices } from '../../src/stores/services';
import { deviceTimeZone } from '../../src/stores/stats';
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let me: FakeMeshService;
const library = () => useLibrary.getState();
const today = localDate(Date.now(), deviceTimeZone());

const dune = {
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 600,
  startDate: today,
  targetFinish: addDays(today, 30),
};

async function shelf(over: object = {}): Promise<string> {
  const added = await library().addBook({
    title: 'Dune',
    author: 'Frank Herbert',
    isbn: '9780441172719',
    totalPages: 600,
    status: 'want',
    ...over,
  });
  if (!added.ok) throw new Error('add failed');
  return added.id;
}

async function create(over: object = {}): Promise<string> {
  const made = await useCircles
    .getState()
    .createCircle({ name: 'Readers', ...dune, ...over });
  if (!made.ok) throw new Error(made.errors.join());
  return made.id;
}

beforeEach(async () => {
  const db = await migratedMemoryDb();
  me = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh: me, db: Promise.resolve(db) });
  // Offline: no test may reach Open Library.
  setBookLookup({ online: async () => false } as unknown as BookLookup);
  attachCircles();
  attachCircle();
  useCircles.setState({ circles: [], activeCircleId: null });
  useCircle.setState({ circleId: null, books: [], bookId: null, book: null });
  library().forget();
  useIdentity.setState({ name: 'Ada' });
  await me.startSync();
});

test('a circle made from a shelf book links it: one book, on Reading now', async () => {
  const id = await shelf();
  const mapSet = jest.spyOn(me, 'mapSet');
  const circleId = await create({ isbn: '0441172717', libraryBookId: id });
  expect(library().books).toHaveLength(1);
  expect(library().books[0]).toMatchObject({ id, status: 'reading' });
  expect(library().links).toEqual([
    { bookId: id, circleId, circleBookId: 'main' },
  ]);
  // The ISBN goes to the circle; which of your books it is stays on the phone.
  const sent = JSON.stringify(mapSet.mock.calls);
  expect(sent).toContain('9780441172719');
  expect(sent).not.toContain('libraryBookId');
  expect(sent).not.toContain(id);
});

test('the same book typed by hand uses the shelf copy; a different page count makes its own', async () => {
  const id = await shelf();
  await create({ title: ' dune ' });
  expect(library().books.map(b => b.id)).toEqual([id]);
  await create({ name: 'Others', totalPages: 412 });
  expect(library().books).toHaveLength(2);
});

test('null always makes a new book', async () => {
  await shelf();
  await create({ libraryBookId: null });
  expect(library().books).toHaveLength(2);
});

test('a finished book kept on Finished is only linked; read again, its first read is kept', async () => {
  const id = await shelf({ status: 'reading' });
  await library().finish(id, { rating: 4.5, review: 'Spice.' });
  const before = library().books[0]!;
  await create({ libraryBookId: id, keepPile: true });
  expect(library().books).toEqual([before]);
  expect(library().links).toHaveLength(1);

  await create({ name: 'Again', libraryBookId: id });
  expect(library().books[0]).toMatchObject({ status: 'reading', rating: 4.5 });
  expect(library().reads).toEqual([
    expect.objectContaining({
      bookId: id,
      finishedAt: before.finishedAt,
      rating: 4.5,
      review: 'Spice.',
    }),
  ]);
});

test('a shelf book with no page count takes the one typed', async () => {
  const id = await shelf({ totalPages: 0 });
  await create({ libraryBookId: id });
  expect(library().books).toEqual([
    expect.objectContaining({ id, totalPages: 600, status: 'reading' }),
  ]);
});

test('a page count below one logged before the page was moved back is refused', async () => {
  const id = await shelf({ status: 'reading' });
  await useLog
    .getState()
    .log(id, { startPage: 0, endPage: 500, minutes: 30, source: 'manual' });
  await library().setPage(id, 100);
  await library().move(id, 'next');
  const book = library().books.find(b => b.id === id)!;
  const cleared = await library().editBook(id, { ...book, totalPages: 0 });
  expect(cleared.ok).toBe(true);
  const made = await useCircles.getState().createCircle({
    name: 'Readers',
    ...dune,
    totalPages: 300,
    libraryBookId: id,
  });
  expect(made.ok).toBe(false);
  expect(library().books.find(b => b.id === id)!.totalPages).toBe(0);
});

test('a bad ISBN is refused before the circle is made', async () => {
  const make = jest.spyOn(me, 'createCircle');
  expect(
    await useCircles
      .getState()
      .createCircle({ name: 'Readers', ...dune, isbn: '9780441172710' }),
  ).toEqual({ ok: false, errors: ['ISBN_INVALID'] });
  expect(make).not.toHaveBeenCalled();
});

describe('adding a book to a circle', () => {
  const emma = { ...dune, title: 'Emma', author: 'Jane Austen' };
  let id: string;
  beforeEach(async () => {
    const circleId = await create();
    useCircles.setState({ activeCircleId: circleId });
    await useCircle.getState().load(circleId);
    id = await shelf({ title: 'Emma', author: 'Jane Austen', isbn: undefined });
  });
  const status = () => library().books.find(b => b.id === id)!.status;
  const linked = () => library().links.some(l => l.bookId === id);

  test('a shelf book the circle starts later is linked and stays on its pile', async () => {
    await useCircle.getState().addBook({
      ...emma,
      startDate: addDays(today, 20),
      libraryBookId: id,
    });
    expect([linked(), status()]).toEqual([true, 'want']);
    expect(library().books).toHaveLength(2);
  });

  test('one the circle has started moves to Reading now, and its log reaches the circle', async () => {
    const added = await useCircle
      .getState()
      .addBook({ ...emma, libraryBookId: id });
    if (!added.ok) throw new Error('add failed');
    expect([linked(), status()]).toEqual([true, 'reading']);
    await useLog.getState().log(id, {
      startPage: 0,
      endPage: 40,
      minutes: 30,
      source: 'manual',
    });
    expect(
      JSON.stringify(
        await me.docJson(useCircle.getState().circleId!, 'p.off1me'),
      ),
    ).toContain(`sessions.${added.id}`);
  });

  test('a typed book leaves the shelf alone', async () => {
    await useCircle.getState().addBook(emma);
    expect([linked(), status()]).toEqual([false, 'want']);
    expect(library().books).toHaveLength(2);
  });
});
