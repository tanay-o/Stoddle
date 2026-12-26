// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  carouselItems,
  coverLeft,
  coverToOpen,
  editionsToFetch,
  libraryTokens,
  lockedEditions,
  milestonesReached,
  opensToUnlock,
  progressTokens,
  readNumberOf,
  streakMilestone,
} from '../../src/domain/unlocks';

describe('milestonesReached', () => {
  test('60% of a book with a page count has passed the first two quarters', () => {
    expect(
      milestonesReached({ page: 180, pageCount: 300, finished: false }),
    ).toEqual(['q25', 'q50']);
  });
  test('exactly on a quarter counts', () => {
    expect(
      milestonesReached({ page: 75, pageCount: 300, finished: false }),
    ).toEqual(['q25']);
  });
  test('without a page count, quarter marks never pay', () => {
    expect(
      milestonesReached({ page: 500, pageCount: 0, finished: false }),
    ).toEqual([]);
    expect(
      milestonesReached({ page: 500, pageCount: null, finished: false }),
    ).toEqual([]);
  });
  test('a finished book has every quarter and the finish', () => {
    expect(
      milestonesReached({ page: 10, pageCount: 300, finished: true }),
    ).toEqual(['q25', 'q50', 'q75', 'finish']);
  });
  test('a finished book without a page count still pays the finish', () => {
    expect(
      milestonesReached({ page: 0, pageCount: 0, finished: true }),
    ).toEqual(['finish']);
  });
});

describe('progressTokens (back-pay and every later save)', () => {
  test('60% read gives two tokens for this read', () => {
    expect(
      progressTokens({
        bookId: 'b',
        readNumber: 1,
        page: 180,
        pageCount: 300,
        finished: false,
      }),
    ).toEqual([
      { bookId: 'b', readNumber: 1, milestone: 'q25', betterOdds: false },
      { bookId: 'b', readNumber: 1, milestone: 'q50', betterOdds: false },
    ]);
  });
  test('a finished book gives three plus one better-odds token', () => {
    const tokens = progressTokens({
      bookId: 'b',
      readNumber: 2,
      page: 300,
      pageCount: 300,
      finished: true,
    });
    expect(tokens).toHaveLength(4);
    expect(tokens.filter(t => t.betterOdds).map(t => t.milestone)).toEqual([
      'finish',
    ]);
    expect(tokens.every(t => t.readNumber === 2)).toBe(true);
  });
});

test('the read number counts earlier reads of that book only', () => {
  const reads = [{ bookId: 'b' }, { bookId: 'b' }, { bookId: 'c' }];
  expect(readNumberOf('b', reads)).toBe(3);
  expect(readNumberOf('z', reads)).toBe(1);
});

describe('libraryTokens: what every book has earned on its current read', () => {
  const session = (endPage: number, endedAt: number) => ({
    id: `s${endedAt}`,
    startPage: 0,
    endPage,
    minutes: 10,
    endedAt,
    source: 'manual' as const,
  });
  const base = { totalPages: 300, pageFloor: 0, startedAt: 0 };
  test('a reading book at 60% and a finished one', () => {
    const grants = libraryTokens(
      [
        { ...base, id: 'r', status: 'reading' as const },
        { ...base, id: 'f', status: 'finished' as const },
      ],
      { r: [session(180, 5)], f: [] },
      [],
    );
    expect(grants.filter(g => g.bookId === 'r').map(g => g.milestone)).toEqual([
      'q25',
      'q50',
    ]);
    expect(grants.filter(g => g.bookId === 'f').map(g => g.milestone)).toEqual([
      'q25',
      'q50',
      'q75',
      'finish',
    ]);
  });
  test('a re-read starts its quarter marks again from its own sessions', () => {
    const grants = libraryTokens(
      [{ ...base, id: 'b', status: 'reading' as const, startedAt: 100 }],
      { b: [session(300, 50), session(80, 150)] },
      [{ bookId: 'b' }],
    );
    expect(grants).toEqual([
      { bookId: 'b', readNumber: 2, milestone: 'q25', betterOdds: false },
    ]);
  });
  test('a book you want to read has earned nothing', () => {
    expect(
      libraryTokens(
        [{ ...base, id: 'w', status: 'want' as const }],
        { w: [] },
        [],
      ),
    ).toEqual([]);
  });
});

describe('carouselItems: every cover a book has, the one it wears last', () => {
  const unlock = (coverId: number | null, image: string) => ({
    coverId,
    image,
  });

  test('the others in the order they were opened, then the worn one', () => {
    const items = carouselItems('data:b', [
      unlock(null, 'data:a'),
      unlock(2, 'data:b'),
      unlock(3, 'data:c'),
    ]);
    expect(items.map(i => i.key)).toEqual(['own:0', 'c:3', 'c:2']);
    expect(items.map(i => i.current)).toEqual([false, false, true]);
  });

  test('a cover the book wears that was never kept still shows', () => {
    expect(carouselItems('data:x', [unlock(3, 'data:c')])).toEqual([
      expect.objectContaining({ key: 'c:3', current: false }),
      {
        kind: 'cover',
        key: 'worn',
        image: 'data:x',
        coverId: null,
        current: true,
      },
    ]);
  });

  test('the reader’s own copy is never among the others: it is next to the worn cover', () => {
    const kept = [
      unlock(null, 'data:copy'),
      unlock(2, 'data:b'),
      unlock(3, 'data:c'),
    ];
    const items = carouselItems('data:b', kept, 'data:copy');
    expect(items.map(i => i.key)).toEqual(['c:3', 'copy', 'c:2']);
    expect(items[1]).toMatchObject({ copy: true, current: false });
    // Also when its cover was never kept among them.
    expect(
      carouselItems('data:b', kept.slice(1), 'data:copy').map(i => i.key),
    ).toEqual(['c:3', 'copy', 'c:2']);
  });

  test('a book wearing its own copy’s cover has it in the middle, once', () => {
    const kept = [unlock(null, 'data:copy'), unlock(2, 'data:b')];
    const items = carouselItems('data:copy', kept, 'data:copy');
    expect(items.map(i => i.key)).toEqual(['c:2', 'copy']);
    expect(items[1]).toMatchObject({ copy: true, current: true });
  });

  test('a book in its cloth shows the binding as its own cover', () => {
    expect(carouselItems(null, [])).toEqual([
      { kind: 'binding', key: 'binding', current: true },
    ]);
  });
});

describe('the plus beside a book', () => {
  const locked = [{ coverId: 1 }, { coverId: 2 }];
  const ahead = (ready: number[], tried: number[]) => ({
    ready: new Set(ready),
    tried: new Set(tried),
  });

  test('shows while a cover was never asked for, or is on the phone', () => {
    expect(coverLeft(locked, ahead([], []))).toBe(true);
    expect(coverLeft(locked, ahead([], [1]))).toBe(true);
    expect(coverLeft(locked, ahead([2], [1, 2]))).toBe(true);
  });

  test('goes once every edition is opened, or has no picture', () => {
    expect(coverLeft([], ahead([], []))).toBe(false);
    expect(coverLeft(locked, ahead([], [1, 2]))).toBe(false);
  });

  test('with lookups off, only for a cover on the phone', () => {
    expect(coverLeft(locked, ahead([], []), false)).toBe(false);
    expect(coverLeft(locked, ahead([1], [1]), false)).toBe(true);
  });

  test('opens one cover, the first on the phone: there is no choice', () => {
    expect(coverToOpen(locked, new Set([2]))).toEqual({ coverId: 2 });
    expect(coverToOpen(locked, new Set([1, 2]))).toEqual({ coverId: 1 });
    expect(coverToOpen(locked, new Set())).toBeNull();
  });
});

describe('streakMilestone: a token on the 7th day of a reading streak, then every 7 more', () => {
  const DAY = 86_400_000;
  const tz = 'UTC';
  const noon = Date.UTC(2026, 10, 19, 12);
  /** Sessions on each of the last `n` days, ending today. */
  const days = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      endedAt: noon - i * DAY,
      minutes: 10,
    }));
  test('pays on day 7 and day 14, keyed by the day', () => {
    expect(streakMilestone(days(7), noon, tz)).toBe('streak:2026-11-19');
    expect(streakMilestone(days(14), noon, tz)).toBe('streak:2026-11-19');
  });
  test('nothing on day 6, 8 or 13', () => {
    expect(streakMilestone(days(6), noon, tz)).toBeNull();
    expect(streakMilestone(days(8), noon, tz)).toBeNull();
    expect(streakMilestone(days(13), noon, tz)).toBeNull();
  });
  test('a streak that ended yesterday pays nothing today', () => {
    expect(streakMilestone(days(8).slice(1), noon, tz)).toBeNull();
  });
});

describe('opensToUnlock: a save that paid this book a reading milestone opens it on its locked card, with Bloom to spend', () => {
  const editions = [{ coverId: 1 }, { coverId: 2 }];
  const q25 = {
    kind: 'reading' as const,
    bookId: 'b',
    readNumber: 1,
    milestone: 'q25' as const,
  };
  test('a quarter mark or a finish for this book, at least 20 Bloom and a cover left to unlock', () => {
    expect(opensToUnlock('b', [q25], 20, editions, [1])).toBe(true);
    expect(
      opensToUnlock('b', [{ ...q25, milestone: 'finish' }], 140, editions, []),
    ).toBe(true);
  });
  test('only with a balance of at least 20 and a locked card', () => {
    expect(opensToUnlock('b', [q25], 19, editions, [])).toBe(false);
    expect(opensToUnlock('b', [q25], 0, editions, [])).toBe(false);
    expect(opensToUnlock('b', [q25], 500, editions, [1, 2])).toBe(false);
    expect(opensToUnlock('b', [q25], 500, [], [])).toBe(false);
  });
  test('not for another book, a streak, a meetup or another kind of Bloom', () => {
    expect(opensToUnlock('x', [q25], 50, editions, [])).toBe(false);
    expect(
      opensToUnlock(
        'b',
        [{ ...q25, milestone: 'streak:2026-11-19' }],
        50,
        editions,
        [],
      ),
    ).toBe(false);
    expect(
      opensToUnlock('b', [{ kind: 'log', sessionId: 's' }], 50, editions, []),
    ).toBe(false);
  });
});

describe('editionsToFetch: one cover at a time (1.2)', () => {
  const locked = [1, 2, 3, 4, 5].map(coverId => ({ coverId }));
  const next = (ready: number[], tried: number[]) =>
    editionsToFetch(locked, new Set(ready), new Set(tried)).map(e => e.coverId);
  test('none on the phone: the first not yet tried', () => {
    expect(next([], [])).toEqual([1]);
    expect(next([], [1, 2])).toEqual([3]);
  });
  test('one is on the phone: nothing more', () => {
    expect(next([4], [4])).toEqual([]);
  });
  test('a downloaded cover the book wears is tried but not ready: the next is fetched', () => {
    expect(next([], [1])).toEqual([2]);
  });
  test('lockedEditions leaves out the unlocked', () => {
    const editions = [11, 12, 13].map(coverId => ({
      editionKey: `e${coverId}`,
      coverId,
      year: 2000 + coverId,
    }));
    expect(
      lockedEditions(editions, new Set([12, null]), null).map(e => e.coverId),
    ).toEqual([11, 13]);
  });
});
