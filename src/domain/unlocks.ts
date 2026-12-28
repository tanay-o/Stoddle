// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Cover unlocks: reading milestones, keyed by (book, read number, milestone), pay Bloom
 * (`./bloom`), and Bloom opens a book's real edition covers, all alike since 1.2. The keys mean
 * back-pay, retries and edits that lower progress never pay twice or take anything away. The
 * random source is a parameter. `TokenGrant` names a milestone; 1.0.0 kept them as tokens.
 */
import { UNLOCK_COST } from './bloom';
import { pickEditions } from './bookLookup';
import type { EditionCover } from './bookLookup';
import type { BloomAction } from './bloom';
import type { BookStatus } from './library';
import { currentPage, streak } from './stats';
import { localDate } from './week';
import type { Session } from './types';

export type QuarterKey = 'q25' | 'q50' | 'q75';
export type MilestoneKey =
  | 'scan'
  | QuarterKey
  | 'finish'
  | `streak:${string}`
  | `meetup:${string}`;

export interface TokenGrant {
  bookId: string;
  readNumber: number;
  milestone: MilestoneKey;
  betterOdds: boolean;
}

const QUARTERS: [QuarterKey, number][] = [
  ['q25', 0.25],
  ['q50', 0.5],
  ['q75', 0.75],
];

/**
 * The progress milestones a read has passed. Quarter marks need the page count; a finished book
 * has passed them all, and the finish.
 */
export function milestonesReached({
  page,
  pageCount,
  finished,
}: {
  page: number;
  pageCount: number | null;
  finished: boolean;
}): MilestoneKey[] {
  const reached: MilestoneKey[] = [];
  if (pageCount && pageCount > 0)
    for (const [key, share] of QUARTERS)
      if (finished || page >= pageCount * share) reached.push(key);
  if (finished) reached.push('finish');
  return reached;
}

/** The tokens a read's progress has earned so far: for back-pay, and after every save. */
export function progressTokens(read: {
  bookId: string;
  readNumber: number;
  page: number;
  pageCount: number | null;
  finished: boolean;
}): TokenGrant[] {
  return milestonesReached(read).map(milestone => ({
    bookId: read.bookId,
    readNumber: read.readNumber,
    milestone,
    betterOdds: milestone === 'finish',
  }));
}

/** Which read of a book this is: one more than its earlier reads. */
export function readNumberOf(
  bookId: string,
  earlierReads: { bookId: string }[],
): number {
  return earlierReads.filter(read => read.bookId === bookId).length + 1;
}

/**
 * What every book has earned on its current read: for back-pay on the first launch and after each
 * save. A re-read counts only its own sessions (those since it started), and a book still waiting
 * to be read has earned nothing.
 */
export function libraryTokens(
  books: {
    id: string;
    status: BookStatus;
    totalPages: number;
    pageFloor: number;
    startedAt: number | null;
  }[],
  sessionsByBook: Record<string, Session[]>,
  earlierReads: { bookId: string }[],
): TokenGrant[] {
  return books.flatMap(book => {
    if (book.status === 'want' || book.status === 'next') return [];
    const readNumber = readNumberOf(book.id, earlierReads);
    const all = sessionsByBook[book.id] ?? [];
    const own =
      readNumber > 1 && book.startedAt !== null
        ? all.filter(s => s.endedAt >= book.startedAt!)
        : all;
    return progressTokens({
      bookId: book.id,
      readNumber,
      page: currentPage(own, readNumber > 1 ? 0 : book.pageFloor),
      pageCount: book.totalPages,
      finished: book.status === 'finished',
    });
  });
}

export type CarouselItem =
  | {
      kind: 'cover';
      /** Stays the same while the carousel's other cards come and go: `c:<cover id>` for an edition. */
      key: string;
      image: string;
      /** Null for "Your cover". */
      coverId: number | null;
      current: boolean;
      /** The front of the reader's own copy (1.2), a 3D book. Its key is always `copy`. */
      copy?: true;
    }
  | { kind: 'binding'; key: 'binding'; current: true };

/** The most editions a book's covers come from. */
export const MAX_EDITIONS = 10;

/** How many locked edition covers a tap on the plus leaves on the phone: the one it opens (1.2). */
export const EDITIONS_AHEAD = 1;

/**
 * A book's locked editions, in the order its carousel and downloads use: at most `MAX_EDITIONS`
 * chosen by `pickEditions` (every unlocked one kept among them), less the unlocked.
 */
export function lockedEditions<E extends EditionCover>(
  editions: E[],
  unlockedCoverIds: Set<number | null>,
  language: string | null,
): E[] {
  const keep = new Set<number>();
  for (const id of unlockedCoverIds) if (id !== null) keep.add(id);
  return pickEditions(editions, { max: MAX_EDITIONS, language, keep }).filter(
    e => !unlockedCoverIds.has(e.coverId),
  );
}

/**
 * The locked editions to download next so `ahead` stay ready (2026-12-16): none while that many
 * are; otherwise the first not yet tried. `ready` are downloaded and differ from the worn cover;
 * `tried` were downloaded or found missing, and are never asked for again.
 */
export function editionsToFetch<E extends { coverId: number }>(
  locked: E[],
  ready: Set<number>,
  tried: Set<number>,
  ahead: number = EDITIONS_AHEAD,
): E[] {
  const have = locked.filter(e => ready.has(e.coverId)).length;
  if (have >= ahead) return [];
  return locked.filter(e => !tried.has(e.coverId)).slice(0, ahead - have);
}

/**
 * The covers a book has (1.2): those opened or kept, in the order they came (`unlocks` come oldest
 * first), then the reader's own copy, then the one it wears now, or its cloth, always last. The book
 * view stacks the first ones on the left. The copy (`copyFront`, for a book with one in 3D) is never
 * among them: it stands by itself between them and the cover the book wears, or is that cover
 * (user, 2026-12-27). An opened edition has the key `c:<cover id>`, so the page can follow it.
 */
export function carouselItems(
  wearing: string | null,
  unlocks: { coverId: number | null; image: string }[],
  copyFront: string | null = null,
): CarouselItem[] {
  type Cover = Extract<CarouselItem, { kind: 'cover' }>;
  let own = 0;
  const all: Cover[] = unlocks.map(u => ({
    kind: 'cover',
    key: u.coverId === null ? `own:${own++}` : `c:${u.coverId}`,
    image: u.image,
    coverId: u.coverId,
    current: wearing !== null && u.image === wearing,
  }));
  /** The one with this picture, kept or not. */
  const of = (image: string, key: string): Cover =>
    all.find(u => u.image === image) ?? {
      kind: 'cover',
      key,
      image,
      coverId: null,
      current: image === wearing,
    };
  const copy: Cover | null = copyFront
    ? { ...of(copyFront, 'copy'), key: 'copy', copy: true }
    : null;
  const worn: CarouselItem =
    wearing === null
      ? { kind: 'binding', key: 'binding', current: true }
      : copy?.current
      ? copy
      : of(wearing, 'worn');
  return [
    ...all.filter(u => u !== worn && !u.current && u.image !== copyFront),
    ...(copy && copy !== worn ? [copy] : []),
    worn,
  ];
}

/** What the phone knows of a book's edition covers: `ready` can be opened, `tried` were asked for. */
export interface CoversAhead {
  ready: Set<number>;
  tried: Set<number>;
}

/**
 * Whether the plus beside a book has a cover to give (1.2): one of its editions is still locked,
 * and its cover is on the phone or was never asked for. Offline-only readers (`lookups` off) have
 * only what is on the phone.
 */
export function coverLeft(
  locked: { coverId: number }[],
  { ready, tried }: CoversAhead,
  lookups = true,
): boolean {
  return locked.some(
    e => ready.has(e.coverId) || (lookups && !tried.has(e.coverId)),
  );
}

/** The cover a tap on the plus opens (1.2): the first locked one on the phone. There is no choice. */
export function coverToOpen<E extends { coverId: number }>(
  locked: E[],
  ready: Set<number>,
): E | null {
  return locked.find(e => ready.has(e.coverId)) ?? null;
}

/** A streak pays on its 7th day, then every 7 more. */
const STREAK_DAYS = 7;

/**
 * The streak milestone a save today has reached, from every session on the phone: on the 7th day
 * of a reading streak, then each 7 more, keyed by today's date so it pays once. Null otherwise.
 */
export function streakMilestone(
  sessions: { endedAt: number; minutes: number }[],
  now: number,
  timeZone: string,
): MilestoneKey | null {
  const today = localDate(now, timeZone);
  const days: Record<string, number> = {};
  for (const s of sessions) {
    const date = localDate(s.endedAt, timeZone);
    days[date] = (days[date] ?? 0) + Math.max(1, s.minutes);
  }
  if (!days[today]) return null;
  const length = streak(days, now, timeZone);
  return length > 0 && length % STREAK_DAYS === 0 ? `streak:${today}` : null;
}

/**
 * Whether a save goes straight to an unlock: it paid this book a reading milestone (a quarter mark
 * or the finish), there is Bloom enough for one unlock, and the book has a cover left to unlock.
 * Streak and meetup Bloom wait. `editions` are those that can still be opened (`coverLeft`).
 */
export function opensToUnlock(
  bookId: string,
  earned: BloomAction[],
  balance: number,
  editions: { coverId: number }[],
  unlockedCoverIds: (number | null)[],
): boolean {
  const reading = earned.some(
    a =>
      a.kind === 'reading' &&
      a.bookId === bookId &&
      (a.milestone === 'finish' || a.milestone.startsWith('q')),
  );
  if (!reading || balance < UNLOCK_COST.normal) return false;
  const unlocked = new Set(unlockedCoverIds);
  return editions.some(e => !unlocked.has(e.coverId));
}
