// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The goals questions' words and numbers (F22, user-approved 2026-12-26): what each asks, the
 * numbers it offers, and the small line beside the number. A line holds from its number up to the
 * next one. They follow `docs/VOICE.md`: formal, and never at the reader's expense.
 */
import type { GoalKind } from './goals';

interface Question {
  /** The first number offered, the last, and the step between two. */
  from: number;
  to: number;
  step: number;
  /** Where it starts with no goal set. */
  start: number;
  /** A firmer tick on numbers that divide by this. */
  every: number;
  lines: [number, string][];
}

const QUESTIONS: Record<GoalKind, Question> = {
  books: {
    from: 1,
    to: 365,
    step: 1,
    start: 12,
    every: 10,
    lines: [
      [1, 'One good one will do nicely.'],
      [2, 'A small and excellent guest list.'],
      [5, 'Enough for a respectable windowsill.'],
      [10, 'The bedside table has been warned.'],
      [12, 'One a month. The calendar approves.'],
      [13, 'The bookmark is clearing its diary.'],
      [20, 'The kettle has been informed.'],
      [24, 'Two a month. The bookmark would like a colleague.'],
      [25, 'The librarian will know you by your coat.'],
      [37, 'As many as Shakespeare wrote plays, give or take.'],
      [40, 'Shakespeare has asked to be introduced.'],
      [52, 'One a week. Sundays are spoken for.'],
      [53, 'The shelf has requested a structural survey.'],
      [80, 'Around the world in these, says Mr Verne.'],
      [81, 'Friends may need to visit in writing.'],
      [100, 'A hundred. The shelf would like to sit down.'],
      [101, 'The shelf is now sitting down.'],
      [150, 'A second house may be needed.'],
      [250, 'Shakespeare has asked for a little quiet.'],
      [365, 'One a day. Dinner will be served in the library.'],
    ],
  },
  authors: {
    from: 1,
    to: 100,
    step: 1,
    start: 6,
    every: 10,
    lines: [
      [1, 'One stranger, properly introduced.'],
      [2, 'A small dinner party.'],
      [5, 'Somebody should see to the name cards.'],
      [8, 'The shelf is learning names.'],
      [12, 'A new acquaintance every month.'],
      [13, 'More chairs will be needed.'],
      [20, 'The bookmark has stopped shaking hands.'],
      [30, 'Shakespeare wonders whether he counts.'],
      [50, 'The guest book is on its second volume.'],
      [75, 'Names may be forgotten. Books, less so.'],
      [100, 'A hundred introductions. Do sit down.'],
    ],
  },
  days: {
    from: 1,
    to: 7,
    step: 1,
    start: 4,
    every: 10,
    lines: [
      [1, 'A standing appointment.'],
      [2, 'The weekend, perhaps.'],
      [3, 'Every other day, very civilised.'],
      [4, 'A narrow majority of the week.'],
      [5, 'Office hours, with better company.'],
      [6, 'Even the bookmark gets one day off.'],
      [7, 'The bookmark has cancelled its holiday.'],
    ],
  },
  minutes: {
    from: 5,
    to: 240,
    step: 5,
    start: 20,
    every: 30,
    lines: [
      [5, 'About one cup of tea.'],
      [10, 'One chapter, if the author is brief.'],
      [15, 'A quarter of an hour, well kept.'],
      [20, 'The tea may go cold. It will understand.'],
      [30, 'Half an hour. The telephone can wait.'],
      [35, 'The telephone has stopped asking.'],
      [45, 'Long enough to miss your stop.'],
      [60, 'An hour. Even Mr Darcy would soften.'],
      [65, 'The cat has chosen your lap.'],
      [90, 'As long as a film, with better casting.'],
      [120, 'Dinner may be late.'],
      [150, 'Supper may be theoretical.'],
      [180, 'Tolstoy has noticed.'],
      [240, 'Tolstoy has pulled up a chair.'],
    ],
  },
};

export const goalStart = (kind: GoalKind): number => QUESTIONS[kind].start;
export const goalEvery = (kind: GoalKind): number => QUESTIONS[kind].every;

/** The numbers a question offers, with the reader's own goal among them whatever it is. */
export function goalNumbers(kind: GoalKind, own: number | null): number[] {
  const { from, to, step } = QUESTIONS[kind];
  const numbers: number[] = [];
  for (let n = from; n <= to; n += step) numbers.push(n);
  if (own !== null && !numbers.includes(own)) {
    numbers.push(own);
    numbers.sort((a, b) => a - b);
  }
  return numbers;
}

/** The small line beside a number. */
export function goalLine(kind: GoalKind, n: number): string {
  const { lines } = QUESTIONS[kind];
  let line = lines[0]![1];
  for (const [from, text] of lines) if (from <= n) line = text;
  return line;
}

export function goalQuestion(kind: GoalKind, year: number): string {
  switch (kind) {
    case 'books':
      return `How many books in ${year}?`;
    case 'authors':
      return `How many new authors in ${year}?`;
    case 'days':
      return 'How many days a week?';
    case 'minutes':
      return 'How many minutes a day?';
  }
}

/** What follows a goal's number: "books in 2027", "days a week". */
export function goalUnit(kind: GoalKind, n: number, year: number): string {
  const s = n === 1 ? '' : 's';
  switch (kind) {
    case 'books':
      return `book${s} in ${year}`;
    case 'authors':
      return `new author${s} in ${year}`;
    case 'days':
      return `day${s} a week`;
    case 'minutes':
      return `minute${s} a day`;
  }
}

/** Under a goal's count: on Shelf's tile, and short on Me's rings. */
export function goalLabel(kind: GoalKind, year: number): string {
  return {
    books: `Books in ${year}`,
    authors: `New authors in ${year}`,
    days: 'Days this week',
    minutes: 'Minutes today',
  }[kind];
}
export const GOAL_SHORT: Record<GoalKind, string> = {
  books: 'Books',
  authors: 'Authors',
  days: 'Days',
  minutes: 'Minutes',
};
