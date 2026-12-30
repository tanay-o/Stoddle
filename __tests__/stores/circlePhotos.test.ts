// SPDX-License-Identifier: AGPL-3.0-or-later
/** An admin's photos of their own copy, for the circle's book (2026-12-30), between fake phones. */
import { setCopySide } from '../../src/data/bookCopies';
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { insertBook } from '../../src/data/library';
import { MAIN_BOOK, circleBooksFromDoc } from '../../src/domain/circleBooks';
import {
  bytesToCome,
  pickSharedCopy,
  sharedCopiesFromDoc,
  sizeSaid,
} from '../../src/domain/circlePhotos';
import type { SharedCopy } from '../../src/domain/circlePhotos';
import type { LibraryBook } from '../../src/domain/library';
import type { Db } from '../../src/data/schema';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { useAppearance } from '../../src/stores/appearance';
import { attachCircle, useCircle } from '../../src/stores/circle';
import {
  forgetPhotoRequests,
  shareableSides,
  useCirclePhotos,
} from '../../src/stores/circlePhotos';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { useLibrary } from '../../src/stores/library';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const photo = (body: string) => `data:image/jpeg;base64,/9j/${body}`;
const book: LibraryBook = {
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

let network: FakeMeshNetwork;
let admin: FakeMeshService;
let member: FakeMeshService;
let adminDb: Db;
let memberDb: Db;
let circle: string;

const settle = async () => {
  for (let i = 0; i < 40; i++)
    await new Promise<void>(go => setImmediate(() => go()));
};
/** Looks at the circle from one phone. */
const as = async (mesh: FakeMeshService, db: Db) => {
  configureServices({ mesh, db: Promise.resolve(db) });
  await useLibrary.getState().refresh();
  useCircles.setState({ activeCircleId: circle });
  await useCircle.getState().load(circle);
  await useCirclePhotos.getState().load(circle);
};
const photos = () => useCirclePhotos.getState();
const kept = () =>
  Object.fromEntries(
    (photos().kept[MAIN_BOOK] ?? []).map(one => [one.side, one.image]),
  );

beforeEach(async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  forgetPhotoRequests();
  // Nothing here may reach the internet.
  setBookLookup({ online: async () => false } as unknown as BookLookup);
  useAppearance.setState({ internet: 'never' });
  network = new FakeMeshNetwork();
  admin = network.createDevice('off1admin');
  member = network.createDevice('off1member');
  [adminDb, memberDb] = [await migratedMemoryDb(), await migratedMemoryDb()];
  for (const [mesh, db] of [
    [member, memberDb],
    [admin, adminDb],
  ] as const) {
    configureServices({ mesh, db: Promise.resolve(db) });
    attachCircles();
    attachCircle();
  }
  await insertBook(adminDb, book);
  for (const [side, image] of [
    ['front', photo('FRONT')],
    ['spine', photo('SPINE')],
    ['back', photo('BACK')],
  ] as const)
    await setCopySide(adminDb, 'dune', side, image, 1);
  await admin.start();
  await admin.startSync();
  await member.start();
  await member.startSync();
  await useLibrary.getState().refresh();
  const made = await useCircles.getState().createCircle({
    name: 'Dune readers',
    title: 'Dune',
    author: 'Frank Herbert',
    isbn: '9780441172719',
    totalPages: 432,
    startDate: '2027-01-04',
    targetFinish: '2027-01-31',
    libraryBookId: 'dune',
  });
  if (!made.ok) throw new Error('no circle');
  circle = made.id;
  await admin.invite(circle, 'off1member');
  await settle();
});
afterEach(() => {
  forgetPhotoRequests();
  jest.restoreAllMocks();
});

test('nothing of the copy goes to the circle unless the admin says yes', async () => {
  await as(member, memberDb);
  expect(photos().copies).toEqual({});
  const doc = JSON.stringify(await member.docJson(circle, 'p.off1admin'));
  expect(doc).not.toContain('copyPhotos');
});

test('shared photos are offered to a member, and come only when they ask', async () => {
  await photos().share(circle, MAIN_BOOK, 'dune');
  await settle();
  await as(member, memberDb);
  expect(photos().copies[MAIN_BOOK]).toMatchObject({ by: 'off1admin' });
  expect(kept()).toEqual({});

  await photos().get(circle, MAIN_BOOK);
  await settle();
  expect(kept()).toEqual({
    front: photo('FRONT'),
    spine: photo('SPINE'),
    back: photo('BACK'),
  });
  // Kept with the circle's book: the member's own shelf has nothing of it.
  const { rows } = await memberDb.execute('SELECT * FROM book_copies');
  expect(rows).toEqual([]);
});

test('asked for while that phone is away, they come when it is near', async () => {
  await photos().share(circle, MAIN_BOOK, 'dune');
  await settle();
  await as(member, memberDb);
  network.partition(['off1admin'], ['off1member']);
  await photos().get(circle, MAIN_BOOK);
  await settle();
  expect(kept()).toEqual({ front: null, spine: null, back: null });
  forgetPhotoRequests();
  network.heal();
  await settle();
  await photos().load(circle);
  expect(kept().spine).toBe(photo('SPINE'));
});

test('taken back, nobody else can get them, and those who have them keep them', async () => {
  await photos().share(circle, MAIN_BOOK, 'dune');
  await settle();
  await as(member, memberDb);
  await photos().get(circle, MAIN_BOOK);
  await settle();
  await as(admin, adminDb);
  await photos().unshare(circle, MAIN_BOOK);
  await settle();
  expect(photos().copies).toEqual({});
  await as(member, memberDb);
  expect(photos().copies).toEqual({});
  expect(kept().back).toBe(photo('BACK'));
});

test('a photo retaken later doesn’t change what the circle was given', async () => {
  await photos().share(circle, MAIN_BOOK, 'dune');
  await setCopySide(adminDb, 'dune', 'back', photo('NEWER'), 2);
  await settle();
  await as(member, memberDb);
  await photos().get(circle, MAIN_BOOK);
  await settle();
  expect(kept().back).toBe(photo('BACK'));
});

describe('what may be shared, and what is believed', () => {
  const copy = {
    bookId: 'b',
    front: photo('F'),
    frontSource: 'photo' as const,
    spine: null,
    back: null,
    cameFrom: 'A gift from Mum',
    condition: null,
    updatedAt: 1,
  };

  test('a front alone is the circle’s cover already, and a guessed one is no photo', () => {
    expect(shareableSides(null)).toEqual([]);
    expect(shareableSides(copy)).toEqual([]);
    expect(
      shareableSides({ ...copy, frontSource: 'guess', back: photo('B') }).map(
        one => one.side,
      ),
    ).toEqual(['back']);
  });

  test('where it came from is never in what is said', async () => {
    await adminDb.execute(
      "UPDATE book_copies SET came_from = 'A gift from Mum' WHERE book_id = 'dune'",
    );
    await photos().share(circle, MAIN_BOOK, 'dune');
    expect(
      JSON.stringify(await admin.docJson(circle, 'p.off1admin')),
    ).not.toContain('Mum');
  });

  const shared = (over: Partial<SharedCopy>): SharedCopy => ({
    by: 'a',
    at: 1,
    of: 'x',
    sides: {},
    ...over,
  });

  test('only an admin’s, and only for the book as it is now; the last one counts', () => {
    const admins = new Set(['a', 'b']);
    const copies = [
      shared({ by: 'a', at: 1 }),
      shared({ by: 'b', at: 2 }),
      shared({ by: 'stranger', at: 9 }),
      shared({ by: 'a', at: 8, of: 'another book' }),
    ];
    expect(pickSharedCopy(copies, admins, 'x')?.by).toBe('b');
    expect(pickSharedCopy([], admins, 'x')).toBeNull();
  });

  test('a broken or oversized entry is left out', () => {
    const good = { hash: 'a'.repeat(64), size: 10, mime: 'image/jpeg' };
    const doc = (sides: unknown, at: unknown = 1) => ({
      copyPhotos: { main: JSON.stringify({ at, of: 'x', sides }) },
    });
    expect(
      sharedCopiesFromDoc(
        doc({ back: good, spine: { ...good, size: 9e9 } }),
        'a',
      ).main?.sides,
    ).toEqual({ back: good });
    expect(sharedCopiesFromDoc(doc({ front: good }), 'a')).toEqual({});
    expect(sharedCopiesFromDoc(doc({ back: good }, 'now'), 'a')).toEqual({});
    expect(sharedCopiesFromDoc(null, 'a')).toEqual({});
    expect(
      bytesToCome(shared({ sides: { back: good as never } }), new Set()),
    ).toBe(10);
  });

  test('sizes are said roundly', () => {
    expect(sizeSaid(482_113)).toBe('480 KB');
    expect(sizeSaid(1_240_000)).toBe('1.2 MB');
  });
});

test('the book they are for is still in the circle', async () => {
  expect(circleBooksFromDoc(await admin.docJson(circle, 'room'))[0]?.id).toBe(
    MAIN_BOOK,
  );
});
