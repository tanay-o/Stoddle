// SPDX-License-Identifier: AGPL-3.0-or-later
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { listBloom } from '../../src/data/bloom';
import { listUnlocks, putEditionImage } from '../../src/data/unlocks';
import type { Db } from '../../src/data/schema';
import type { LibraryBook } from '../../src/domain/library';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { configureServices } from '../../src/stores/services';
import { useBloom } from '../../src/stores/bloom';
import { useUnlocks } from '../../src/stores/unlocks';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;

const book = (id: string, over: Partial<LibraryBook> = {}): LibraryBook => ({
  id,
  isbn: null,
  title: `Book ${id}`,
  author: 'Someone',
  totalPages: 300,
  binding: null,
  status: 'reading',
  addedAt: 1,
  finishedAt: null,
  pageFloor: 0,
  startedAt: 0,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  ...over,
});
const session = (bookId: string, endPage: number) => ({
  id: `${bookId}-${endPage}`,
  bookId,
  startPage: 0,
  endPage,
  minutes: 10,
  endedAt: 5,
  source: 'manual' as const,
  notes: NO_NOTES,
});

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  useUnlocks.getState().reset();
  useBloom.getState().reset();
});

const NOW = Date.UTC(2026, 10, 21, 12);
const bloom = () => useBloom.getState().balance;

test('back-pay: progress already passed pays its Bloom once, and lowering progress takes none away', async () => {
  const books = [book('r'), book('f', { status: 'finished' })];
  const fresh = await useUnlocks
    .getState()
    .syncProgress(books, [session('r', 180)], [], NOW);
  expect(
    fresh.map(a => (a.kind === 'reading' ? `${a.bookId}:${a.milestone}` : '')),
  ).toEqual(['r:q25', 'r:q50', 'f:q25', 'f:q50', 'f:q75', 'f:finish']);
  // Welcome 50, quarters 10 each, the finish 30.
  expect(bloom()).toBe(50 + 10 * 5 + 30);
  expect(
    await useUnlocks
      .getState()
      .syncProgress(books, [session('r', 180)], [], NOW + 1),
  ).toEqual([]);
  await useUnlocks
    .getState()
    .syncProgress(books, [session('r', 10)], [], NOW + 2);
  expect(bloom()).toBe(130);
});

test('a scan pays Bloom for that book once', async () => {
  const scan = {
    bookId: 'b',
    readNumber: 1,
    milestone: 'scan' as const,
    betterOdds: false,
  };
  expect(await useUnlocks.getState().earn(scan, NOW)).toBe(true);
  expect(await useUnlocks.getState().earn(scan, NOW + 1)).toBe(false);
  expect(bloom()).toBe(60);
});

test('a meetup check-in pays the circle’s main book, once, and nothing when it is not in the library', async () => {
  const links = [
    { bookId: 'other', circleId: 'c1', circleBookId: 'b2' },
    { bookId: 'main', circleId: 'c1', circleBookId: 'main' },
  ];
  expect(
    await useUnlocks.getState().earnMeetup('c1', 'ev1', links, [], NOW),
  ).toBe(true);
  expect(
    await useUnlocks.getState().earnMeetup('c1', 'ev1', links, [], NOW + 1),
  ).toBe(false);
  expect(
    await useUnlocks.getState().earnMeetup('c2', 'ev2', links, [], NOW + 2),
  ).toBe(false);
  expect(
    (await listBloom(db)).filter(r => r.kind === 'reading').map(r => r.key),
  ).toEqual(['read:main:1:meetup:ev1']);
  expect(bloom()).toBe(65);
});

test('the 7th day of a streak pays the book logged that day', async () => {
  const DAY = 86_400_000;
  const now = Date.UTC(2026, 10, 19, 12);
  const sessions = Array.from({ length: 7 }, (_, i) => ({
    endedAt: now - i * DAY,
    minutes: 5,
  }));
  expect(
    await useUnlocks.getState().earnStreak('b', sessions, [], now, 'UTC'),
  ).toBe(true);
  expect(
    await useUnlocks.getState().earnStreak('b', sessions, [], now, 'UTC'),
  ).toBe(false);
  expect(
    (await listBloom(db)).filter(r => r.kind === 'reading').map(r => r.key),
  ).toEqual(['read:b:1:streak:2026-11-19']);
  expect(bloom()).toBe(65);
});

describe('unlock', () => {
  /** Edition covers 11 to 13 are on the phone; Open Library is never asked (2026-12-16). */
  const lookup = (over: Partial<BookLookup> = {}) => {
    setBookLookup({
      online: jest.fn(async () => true),
      cover: jest.fn(async () => {
        throw new Error('an unlock must not download');
      }),
      ...over,
    } as unknown as BookLookup);
    return Promise.all(
      [11, 12, 13].map(id =>
        putEditionImage(db, id, `data:image/jpeg;base64,C${id}`),
      ),
    );
  };
  /** The welcome's 50 Bloom. */
  const start = () =>
    useBloom.getState().start(NOW, 'UTC', {
      picture: false,
      about: false,
      dial: false,
      circlesCreated: [],
      circlesJoined: [],
      gems: [],
    });

  test('pays 20 Bloom, rolls the tier and keeps the cover, together', async () => {
    await lookup();
    await start();
    const result = await useUnlocks.getState().unlock('b', 11, () => 0.99);
    expect(result).toEqual({
      ok: true,
      tier: 'legendary',
      image: 'data:image/jpeg;base64,C11',
    });
    expect(bloom()).toBe(30);
    expect(useUnlocks.getState().unlocks.map(u => u.coverId)).toEqual([11]);
  });

  test('a cover not on the phone spends nothing and unlocks nothing', async () => {
    await lookup();
    await start();
    expect(await useUnlocks.getState().unlock('b', 99, () => 0.5)).toEqual({
      ok: false,
      reason: 'missing',
    });
    expect(bloom()).toBe(50);
    expect(useUnlocks.getState().unlocks).toEqual([]);
  });

  test('offline it still unlocks, and sends nothing', async () => {
    const online = jest.fn(async () => false);
    const cover = jest.fn(async () => 'data:x');
    await lookup({ online, cover } as Partial<BookLookup>);
    await start();
    expect(await useUnlocks.getState().unlock('b', 11, () => 0.5)).toEqual(
      expect.objectContaining({
        ok: true,
        image: 'data:image/jpeg;base64,C11',
      }),
    );
    expect(online).not.toHaveBeenCalled();
    expect(cover).not.toHaveBeenCalled();
  });

  test('too little Bloom is short and fetches nothing, and a cover never unlocks twice', async () => {
    const cover = jest.fn(async () => 'data:x');
    await lookup({ cover } as Partial<BookLookup>);
    // No welcome yet: 0 Bloom.
    expect(await useUnlocks.getState().unlock('b', 11, () => 0.5)).toEqual({
      ok: false,
      reason: 'short',
    });
    expect(cover).not.toHaveBeenCalled();
    await start();
    for (const coverId of [11, 12])
      expect(
        await useUnlocks.getState().unlock('b', coverId, () => 0.5),
      ).toEqual(expect.objectContaining({ ok: true }));
    // 10 left: short for another unlock.
    expect(await useUnlocks.getState().unlock('b', 13, () => 0.5)).toEqual({
      ok: false,
      reason: 'short',
    });
    expect(await useUnlocks.getState().unlock('b', 11, () => 0.5)).toEqual({
      ok: false,
      reason: 'short',
    });
    expect(bloom()).toBe(10);
    expect(await listUnlocks(db)).toHaveLength(2);
  });

  test('the cover keeps the read number the caller passes', async () => {
    await lookup();
    await start();
    await useUnlocks.getState().unlock('b', 11, () => 0.5, 2);
    expect((await listUnlocks(db)).map(u => u.readNumber)).toEqual([2]);
  });

  test('a cover already unlocked is taken, and costs nothing', async () => {
    await lookup();
    await start();
    await useUnlocks.getState().unlock('b', 11, () => 0.5);
    expect(await useUnlocks.getState().unlock('b', 11, () => 0.5)).toEqual({
      ok: false,
      reason: 'taken',
    });
    expect(bloom()).toBe(30);
  });
});

test('a tier forced on the Debug screen comes up whatever the roll, for the phone check', async () => {
  await putEditionImage(db, 5, 'data:image/jpeg;base64,X');
  await useUnlocks
    .getState()
    .earn(
      { bookId: 'b', readNumber: 1, milestone: 'scan', betterOdds: false },
      NOW,
    );
  useUnlocks.getState().forceTier('legendary');
  const result = await useUnlocks.getState().unlock('b', 5, () => 0);
  expect(result).toEqual(expect.objectContaining({ tier: 'legendary' }));
  useUnlocks.getState().forceTier(null);
});
