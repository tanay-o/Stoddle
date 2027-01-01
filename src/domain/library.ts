// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The personal library: your own books and every session you log, kept on this phone. A book's
 * log keeps every session, unlike a circle's, which drops sessions older than 8 weeks.
 */
import { parseOlWork } from './bookLookup';
import { onPicksShelf } from './picks';
import type { PickPlace } from './picks';
import { toIsbn13 } from './isbn';
import type { JoinedCopy } from './joined';
import type { BindingName } from './bindings';
import {
  currentPage,
  deleteSession,
  editSession,
  estimatedWpm,
  logSession,
  minutesThisWeek,
  oldestRetainedWeek,
  pace,
  progress,
  projectedFinish,
  sessionPages,
  speed,
  streak,
  weeklyMinutes,
} from './stats';
import type { MemberLog } from './stats';
import type { BookMeta, Session, WeekRollup } from './types';
import { daysBetween, isoWeek, localDate } from './week';

export const DEFAULT_WORDS_PER_PAGE = 275;

/** The four piles: the same as Goodreads' and StoryGraph's shelves. */
/** Reading now, Reading next (up next, as StoryGraph has it), Want to read, Finished, Didn't finish. */
export const BOOK_STATUSES = [
  'reading',
  'next',
  'want',
  'finished',
  'dnf',
] as const;

export type BookStatus = (typeof BOOK_STATUSES)[number];

export function isBookStatus(value: unknown): value is BookStatus {
  return BOOK_STATUSES.some(status => status === value);
}

/** How many books of a pile Log shows before See all. */
export const PILE_PREVIEW = 10;

export interface LibraryBook {
  id: string;
  /** From the camera, or typed in Edit book (2026-12-16), as ISBN-13. */
  isbn: string | null;
  title: string;
  author: string;
  totalPages: number;
  /** The cover's cloth; null wears the title's own. */
  binding: BindingName | null;
  status: BookStatus;
  addedAt: number;
  /** When you finished it, or stopped reading it (Didn't finish). */
  finishedAt: number | null;
  /** Folded-away reading before the first session, such as a circle's older weeks. */
  pageFloor: number;
  /** When you last started reading it. */
  startedAt: number | null;
  /** 0.5 to 5 in half stars, or null. */
  rating: number | null;
  review: string | null;
  /** The page you stopped on, for Didn't finish. */
  stoppedPage: number | null;
  /** Why you stopped, for Didn't finish, or null. */
  dnfReason: string | null;
  /** The ISBN, or the title and author, of an imported book: imports skip what is already here. */
  importKey: string | null;
  /**
   * You own a copy (0.11.0): a book you scanned is owned, or you said so in its Edit menu. Left
   * out when a book is first added, it follows the scan.
   */
  owned?: boolean;
  /**
   * A Stoddle pick (2026-12-03) the reader hasn't touched yet: an example on the shelf that no
   * stat counts. Logging, rating, moving or editing it makes it the reader's own book.
   */
  pick?: boolean;
  /**
   * It came as a Stoddle pick (1.2), on the picks' own shelf or across the shelves, and stays one:
   * never owned, lent or shared, and never taken for the reader's own copy of the same book.
   */
  stoddle?: PickPlace;
  /**
   * Its Open Library work ID, `OL…W` (2026-12-16): lookups find the work by it. Shown only in
   * Edit book, where it can be changed. Null or left out when it has none yet.
   */
  olWork?: string | null;
  /**
   * The page the reader says they are on (1.1), and when they said so: see `bookPage`. Left out
   * until they set one, or start a re-read.
   */
  pageSet?: number;
  pageSetAt?: number;
  /**
   * A friend's copy, lent to you (1.2): a book of its own, also beside your own copy of the same
   * one, and after it has gone back. Never matched, merged or lent as yours.
   */
  borrowed?: boolean;
  /** It wears the cover its owner's copy has, and nothing here changes that. */
  lentCover?: boolean;
  /** The copies joined into it (1.2), oldest first; left out when there are none. */
  joined?: JoinedCopy[];
}

/** What decides a book's page, besides its sessions. */
export type PagePlace = Pick<
  LibraryBook,
  'pageFloor' | 'pageSet' | 'pageSetAt'
>;

/**
 * The page you are on in a book (1.1): the furthest one logged, until you set it yourself. From
 * then it is the page you set, or the furthest reached by the sessions logged after that, so a log
 * that went too far no longer holds it. The sessions themselves never change.
 */
export function bookPage(place: PagePlace, sessions: Session[]): number {
  if (place.pageSet === undefined)
    return currentPage(sessions, place.pageFloor);
  const since = place.pageSetAt ?? 0;
  return currentPage(
    sessions.filter(s => s.endedAt > since),
    place.pageSet,
  );
}

/** The furthest page any of a book's sessions, or you, reached: it can't be shorter than this. */
export function furthestLogged(place: PagePlace, sessions: Session[]): number {
  return currentPage(sessions, bookPage(place, sessions));
}

/** Whether you can be on `page` of a book: a whole page of one whose page count is known. */
export function isPageIn(page: number, totalPages: number): boolean {
  return (
    totalPages > 0 && Number.isInteger(page) && page >= 0 && page <= totalPages
  );
}

/** The books stats count: all but the untouched Stoddle picks. */
export function countedBooks(books: LibraryBook[]): LibraryBook[] {
  return books.filter(book => !book.pick);
}

/** What you fill in to add a book. */
export interface BookInput {
  title: string;
  author: string;
  totalPages: number;
  isbn?: string;
  binding?: BindingName | null;
  /** The cover from the ISBN lookup, as a `data:` URI. Never set from a circle. */
  cover?: string;
  /** The pile it goes on; Reading if left out. */
  status?: BookStatus;
  /** Its Open Library work ID, from Search (1.2). */
  olWork?: string;
  /** A friend's copy, lent to you (1.2). */
  borrowed?: boolean;
}

export type BookInputError =
  | 'TITLE_REQUIRED'
  | 'PAGES_NOT_POSITIVE';

/** “Dune” by Frank Herbert, or “Granta 40” for a book with no author. */
export function titleBy(book: { title: string; author: string }): string {
  const author = book.author.trim();
  return author === '' ? `“${book.title}”` : `“${book.title}” by ${author}`;
}

/**
 * A magazine or a guidebook often has no author, so none is asked for (user's request 2026-12-30).
 * A book you are reading needs its page count; one on another pile may leave it at 0, not known
 * yet, as imports often do.
 */
export function validateLibraryBook(
  input: Pick<BookInput, 'title' | 'author' | 'totalPages' | 'status'>,
): BookInputError[] {
  const errors: BookInputError[] = [];
  if (input.title.trim() === '') errors.push('TITLE_REQUIRED');
  const least = (input.status ?? 'reading') === 'reading' ? 1 : 0;
  if (!Number.isInteger(input.totalPages) || input.totalPages < least)
    errors.push('PAGES_NOT_POSITIVE');
  return errors;
}

/** What editing a library book can change. */
export interface BookEdit {
  title: string;
  author: string;
  totalPages: number;
  /** Null wears the title's own binding. */
  binding: BindingName | null;
  /**
   * A new ISBN typed in Edit book (2026-12-16), ISBN-10 or 13, or empty to clear it; left out
   * keeps the one the book has.
   */
  isbn?: string | null;
  /**
   * A new Open Library work ID typed in Edit book (2026-12-16): the ID, its key or a link to its
   * page, or empty to clear it; left out keeps the one the book has.
   */
  olWork?: string | null;
}

export type BookEditError =
  | BookInputError
  | 'PAGES_BELOW_REACHED'
  | 'ISBN_INVALID'
  | 'OL_WORK_INVALID';

/**
 * A book with your edits: only its title, author, page count and binding change. Its dates,
 * rating, review, ISBN, import key and sessions stay. The page count can't go below the furthest
 * page you have logged (`furthest`), and a book you are reading needs one.
 */
export function editBook(
  book: LibraryBook,
  edit: BookEdit,
  furthest: number,
): { ok: true; book: LibraryBook } | { ok: false; errors: BookEditError[] } {
  const errors: BookEditError[] = validateLibraryBook({
    ...edit,
    status: book.status,
  });
  if (
    !errors.includes('PAGES_NOT_POSITIVE') &&
    edit.totalPages > 0 &&
    edit.totalPages < furthest
  )
    errors.push('PAGES_BELOW_REACHED');
  const typed = edit.isbn?.trim() ?? '';
  const isbn =
    edit.isbn === undefined ? book.isbn : typed === '' ? null : toIsbn13(typed);
  if (typed !== '' && isbn === null) errors.push('ISBN_INVALID');
  const typedWork = edit.olWork?.trim() ?? '';
  const olWork =
    edit.olWork === undefined
      ? book.olWork
      : typedWork === ''
      ? null
      : parseOlWork(typedWork);
  if (typedWork !== '' && olWork === null) errors.push('OL_WORK_INVALID');
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    book: {
      ...book,
      title: edit.title.trim(),
      author: edit.author.trim(),
      totalPages: edit.totalPages,
      binding: edit.binding,
      isbn,
      ...(olWork !== undefined && { olWork }),
    },
  };
}

export type MoveError = 'PAGES_NEEDED';

/**
 * An earlier read of a book: a finish, or a stop (Didn't finish) with the page you stopped on,
 * with that read's own rating and review. Kept in `book_reads` so a move never loses it and a
 * re-read can be rated again without replacing the first rating.
 */
export interface BookRead {
  startedAt: number | null;
  finishedAt: number;
  /** The page you stopped on; null for a finished read. */
  stoppedPage: number | null;
  /** 0.5 to 5 in half stars, or null. */
  rating: number | null;
  review: string | null;
  /** Why you stopped, for a stopped read. */
  reason: string | null;
}

/**
 * A book moved to another pile. Reading needs its page count. Finished and Didn't finish are
 * dated now; Didn't finish keeps the page you stopped on. Moving off Finished or Didn't finish
 * keeps that read in `previousRead` (dates, page, rating and review), so no move loses it. The
 * book keeps its latest rating and review until a new read is rated. Reading again after
 * Finished starts a new read, from page 0 (1.1); going back to Reading from Want to read or
 * Didn't finish keeps the start date. Leaving Didn't finish moves its reason into `previousRead`. A move to the pile it
 * is on changes nothing.
 */
export function moveBook(
  book: LibraryBook,
  to: BookStatus,
  now: number,
  page: number,
):
  | { ok: true; book: LibraryBook; previousRead: BookRead | null }
  | { ok: false; error: MoveError } {
  if (to === book.status) return { ok: true, book, previousRead: null };
  if (to === 'reading' && book.totalPages <= 0)
    return { ok: false, error: 'PAGES_NEEDED' };
  const previousRead: BookRead | null =
    (book.status === 'finished' || book.status === 'dnf') &&
    book.finishedAt !== null
      ? {
          startedAt: book.startedAt,
          finishedAt: book.finishedAt,
          stoppedPage: book.status === 'dnf' ? book.stoppedPage : null,
          rating: book.rating,
          review: book.review,
          reason: book.status === 'dnf' ? book.dnfReason : null,
        }
      : null;
  const base = { ...book, status: to, dnfReason: null };
  switch (to) {
    case 'reading':
      return {
        ok: true,
        previousRead,
        book: {
          ...base,
          startedAt: book.status === 'finished' ? now : book.startedAt ?? now,
          finishedAt: null,
          stoppedPage: null,
          ...(book.status === 'finished' && { pageSet: 0, pageSetAt: now }),
        },
      };
    case 'next':
    case 'want':
      return {
        ok: true,
        previousRead,
        book: { ...base, finishedAt: null, stoppedPage: null },
      };
    case 'finished':
      return {
        ok: true,
        previousRead,
        book: { ...base, finishedAt: now, stoppedPage: null },
      };
    case 'dnf':
      return {
        ok: true,
        previousRead,
        book: { ...base, finishedAt: now, stoppedPage: page },
      };
  }
}

/** Quick picks for why you stopped a book; you can also say it in your own words. */
export const DNF_REASONS = [
  'Not for me',
  'Lost interest',
  'Too slow',
  'Maybe later',
] as const;

/**
 * Stops a book (Didn't finish) with why, dated now at the page you reached. A book already on
 * Didn't finish keeps its date and page and only takes the new reason. A blank reason is none.
 */
export function stopBook(
  book: LibraryBook,
  reason: string | null,
  now: number,
  page: number,
): { book: LibraryBook; previousRead: BookRead | null } {
  const moved = moveBook(book, 'dnf', now, page);
  // Stopping never needs a page count, so the move always succeeds.
  const done = moved.ok ? moved : { book, previousRead: null };
  const why = reason?.trim() ?? '';
  return {
    book: { ...done.book, dnfReason: why === '' ? null : why },
    previousRead: done.previousRead,
  };
}

/** What finishing a book asks: a rating in half stars and a review, both optional. */
export interface FinishAnswers {
  rating: number | null;
  review: string | null;
}

/** 0.5 to 5 in half stars, or none. */
export function isValidRating(rating: number | null): boolean {
  return (
    rating === null ||
    (Number.isInteger(rating * 2) && rating >= 0.5 && rating <= 5)
  );
}

/** Tapping star `star` (1 to 5): a new star gives it whole; tapping it again halves it, and back. */
export function tapStar(rating: number | null, star: number): number {
  return rating === star ? star - 0.5 : star;
}

/** A rating that isn't valid is dropped; a blank review is none. */
export function cleanAnswers(answers: FinishAnswers): FinishAnswers {
  const review = answers.review?.trim() ?? '';
  return {
    rating: isValidRating(answers.rating) ? answers.rating : null,
    review: review === '' ? null : review,
  };
}

/**
 * Finishes a book with your answers: dated now, as `moveBook` does, with this read's rating and
 * review. A book already on Finished keeps its date and only takes the new answers.
 */
export function finishBook(
  book: LibraryBook,
  answers: FinishAnswers,
  now: number,
  page: number,
): { book: LibraryBook; previousRead: BookRead | null } {
  const moved = moveBook(book, 'finished', now, page);
  // Finishing never needs a page count, so the move always succeeds.
  const done = moved.ok ? moved : { book, previousRead: null };
  return {
    book: { ...done.book, ...cleanAnswers(answers) },
    previousRead: done.previousRead,
  };
}

/** The card shown when you finish a book: this read only, not earlier ones. */
export interface FinishSummary {
  /** `YYYY-MM-DD`, or null if the start is not known. */
  startedOn: string | null;
  finishedOn: string;
  /** Calendar days from start to finish, counting both; null with no start. */
  days: number | null;
  pages: number;
  minutes: number;
  sessions: number;
  rating: number | null;
}

export function finishSummary(
  book: LibraryBook,
  sessions: Session[],
  now: number,
  timeZone: string,
): FinishSummary {
  const finishedAt = book.finishedAt ?? now;
  const since = book.startedAt ?? -Infinity;
  const read = sessions.filter(
    s => s.endedAt >= since && s.endedAt <= finishedAt,
  );
  const firstSession = read.reduce<number | null>(
    (first, s) => (first === null || s.endedAt < first ? s.endedAt : first),
    null,
  );
  const start = book.startedAt ?? firstSession;
  const finishedOn = localDate(finishedAt, timeZone);
  const startedOn = start === null ? null : localDate(start, timeZone);
  return {
    startedOn,
    finishedOn,
    days:
      startedOn === null
        ? null
        : Math.max(1, daysBetween(startedOn, finishedOn) + 1),
    pages: read.reduce((sum, s) => sum + sessionPages(s), 0),
    minutes: read.reduce((sum, s) => sum + s.minutes, 0),
    sessions: read.length,
    rating: book.rating,
  };
}

/** An earlier read, with the book it belongs to. */
export type StoredRead = BookRead & { bookId: string };

/**
 * The books you finished in `year`, in your time zone: those on Finished now plus each earlier
 * finished read. A stopped read doesn't count. A read the same as the book's own finish (same
 * book, same day and time) counts once. Untouched Stoddle picks don't count.
 */
export function finishedInYear(
  books: LibraryBook[],
  reads: StoredRead[],
  year: number,
  timeZone: string,
): number {
  const prefix = `${year}-`;
  const counted = new Set<string>();
  const add = (bookId: string, finishedAt: number) => {
    if (localDate(finishedAt, timeZone).startsWith(prefix))
      counted.add(`${bookId}@${finishedAt}`);
  };
  for (const book of countedBooks(books))
    if (book.status === 'finished' && book.finishedAt !== null)
      add(book.id, book.finishedAt);
  for (const read of reads)
    if (read.stoppedPage === null) add(read.bookId, read.finishedAt);
  return counted.size;
}

/**
 * Finishing a book again right after moving it off Finished by mistake (Finished, then Want to
 * read or Didn't finish, then Finished) puts the earlier finish back instead of dating a second
 * one, so the yearly goal never counts it twice. It applies only when the book still has the
 * finished read's start date (no new read was started) and no session was logged after it. The
 * restored read leaves `book_reads`; a stop in between is kept as `previousRead`.
 */
export function restoreRead(
  book: LibraryBook,
  reads: BookRead[],
  sessions: Session[],
): {
  book: LibraryBook;
  restored: BookRead;
  previousRead: BookRead | null;
} | null {
  if (book.status !== 'want' && book.status !== 'next' && book.status !== 'dnf')
    return null;
  const latest = reads
    .filter(read => read.stoppedPage === null)
    .reduce<BookRead | null>(
      (last, read) =>
        last === null || read.finishedAt > last.finishedAt ? read : last,
      null,
    );
  if (latest === null || latest.startedAt !== book.startedAt) return null;
  if (sessions.some(s => s.endedAt > latest.finishedAt)) return null;
  const moved = moveBook(book, 'finished', latest.finishedAt, 0);
  if (!moved.ok) return null;
  return {
    restored: latest,
    previousRead: moved.previousRead,
    book: {
      ...moved.book,
      startedAt: latest.startedAt,
      finishedAt: latest.finishedAt,
      rating: latest.rating,
      review: latest.review,
    },
  };
}

/** The Stoddle picks on their own shelf (1.2), as they were chosen. */
export const picksShelf = (books: LibraryBook[]): LibraryBook[] =>
  books.filter(onPicksShelf).sort((a, b) => (a.id < b.id ? -1 : 1));

/** One pile, newest first: by when you finished or stopped, else when you added it. */
export function pileOf(
  books: LibraryBook[],
  status: BookStatus,
): LibraryBook[] {
  const when = (b: LibraryBook) =>
    status === 'finished' || status === 'dnf'
      ? b.finishedAt ?? b.addedAt
      : b.addedAt;
  return books
    .filter(b => b.status === status && !onPicksShelf(b))
    .sort((a, b) => when(b) - when(a) || (a.id < b.id ? 1 : -1));
}

/** The books Log shows of a pile, and how many more See all has. */
export function pilePreview(pile: LibraryBook[]): {
  shown: LibraryBook[];
  more: number;
} {
  return {
    shown: pile.slice(0, PILE_PREVIEW),
    more: Math.max(0, pile.length - PILE_PREVIEW),
  };
}

/** A library book's fields from a circle's book. */
export function bookFromCircle(
  meta: BookMeta,
  binding: BindingName | null,
): BookInput {
  return {
    title: meta.title,
    author: meta.author,
    ...(meta.isbn ? { isbn: meta.isbn } : {}),
    totalPages: meta.totalPages,
    binding,
  };
}

const byEnd = (a: Session, b: Session) => a.endedAt - b.endedAt;

/** One book's sessions as a log: every session kept, oldest first, rolled up by week and day. */
export function bookLog(
  sessions: Session[],
  timeZone: string,
  place: PagePlace = { pageFloor: 0 },
): MemberLog {
  const sorted = [...sessions].sort(byEnd);
  const weeks: Record<string, WeekRollup> = {};
  const days: Record<string, number> = {};
  for (const s of sorted) {
    const week = isoWeek(s.endedAt, timeZone);
    const rollup = weeks[week] ?? { minutes: 0, pages: 0, sessions: 0 };
    weeks[week] = {
      minutes: rollup.minutes + s.minutes,
      pages: rollup.pages + sessionPages(s),
      sessions: rollup.sessions + 1,
    };
    const date = localDate(s.endedAt, timeZone);
    days[date] = (days[date] ?? 0) + s.minutes;
  }
  return {
    sessions: sorted,
    weeks,
    days,
    pageFloor: place.pageFloor,
    page: bookPage(place, sorted),
  };
}

export interface BookStats {
  page: number;
  progress: number;
  /** Pages per hour; null with no session of 5+ minutes in the last 7 days. */
  speed: number | null;
  wordsPerMinute: number | null;
  /** Pages per day over the last 14 days. */
  pace: number;
  projectedFinish: string | null;
}

export function bookStats(
  totalPages: number,
  sessions: Session[],
  now: number,
  timeZone: string,
  place: PagePlace = { pageFloor: 0 },
): BookStats {
  const page = bookPage(place, sessions);
  const pagesPerHour = speed(sessions, now);
  const pagesPerDay = pace(sessions, now);
  return {
    page,
    progress: progress(page, totalPages),
    speed: pagesPerHour,
    wordsPerMinute: estimatedWpm(pagesPerHour, DEFAULT_WORDS_PER_PAGE),
    pace: pagesPerDay,
    projectedFinish: projectedFinish(
      page,
      pagesPerDay,
      { totalPages },
      now,
      timeZone,
    ),
  };
}

export interface ReadingTotals {
  minutesThisWeek: number;
  streak: number;
  weekly: { week: string; minutes: number }[];
}

/** Your reading across every book in the library. */
export function readingTotals(
  sessions: Session[],
  now: number,
  timeZone: string,
): ReadingTotals {
  const log = bookLog(sessions, timeZone);
  return {
    minutesThisWeek: minutesThisWeek(sessions, now, timeZone),
    streak: streak(log.days, now, timeZone),
    weekly: weeklyMinutes(log.weeks, now, timeZone),
  };
}

const same = (a: Session, b: Session) =>
  a.startPage === b.startPage &&
  a.endPage === b.endPage &&
  a.minutes === b.minutes &&
  a.endedAt === b.endedAt &&
  a.source === b.source;

/**
 * A circle log brought in line with a linked library book's sessions: new ones are logged, edited
 * ones rewritten and missing ones deleted, all by the circle's own write rules. Sessions older than
 * the circle keeps are left out, since the circle has already folded those weeks away. Once the
 * reader has set their page (`place`, 1.1), the circle's page is the library's; until then it is
 * the furthest one the circle holds.
 */
export function syncCircleLog(
  log: MemberLog,
  sessions: Session[],
  now: number,
  timeZone: string,
  place?: PagePlace,
): MemberLog {
  const oldestWeek = oldestRetainedWeek(now, timeZone);
  const wanted = [...sessions]
    .filter(s => isoWeek(s.endedAt, timeZone) >= oldestWeek)
    .sort(byEnd);
  const wantedIds = new Set(wanted.map(s => s.id));
  let result = log;
  for (const s of log.sessions) {
    if (!wantedIds.has(s.id)) result = deleteSession(result, s.id, timeZone);
  }
  for (const s of wanted) {
    const existing = result.sessions.find(e => e.id === s.id);
    if (!existing) result = logSession(result, s, now, timeZone);
    else if (!same(existing, s)) result = editSession(result, s, timeZone);
  }
  if (place?.pageSet === undefined) return result;
  return { ...result, page: bookPage(place, sessions) };
}
