// SPDX-License-Identifier: AGPL-3.0-or-later
/** The printed size of a circle's books, between fake phones (2026-12-31). */
import { insertBook, putDetails } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import { circleBooksFromDoc } from '../../src/domain/circleBooks';
import { toJsonValue } from '../../src/domain/docs';
import { NO_FACTS } from '../../src/domain/editionFacts';
import type { PrintedSize } from '../../src/domain/editionFacts';
import type { LibraryBook } from '../../src/domain/library';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { useAppearance } from '../../src/stores/appearance';
import { giveBookSizes } from '../../src/stores/bookSizes';
import { attachCircle, useCircle } from '../../src/stores/circle';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { useLibrary } from '../../src/stores/library';
import { printedSizeOf } from '../../src/stores/printedSizes';
import { configureServices, services } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const SIZE: PrintedSize = { height: 17.5, width: 10.6, thickness: 2.9 };
const book = (id: string, title: string, isbn: string): LibraryBook => ({
  id,
  isbn,
  title,
  author: 'Frank Herbert',
  totalPages: 432,
  binding: null,
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: 1,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  owned: true,
});
const dune = book('dune', 'Dune', '9780441172719');
const messiah = book('messiah', 'Dune Messiah', '9780441172696');
const form = ({ id, title, author, isbn, totalPages }: LibraryBook) => ({
  title,
  author,
  isbn: isbn!,
  totalPages,
  startDate: '2027-02-01',
  targetFinish: '2027-02-28',
  libraryBookId: id,
});

let network: FakeMeshNetwork;
let phones: Record<'admin' | 'member', { mesh: FakeMeshService; db: Db }>;
let circle: string;

const settle = async () => {
  for (let i = 0; i < 60; i++) await new Promise<void>(r => setImmediate(r));
};
/** What a library said of each book on this phone. */
const knows = async (sizes: Record<string, PrintedSize>) => {
  const db = await services().db;
  for (const [id, size] of Object.entries(sizes))
    await putDetails(db, id, {
      publisher: null,
      published: null,
      subjects: [],
      description: null,
      edition: { ...NO_FACTS, size },
      fetchedAt: 1,
    });
  await useLibrary.getState().refresh();
};
const as = async (who: keyof typeof phones) => {
  const { mesh, db } = phones[who];
  configureServices({ mesh, db: Promise.resolve(db) });
  await useLibrary.getState().refresh();
  await useCircles.getState().refresh();
  useCircles.setState({ activeCircleId: circle });
};
const sizes = async (who: keyof typeof phones) =>
  circleBooksFromDoc(await phones[who].mesh.docJson(circle, 'room')).map(
    b => b.size ?? null,
  );
const make = async () => {
  const made = await useCircles
    .getState()
    .createCircle({ name: 'Arrakis', ...form(dune) });
  if (!made.ok) throw new Error('no circle');
  circle = made.id;
  const { mesh, db } = phones.member;
  // The phone that joins keeps the circle in its own database.
  configureServices({ mesh, db: Promise.resolve(db) });
  await phones.admin.mesh.invite(circle, 'off1member');
  await settle();
  await as('admin');
};

beforeEach(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  useAppearance.setState({ internet: 'never' });
  network = new FakeMeshNetwork();
  phones = {} as typeof phones;
  for (const who of ['member', 'admin'] as const) {
    const mesh = network.createDevice(`off1${who}`);
    const db = await migratedMemoryDb();
    phones[who] = { mesh, db };
    configureServices({ mesh, db: Promise.resolve(db) });
    attachCircles();
    attachCircle();
    await mesh.start();
    await mesh.startSync();
  }
  await insertBook(phones.admin.db, dune);
  await insertBook(phones.admin.db, messiah);
  await useLibrary.getState().refresh();
});
afterEach(() => jest.restoreAllMocks());

test('the size goes to the members with the book, at the start and when one is added', async () => {
  await knows({
    dune: SIZE,
    messiah: { height: 29, width: null, thickness: null },
  });
  await make();
  await useCircle.getState().load(circle);
  await useCircle.getState().addBook(form(messiah));
  await settle();
  expect(await sizes('member')).toEqual([
    SIZE,
    { height: 29, width: null, thickness: null },
  ]);
  await as('member');
  expect(useCircles.getState().circles[0]!.books[0]!.size).toEqual(SIZE);
});

test('a book the circle had already gets its size from an admin, once', async () => {
  await make();
  expect(await sizes('member')).toEqual([null]);
  await knows({ dune: SIZE });
  const write = jest.spyOn(phones.admin.mesh, 'mapSet');
  await giveBookSizes(circle);
  await giveBookSizes(circle);
  await settle();
  expect(write).toHaveBeenCalledTimes(1);
  expect(await sizes('member')).toEqual([SIZE]);
});

test('never the size of another edition', async () => {
  await make();
  await knows({ dune: SIZE });
  useLibrary.setState({ books: [{ ...dune, isbn: '9780340960196' }] });
  await giveBookSizes(circle);
  expect(await sizes('admin')).toEqual([null]);
});

test('an edit keeps it, until the book is another edition', async () => {
  await knows({ dune: SIZE });
  await make();
  await useCircle.getState().load(circle);
  await useCircle
    .getState()
    .editBook('main', { ...form(dune), totalPages: 500 });
  expect(await sizes('admin')).toEqual([SIZE]);
  useLibrary.setState({ details: {} });
  await useCircle
    .getState()
    .editBook('main', { ...form(dune), isbn: '9780340960196' });
  await settle();
  expect(await sizes('member')).toEqual([null]);
});

test('an older version that rewrites the book leaves it', async () => {
  await knows({ dune: SIZE });
  await make();
  const { mesh } = phones.admin;
  const [main] = circleBooksFromDoc(await mesh.docJson(circle, 'room'));
  await mesh.mapSet(
    circle,
    'room',
    'meta',
    'book',
    toJsonValue({ ...main!.book, totalPages: 900 }),
  );
  mesh.flush(circle, 'room');
  await settle();
  expect(await sizes('member')).toEqual([SIZE]);
});

test('a size that isn’t one is ignored, and the book stays', async () => {
  await make();
  const { mesh } = phones.admin;
  for (const bad of [
    { height: 900 },
    { height: 'tall' },
    'large',
    { width: 9 },
  ]) {
    await mesh.mapSet(circle, 'room', 'bookSizes', 'main', toJsonValue(bad));
    const [main] = circleBooksFromDoc(await mesh.docJson(circle, 'room'));
    expect(main).toMatchObject({ book: { title: 'Dune' } });
    expect(main!.size).toBeUndefined();
  }
});

test('a member’s own copy of it is as large as the circle says, until their phone knows', async () => {
  await knows({ dune: SIZE });
  await make();
  await insertBook(phones.member.db, { ...dune, id: 'mine' });
  await as('member');
  useLibrary.setState({
    links: [
      { bookId: 'mine', circleId: circle, circleBookId: 'main', linkedAt: 1 },
    ] as never,
  });
  expect(printedSizeOf('mine')).toEqual(SIZE);
  const own = { height: 21, width: 14, thickness: null };
  await knows({ mine: own });
  expect(printedSizeOf('mine')).toEqual(own);
});
