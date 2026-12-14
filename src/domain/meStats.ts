// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Me's numbers (0.10.0): the three under your name (books, finished this year, reading now) and
 * the insights further down (pages this year, average rating, reviews, top rated, busiest month).
 * From the library on this phone; `now` and `timeZone` are parameters.
 */
import { countedBooks, finishedInYear, pileOf } from './library';
import type { LibraryBook, StoredRead } from './library';
import type { Session } from './types';
import { localDate } from './week';

export interface MeStats {
  total: number;
  finishedThisYear: number;
  reading: number;
  pagesThisYear: number;
  /** Over every rated book and earlier read, in stars; null with none rated. */
  avgRating: number | null;
  /** Ratings or reads that came with words. */
  reviews: number;
  /** Up to three book ids, best rated first, the later finish first on a tie. */
  topRated: string[];
  /** The month of this year with the most pages, by name; null with none read. */
  busiestMonth: string | null;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const hasWords = (review: string | null) => !!review && review.trim() !== '';

export function meStats(
  books: LibraryBook[],
  reads: StoredRead[],
  sessions: Session[],
  now: number,
  timeZone: string,
): MeStats {
  // Untouched Stoddle picks are examples, not the reader's reading (2026-12-03).
  books = countedBooks(books);
  const year = localDate(now, timeZone).slice(0, 4);
  const ratings = [
    ...books.map(b => b.rating),
    ...reads.map(r => r.rating),
  ].filter((r): r is number => r !== null);
  const reviews =
    books.filter(b => hasWords(b.review)).length +
    reads.filter(r => hasWords(r.review)).length;
  const topRated = books
    .filter(b => b.rating !== null)
    .sort(
      (a, b) =>
        b.rating! - a.rating! || (b.finishedAt ?? 0) - (a.finishedAt ?? 0),
    )
    .slice(0, 3)
    .map(b => b.id);

  const byMonth = new Map<number, number>();
  let pagesThisYear = 0;
  for (const s of sessions) {
    const date = localDate(s.endedAt, timeZone);
    if (!date.startsWith(`${year}-`)) continue;
    const pages = Math.max(0, s.endPage - s.startPage);
    pagesThisYear += pages;
    const month = Number(date.slice(5, 7)) - 1;
    byMonth.set(month, (byMonth.get(month) ?? 0) + pages);
  }
  let busiest: number | null = null;
  for (const [month, pages] of byMonth)
    if (pages > 0 && (busiest === null || pages > byMonth.get(busiest)!))
      busiest = month;

  return {
    total: books.length,
    finishedThisYear: finishedInYear(books, reads, Number(year), timeZone),
    reading: pileOf(books, 'reading').length,
    pagesThisYear,
    avgRating:
      ratings.length > 0
        ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length
        : null,
    reviews,
    topRated,
    busiestMonth: busiest === null ? null : MONTHS[busiest]!,
  };
}
