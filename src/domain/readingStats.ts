// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What your sessions say about how you read (1.1, F15). Rhythm: the days and hours you read.
 * Depth: how long you sit, and how fast you go in short and long sittings. A book's story: the
 * page you were on over time, and when you may finish. From the library on this phone; `now` and
 * `timeZone` are parameters.
 *
 * A typed session is stamped when it is saved, not when it was read. So only timed ones say at
 * what hour you read, and only they are joined into sittings or counted in Depth.
 */
import { bookPage } from './library';
import type { BookRead, BookStatus, LibraryBook } from './library';
import type { BookQuote } from './quotes';
import type { Feeling, SessionNotes } from './sessionNotes';
import { median, pace, projectedFinish, sessionPages } from './stats';
import type { Session } from './types';
import { addDays, daysBetween, localDate, localMinutes, localTime } from './week';

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** Rhythm and Depth look at the last 12 weeks, today included. */
export const STATS_WEEKS = 12;
/** Timed sessions less than this apart are one sitting. */
const SITTING_GAP_MS = 10 * MINUTE_MS;
/** Fewer than this many days, sessions or sittings say nothing yet. */
const ENOUGH = 3;
/** A sitting shorter than this has no pace, as in Speed. */
const PACE_MIN_MINUTES = 5;

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

export type NotedSession = Session & { notes: SessionNotes };

/** One stretch of reading: a typed session, or timed ones with hardly a break between them. */
export interface Sitting {
  startedAt: number;
  endedAt: number;
  minutes: number;
  pages: number;
  startPage: number;
  endPage: number;
  feelings: Feeling[];
  quotes: string[];
}

/** Sessions as sittings, oldest first. */
export function sittings(
  sessions: (Session & { notes?: SessionNotes })[],
): Sitting[] {
  const result: Sitting[] = [];
  let lastTimed: Sitting | null = null;
  for (const s of [...sessions].sort((a, b) => a.endedAt - b.endedAt)) {
    const startedAt = s.endedAt - s.minutes * MINUTE_MS;
    const feeling = s.notes?.feeling ?? null;
    const quote = s.notes?.quote ?? null;
    if (
      s.source === 'timer' &&
      lastTimed &&
      startedAt - lastTimed.endedAt < SITTING_GAP_MS
    ) {
      lastTimed.endedAt = s.endedAt;
      lastTimed.minutes += s.minutes;
      lastTimed.pages += sessionPages(s);
      lastTimed.endPage = s.endPage;
      if (feeling) lastTimed.feelings.push(feeling);
      if (quote) lastTimed.quotes.push(quote);
      continue;
    }
    const sitting: Sitting = {
      startedAt,
      endedAt: s.endedAt,
      minutes: s.minutes,
      pages: sessionPages(s),
      startPage: s.startPage,
      endPage: s.endPage,
      feelings: feeling ? [feeling] : [],
      quotes: quote ? [quote] : [],
    };
    result.push(sitting);
    if (s.source === 'timer') lastTimed = sitting;
  }
  return result.sort((a, b) => a.endedAt - b.endedAt);
}

/** The sessions that ended in the last 12 weeks. */
function recent<T extends Session>(
  sessions: T[],
  now: number,
  timeZone: string,
): T[] {
  const after = addDays(localDate(now, timeZone), -7 * STATS_WEEKS);
  return sessions.filter(s => localDate(s.endedAt, timeZone) > after);
}

export interface RhythmDays {
  /** Minutes by weekday, Monday first. */
  minutes: number[];
  /** The weekday with the most minutes, 0 for Monday; null before three days read. */
  busiest: number | null;
}

/** A session counts on the day it ended, as in the streak. */
export function rhythmDays(
  sessions: Session[],
  now: number,
  timeZone: string,
): RhythmDays {
  const minutes: number[] = Array(7).fill(0);
  const dates = new Set<string>();
  for (const s of recent(sessions, now, timeZone)) {
    const date = localDate(s.endedAt, timeZone);
    dates.add(date);
    // 5 January 1970 was a Monday.
    const weekday = ((daysBetween('1970-01-05', date) % 7) + 7) % 7;
    minutes[weekday]! += s.minutes;
  }
  return {
    minutes,
    busiest:
      dates.size < ENOUGH ? null : minutes.indexOf(Math.max(...minutes)),
  };
}

export interface RhythmHours {
  /** Minutes by hour of the day, from midnight. */
  minutes: number[];
  /** At least three timed sessions. */
  enough: boolean;
}

/** Timed sessions only, each spread back over the hours it ran through. */
export function rhythmHours(
  sessions: Session[],
  now: number,
  timeZone: string,
): RhythmHours {
  const minutes: number[] = Array(24).fill(0);
  const timed = recent(sessions, now, timeZone).filter(
    s => s.source === 'timer',
  );
  for (const s of timed) {
    let left = s.minutes;
    let end = s.endedAt;
    while (left > 0) {
      // The last minute read before `end` says which hour it falls in, so a session that ends on
      // the hour belongs to the hour before.
      const last = localMinutes(end - MINUTE_MS, timeZone);
      const part = Math.min(left, (last % 60) + 1);
      minutes[Math.floor(last / 60)]! += part;
      left -= part;
      end -= part * MINUTE_MS;
    }
  }
  return { minutes, enough: timed.length >= ENOUGH };
}

/** At most this many hours in a row are still "when you read". */
const BUSIEST_MAX_HOURS = 4;

/**
 * The fewest hours in a row, over midnight too, that hold at least half the minutes; `to` is the
 * hour they end at. Null when reading is spread wider than four hours, or there is none.
 */
export function busiestHours(
  minutes: number[],
): { from: number; to: number } | null {
  const total = sum(minutes);
  if (total === 0) return null;
  for (let length = 1; length <= BUSIEST_MAX_HOURS; length++) {
    let best = { from: 0, held: 0 };
    for (let from = 0; from < 24; from++) {
      let held = 0;
      for (let i = 0; i < length; i++) held += minutes[(from + i) % 24] ?? 0;
      if (held > best.held) best = { from, held };
    }
    if (best.held * 2 >= total)
      return { from: best.from, to: (best.from + length) % 24 };
  }
  return null;
}

/** Short is under 20 minutes, medium 20 to 45, long over 45 (user's decision 2026-12-19). */
export type SittingLength = 'short' | 'medium' | 'long';

const LENGTHS: SittingLength[] = ['short', 'medium', 'long'];

const lengthOf = (minutes: number): SittingLength =>
  minutes < 20 ? 'short' : minutes <= 45 ? 'medium' : 'long';

export interface Depth {
  /** The middle sitting, in minutes; null before three. */
  usual: number | null;
  longest: number | null;
  /** Short, medium, long: the middle pages an hour, null before three sittings of that length. */
  pace: { length: SittingLength; pagesPerHour: number | null }[];
}

/** From timed sessions of the last 12 weeks (user's decision 2026-12-19). */
export function depth(
  sessions: Session[],
  now: number,
  timeZone: string,
): Depth {
  const all = sittings(
    recent(sessions, now, timeZone).filter(s => s.source === 'timer'),
  );
  const minutes = all.map(s => s.minutes);
  return {
    usual: all.length < ENOUGH ? null : median(minutes),
    longest: all.length === 0 ? null : Math.max(...minutes),
    pace: LENGTHS.map(length => {
      const paces = all
        .filter(
          s => s.minutes >= PACE_MIN_MINUTES && lengthOf(s.minutes) === length,
        )
        .map(s => s.pages / (s.minutes / 60));
      return {
        length,
        pagesPerHour: paces.length < ENOUGH ? null : median(paces),
      };
    }),
  };
}

/**
 * The sessions of the read you are on: those after the last time you finished the book. Stopping
 * a book and taking it up again is one read. A book you aren't reading gives its last read.
 */
export function thisRead<T extends Session>(
  book: Pick<LibraryBook, 'status'>,
  sessions: T[],
  reads: BookRead[],
): T[] {
  const finishes = reads
    .filter(r => r.stoppedPage === null)
    .map(r => r.finishedAt)
    .sort((a, b) => b - a);
  const since = (finish: number | undefined) =>
    finish === undefined ? sessions : sessions.filter(s => s.endedAt > finish);
  const current = since(finishes[0]);
  if (current.length > 0 || book.status === 'reading') return current;
  return since(finishes[1]);
}

/** The days you may finish in, `YYYY-MM-DD`. */
export interface FinishRange {
  from: string;
  to: string;
  /** The later date is over a year away: say "or later". */
  openEnded: boolean;
}

type StoryBook = Pick<
  LibraryBook,
  'status' | 'totalPages' | 'pageFloor' | 'pageSet' | 'pageSetAt'
>;

/**
 * When you may finish: at the pace of your fastest and your slowest week of the last four. Weeks
 * without reading are passed over, and it needs two with some. It always holds the date your pace
 * over the last 14 days gives, so it agrees with Projected finish. Pages past the one you are on,
 * from a log that went too far, don't count.
 */
export function finishRange(
  book: StoryBook,
  sessions: Session[],
  reads: BookRead[],
  now: number,
  timeZone: string,
): FinishRange | null {
  if (book.status !== 'reading' || book.totalPages <= 0) return null;
  const page = bookPage(book, sessions);
  const left = book.totalPages - page;
  if (left <= 0) return null;
  const counted = thisRead(book, sessions, reads).map(s => ({
    ...s,
    startPage: Math.min(s.startPage, page),
    endPage: Math.min(s.endPage, page),
  }));
  const weeks = [0, 1, 2, 3]
    .map(back =>
      sum(
        counted
          .filter(
            s =>
              s.endedAt <= now - back * 7 * DAY_MS &&
              s.endedAt > now - (back + 1) * 7 * DAY_MS,
          )
          .map(sessionPages),
      ),
    )
    .filter(pages => pages > 0);
  if (weeks.length < 2) return null;
  const dates = [
    Math.max(...weeks) / 7,
    Math.min(...weeks) / 7,
    pace(counted, now),
  ]
    .map(perDay => projectedFinish(page, perDay, book, now, timeZone))
    .filter((date): date is string => date !== null)
    .sort();
  const from = dates[0]!;
  const to = dates[dates.length - 1]!;
  return {
    from,
    to,
    openEnded: daysBetween(localDate(now, timeZone), to) > 365,
  };
}

/** A page at a moment. */
export interface StoryPoint {
  at: number;
  page: number;
}

export interface BookStory {
  /** The line: where the first sitting began, where each ended, and a page you set yourself. */
  line: StoryPoint[];
  /** This read's sittings, oldest first. */
  sittings: Sitting[];
  /** The page at the top of the chart. */
  pages: number;
  finish: FinishRange | null;
}

/**
 * Puts each quote kept on its own with the sitting it was kept in: the first to end after it, if
 * that one had begun or ended the same day. Pauses and typed sessions make a sitting's start
 * uncertain, so the day decides. A quote kept at another time has no sitting.
 */
function withQuotes(
  list: Sitting[],
  quotes: BookQuote[],
  timeZone: string,
): Sitting[] {
  const result = list.map(s => ({ ...s, quotes: [...s.quotes] }));
  for (const q of [...quotes].sort((a, b) => a.createdAt - b.createdAt)) {
    const sitting = result.find(s => s.endedAt >= q.createdAt);
    if (
      sitting &&
      (sitting.startedAt <= q.createdAt ||
        localDate(sitting.endedAt, timeZone) ===
          localDate(q.createdAt, timeZone))
    )
      sitting.quotes.push(q.text);
  }
  return result;
}

/** A book's story in this read; null before two sessions. */
export function bookStory(
  book: StoryBook,
  sessions: NotedSession[],
  reads: BookRead[],
  now: number,
  timeZone: string,
  quotes: BookQuote[] = [],
): BookStory | null {
  const own = thisRead(book, sessions, reads);
  if (own.length < 2) return null;
  const list = withQuotes(sittings(own), quotes, timeZone);
  const first = list[0]!;
  const line = [
    { at: first.startedAt, page: first.startPage },
    ...list.map(s => ({ at: s.endedAt, page: s.endPage })),
  ];
  if (
    book.pageSet !== undefined &&
    book.pageSetAt !== undefined &&
    book.pageSetAt > first.startedAt
  ) {
    line.push({ at: book.pageSetAt, page: book.pageSet });
    line.sort((a, b) => a.at - b.at);
  }
  return {
    line,
    sittings: list,
    pages: Math.max(book.totalPages, ...line.map(p => p.page)),
    finish: finishRange(book, sessions, reads, now, timeZone),
  };
}

/** The place in `list` of the sitting that ended closest to a moment. */
export function nearestSitting(list: Sitting[], at: number): number {
  let best = 0;
  list.forEach((sitting, i) => {
    if (Math.abs(sitting.endedAt - at) < Math.abs(list[best]!.endedAt - at))
      best = i;
  });
  return best;
}

export interface StoryAxis {
  from: number;
  to: number;
  /** The days you may finish in, as far as they fit. */
  band: { from: number; to: number } | null;
}

/**
 * The stretch of time a story's chart covers: to today for a book you are reading, else to its
 * last point. The days you may finish in get room after today, but never more than the days
 * already read, so a far-off finish can't squash the line. A range that doesn't fit is left to
 * the words under the chart.
 */
export function storyAxis(
  line: StoryPoint[],
  status: BookStatus,
  finish: FinishRange | null,
  now: number,
  timeZone: string,
): StoryAxis {
  const from = line[0]!.at;
  const last = line[line.length - 1]!.at;
  const end = Math.max(
    from + MINUTE_MS,
    status === 'reading' ? Math.max(now, last) : last,
  );
  if (!finish) return { from, to: end, band: null };
  const furthest = end + (end - from);
  const noon = (date: string) => localTime(date, 12 * 60, timeZone);
  const start = noon(finish.from);
  if (start >= furthest) return { from, to: end, band: null };
  const to = Math.max(end, Math.min(furthest, noon(finish.to)));
  return { from, to, band: { from: start, to } };
}
