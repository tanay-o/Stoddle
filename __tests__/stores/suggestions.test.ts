// SPDX-License-Identifier: AGPL-3.0-or-later
/** Members suggest a book (F18), between fake phones. */
import { setCopySide } from '../../src/data/bookCopies';
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { listCircleCovers } from '../../src/data/circleCovers';
import { listCirclePhotos } from '../../src/data/circlePhotos';
import { insertBook } from '../../src/data/library';
import type { Db } from '../../src/data/schema';
import { circleBooksFromDoc } from '../../src/domain/circleBooks';
import { NO_FACTS } from '../../src/domain/editionFacts';
import type { PrintedSize } from '../../src/domain/editionFacts';
import type { LibraryBook } from '../../src/domain/library';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { useAppearance } from '../../src/stores/appearance';
import { attachCircle, useCircle } from '../../src/stores/circle';
import {
  forgetPhotoRequests,
  useCirclePhotos,
} from '../../src/stores/circlePhotos';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { useEvents } from '../../src/stores/events';
import { useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { readSuggestions } from '../../src/stores/suggestedBooks';
import {
  addSuggestion,
  attachSuggestions,
  clearAdded,
  declineSuggestion,
  suggestBook,
  takeSuggestionBack,
} from '../../src/stores/suggestions';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const photo = (body: string) => `data:image/jpeg;base64,/9j/${body}`;
const dune: LibraryBook = {
  id: 'dune',
  isbn: '9780441172719',
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 432,
  binding: 'oxblood',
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
};
const input = {
  title: 'Dune',
  author: 'Frank Herbert',
  isbn: '9780441172719',
  totalPages: 432,
  startDate: '2027-02-01',
  targetFinish: '2027-02-28',
};
const other = (title: string) => ({ ...input, title, isbn: undefined });

let network: FakeMeshNetwork;
let phones: Record<'admin' | 'second' | 'member', { mesh: FakeMeshService; db: Db }>;
let circle: string;
let asked: string[];

const settle = async () => {
  for (let i = 0; i < 60; i++) await new Promise<void>(r => setImmediate(r));
};
const as = async (who: keyof typeof phones) => {
  const { mesh, db } = phones[who];
  configureServices({ mesh, db: Promise.resolve(db) });
  await useLibrary.getState().refresh();
  useCircles.setState({ activeCircleId: circle });
  await useCircle.getState().load(circle);
  await useCirclePhotos.getState().load(circle);
  await settle();
};
const suggestions = async (who: keyof typeof phones) => {
  configureServices({ mesh: phones[who].mesh, db: Promise.resolve(phones[who].db) });
  return (await readSuggestions(circle)).suggestions;
};
const books = async (who: keyof typeof phones) =>
  circleBooksFromDoc(await phones[who].mesh.docJson(circle, 'room'));
/** What a library said of a book on this phone. */
const knows = (id: string, size: PrintedSize) =>
  useLibrary.setState({
    details: { [id]: { edition: { ...NO_FACTS, size } } as never },
  });
const suggest = async (what: Parameters<typeof suggestBook>[1] = input) => {
  await as('member');
  const made = await suggestBook(circle, what);
  if (!made.ok) throw new Error(made.errors.join());
  await settle();
  return made.id;
};

beforeEach(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  forgetPhotoRequests();
  asked = [];
  setBookLookup({
    online: async () => true,
    coverFor: async (b: { title: string }) => {
      asked.push(b.title);
      return photo('LOOKEDUP');
    },
  } as unknown as BookLookup);
  useAppearance.setState({ internet: 'never' });
  useEvents.setState({ byCircle: {} });
  network = new FakeMeshNetwork();
  phones = {} as typeof phones;
  for (const who of ['member', 'second', 'admin'] as const) {
    const mesh = network.createDevice(`off1${who}`);
    const db = await migratedMemoryDb();
    phones[who] = { mesh, db };
    configureServices({ mesh, db: Promise.resolve(db) });
    attachCircles();
    attachCircle();
    attachSuggestions();
    await mesh.start();
    await mesh.startSync();
  }
  await insertBook(phones.member.db, dune);
  const made = await useCircles.getState().createCircle({
    name: 'Sunday Classics',
    title: 'Emma',
    author: 'Jane Austen',
    totalPages: 474,
    startDate: '2027-01-04',
    targetFinish: '2027-01-31',
  });
  if (!made.ok) throw new Error('no circle');
  circle = made.id;
  await phones.admin.mesh.invite(circle, 'off1member');
  await phones.admin.mesh.invite(circle, 'off1second');
  await phones.admin.mesh.setRole(circle, 'off1second', 'admin');
  await settle();
});
afterEach(() => {
  forgetPhotoRequests();
  jest.restoreAllMocks();
});

test("a member's suggestion waits on every phone, and joins once an admin adds it", async () => {
  const id = await suggest();
  for (const who of ['member', 'second', 'admin'] as const)
    expect(await suggestions(who)).toMatchObject([
      { id, by: 'off1member', state: 'waiting', book: { title: 'Dune' } },
    ]);
  expect(await books('admin')).toHaveLength(1);
  await as('admin');
  expect(useCircle.getState().suggestions).toHaveLength(1);
  expect(await addSuggestion(circle, id)).toMatchObject({ ok: true, id });
  await settle();
  expect((await books('member')).map(b => [b.id, b.book.title])).toEqual([
    ['main', 'Emma'],
    [id, 'Dune'],
  ]);
  expect(await suggestions('member')).toEqual([]);
  expect(useCircle.getState().suggestions).toEqual([]);
  // It leaves the suggester's own document, which has little room.
  await as('member');
  await clearAdded(circle);
  expect(
    await phones.member.mesh.mapGet(circle, 'p.off1member', 'suggested', id),
  ).toBeNull();
});

test("the book's printed size goes with it, and stays as the admin adds it", async () => {
  const size = { height: 17.5, width: 10.6, thickness: 2.9 };
  await as('member');
  knows('dune', size);
  const made = await suggestBook(circle, { ...input, libraryBookId: 'dune' });
  if (!made.ok) throw new Error(made.errors.join());
  await settle();
  expect(await suggestions('admin')).toMatchObject([{ id: made.id, size }]);
  await as('admin');
  await addSuggestion(circle, made.id);
  await settle();
  expect((await books('second'))[1]).toMatchObject({ id: made.id, size });
});

test('an admin can change it first', async () => {
  const id = await suggest();
  await as('admin');
  await addSuggestion(circle, id, { ...input, totalPages: 500, binding: 'moss' });
  expect((await books('admin'))[1]).toMatchObject({
    id,
    binding: 'moss',
    book: { totalPages: 500 },
  });
  // A wrong date is refused, as in Add a book.
  const next = await suggest(other('Sanditon'));
  await as('admin');
  expect(
    await addSuggestion(circle, next, { ...input, targetFinish: '2026-01-01' }),
  ).toEqual({ ok: false, errors: ['FINISH_BEFORE_START'] });
});

test('two admins adding it while apart add one book', async () => {
  const id = await suggest();
  network.partition(['off1admin', 'off1member'], ['off1second']);
  await as('admin');
  await addSuggestion(circle, id);
  await as('second');
  await addSuggestion(circle, id);
  network.heal();
  await settle();
  for (const who of ['admin', 'second', 'member'] as const)
    expect((await books(who)).map(b => b.id)).toEqual(['main', id]);
});

test('adding beats declining, whichever came last', async () => {
  const id = await suggest();
  network.partition(['off1admin', 'off1member'], ['off1second']);
  await as('admin');
  await addSuggestion(circle, id);
  await as('second');
  await declineSuggestion(circle, id);
  network.heal();
  await settle();
  expect((await books('member')).map(b => b.id)).toContain(id);
  expect(await suggestions('member')).toEqual([]);
});

test('declined: only the suggester still sees it, and can clear it', async () => {
  const id = await suggest();
  await as('admin');
  await declineSuggestion(circle, id);
  await settle();
  expect(useCircle.getState().suggestions).toEqual([]);
  await as('member');
  expect(useCircle.getState().suggestions).toMatchObject([
    { id, state: 'declined' },
  ]);
  await takeSuggestionBack(circle, id);
  expect(useCircle.getState().suggestions).toEqual([]);
});

test('taken back, it goes everywhere, photos and cover too', async () => {
  await setCopySide(phones.member.db, 'dune', 'front', photo('FRONT'), 1);
  await setCopySide(phones.member.db, 'dune', 'spine', photo('SPINE'), 1);
  const id = await suggest({ ...input, libraryBookId: 'dune' });
  await as('member');
  await takeSuggestionBack(circle, id);
  await settle();
  expect(await suggestions('admin')).toEqual([]);
  expect(
    JSON.stringify(await phones.admin.mesh.docJson(circle, 'p.off1member')),
  ).not.toContain(id);
});

test('members only suggest: they can neither add nor decline', async () => {
  const id = await suggest();
  await expect(addSuggestion(circle, id)).rejects.toMatchObject({
    code: 'NOT_ADMIN',
  });
  await expect(declineSuggestion(circle, id)).rejects.toMatchObject({
    code: 'NOT_ADMIN',
  });
});

test('a fourth waiting one, a book already here and a wrong one are refused', async () => {
  await as('member');
  expect(
    await suggestBook(circle, { ...other('Emma'), author: 'Jane Austen' }),
  ).toEqual({ ok: false, errors: ['ALREADY_HERE'] });
  expect(await suggestBook(circle, { ...input, title: ' ' })).toEqual({
    ok: false,
    errors: ['TITLE_REQUIRED'],
  });
  for (const title of ['One', 'Two', 'Three']) await suggest(other(title));
  expect(await suggestBook(circle, other('Four'))).toEqual({
    ok: false,
    errors: ['TOO_MANY'],
  });
});

test('your own copy goes with it: front, spine and back come by themselves, with no lookup', async () => {
  for (const side of ['front', 'spine', 'back'] as const)
    await setCopySide(phones.member.db, 'dune', side, photo(side), 1);
  useAppearance.setState({ internet: 'always' });
  const id = await suggest({ ...input, libraryBookId: 'dune' });
  await as('admin');
  expect(useCircle.getState().covers[id]).toBe(photo('front'));
  expect(asked).not.toContain('Dune');
  expect(useCirclePhotos.getState().copies[id]).toMatchObject({
    by: 'off1member',
  });
  const kept = () =>
    Object.fromEntries(
      (useCirclePhotos.getState().kept[id] ?? []).map(p => [p.side, p.image]),
    );
  expect(kept()).toEqual({
    front: photo('front'),
    spine: photo('spine'),
    back: photo('back'),
  });
  // Added, it is still the suggester's copy, though they are no admin.
  await addSuggestion(circle, id);
  await settle();
  await as('admin');
  expect(useCirclePhotos.getState().copies[id]).toMatchObject({
    by: 'off1member',
  });
  expect(useCircle.getState().covers[id]).toBe(photo('front'));
});

test('photos come once their phone is near, with nobody asking in between', async () => {
  for (const side of ['front', 'spine'] as const)
    await setCopySide(phones.member.db, 'dune', side, photo(side), 1);
  const id = await suggest({ ...input, libraryBookId: 'dune' });
  network.partition(['off1admin', 'off1second'], ['off1member']);
  const ask = jest.spyOn(phones.admin.mesh, 'fetchAttachmentFrom');
  await as('admin');
  await as('admin');
  // The cover may ask too: what counts is that the spine is asked for once, not again and again.
  const spine = useCirclePhotos.getState().copies[id]!.sides.spine!.hash;
  expect(ask.mock.calls.filter(call => call[2] === spine)).toHaveLength(1);
  const image = () =>
    useCirclePhotos.getState().kept[id]?.find(p => p.side === 'spine')?.image;
  expect(image()).toBeNull();
  forgetPhotoRequests();
  network.heal();
  await settle();
  await as('admin');
  expect(image()).toBe(photo('spine'));
});

test('photos of a suggestion that was taken back leave the other phones', async () => {
  for (const side of ['front', 'spine'] as const)
    await setCopySide(phones.member.db, 'dune', side, photo(side), 1);
  const id = await suggest({ ...input, libraryBookId: 'dune' });
  await as('admin');
  expect(await listCirclePhotos(phones.admin.db, circle)).toHaveLength(2);
  await as('member');
  await takeSuggestionBack(circle, id);
  await settle();
  await as('admin');
  expect(await listCirclePhotos(phones.admin.db, circle)).toEqual([]);
  expect((await listCircleCovers(phones.admin.db, circle))[id]).toBeUndefined();
});

test('a circle that reads back empty loses no photos', async () => {
  for (const side of ['front', 'spine'] as const)
    await setCopySide(phones.member.db, 'dune', side, photo(side), 1);
  await suggest({ ...input, libraryBookId: 'dune' });
  await as('admin');
  const read = phones.admin.mesh.docJson.bind(phones.admin.mesh);
  jest
    .spyOn(phones.admin.mesh, 'docJson')
    .mockImplementation(async (c, doc) => (doc === 'room' ? {} : read(c, doc)));
  await as('admin');
  expect(await listCirclePhotos(phones.admin.db, circle)).toHaveLength(2);
});

test('without a copy of your own its cover is looked up, unless Internet is Never', async () => {
  const id = await suggest(other('Sanditon'));
  await as('admin');
  expect(asked).toEqual([]);
  useAppearance.setState({ internet: 'always' });
  await useCircle.getState().fetchCovers();
  await settle();
  expect(asked).toContain('Sanditon');
  expect(useCircle.getState().covers[id]).toBe(photo('LOOKEDUP'));
});

test("a friend's copy lent to you never goes", async () => {
  await insertBook(phones.member.db, {
    ...dune,
    id: 'lent',
    title: 'Ulysses',
    isbn: null,
    owned: false,
  });
  await setCopySide(phones.member.db, 'lent', 'front', photo('LENT'), 1);
  await suggest({ ...other('Ulysses'), libraryBookId: 'lent' });
  expect(
    JSON.stringify(await phones.admin.mesh.docJson(circle, 'p.off1member')),
  ).not.toContain('copyPhotos');
});
