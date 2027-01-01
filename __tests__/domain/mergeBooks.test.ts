// SPDX-License-Identifier: AGPL-3.0-or-later
import type { BloomRow } from '../../src/domain/bloom';
import { bookPage } from '../../src/domain/library';
import type { LibraryBook, StoredRead } from '../../src/domain/library';
import {
  mergedPages,
  mergeOrder,
  planMerge,
} from '../../src/domain/mergeBooks';
import type { MergeSession } from '../../src/domain/mergeBooks';
import { NO_NOTES } from '../../src/domain/sessionNotes';

const TZ = 'Asia/Kolkata';
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 19, 6);
const ISBN = '9780441172719';

const book = (id: string, over: Partial<LibraryBook> = {}): LibraryBook => ({
  id,
  isbn: null,
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 400,
  binding: null,
  status: 'reading',
  addedAt: id === 'a' ? 1 : 2,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  owned: false,
  ...over,
});

const session = (
  id: string,
  bookId: string,
  endPage: number,
  over: Partial<MergeSession> = {},
): MergeSession => ({
  id,
  bookId,
  startPage: 0,
  endPage,
  minutes: 20,
  endedAt: NOW - 10 * DAY,
  source: 'manual',
  notes: NO_NOTES,
  ...over,
});

const read = (bookId: string, over: Partial<StoredRead> = {}): StoredRead => ({
  bookId,
  startedAt: null,
  finishedAt: NOW - 400 * DAY,
  stoppedPage: null,
  rating: null,
  review: null,
  reason: null,
  ...over,
});

const row = (key: string): BloomRow => ({
  key,
  amount: 10,
  kind: 'reading',
  ref: null,
  day: '2026-12-01',
  createdAt: 1,
});

function merge(
  a: LibraryBook,
  b: LibraryBook,
  {
    sessions = [],
    reads = [],
    ledger = [],
    onLoan = [],
  }: {
    sessions?: MergeSession[];
    reads?: StoredRead[];
    ledger?: BloomRow[];
    onLoan?: string[];
  } = {},
) {
  return planMerge(
    a,
    b,
    { sessions, reads, ledger, onLoan: new Set(onLoan) },
    NOW,
    TZ,
  );
}

test('the copy on loan stays, else the one with more sessions, else the older', () => {
  const ids = (sessions: MergeSession[], onLoan: string[]) =>
    mergeOrder(book('a'), book('b'), {
      sessions,
      onLoan: new Set(onLoan),
    }).map(b => b.id);
  expect(ids([], [])).toEqual(['a', 'b']);
  expect(ids([session('s', 'b', 10)], [])).toEqual(['b', 'a']);
  expect(ids([session('s', 'b', 10)], ['a'])).toEqual(['a', 'b']);
  // Whichever way round they come.
  expect(
    mergeOrder(book('b'), book('a'), { sessions: [], onLoan: new Set() })[0].id,
  ).toBe('a');
});

test('the copy that stays gains what it lacks and keeps its own', () => {
  const { book: merged } = merge(
    book('a', { title: 'Dune', binding: 'oxblood', pick: true }),
    book('b', {
      title: 'DUNE',
      isbn: ISBN,
      olWork: 'OL1W',
      owned: true,
      importKey: 'title:dune|frank herbert',
      binding: 'moss' as LibraryBook['binding'],
      addedAt: 5,
    }),
  );
  expect(merged).toMatchObject({
    id: 'a',
    title: 'Dune',
    binding: 'oxblood',
    isbn: ISBN,
    olWork: 'OL1W',
    owned: true,
    importKey: 'title:dune|frank herbert',
    addedAt: 1,
  });
  expect(merged.pick).toBeUndefined();
});

test("the scanned copy's page count wins, never below a page logged", () => {
  const typed = book('a', { totalPages: 400 });
  const scanned = book('b', { isbn: ISBN, totalPages: 412 });
  expect(mergedPages(typed, scanned, [])).toBe(412);
  expect(mergedPages(scanned, typed, [])).toBe(412);
  expect(mergedPages(book('a', { totalPages: 0 }), typed, [])).toBe(400);
  expect(
    mergedPages(typed, { ...scanned, totalPages: 300 }, [
      session('s', 'a', 390),
    ]),
  ).toBe(390);
  expect(
    mergedPages(book('a', { totalPages: 0 }), book('b', { totalPages: 0 }), [
      session('s', 'a', 50),
    ]),
  ).toBe(0);
});

test.each([
  ['want', 'reading', 'reading'],
  ['finished', 'next', 'finished'],
  ['dnf', 'finished', 'finished'],
  ['next', 'dnf', 'dnf'],
  ['want', 'next', 'next'],
] as const)('%s and %s: %s', (a, b, pile) => {
  expect(
    merge(book('a', { status: a }), book('b', { status: b })).book.status,
  ).toBe(pile);
});

test('every session is kept, one logged in both once, with its notes', () => {
  const noted = { ...NO_NOTES, note: 'Great' };
  const same = session('a1', 'a', 30);
  const plan = (first: object, second: object) =>
    merge(book('a'), book('b'), {
      sessions: [
        { ...same, ...first },
        { ...same, id: 'b1', bookId: 'b', ...second },
        session('b2', 'b', 60, { endedAt: NOW - DAY }),
      ],
      onLoan: ['a'],
    }).dropSessions;
  expect(plan({}, {})).toEqual(['a1']);
  expect(plan({}, { notes: noted })).toEqual(['a1']);
  expect(plan({ notes: noted }, {})).toEqual(['b1']);
  expect(plan({ notes: noted }, { notes: { ...noted, note: 'No' } })).toEqual(
    [],
  );
  expect(plan({}, { minutes: 21 })).toEqual([]);
});

test('the page never goes down, also one the reader set', () => {
  const sessions = [
    session('a1', 'a', 120, { endedAt: NOW - 5 * DAY }),
    session('b1', 'b', 80, { endedAt: NOW - DAY }),
  ];
  const page = (a: object, b: object) => {
    const plan = merge(book('a', a), book('b', b), { sessions });
    return bookPage(
      plan.book,
      sessions.filter(s => !plan.dropSessions.includes(s.id)),
    );
  };
  expect(page({}, {})).toBe(120);
  expect(page({ pageSet: 60, pageSetAt: NOW - 2 * DAY }, {})).toBe(80);
  expect(page({}, { pageSet: 200, pageSetAt: NOW })).toBe(200);
});

test('read again while the other copy is finished: the page is the new read’s, and the finish an earlier read', () => {
  const sessions = [
    session('a1', 'a', 400, { endedAt: NOW - 300 * DAY }),
    session('b1', 'b', 50, { endedAt: NOW - DAY }),
  ];
  const plan = merge(
    book('a', {
      status: 'finished',
      startedAt: NOW - 320 * DAY,
      finishedAt: NOW - 300 * DAY,
      rating: 4,
    }),
    book('b', { startedAt: NOW - 2 * DAY }),
    { sessions },
  );
  expect(plan.book).toMatchObject({
    status: 'reading',
    startedAt: NOW - 2 * DAY,
    finishedAt: null,
    rating: 4,
  });
  expect(bookPage(plan.book, sessions)).toBe(50);
  expect(plan.reads).toEqual([
    expect.objectContaining({
      startedAt: NOW - 320 * DAY,
      finishedAt: NOW - 300 * DAY,
      rating: 4,
    }),
  ]);
  // The new read can still earn its own marks.
  expect(plan.settled).toEqual([]);
});

test('two finishes: the later is the latest read, the other an earlier one', () => {
  const plan = merge(
    book('a', { status: 'finished', finishedAt: NOW - 90 * DAY, rating: 3 }),
    book('b', { status: 'finished', finishedAt: NOW - 9 * DAY, rating: 5 }),
  );
  expect(plan.keepId).toBe('a');
  expect(plan.book).toMatchObject({ finishedAt: NOW - 9 * DAY, rating: 5 });
  expect(plan.reads).toMatchObject([{ finishedAt: NOW - 90 * DAY, rating: 3 }]);
  // A latest read that wasn't rated isn't given the earlier one's rating.
  const unrated = merge(
    book('a', { status: 'finished', finishedAt: NOW - 90 * DAY, rating: 3 }),
    book('b', { status: 'finished', finishedAt: NOW - 9 * DAY }),
  );
  expect(unrated.book.rating).toBeNull();
  expect(unrated.reads).toMatchObject([{ rating: 3 }]);
});

test('one finish recorded twice on the same day stays one', () => {
  const plan = merge(
    book('a', { status: 'finished', finishedAt: NOW - DAY }),
    book('b', {
      status: 'finished',
      finishedAt: NOW - DAY + 60_000,
      startedAt: 7,
      review: 'Sand',
    }),
  );
  expect(plan.reads).toEqual([]);
  expect(plan.book).toMatchObject({ startedAt: 7, review: 'Sand' });
});

test('earlier reads of both are kept, one known to both once, none under the same date', () => {
  const at = NOW - 500 * DAY;
  const plan = merge(book('a'), book('b'), {
    reads: [
      read('a', { finishedAt: at, rating: 4 }),
      read('b', { finishedAt: at, review: 'Good' }),
      read('b', { finishedAt: at, rating: 2 }),
    ],
  });
  expect(plan.reads).toMatchObject([
    { finishedAt: at - 1, rating: 2 },
    { finishedAt: at, rating: 4, review: 'Good' },
  ]);
});

test('ratings and reviews that differ are both kept', () => {
  const done = { status: 'finished', finishedAt: NOW - DAY } as const;
  // One day, two opinions: the other is a read of its own.
  const dated = merge(
    book('a', { ...done, rating: 4, review: 'Gorgeous' }),
    book('b', { ...done, rating: 2, review: 'Slow' }),
  );
  expect(dated.book).toMatchObject({ rating: 4, review: 'Gorgeous' });
  expect(dated.reads).toMatchObject([
    { finishedAt: NOW - DAY - 1, rating: 2, review: 'Slow' },
  ]);

  // No date to keep a read under: the review says both.
  const undated = { status: 'finished', finishedAt: null } as const;
  const both = (a: Partial<LibraryBook>, b: Partial<LibraryBook>) => {
    const plan = merge(
      book('a', { ...undated, ...a }),
      book('b', { ...undated, ...b }),
    );
    expect(plan.reads).toEqual([]);
    return [plan.book.rating, plan.book.review];
  };
  expect(
    both({ rating: 4, review: 'Gorgeous' }, { rating: 2, review: 'Slow' }),
  ).toEqual([4, 'Gorgeous\n\n2 stars: Slow']);
  expect(both({ rating: 4 }, { rating: 1 })).toEqual([4, '1 star']);
  expect(both({ rating: 4 }, { rating: 4, review: 'Slow' })).toEqual([
    4,
    'Slow',
  ]);
  expect(both({ review: 'Good' }, { review: 'Good' })).toEqual([null, 'Good']);
});

test('Bloom: what either copy was paid for is settled at 0, the rest is left to earn', () => {
  const plan = merge(
    book('a', { status: 'reading' }),
    book('b', { status: 'reading' }),
    {
      sessions: [session('a1', 'a', 110), session('b1', 'b', 210)],
      ledger: [
        row('read:a:1:q25'),
        row('read:b:1:q25'),
        row('read:b:1:q50'),
        row('read:b:1:scan'),
        row('read:b:1:streak:2026-12-19'),
        row('read:b:1:meetup:ev:1'),
        row('read:other:1:scan'),
        row('log:b1'),
      ],
    },
  );
  expect(plan.settled.map(r => r.key).sort()).toEqual([
    'read:a:1:meetup:ev:1',
    'read:a:1:q50',
    'read:a:1:scan',
    'read:a:1:streak:2026-12-19',
  ]);
  expect(plan.settled.every(r => r.amount === 0)).toBe(true);
});

test('Bloom: a copy photographed before the merge is never paid for again', () => {
  const keys = (paid: string) =>
    merge(book('a'), book('b'), { ledger: [row(paid)] }).settled.map(r => [
      r.key,
      r.amount,
    ]);
  const [kept, dropped] = [merge(book('a'), book('b'))].flatMap(p => [
    p.keepId,
    p.dropId,
  ]);
  expect(keys(`photos:${dropped}`)).toEqual([[`photos:${kept}`, 0]]);
  expect(keys(`photos:${kept}`)).toEqual([]);
  expect(keys('photos:other')).toEqual([]);
});

test('Bloom: a rated finish is settled too', () => {
  const done = { status: 'finished', finishedAt: NOW, rating: 4 } as const;
  const keys = merge(book('a'), book('b', done), {}).settled.map(r => r.key);
  // The merged book is being read again: its rating can be earned once more.
  expect(keys).toEqual([]);
  expect(
    merge(book('a', { status: 'want' }), book('b', done)).settled.map(
      r => r.key,
    ),
  ).toEqual([
    'read:a:1:q25',
    'read:a:1:q50',
    'read:a:1:q75',
    'read:a:1:finish',
    'rate:a:1',
  ]);
});

test('both ISBNs stay on the merged book', () => {
  const { book: one } = planMerge(
    book('a', { isbn: ISBN }),
    book('b', { importKey: '9780340960196', totalPages: 604 }),
    { sessions: [], reads: [], onLoan: new Set(), ledger: [] },
    NOW,
    TZ,
  );
  expect(one.isbn).toBe(ISBN);
  expect(one.joined).toEqual([
    { isbn: '9780340960196', pages: 604, joinedAt: NOW },
  ]);
});

test("the joined book wears the ISBN's cover, not a pick's or an edition's without one", () => {
  const wears = (a: object, b: object) =>
    merge(book('a', a), book('b', b), { sessions: [], onLoan: ['a'] })
      .wearsDropped;
  const isbn = '9780141439518';
  expect(wears({ isbn: null }, { isbn })).toBe(true);
  expect(wears({ isbn, pick: true }, { isbn })).toBe(true);
  expect(wears({ isbn }, { isbn })).toBe(false);
  expect(wears({ isbn }, { isbn: null })).toBe(false);
  expect(wears({ isbn: null }, { isbn, pick: true })).toBe(false);
});
