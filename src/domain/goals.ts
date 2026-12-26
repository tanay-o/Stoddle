// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reading goals (F22, 1.2): books and new authors a year, days a week, minutes a day. Each is
 * optional and stands until it is changed; the counts start again by themselves each year, week
 * and day. Also when the questions open by themselves, and when the dial shows the year. `now` and
 * `timeZone` are parameters.
 */
import { countedBooks, finishedInYear } from './library';
import type { LibraryBook, StoredRead } from './library';
import type { Session } from './types';
import { isoWeek, localDate } from './week';

export const GOAL_KINDS = ['books', 'authors', 'days', 'minutes'] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];
export type Goals = Record<GoalKind, number | null>;

export const NO_GOALS: Readonly<Goals> = {
  books: null,
  authors: null,
  days: null,
  minutes: null,
};

/** The most a goal can be; books have no limit, as in 1.1. */
const MOST: Record<GoalKind, number> = {
  books: Infinity,
  authors: Infinity,
  days: 7,
  minutes: 1440,
};

/** A whole number a goal can be, or null for no goal. */
export function cleanGoal(kind: GoalKind, value: unknown): number | null {
  return typeof value === 'number' &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= MOST[kind]
    ? value
    : null;
}

export function cleanGoals(value: Partial<Record<GoalKind, unknown>>): Goals {
  return {
    books: cleanGoal('books', value.books),
    authors: cleanGoal('authors', value.authors),
    days: cleanGoal('days', value.days),
    minutes: cleanGoal('minutes', value.minutes),
  };
}

export const hasGoals = (goals: Goals): boolean =>
  GOAL_KINDS.some(kind => goals[kind] !== null);

/** One author, however the name is spaced or capitalised. */
const authorKey = (author: string): string =>
  author.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * The authors first finished in `year`: none of their books in Stoddle was finished before it. A
 * finished book with no date counts as from before. A stopped read isn't a finish, and untouched
 * Stoddle picks don't count.
 */
export function newAuthorsInYear(
  books: LibraryBook[],
  reads: StoredRead[],
  year: number,
  timeZone: string,
): number {
  const first = new Map<string, number>();
  const add = (author: string, finishedAt: number) => {
    const key = authorKey(author);
    if (key) first.set(key, Math.min(first.get(key) ?? Infinity, finishedAt));
  };
  const byId = new Map(countedBooks(books).map(b => [b.id, b]));
  for (const book of byId.values())
    if (book.status === 'finished')
      add(book.author, book.finishedAt ?? -Infinity);
  for (const read of reads) {
    const book = byId.get(read.bookId);
    if (book && read.stoppedPage === null) add(book.author, read.finishedAt);
  }
  let count = 0;
  for (const at of first.values())
    if (at !== -Infinity && yearOf(at, timeZone) === year) count++;
  return count;
}

const yearOf = (at: number, timeZone: string): number =>
  Number(localDate(at, timeZone).slice(0, 4));

/** Where each goal's count is now: this year, this week from Monday, and today. */
export function goalProgress(
  books: LibraryBook[],
  reads: StoredRead[],
  sessions: Pick<Session, 'endedAt' | 'minutes'>[],
  now: number,
  timeZone: string,
): Record<GoalKind, number> {
  const year = yearOf(now, timeZone);
  const today = localDate(now, timeZone);
  const week = isoWeek(now, timeZone);
  const days = new Set<string>();
  let minutes = 0;
  // Eight days back is enough for the week, whatever the time zone.
  for (const s of sessions) {
    if (s.minutes <= 0 || s.endedAt < now - 8 * 86_400_000) continue;
    const date = localDate(s.endedAt, timeZone);
    if (date === today) minutes += s.minutes;
    if (isoWeek(s.endedAt, timeZone) === week) days.add(date);
  }
  return {
    books: finishedInYear(books, reads, year, timeZone),
    authors: newAuthorsInYear(books, reads, year, timeZone),
    days: days.size,
    minutes,
  };
}

/** The most steps a ring is drawn with, so each can still be seen. */
const MOST_STEPS = 12;

/**
 * A ring's steps, and how many are lit. One step is one book, author or day up to twelve; minutes
 * go in fives up to an hour. Anything more is shared over twelve steps.
 */
export function ringSteps(
  kind: GoalKind,
  value: number,
  goal: number,
): { steps: number; lit: number } {
  const steps = Math.max(
    1,
    Math.min(MOST_STEPS, kind === 'minutes' ? Math.ceil(goal / 5) : goal),
  );
  const lit = Math.floor((value / goal) * steps + 1e-9);
  return { steps, lit: Math.max(0, Math.min(steps, lit)) };
}

/** The year the goals are for: in December, the one about to start. */
export function goalYear(now: number, timeZone: string): number {
  const date = localDate(now, timeZone);
  return Number(date.slice(0, 4)) + (date.slice(5, 7) === '12' ? 1 : 0);
}

/** From when in December the dial shows the new year. */
const YEAR_FROM = '12-25';

/** The year the dial takes turns with, from late December to the end of January; else null. */
export function dialYear(now: number, timeZone: string): number | null {
  const day = localDate(now, timeZone).slice(5);
  return day >= YEAR_FROM || day.startsWith('01-')
    ? goalYear(now, timeZone)
    : null;
}

/** The goals kept beside the books goal, as saved: anything unreadable is no goal. */
export function parseMoreGoals(raw: string | null): Omit<Goals, 'books'> {
  let saved: unknown = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    // Left as no goals.
  }
  const { authors, days, minutes } = cleanGoals(
    typeof saved === 'object' && saved !== null ? saved : {},
  );
  return { authors, days, minutes };
}

/** How long the dial shows the year, and then the open page's icon, and so on. */
export const DIAL_YEAR_MS = 3_000;
export const DIAL_ICON_MS = 27_000;

/** The year as the dial and Me write it: 27 for 2027. */
export const shortYear = (year: number): string =>
  String(year % 100).padStart(2, '0');

/**
 * Whether the questions open by themselves: once, the first time, then each January. `handledFor`
 * is the goal year they were last shown, set or changed for, so December counts for January.
 */
export function goalsDue(
  handledFor: number | null,
  now: number,
  timeZone: string,
): boolean {
  if (handledFor === null) return true;
  return (
    localDate(now, timeZone).slice(5, 7) === '01' &&
    handledFor < goalYear(now, timeZone)
  );
}
