// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Two copies of one book made into one (1.1). `planMerge` works out everything first: the copy
 * that stays and what it gains, every read, the sessions logged twice, and the Bloom rewards the
 * merged book must never be paid for again. Nothing is written here, and nothing is chosen
 * between: only the book becomes one. Both copies' ratings, reviews, quotes and words stay.
 */
import { demoRow, reasonKey } from './bloom';
import type { BloomAction, BloomRow } from './bloom';
import { isPlaceholderTitle } from './importCsv';
import { joinCopies } from './joined';
import { bookPage, furthestLogged } from './library';
import type { BookRead, BookStatus, LibraryBook, StoredRead } from './library';
import { hasNotes } from './sessionNotes';
import type { SessionNotes } from './sessionNotes';
import type { Session } from './types';
import { libraryTokens, readNumberOf } from './unlocks';
import { localDate } from './week';

export type MergeSession = Session & { bookId: string; notes: SessionNotes };

/** What the merge looks at, from the whole library: it picks out the two books' own. */
export interface MergeContext {
  sessions: MergeSession[];
  reads: StoredRead[];
  /** Books with an open loan. */
  onLoan: ReadonlySet<string>;
}

export interface MergePlan {
  keepId: string;
  dropId: string;
  /** The copy that stays, with what it gained. */
  book: LibraryBook;
  /** Every earlier read of both, in place of the ones they had. */
  reads: BookRead[];
  /** Sessions the other copy already has, which go. */
  dropSessions: string[];
  /** Rows of 0 Bloom: what either copy was paid for is never paid again. */
  settled: BloomRow[];
  /**
   * The book wears the going copy's cover: that one is the edition with an ISBN, and the staying
   * one has none or is a Stoddle pick (user's decision 2026-12-26). The other cover is kept.
   */
  wearsDropped: boolean;
}

/** The pile a merged book is on: the first of these either copy is on. */
const PILE_ORDER: readonly BookStatus[] = [
  'reading',
  'finished',
  'dnf',
  'next',
  'want',
];

/** The copy that stays first: on loan, else with more sessions, else the older one. */
export function mergeOrder(
  a: LibraryBook,
  b: LibraryBook,
  { sessions, onLoan }: Pick<MergeContext, 'sessions' | 'onLoan'>,
): [LibraryBook, LibraryBook] {
  const count = (id: string) => sessions.filter(s => s.bookId === id).length;
  const aFirst =
    Number(onLoan.has(a.id)) - Number(onLoan.has(b.id)) ||
    count(a.id) - count(b.id) ||
    b.addedAt - a.addedAt ||
    (a.id < b.id ? 1 : -1);
  return aFirst > 0 ? [a, b] : [b, a];
}

const differ = <T>(a: T | null, b: T | null): boolean =>
  a !== null && b !== null && a !== b;

/** The page count the merged book has: the scanned copy's first, never below a page logged. */
export function mergedPages(
  keep: LibraryBook,
  drop: LibraryBook,
  sessions: MergeSession[],
): number {
  const scannedFirst =
    keep.isbn === null && drop.isbn !== null ? [drop, keep] : [keep, drop];
  const pages = scannedFirst.find(b => b.totalPages > 0)?.totalPages ?? 0;
  // Not known yet stays so: a page logged isn't the book's last.
  return pages === 0
    ? 0
    : Math.max(
        pages,
        ...[keep, drop].map(b =>
          furthestLogged(
            b,
            sessions.filter(s => s.bookId === b.id),
          ),
        ),
      );
}

const isDone = (status: BookStatus) =>
  status === 'finished' || status === 'dnf';

/** The read a copy on Finished or Didn't finish holds, or null without a date. */
function readOf(book: LibraryBook): BookRead | null {
  if (!isDone(book.status) || book.finishedAt === null) return null;
  const stopped = book.status === 'dnf';
  return {
    startedAt: book.startedAt,
    finishedAt: book.finishedAt,
    stoppedPage: stopped ? book.stoppedPage : null,
    rating: book.rating,
    review: book.review,
    reason: stopped ? book.dnfReason : null,
  };
}

const earliest = (a: number | null, b: number | null): number | null =>
  a === null ? b : b === null ? a : Math.min(a, b);

/** One finish seen twice: the same day and the same end, with nothing said that differs. */
function sameRead(a: BookRead, b: BookRead, timeZone: string): boolean {
  return (
    localDate(a.finishedAt, timeZone) === localDate(b.finishedAt, timeZone) &&
    (a.stoppedPage === null) === (b.stoppedPage === null) &&
    !differ(a.rating, b.rating) &&
    !differ(a.review, b.review) &&
    !differ(a.reason, b.reason)
  );
}

/**
 * Every read once, each with what either copy knew of it. `finished_at` names a read, so no two
 * share one, nor the latest finish's (`latest`).
 */
function mergeReads(
  reads: BookRead[],
  latest: number | null,
  timeZone: string,
): BookRead[] {
  const out: BookRead[] = [];
  for (const read of reads) {
    const at = out.findIndex(r => sameRead(r, read, timeZone));
    if (at >= 0) {
      const had = out[at]!;
      out[at] = {
        ...had,
        startedAt: earliest(had.startedAt, read.startedAt),
        stoppedPage: had.stoppedPage ?? read.stoppedPage,
        rating: had.rating ?? read.rating,
        review: had.review ?? read.review,
        reason: had.reason ?? read.reason,
      };
      continue;
    }
    let finishedAt = read.finishedAt;
    while (finishedAt === latest || out.some(r => r.finishedAt === finishedAt))
      finishedAt--;
    out.push({ ...read, finishedAt });
  }
  return out.sort((a, b) => a.finishedAt - b.finishedAt);
}

const notesText = (notes: SessionNotes) =>
  JSON.stringify([
    notes.chapter,
    notes.feeling,
    notes.note,
    notes.quote,
    notes.quotePage,
  ]);

/** The sessions both copies have: the same pages, minutes and time, unless each has notes of its own. */
function twiceLogged(keep: MergeSession[], drop: MergeSession[]): string[] {
  const left = [...keep];
  const gone: string[] = [];
  for (const s of drop) {
    const at = left.findIndex(
      k =>
        k.endedAt === s.endedAt &&
        k.startPage === s.startPage &&
        k.endPage === s.endPage &&
        k.minutes === s.minutes &&
        (!hasNotes(k.notes) ||
          !hasNotes(s.notes) ||
          notesText(k.notes) === notesText(s.notes)),
    );
    if (at < 0) continue;
    const [k] = left.splice(at, 1);
    gone.push(hasNotes(k!.notes) ? s.id : k!.id);
  }
  return gone;
}

/**
 * What either copy was paid for, as rows of 0 Bloom for the merged book: the marks its reading has
 * passed, its rating, and the scan, streaks and meetups in the ledger.
 */
function settle(
  book: LibraryBook,
  dropId: string,
  sessions: MergeSession[],
  reads: BookRead[],
  ledger: BloomRow[],
  now: number,
  timeZone: string,
): BloomRow[] {
  const stored = reads.map(() => ({ bookId: book.id }));
  const actions: BloomAction[] = libraryTokens(
    [book],
    { [book.id]: sessions },
    stored,
  ).map(({ bookId, readNumber, milestone }) => ({
    kind: 'reading',
    bookId,
    readNumber,
    milestone,
  }));
  const readNumber = readNumberOf(book.id, stored);
  for (const { key } of ledger) {
    const [kind, id, , ...rest] = key.split(':');
    const milestone = rest.join(':');
    if (
      kind === 'read' &&
      (id === book.id || id === dropId) &&
      /^(scan$|streak:|meetup:)/.test(milestone)
    )
      actions.push({
        kind: 'reading',
        bookId: book.id,
        readNumber,
        milestone: milestone as Extract<
          BloomAction,
          { kind: 'reading' }
        >['milestone'],
      });
  }
  if (
    ledger.some(
      r => r.key === `photos:${book.id}` || r.key === `photos:${dropId}`,
    )
  )
    actions.push({ kind: 'photos', bookId: book.id });
  // `finish` counts a rating by the earlier reads.
  if (isDone(book.status) && (book.rating !== null || book.review !== null))
    actions.push({
      kind: 'rate',
      bookId: book.id,
      readNumber: Math.max(1, reads.length),
    });
  const day = localDate(now, timeZone);
  const keys = new Set(ledger.map(r => r.key));
  return actions.flatMap(action => {
    const key = reasonKey(action, day);
    if (keys.has(key)) return [];
    keys.add(key);
    return [demoRow(action, now, timeZone)];
  });
}

/**
 * The rating and review the merged book shows, and nothing of the other's lost. The latest read's
 * come first. The other copy's fill what is missing, unless they stay with a read of their own
 * (`held`). With no read to hold them, what differs is added to the review, named by its stars.
 */
function mergeAnswers(
  current: LibraryBook,
  past: LibraryBook,
  held: boolean,
): Pick<LibraryBook, 'rating' | 'review'> {
  const { rating, review } = current;
  // A finished read keeps to what was said of it; a book being read shows its last rating.
  if (held && isDone(current.status)) return { rating, review };
  const mine = { rating: rating ?? past.rating, review: review ?? past.review };
  if (held) return mine;
  const stars = differ(mine.rating, past.rating)
    ? `${past.rating} ${past.rating === 1 ? 'star' : 'stars'}`
    : null;
  const words = differ(mine.review, past.review) ? past.review : null;
  const extra = [stars, words].filter(Boolean).join(': ');
  if (extra !== '')
    mine.review = [mine.review, extra].filter(Boolean).join('\n\n');
  return mine;
}

/** Merges two copies of one book. */
export function planMerge(
  a: LibraryBook,
  b: LibraryBook,
  context: MergeContext & { ledger: BloomRow[] },
  now: number,
  timeZone: string,
): MergePlan {
  const [keep, drop] = mergeOrder(a, b, context);
  const sessionsFor = (id: string) =>
    context.sessions.filter(s => s.bookId === id);
  const mine = sessionsFor(keep.id);
  const theirs = sessionsFor(drop.id);
  const dropSessions = twiceLogged(mine, theirs);
  const gone = new Set(dropSessions);
  const sessions = [...mine, ...theirs].filter(s => !gone.has(s.id));

  // The copy whose pile wins gives the dates. On the same pile, the later finish is the latest read.
  const byPile =
    PILE_ORDER.indexOf(keep.status) - PILE_ORDER.indexOf(drop.status);
  const current =
    byPile < 0 ||
    (byPile === 0 &&
      (!isDone(keep.status) ||
        (keep.finishedAt ?? -Infinity) >= (drop.finishedAt ?? -Infinity)))
      ? keep
      : drop;
  const past = current === keep ? drop : keep;

  const latest = readOf(current);
  const pastRead = readOf(past);
  // Both finished that day and nothing said of it differs: one finish. Else the other is a read
  // of its own, with its own rating and review.
  const oneFinish =
    latest !== null &&
    pastRead !== null &&
    current.status === past.status &&
    sameRead(latest, pastRead, timeZone);
  // An earlier read that is the current finish seen twice is that finish.
  const reads = mergeReads(
    [
      ...context.reads
        .filter(r => r.bookId === keep.id || r.bookId === drop.id)
        .map(({ bookId: _, ...read }) => read),
      ...(pastRead && !oneFinish ? [pastRead] : []),
    ].filter(read => !latest || !sameRead(read, latest, timeZone)),
    latest?.finishedAt ?? null,
    timeZone,
  );

  // The other's rating is safe in a read: its own finish, or an earlier one it was carried from.
  const held =
    !oneFinish &&
    (pastRead !== null ||
      reads.some(r => r.rating === past.rating && r.review === past.review));
  const shareStart = oneFinish || !isDone(past.status);
  const totalPages = mergedPages(keep, drop, context.sessions);
  const book: LibraryBook = {
    ...keep,
    title: isPlaceholderTitle(keep.title) ? drop.title : keep.title,
    author: keep.author === '' ? drop.author : keep.author,
    ...joinCopies(keep, drop, now),
    totalPages,
    binding: keep.binding ?? drop.binding,
    status: current.status,
    addedAt: Math.min(keep.addedAt, drop.addedAt),
    startedAt: shareStart
      ? earliest(current.startedAt, past.startedAt)
      : current.startedAt,
    finishedAt: current.finishedAt,
    stoppedPage: current.stoppedPage ?? (oneFinish ? past.stoppedPage : null),
    dnfReason: current.dnfReason ?? (oneFinish ? past.dnfReason : null),
    ...mergeAnswers(current, past, held),
    pageFloor: Math.max(keep.pageFloor, drop.pageFloor),
    importKey: keep.importKey ?? drop.importKey,
    owned: Boolean(keep.owned || drop.owned),
    olWork: keep.olWork ?? drop.olWork ?? null,
  };
  delete book.pick;
  if (book.olWork === null) delete book.olWork;

  // Your page stays the furthest of the two. A read already finished says nothing of the page you
  // are on in this one.
  const pageIn = (copy: LibraryBook) => bookPage(copy, sessionsFor(copy.id));
  const page =
    current.status !== 'finished' && past.status === 'finished'
      ? pageIn(current)
      : Math.max(pageIn(current), pageIn(past));
  if (bookPage(book, sessions) !== page) {
    book.pageSet = page;
    book.pageSetAt = now;
  }

  return {
    keepId: keep.id,
    dropId: drop.id,
    book,
    reads,
    dropSessions,
    wearsDropped:
      drop.isbn !== null && !drop.pick && (keep.isbn === null || !!keep.pick),
    settled: settle(
      book,
      drop.id,
      sessions,
      reads,
      context.ledger,
      now,
      timeZone,
    ),
  };
}
