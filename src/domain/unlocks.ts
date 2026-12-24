// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Cover unlocks: reading milestones, keyed by (book, read number, milestone), pay Bloom
 * (`./bloom`), and Bloom unlocks a book's real edition covers with a random rarity. The keys mean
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

export type Tier = 'common' | 'uncommon' | 'rare' | 'legendary';
export const TIERS: Tier[] = ['common', 'uncommon', 'rare', 'legendary'];

export const TIER_NAMES: Record<Tier, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  legendary: 'Legendary',
};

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

/** The chance of each rarity when a cover is unlocked. */
export const TIER_ODDS: Record<Tier, number> = {
  common: 0.5,
  uncommon: 0.3,
  rare: 0.15,
  legendary: 0.05,
};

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

/** The rarity of one unlock, from `random()` in [0, 1). */
export function rollTier(random: () => number): Tier {
  const r = random();
  let edge = 0;
  for (const tier of TIERS) {
    edge += TIER_ODDS[tier];
    if (r < edge) return tier;
  }
  return 'legendary';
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
      tier: Tier | null;
      coverId: number | null;
      current: boolean;
    }
  | { kind: 'binding'; key: 'binding'; current: true }
  /** The one sealed card on the right that opens the cover pull, while any downloaded edition is locked. */
  | { kind: 'pull'; key: 'pull'; lockedCount: number }
  /**
   * The dotted Find more covers box (2026-12-16): in the pull card's place while no locked
   * edition is downloaded but some may be. `toFind` is how many a tap downloads.
   */
  | { kind: 'find'; key: 'find'; toFind: number };

/** The most editions a book's carousel and cover pull choose from. */
export const MAX_EDITIONS = 10;

/** How many locked edition covers each book keeps downloaded, ready to open (2026-12-16). */
export const EDITIONS_AHEAD = 3;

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
 * The big cover's carousel. Every cover already unlocked sits on the left, in the order it was
 * unlocked (`unlocks` come oldest first); the cover the book wears now (or its cloth) sits in the
 * middle; while any downloaded edition is still locked, one sealed pull card sits on the right
 * (0.10.0: the locked editions themselves are chosen from on the cover pull screen, not listed
 * here). With none downloaded but some not yet tried, the Find more covers box sits there instead
 * (2026-12-16). An unlocked edition has the key `c:<cover id>`, so the carousel can follow it.
 */
export function carouselItems(
  wearing: string | null,
  unlocks: { coverId: number | null; tier: Tier | null; image: string }[],
  editions: { coverId: number; year: number | null }[],
  ahead: { ready: Set<number>; tried: Set<number> } = {
    ready: new Set(),
    tried: new Set(),
  },
): CarouselItem[] {
  let own = 0;
  const unlocked: Extract<CarouselItem, { kind: 'cover' }>[] = unlocks.map(
    u => ({
      kind: 'cover',
      key: u.coverId === null ? `own:${own++}` : `c:${u.coverId}`,
      image: u.image,
      tier: u.coverId === null ? null : u.tier,
      coverId: u.coverId,
      current: wearing !== null && u.image === wearing,
    }),
  );
  const wornAt = unlocked.findIndex(u => u.current);
  const worn: CarouselItem =
    wornAt >= 0
      ? unlocked[wornAt]!
      : wearing === null
      ? { kind: 'binding', key: 'binding', current: true }
      : {
          kind: 'cover',
          key: 'worn',
          image: wearing,
          tier: null,
          coverId: null,
          current: true,
        };
  const left = unlocked.filter((_, i) => i !== wornAt);
  const done = new Set(
    unlocks.filter(u => u.coverId !== null).map(u => u.coverId),
  );
  const locked = editions.filter(e => !done.has(e.coverId));
  const lockedCount = locked.filter(e => ahead.ready.has(e.coverId)).length;
  const toFind = Math.min(
    EDITIONS_AHEAD,
    locked.filter(e => !ahead.tried.has(e.coverId)).length,
  );
  const pull: CarouselItem[] =
    lockedCount > 0
      ? [{ kind: 'pull', key: 'pull', lockedCount }]
      : toFind > 0
      ? [{ kind: 'find', key: 'find', toFind }]
      : [];
  return [...left, worn, ...pull];
}

/** How many edition posters a cover pull offers (2026-12-16: was five). */
export const PULL_POSTERS = 3;

/**
 * One poster on the cover pull. An edition poster shows its year, pages and the rarity it opens as:
 * `roll` is the random draw that rarity came from, so the unlock can be given the same draw and
 * open exactly what the poster promised. The team poster is a place kept for a cover the Stoddle
 * team makes; it shows "Coming soon" and can't be picked yet.
 */
export type PullChoice =
  | {
      kind: 'edition';
      key: string;
      coverId: number;
      year: number | null;
      pages: number | null;
      /** What the edition says about itself, when it does (0.11.0). */
      publisher: string | null;
      /** An Open Library language code, like `eng`. */
      language: string | null;
      isbn: string | null;
      tier: Tier;
      roll: number;
    }
  | { kind: 'team'; key: 'team' };

/**
 * The posters of a cover pull: up to `PULL_POSTERS` locked editions chosen at random (no repeats),
 * each with its rarity drawn now, then the team poster. Nothing locked, no posters. Only editions
 * whose cover the phone holds are passed in (2026-12-16), so opening one sends nothing.
 */
export function pullChoices(
  locked: {
    coverId: number;
    year: number | null;
    pages?: number;
    publisher?: string;
    language?: string;
    isbn?: string;
  }[],
  random: () => number,
  max: number = PULL_POSTERS,
): PullChoice[] {
  if (locked.length === 0) return [];
  const pool = [...locked];
  const picked: PullChoice[] = [];
  while (pool.length > 0 && picked.length < max) {
    const at = Math.min(pool.length - 1, Math.floor(random() * pool.length));
    const [edition] = pool.splice(at, 1);
    const roll = random();
    picked.push({
      kind: 'edition',
      key: `c:${edition!.coverId}`,
      coverId: edition!.coverId,
      year: edition!.year,
      pages: edition!.pages ?? null,
      publisher: edition!.publisher ?? null,
      language: edition!.language ?? null,
      isbn: edition!.isbn ?? null,
      tier: rollTier(() => roll),
      roll,
    });
  }
  return [...picked, { kind: 'team', key: 'team' }];
}

/** Where the carousel opens: on the cover the book wears. */
export function carouselStart(items: CarouselItem[]): number {
  return Math.max(
    0,
    items.findIndex(i => i.kind !== 'pull' && i.kind !== 'find' && i.current),
  );
}

/**
 * The lines under the carousel: which edition is in the middle (with its tier once unlocked), what
 * an unlock costs in Bloom, or that none are left to unlock.
 */
export function carouselCaption(
  index: number,
  count: number,
  tier: Tier | null,
  anyLocked: boolean,
): { line: string; waiting: string | null } {
  const line = `Edition ${index + 1} of ${count}${
    tier ? ` · ${TIER_NAMES[tier]}` : ''
  }`;
  if (!anyLocked)
    return {
      line,
      waiting: count > 1 ? "You've opened every cover" : null,
    };
  return {
    line,
    waiting: `Open for ${UNLOCK_COST.normal} Bloom`,
  };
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
 * Streak and meetup Bloom wait. `editions` are those whose cover the phone holds (2026-12-16).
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
