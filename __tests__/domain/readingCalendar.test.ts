// SPDX-License-Identifier: AGPL-3.0-or-later
import { readingTotals } from '../../src/domain/library';
import {
  firstMonth,
  monthWeeks,
  readingDays,
  shiftMonth,
} from '../../src/domain/readingCalendar';
import type { Session } from '../../src/domain/types';
import { localDate } from '../../src/domain/week';

const ZONE = 'Asia/Kolkata';
let id = 0;
const session = (
  at: string,
  over: Partial<Session & { bookId: string }> = {},
): Session & { bookId: string } => ({
  id: `s${id++}`,
  bookId: 'a',
  startPage: 0,
  endPage: 10,
  minutes: 20,
  endedAt: Date.parse(at),
  source: 'timer',
  ...over,
});

test('a month starts on its weekday and ends on its last day', () => {
  const december = monthWeeks('2026-12');
  expect(december).toHaveLength(5);
  expect(december[0]).toEqual([
    null,
    '2026-12-01',
    '2026-12-02',
    '2026-12-03',
    '2026-12-04',
    '2026-12-05',
    '2026-12-06',
  ]);
  expect(december[4]!.slice(3)).toEqual(['2026-12-31', null, null, null]);
});

test.each([
  ['2027-02', 28, 4], // Starts on a Monday, ends on a Sunday.
  ['2028-02', 29, 5],
  ['2100-02', 28, 4],
  ['2026-08', 31, 6],
  ['2026-11', 30, 6],
])('%s has %i days over %i weeks', (month, days, weeks) => {
  const all = monthWeeks(month);
  expect(all).toHaveLength(weeks);
  expect(all.every(week => week.length === 7)).toBe(true);
  expect(all.flat().filter(Boolean)).toHaveLength(days);
});

test('months go back and forward over a new year', () => {
  expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
});

test('a day adds up each book once, in the order read', () => {
  const days = readingDays(
    [
      session('2026-12-19T16:00:00Z', { bookId: 'b', minutes: 5, endPage: 3 }),
      session('2026-12-19T05:00:00Z'),
      session('2026-12-19T15:00:00Z', { startPage: 10, endPage: 25 }),
    ],
    ZONE,
  );
  expect(days.get('2026-12-19')).toEqual({
    minutes: 45,
    books: [
      { bookId: 'a', pages: 25, minutes: 40 },
      { bookId: 'b', pages: 3, minutes: 5 },
    ],
  });
});

test('a session belongs to the day it ended on this phone', () => {
  // 00:10 on the 19th in Kolkata is still the 18th in UTC.
  const read = [session('2026-12-18T18:40:00Z')];
  expect([...readingDays(read, ZONE).keys()]).toEqual(['2026-12-19']);
  expect([...readingDays(read, 'UTC').keys()]).toEqual(['2026-12-18']);
});

test('the filled days and the streak on Shelf agree', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  const read = [
    session('2026-12-19T05:00:00Z'),
    session('2026-12-18T18:40:00Z'), // The 19th too, just past midnight.
    session('2026-12-18T05:00:00Z'),
    session('2026-12-17T05:00:00Z'),
    session('2026-12-15T05:00:00Z'),
    session('2026-12-16T05:00:00Z', { minutes: 0 }),
  ];
  const days = readingDays(read, ZONE);
  let filled = 0;
  for (let at = now; days.has(localDate(at, ZONE)); at -= 86_400_000) filled++;
  expect(filled).toBe(3);
  expect(readingTotals(read, now, ZONE).streak).toBe(filled);
});

test('the calendar goes back to the first month with reading', () => {
  expect(
    firstMonth(
      readingDays([session('2025-03-02T05:00:00Z')], ZONE),
      '2026-12-19',
    ),
  ).toBe('2025-03');
  expect(firstMonth(new Map(), '2026-12-19')).toBe('2026-12');
});
