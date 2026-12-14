// SPDX-License-Identifier: AGPL-3.0-or-later
import type { LibraryBook, StoredRead } from '../../src/domain/library';
import { meStats } from '../../src/domain/meStats';
import type { Session } from '../../src/domain/types';

const TZ = 'Europe/London';
const NOW = Date.UTC(2026, 10, 25, 12);

const book = (id: string, over: Partial<LibraryBook> = {}): LibraryBook => ({
  id,
  isbn: null,
  title: `Book ${id}`,
  author: 'Someone',
  totalPages: 300,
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
  ...over,
});

const session = (bookId: string, pages: number, endedAt: number) =>
  ({
    id: `${bookId}-${endedAt}`,
    bookId,
    startPage: 0,
    endPage: pages,
    minutes: 30,
    endedAt,
    source: 'manual',
  }) as Session & { bookId: string };

test('an empty library has nothing to show', () => {
  expect(meStats([], [], [], NOW, TZ)).toEqual({
    total: 0,
    finishedThisYear: 0,
    reading: 0,
    pagesThisYear: 0,
    avgRating: null,
    reviews: 0,
    topRated: [],
    busiestMonth: null,
  });
});

test('counts books, this year’s finishes and the books being read', () => {
  const books = [
    book('a', { status: 'reading' }),
    book('b', { status: 'reading' }),
    book('c', { status: 'finished', finishedAt: Date.UTC(2026, 2, 1) }),
    book('d', { status: 'finished', finishedAt: Date.UTC(2025, 2, 1) }),
  ];
  const stats = meStats(books, [], [], NOW, TZ);
  expect(stats).toMatchObject({ total: 4, finishedThisYear: 1, reading: 2 });
});

test('the average rating counts half stars, with earlier reads’ ratings too', () => {
  const books = [
    book('a', { status: 'finished', rating: 4.5, finishedAt: 5 }),
    book('b', { status: 'finished', rating: 3, finishedAt: 5 }),
    book('c', { status: 'want' }),
  ];
  const reads: StoredRead[] = [
    {
      bookId: 'c',
      startedAt: null,
      finishedAt: 3,
      stoppedPage: null,
      rating: 2.5,
      review: 'Good',
      reason: null,
    },
  ];
  expect(meStats(books, reads, [], NOW, TZ).avgRating).toBeCloseTo(10 / 3);
});

test('reviews are the ratings with words, and the top rated are the three best books', () => {
  const books = [
    book('a', { status: 'finished', rating: 5, review: 'Loved it', finishedAt: 9 }),
    book('b', { status: 'finished', rating: 4, review: '  ', finishedAt: 8 }),
    book('c', { status: 'finished', rating: 4.5, finishedAt: 7 }),
    book('d', { status: 'finished', rating: 3, review: 'Fine', finishedAt: 6 }),
  ];
  const stats = meStats(books, [], [], NOW, TZ);
  expect(stats.reviews).toBe(2);
  expect(stats.topRated).toEqual(['a', 'c', 'b']);
});

test('pages this year count only sessions this year, in your time zone', () => {
  // 23:30 on 31 December 2025 in London is still 2025.
  const lastYear = Date.UTC(2025, 11, 31, 23, 30);
  const thisYear = Date.UTC(2026, 0, 1, 0, 30);
  const sessions = [session('a', 40, lastYear), session('a', 25, thisYear)];
  expect(meStats([book('a')], [], sessions, NOW, TZ).pagesThisYear).toBe(25);
});

test('the busiest month is the one with the most pages this year', () => {
  const sessions = [
    session('a', 10, Date.UTC(2026, 2, 3)),
    session('a', 30, Date.UTC(2026, 6, 3)),
    session('a', 15, Date.UTC(2026, 2, 9)),
  ];
  expect(meStats([book('a')], [], sessions, NOW, TZ).busiestMonth).toBe(
    'July',
  );
});
