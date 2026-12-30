// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Search (F25, 1.2): Open Library's answers to one search, five books at a time, each with its
 * cover, and twenty at most until the reader asks for more. Call `search` only once the reader has agreed: that yes covers its further pages, covers
 * and descriptions. Everything here is let go when Search closes; only a book you add is kept.
 */
import { create } from 'zustand';

import { bookLookup, toLookupError } from '../data/bookLookup';
import type { LookupError } from '../data/bookLookup';
import type { SearchHit } from '../domain/bookLookup';
import { PAGES_A_TAP, addHits, hitKey, isLastPage } from '../domain/bookSearch';
import { coversAllowed } from '../domain/look';
import type { LibraryHit } from '../domain/otherLibraries';
import { useAppearance } from './appearance';
import { othersAllowed } from './otherLibraries';

/** A description: on its way, failed, or what Open Library has (null for none). */
export type About = 'loading' | 'failed' | { text: string | null };

interface BookSearchState {
  /** The words asked for, or null before the first search. */
  asked: string | null;
  hits: SearchHit[];
  /** What the libraries after Open Library know (2026-12-30), less what is listed already. */
  others: LibraryHit[];
  /** Whether they were asked for this search. */
  asking: 'no' | 'loading' | 'done' | 'failed';
  /** By `hitKey`: the cover as a `data:` URI, or null once there is none to show. */
  covers: Record<string, string | null>;
  about: Record<string, About>;
  loading: boolean;
  /** Why the last page didn't come, or null. What is listed stays. */
  error: LookupError | null;
  /** No more pages to ask for. */
  done: boolean;
  /** Twenty more are listed: the next come only when the reader asks (`showMore`). */
  waits: boolean;
  /** Books Open Library has beyond the ones listed when `done`. */
  cut: boolean;
  search(query: string): Promise<void>;
  /** The next five, as the list nears its end. Waits for `retry` after a failure. */
  more(): Promise<void>;
  /** Show more was tapped: twenty more, five at a time. */
  showMore(): Promise<void>;
  retry(): Promise<void>;
  /** Look in other libraries was tapped; it also runs by itself when Open Library found nothing. */
  lookElsewhere(): Promise<void>;
  describe(key: string): Promise<void>;
  /** Search closed, or its words were cleared. */
  leave(): void;
}

const EMPTY = {
  asked: null,
  hits: [],
  others: [],
  asking: 'no' as const,
  covers: {},
  about: {},
  loading: false,
  error: null,
  done: false,
  waits: false,
  cut: false,
};

/** A result by its key, whichever library it came from. */
export const findHit = (
  { hits, others }: Pick<BookSearchState, 'hits' | 'others'>,
  key: string,
): SearchHit | LibraryHit | undefined =>
  [...hits, ...others].find(hit => hitKey(hit) === key);

/** Changes with every search, so an answer to an old one is dropped. */
let run = 0;
/** The last page that came. */
let page = 0;
/** The page the list stops at until Show more is tapped. */
let stopAt = PAGES_A_TAP;
/**
 * The end was reached while a page was loading. The list says so once a height, and the
 * placeholders are as tall as the books that take their place, so it wouldn't say it again.
 */
let wanted = false;

export const useBookSearch = create<BookSearchState>()((set, get) => {
  const allowed = () => coversAllowed(useAppearance.getState().internet);

  function getCover(hit: SearchHit, mine: number): void {
    const key = hitKey(hit);
    const keep = (image: string | null) => {
      if (run === mine)
        set(state => ({ covers: { ...state.covers, [key]: image } }));
    };
    // By its number, which Open Library doesn't limit; by the ISBN typed only when it has none.
    const ask = hit.coverId
      ? bookLookup().cover(hit.coverId)
      : hit.coverHash
      ? bookLookup().elsewhereCover(hit.coverHash)
      : hit.isbn
      ? bookLookup().coverByIsbn(hit.isbn)
      : Promise.resolve(null);
    ask.then(keep).catch(error => {
      console.warn('[search]', error);
      keep(null);
    });
  }

  async function load(): Promise<void> {
    const { asked, loading, done, waits } = get();
    if (asked === null || loading || done || waits || !allowed()) return;
    const mine = run;
    wanted = false;
    set({ loading: true, error: null });
    try {
      // A page of only books already listed shows nothing new: the next one is asked for at once.
      for (;;) {
        const got = await bookLookup().searchPage(asked, page + 1);
        if (run !== mine) return;
        page += 1;
        const before = get().hits;
        const hits = addHits(before, got.hits);
        const last = isLastPage(page, got.hits.length, got.total);
        const fresh = hits.slice(before.length);
        const waiting = !last && page >= stopAt;
        if (fresh.length === 0 && !last && !waiting && allowed()) continue;
        set({
          hits,
          loading: false,
          done: last,
          waits: waiting,
          cut: last && got.hits.length > 0 && got.total > hits.length,
        });
        fresh.forEach(hit => getCover(hit, mine));
        if (last && hits.length === 0) await lookElsewhere();
        else if (wanted) await load();
        return;
      }
    } catch (error) {
      if (run === mine) set({ loading: false, error: toLookupError(error) });
    }
  }

  async function lookElsewhere(): Promise<void> {
    const { asked, asking } = get();
    if (asked === null || asking === 'loading' || asking === 'done') return;
    if (!othersAllowed()) return;
    const mine = run;
    set({ asking: 'loading' });
    try {
      const found = await bookLookup().searchElsewhere(asked);
      if (run !== mine) return;
      const listed = new Set(get().hits.map(hitKey));
      const others = addHits([], found).filter(
        hit => !listed.has(hitKey(hit)),
      ) as LibraryHit[];
      set({ others, asking: 'done' });
      others.forEach(hit => getCover(hit, mine));
    } catch (error) {
      console.warn('[search]', error);
      if (run === mine) set({ asking: 'failed' });
    }
  }

  return {
    ...EMPTY,
    lookElsewhere,

    async search(query) {
      run += 1;
      page = 0;
      stopAt = PAGES_A_TAP;
      set({ ...EMPTY, asked: query.trim() });
      await load();
    },

    async more() {
      if (get().loading) wanted = true;
      else if (get().error === null) await load();
    },

    async showMore() {
      if (!get().waits) return;
      stopAt += PAGES_A_TAP;
      set({ waits: false });
      await load();
    },

    retry: load,

    async describe(key) {
      const hit = findHit(get(), key);
      const now = get().about[key];
      if (!hit || (now !== undefined && now !== 'failed') || !allowed()) return;
      const mine = run;
      const say = (about: About) => {
        if (run === mine)
          set(state => ({ about: { ...state.about, [key]: about } }));
      };
      if (!hit.workId) {
        say({ text: null });
        return;
      }
      say('loading');
      try {
        say({ text: await bookLookup().description(hit.workId) });
      } catch (error) {
        console.warn('[search]', error);
        say('failed');
      }
    },

    leave() {
      run += 1;
      page = 0;
      set(EMPTY);
    },
  };
});
