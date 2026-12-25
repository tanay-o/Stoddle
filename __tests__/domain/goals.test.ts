// SPDX-License-Identifier: AGPL-3.0-or-later
import { parseMoreGoals } from '../../src/domain/goals';
import {
  cleanGoals,
  dialYear,
  goalProgress,
  goalYear,
  goalsDue,
  hasGoals,
  newAuthorsInYear,
  ringSteps,
  shortYear,
} from '../../src/domain/goals';
import type { LibraryBook, StoredRead } from '../../src/domain/library';

const TZ = 'Europe/Berlin';
const at = (iso: string) => Date.parse(iso);

const book = (over: Partial<LibraryBook>): LibraryBook => ({
  id: 'b',
  isbn: null,
  title: 'T',
  author: 'A',
  totalPages: 100,
  binding: null,
  status: 'finished',
  addedAt: 0,
  finishedAt: at('2027-03-01T12:00:00Z'),
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  ...over,
});
const read = (over: Partial<StoredRead>): StoredRead =>
  ({
    bookId: 'b',
    startedAt: null,
    finishedAt: at('2026-03-01T12:00:00Z'),
    rating: null,
    review: null,
    stoppedPage: null,
    dnfReason: null,
    ...over,
  } as StoredRead);

describe('cleanGoals', () => {
  it('keeps whole numbers above zero, within a week and a day', () => {
    expect(
      cleanGoals({ books: 400, authors: 1.5, days: 8, minutes: 1441 }),
    ).toEqual({ books: 400, authors: null, days: null, minutes: null });
    expect(
      cleanGoals({ books: 0, authors: '3', days: 7, minutes: 1440 }),
    ).toEqual({ books: null, authors: null, days: 7, minutes: 1440 });
    expect(hasGoals(cleanGoals({}))).toBe(false);
    expect(hasGoals(cleanGoals({ days: 1 }))).toBe(true);
  });
});

describe('new authors', () => {
  it('counts an author once, only in the year of their first finish', () => {
    const books = [
      book({ id: '1', author: 'Jane Austen' }),
      book({ id: '2', author: ' jane  austen ' }),
      book({ id: '3', author: 'Frank Herbert' }),
      book({
        id: '4',
        author: 'Frank Herbert',
        finishedAt: at('2025-05-01T12:00:00Z'),
      }),
      book({ id: '5', author: 'Ursula K. Le Guin', status: 'reading' }),
      book({ id: '6', author: '' }),
    ];
    expect(newAuthorsInYear(books, [], 2027, TZ)).toBe(1);
    expect(newAuthorsInYear(books, [], 2025, TZ)).toBe(1);
  });
  it('looks at earlier reads, but not at stopped ones or untouched picks', () => {
    const b = book({});
    expect(newAuthorsInYear([b], [read({})], 2027, TZ)).toBe(0);
    expect(newAuthorsInYear([b], [read({ stoppedPage: 20 })], 2027, TZ)).toBe(
      1,
    );
    expect(newAuthorsInYear([book({ pick: true })], [], 2027, TZ)).toBe(0);
  });
  it('takes a finished book without a date as from before', () => {
    const books = [book({ id: '1' }), book({ id: '2', finishedAt: null })];
    expect(newAuthorsInYear(books, [], 2027, TZ)).toBe(0);
  });
});

describe('goalProgress', () => {
  const s = (iso: string, minutes = 10) => ({ endedAt: at(iso), minutes });
  it('counts today from midnight and the week from Monday, on this phone’s clock', () => {
    // Monday 4 January 2027, 00:30 in Berlin.
    const now = at('2027-01-03T23:30:00Z');
    const sessions = [
      s('2027-01-03T22:50:00Z', 40), // Sunday 23:50: last week, yesterday
      s('2027-01-03T23:10:00Z', 5),
      s('2027-01-03T23:20:00Z', 7),
    ];
    expect(goalProgress([], [], sessions, now, TZ)).toEqual({
      books: 0,
      authors: 0,
      days: 1,
      minutes: 12,
    });
    // Still Sunday in New York: one day of last week.
    expect(
      goalProgress([], [], sessions, now, 'America/New_York'),
    ).toMatchObject({ days: 1, minutes: 52 });
  });
  it('counts a day once, and not one without minutes', () => {
    const now = at('2027-01-08T20:00:00Z');
    expect(
      goalProgress(
        [],
        [],
        [
          s('2027-01-04T10:00:00Z'),
          s('2027-01-04T18:00:00Z'),
          s('2027-01-06T10:00:00Z'),
          s('2027-01-07T10:00:00Z', 0),
        ],
        now,
        TZ,
      ),
    ).toMatchObject({ days: 2, minutes: 0 });
  });
  it('starts the year again on 1 January', () => {
    const books = [book({ finishedAt: at('2026-12-31T22:59:00Z') })];
    const end = at('2026-12-31T22:59:30Z');
    expect(goalProgress(books, [], [], end, TZ).books).toBe(1);
    expect(goalProgress(books, [], [], end + 60_000, TZ).books).toBe(0);
  });
});

test('a ring has a step for each up to twelve, and fives for minutes', () => {
  expect(ringSteps('authors', 3, 7)).toEqual({ steps: 7, lit: 3 });
  expect(ringSteps('books', 7, 24)).toEqual({ steps: 12, lit: 3 });
  expect(ringSteps('minutes', 18, 30)).toEqual({ steps: 6, lit: 3 });
  expect(ringSteps('minutes', 34, 30)).toEqual({ steps: 6, lit: 6 });
  expect(ringSteps('minutes', 60, 240)).toEqual({ steps: 12, lit: 3 });
  expect(ringSteps('minutes', 2, 3)).toEqual({ steps: 1, lit: 0 });
  expect(ringSteps('days', 1, 1)).toEqual({ steps: 1, lit: 1 });
  for (let goal = 1; goal <= 60; goal++)
    for (let v = 0; v <= goal; v++)
      expect(
        ringSteps('books', v, goal).lit === ringSteps('books', v, goal).steps,
      ).toBe(v === goal);
});

describe('the year', () => {
  it('is the next one in December', () => {
    expect(goalYear(at('2026-11-30T12:00:00Z'), TZ)).toBe(2026);
    expect(goalYear(at('2026-12-01T12:00:00Z'), TZ)).toBe(2027);
    expect(goalYear(at('2027-01-01T12:00:00Z'), TZ)).toBe(2027);
    expect(shortYear(2027)).toBe('27');
    expect(shortYear(2105)).toBe('05');
  });
  it('shows on the dial from 25 December to 31 January', () => {
    expect(dialYear(at('2026-12-24T12:00:00Z'), TZ)).toBeNull();
    expect(dialYear(at('2026-12-25T12:00:00Z'), TZ)).toBe(2027);
    expect(dialYear(at('2027-01-31T22:00:00Z'), TZ)).toBe(2027);
    expect(dialYear(at('2027-01-31T23:30:00Z'), TZ)).toBeNull();
  });
});

describe('goalsDue', () => {
  it('opens once the first time, whenever that is', () => {
    expect(goalsDue(null, at('2027-06-01T12:00:00Z'), TZ)).toBe(true);
    expect(goalsDue(2027, at('2027-06-02T12:00:00Z'), TZ)).toBe(false);
  });
  it('opens again each January, unless handled in December', () => {
    expect(goalsDue(2027, at('2027-12-31T12:00:00Z'), TZ)).toBe(false);
    expect(goalsDue(2027, at('2028-01-01T12:00:00Z'), TZ)).toBe(true);
    expect(goalsDue(2028, at('2028-01-01T12:00:00Z'), TZ)).toBe(false);
    expect(goalsDue(2027, at('2028-02-01T12:00:00Z'), TZ)).toBe(false);
  });
});

test('the saved goals beside the books one are read with care', () => {
  const none = { authors: null, days: null, minutes: null };
  expect(parseMoreGoals('{"authors":3,"days":9}')).toEqual({
    ...none,
    authors: 3,
  });
  expect(parseMoreGoals(null)).toEqual(none);
  expect(parseMoreGoals('not json')).toEqual(none);
});
