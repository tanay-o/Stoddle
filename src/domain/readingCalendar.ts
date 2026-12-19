// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The calendar on Me (1.1, F16): a month's days, Monday first, and what was read on each. A day
 * counts as read by the rule the streak uses: minutes logged that end on it, on this phone's clock.
 */
import { sessionPages } from './stats';
import type { Session } from './types';
import { addDays, localDate } from './week';

/** `YYYY-MM`. */
export type Month = string;

export const monthOf = (date: string): Month => date.slice(0, 7);

export function shiftMonth(month: Month, by: number): Month {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
}

/** The month's weeks, seven days each, Monday first; null for a day of another month. */
export function monthWeeks(month: Month): (string | null)[][] {
  const first = `${month}-01`;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const weeks: (string | null)[][] = [];
  let day = addDays(first, -lead);
  while (day < first || monthOf(day) === month) {
    const week: (string | null)[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(monthOf(day) === month ? day : null);
      day = addDays(day, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

export interface DayRead {
  bookId: string;
  pages: number;
  minutes: number;
}

export interface ReadingDay {
  minutes: number;
  /** Each book once, the first read that day first. */
  books: DayRead[];
}

/** Every day with reading, by its date. */
export function readingDays(
  sessions: (Session & { bookId: string })[],
  timeZone: string,
): Map<string, ReadingDay> {
  const days = new Map<string, ReadingDay>();
  for (const s of [...sessions].sort((a, b) => a.endedAt - b.endedAt)) {
    if (s.minutes <= 0) continue;
    const date = localDate(s.endedAt, timeZone);
    const day = days.get(date) ?? { minutes: 0, books: [] };
    days.set(date, day);
    day.minutes += s.minutes;
    const book = day.books.find(b => b.bookId === s.bookId);
    if (book) {
      book.minutes += s.minutes;
      book.pages += sessionPages(s);
    } else
      day.books.push({
        bookId: s.bookId,
        pages: sessionPages(s),
        minutes: s.minutes,
      });
  }
  return days;
}

/** The first month with reading, where the calendar stops going back; this month with none. */
export function firstMonth(
  days: ReadonlyMap<string, ReadingDay>,
  today: string,
): Month {
  let first = today;
  for (const date of days.keys()) if (date < first) first = date;
  return monthOf(first);
}
