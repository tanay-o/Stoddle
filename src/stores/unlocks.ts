// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Cover unlocks on this phone: each book's unlocked covers and its edition list. Reading
 * milestones pay Bloom (`./bloom`), and an unlock pays with Bloom. Nothing here is ever sent over
 * the mesh.
 */
import { create } from 'zustand';

import {
  keepCover,
  listEditions,
  listUnlocks,
  spendBloomAndUnlock,
} from '../data/unlocks';
import { bookLookup } from '../data/bookLookup';
import type { CoverUnlock, Edition } from '../data/unlocks';
import { unlockRow } from '../domain/bloom';
import type { BloomAction, BloomRow } from '../domain/bloom';
import type { LibraryBook, StoredRead } from '../domain/library';
import type { Session } from '../domain/types';
import { MAIN_BOOK } from '../domain/circleBooks';
import {
  libraryTokens,
  readNumberOf,
  rollTier,
  streakMilestone,
} from '../domain/unlocks';
import type { BookLink } from '../data/library';
import type { Tier, TokenGrant } from '../domain/unlocks';
import { earningQuiet, useBloom } from './bloom';
import { deviceTimeZone } from './device';
import { services } from './services';

interface UnlocksState {
  unlocks: CoverUnlock[];
  editions: Record<string, Edition[]>;
  loaded: boolean;
  refresh(): Promise<void>;
  /**
   * Pays Bloom for every milestone the library's current reads have passed and not yet been paid
   * for: back-pay on the first launch, then after each save. Returns the milestones newly paid.
   */
  syncProgress(
    books: LibraryBook[],
    sessions: (Session & { bookId: string })[],
    reads: StoredRead[],
    now: number,
  ): Promise<BloomAction[]>;
  /** Bloom for a scan, a streak or a meetup; false when it was already paid. */
  earn(grant: TokenGrant, now: number): Promise<boolean>;
  /**
   * A meetup check-in: Bloom for the circle's main book (or its first book), if it is in the
   * library. False when it was paid already or there is no such book.
   */
  earnMeetup(
    circleId: string,
    eventId: string,
    links: BookLink[],
    reads: { bookId: string }[],
    now: number,
  ): Promise<boolean>;
  /** A save on the 7th day of a reading streak (then every 7 more) pays the book logged. */
  earnStreak(
    bookId: string,
    sessions: { endedAt: number; minutes: number }[],
    reads: { bookId: string }[],
    now: number,
    timeZone: string,
  ): Promise<boolean>;
  /**
   * Unlocks one locked cover: online, its image fetched (or `image`, already on its way since the
   * hold began), the tier rolled, then the Bloom paid and the cover kept, in one transaction.
   * Anything that fails spends nothing. `readNumber` is the book's current read, kept with the
   * cover.
   */
  unlock(
    bookId: string,
    coverId: number,
    random: () => number,
    image?: Promise<string | null>,
    readNumber?: number,
  ): Promise<UnlockResult>;
  /** A tier every unlock gives, from the Debug screen, so each reveal can be checked; null rolls. */
  forcedTier: Tier | null;
  forceTier(tier: Tier | null): void;
  /** Keeps the cover a book wears as "Your cover" before another goes on. */
  keepWorn(bookId: string, image: string): Promise<void>;
  reset(): void;
}

export type UnlockResult =
  | { ok: true; tier: Tier; image: string }
  | { ok: false; reason: 'short' | 'offline' | 'unreachable' | 'taken' };

const EMPTY = { unlocks: [], editions: {}, loaded: false };

const db = () => services().db;

/** A reading milestone, as Bloom pays it. */
const reading = ({
  bookId,
  readNumber,
  milestone,
}: TokenGrant): BloomAction => ({
  kind: 'reading',
  bookId,
  readNumber,
  milestone,
});

export const useUnlocks = create<UnlocksState>()((set, get) => ({
  ...EMPTY,

  async refresh() {
    const database = await db();
    const [unlocks, editions] = await Promise.all([
      listUnlocks(database),
      listEditions(database),
    ]);
    set({ unlocks, editions, loaded: true });
  },

  async syncProgress(books, sessions, reads, now) {
    const byBook: Record<string, Session[]> = {};
    for (const { bookId, ...s } of sessions) (byBook[bookId] ??= []).push(s);
    const grants = libraryTokens(books, byBook, reads);
    const paid = await useBloom.getState().earnAll(grants.map(reading), now);
    await get().refresh();
    return paid;
  },

  async earn(grant, now) {
    return (await useBloom.getState().earn(reading(grant), now)) > 0;
  },

  async earnMeetup(circleId, eventId, links, reads, now) {
    const ofCircle = links.filter(l => l.circleId === circleId);
    const link =
      ofCircle.find(l => l.circleBookId === MAIN_BOOK) ?? ofCircle[0];
    if (!link) return false;
    return get().earn(
      {
        bookId: link.bookId,
        readNumber: readNumberOf(link.bookId, reads),
        milestone: `meetup:${eventId}`,
        betterOdds: false,
      },
      now,
    );
  },

  async earnStreak(bookId, sessions, reads, now, timeZone) {
    const milestone = streakMilestone(sessions, now, timeZone);
    if (!milestone) return false;
    return get().earn(
      {
        bookId,
        readNumber: readNumberOf(bookId, reads),
        milestone,
        betterOdds: false,
      },
      now,
    );
  },

  async unlock(
    bookId,
    coverId,
    random,
    image,
    readNumber = 1,
  ) {
    // The demo's own unlock is free: making the demo never touches your Bloom.
    const free = earningQuiet();
    const cost = (now: number): BloomRow => {
      const row = unlockRow(bookId, coverId, now, deviceTimeZone());
      return free ? { ...row, amount: 0, kind: 'demo' } : row;
    };
    await useBloom.getState().refresh();
    if (useBloom.getState().balance < -cost(Date.now()).amount)
      return { ok: false, reason: 'short' };
    if (get().unlocks.some(u => u.bookId === bookId && u.coverId === coverId))
      return { ok: false, reason: 'taken' };
    const online = await bookLookup()
      .online()
      .catch(() => false);
    if (!online) return { ok: false, reason: 'offline' };
    const picture = await (image ?? bookLookup().cover(coverId)).catch(
      () => null,
    );
    if (!picture) return { ok: false, reason: 'unreachable' };
    const tier = get().forcedTier ?? rollTier(random);
    // In Bloom's write queue: an earning can't land inside this transaction and roll back with it.
    const kept = await useBloom.getState().spend(database =>
      spendBloomAndUnlock(database, {
        bookId,
        coverId,
        tier,
        readNumber,
        image: picture,
        cost: cost(Date.now()),
      }),
    );
    await get().refresh();
    return kept === 'ok'
      ? { ok: true, tier, image: picture }
      : { ok: false, reason: kept };
  },

  async keepWorn(bookId, image) {
    await keepCover(await db(), bookId, image, Date.now());
    await get().refresh();
  },

  forcedTier: null,
  forceTier(tier) {
    set({ forcedTier: tier });
  },

  reset() {
    set(EMPTY);
  },
}));
