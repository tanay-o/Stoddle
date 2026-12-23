// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  TIER_ODDS,
  carouselCaption,
  carouselItems,
  carouselStart,
  editionsToFetch,
  libraryTokens,
  lockedEditions,
  milestonesReached,
  opensToUnlock,
  progressTokens,
  pullChoices,
  readNumberOf,
  rollTier,
  streakMilestone,
} from '../../src/domain/unlocks';
import type { Tier } from '../../src/domain/unlocks';

/** A seeded random source (Park–Miller), so the odds test is the same every run. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a * 48271) % 2147483647;
    return (a - 1) / 2147483646;
  };
}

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

describe('rollTier', () => {
  test('the odds are 50 / 30 / 15 / 5', () => {
    expect(TIER_ODDS).toEqual({
      common: 0.5,
      uncommon: 0.3,
      rare: 0.15,
      legendary: 0.05,
    });
  });
  test('over 100,000 seeded rolls each tier comes up as often as its odds', () => {
    const random = seeded(42);
    const counts: Record<Tier, number> = {
      common: 0,
      uncommon: 0,
      rare: 0,
      legendary: 0,
    };
    const n = 100_000;
    for (let i = 0; i < n; i++) counts[rollTier(random)] += 1;
    for (const tier of Object.keys(counts) as Tier[])
      expect(Math.abs(counts[tier] / n - TIER_ODDS[tier])).toBeLessThan(0.01);
  });
  test('the bottom of the range is Common and the top Legendary', () => {
    expect(rollTier(() => 0)).toBe('common');
    expect(rollTier(() => 0.999999)).toBe('legendary');
  });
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

describe('carouselItems: the book view big cover as a carousel of editions', () => {
  const editions = [
    { editionKey: 'e1', coverId: 11, year: 1965 },
    { editionKey: 'e2', coverId: 12, year: null },
    { editionKey: 'e3', coverId: 13, year: 2001 },
  ];
  const unlocks = [
    { coverId: null, tier: null, image: 'data:mine' },
    { coverId: 12, tier: 'rare' as const, image: 'data:12' },
  ];
  /** These editions' covers are on the phone (2026-12-16). */
  const onPhone = (list: { coverId: number }[]) => {
    const ids = new Set(list.map(e => e.coverId));
    return { ready: ids, tried: ids };
  };
  test('unlocked covers on the left in the order unlocked, the worn one in the middle, one pull tile on the right', () => {
    expect(
      carouselItems('data:mine', unlocks, editions, onPhone(editions)),
    ).toEqual([
      {
        kind: 'cover',
        key: 'c:12',
        image: 'data:12',
        tier: 'rare',
        coverId: 12,
        current: false,
      },
      {
        kind: 'cover',
        key: 'own:0',
        image: 'data:mine',
        tier: null,
        coverId: null,
        current: true,
      },
      { kind: 'pull', key: 'pull', lockedCount: 2 },
    ]);
  });
  test('no pull tile once every edition is unlocked', () => {
    const all = [
      ...unlocks,
      { coverId: 11, tier: 'common' as const, image: 'data:11' },
      { coverId: 13, tier: 'common' as const, image: 'data:13' },
    ];
    expect(
      carouselItems('data:mine', all, editions).some(i => i.kind === 'pull'),
    ).toBe(false);
  });
  test('seven locked editions still make a single pull tile', () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({
      editionKey: `x${i}`,
      coverId: 100 + i,
      year: null,
    }));
    const items = carouselItems(null, [], seven, onPhone(seven));
    expect(items).toEqual([
      { kind: 'binding', key: 'binding', current: true },
      { kind: 'pull', key: 'pull', lockedCount: 7 },
    ]);
  });
  test('the pull card counts only covers on the phone (2026-12-16)', () => {
    const items = carouselItems(null, [], editions, {
      ready: new Set([13]),
      tried: new Set([11, 13]),
    });
    expect(items.at(-1)).toEqual({ kind: 'pull', key: 'pull', lockedCount: 1 });
  });
  test('none on the phone: the Find more covers box, for up to three not yet tried', () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({
      editionKey: `x${i}`,
      coverId: 100 + i,
      year: null,
    }));
    expect(carouselItems(null, [], seven).at(-1)).toEqual({
      kind: 'find',
      key: 'find',
      toFind: 3,
    });
    // Two found missing: one left to try.
    expect(
      carouselItems(null, [], editions, {
        ready: new Set(),
        tried: new Set([11, 13]),
      }).at(-1),
    ).toEqual({ kind: 'find', key: 'find', toFind: 1 });
  });
  test('every locked edition tried and none on the phone: no box and no pull card', () => {
    const items = carouselItems(null, [], editions, {
      ready: new Set(),
      tried: new Set([11, 12, 13]),
    });
    expect(items.map(i => i.kind)).toEqual(['binding']);
  });
  test('a cover the book wears that was never kept still shows, in the middle', () => {
    const items = carouselItems('data:new', unlocks, editions);
    expect(items[carouselStart(items)]).toEqual({
      kind: 'cover',
      key: 'worn',
      image: 'data:new',
      tier: null,
      coverId: null,
      current: true,
    });
    expect(carouselStart(items)).toBe(2);
  });
  test('a book in its cloth shows the binding as its own cover', () => {
    const items = carouselItems(null, [], editions.slice(0, 1));
    expect(items[0]).toEqual({
      kind: 'binding',
      key: 'binding',
      current: true,
    });
    expect(carouselStart(items)).toBe(0);
  });
  test('wearing an unlocked cover puts it in the middle, with your old cover on the left', () => {
    const items = carouselItems(
      'data:12',
      unlocks,
      editions,
      onPhone(editions),
    );
    expect(items.map(i => i.key)).toEqual(['own:0', 'c:12', 'pull']);
    expect(carouselStart(items)).toBe(1);
  });
  test('the middle card is the worn one however late the unlocks arrive', () => {
    const early = carouselItems('data:mine', [], editions);
    const late = carouselItems('data:mine', unlocks, editions);
    expect(early[carouselStart(early)]!.key).toBe('worn');
    expect(late[carouselStart(late)]!.key).toBe('own:0');
    expect(late[carouselStart(late)]).toMatchObject({ image: 'data:mine' });
  });
  test('an unlocked edition keeps the key c:<cover id>, so the carousel can follow it', () => {
    const after = carouselItems('data:mine', unlocks, editions);
    expect(after.some(i => i.key === 'c:12' && i.kind === 'cover')).toBe(true);
  });
});

describe('carouselCaption', () => {
  test('which edition, with its tier once unlocked', () => {
    expect(carouselCaption(2, 41, 'rare', true)).toEqual({
      line: 'Edition 3 of 41 · Rare',
      waiting: 'Open for 20 Bloom',
    });
    expect(carouselCaption(0, 41, null, true).line).toBe('Edition 1 of 41');
  });
  test('the price in Bloom', () => {
    expect(carouselCaption(0, 4, null, true)).toEqual({
      line: 'Edition 1 of 4',
      waiting: 'Open for 20 Bloom',
    });
  });
  test('when nothing is left to unlock', () => {
    expect(carouselCaption(0, 4, null, false)).toEqual({
      line: 'Edition 1 of 4',
      waiting: "You've opened every cover",
    });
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

describe('editionsToFetch: three locked covers kept on the phone (2026-12-16)', () => {
  const locked = [1, 2, 3, 4, 5].map(coverId => ({ coverId }));
  test('none on the phone: the first three not yet tried', () => {
    expect(editionsToFetch(locked, new Set(), new Set())).toEqual(
      locked.slice(0, 3),
    );
  });
  test('one missing is skipped for the next', () => {
    expect(
      editionsToFetch(locked, new Set(), new Set([2])).map(e => e.coverId),
    ).toEqual([1, 3, 4]);
  });
  test('only what is short of three, and nothing once three are ready', () => {
    expect(
      editionsToFetch(locked, new Set([1, 2]), new Set([1, 2])).map(
        e => e.coverId,
      ),
    ).toEqual([3]);
    expect(
      editionsToFetch(locked, new Set([1, 2, 3]), new Set([1, 2, 3])),
    ).toEqual([]);
  });
  test('a downloaded cover the book wears is tried but not ready: the next is fetched', () => {
    expect(
      editionsToFetch(locked, new Set([2, 3]), new Set([1, 2, 3])).map(
        e => e.coverId,
      ),
    ).toEqual([4]);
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

describe('pullChoices: the three posters of a cover pull', () => {
  const locked = Array.from({ length: 7 }, (_, i) => ({
    editionKey: `e${i}`,
    coverId: 200 + i,
    year: 1990 + i,
    pages: i === 0 ? undefined : 300 + i,
  }));

  test('seven locked editions make three posters, then the team poster', () => {
    const choices = pullChoices(locked, seeded(7));
    expect(choices).toHaveLength(4);
    expect(choices.slice(0, 3).every(c => c.kind === 'edition')).toBe(true);
    expect(choices[3]).toEqual({ kind: 'team', key: 'team' });
    const ids = choices.flatMap(c => (c.kind === 'edition' ? [c.coverId] : []));
    expect(new Set(ids).size).toBe(3);
  });

  test('two locked editions make two posters, then the team poster', () => {
    const choices = pullChoices(locked.slice(0, 2), seeded(7));
    expect(choices.map(c => c.kind)).toEqual(['edition', 'edition', 'team']);
  });

  test('each poster carries its publisher, language and ISBN when the edition gives them', () => {
    const [first] = pullChoices(
      [
        {
          coverId: 9,
          year: 2001,
          pages: 320,
          publisher: 'Gollancz',
          language: 'eng',
          isbn: '9780575094185',
        },
      ],
      seeded(7),
    );
    expect(first).toMatchObject({
      kind: 'edition',
      publisher: 'Gollancz',
      language: 'eng',
      isbn: '9780575094185',
    });
    const [bare] = pullChoices([{ coverId: 9, year: null }], seeded(7));
    expect(bare).toMatchObject({ publisher: null, language: null, isbn: null });
  });

  test('nothing locked: no posters at all, not even the team one', () => {
    expect(pullChoices([], seeded(7))).toEqual([]);
  });

  test('the same seed makes the same posters', () => {
    expect(pullChoices(locked, seeded(3))).toEqual(
      pullChoices(locked, seeded(3)),
    );
  });

  test('each poster shows its year, pages and the rarity it will open as', () => {
    const [first] = pullChoices(locked.slice(0, 1), seeded(1));
    expect(first).toMatchObject({
      kind: 'edition',
      key: 'c:200',
      coverId: 200,
      year: 1990,
      pages: null,
    });
    if (first?.kind !== 'edition') throw new Error('expected an edition');
    expect(rollTier(() => first.roll)).toBe(first.tier);
  });
});
