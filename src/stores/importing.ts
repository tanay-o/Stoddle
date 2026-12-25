// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * An import's covers on their way (1.1, user's design 2026-12-20): which ones Shelf shows, which
 * come after, and when each came, for the Importing page and Shelf's line. The downloading itself
 * is the library's one cover run; this only watches it. A book counts once it has been tried,
 * cover or not, so one Open Library has nothing for never holds the page up.
 */
import { create } from 'zustand';

import { shownOnShelf } from '../domain/coverStatus';
import { streamBooks } from '../domain/coverStream';
import type { LibraryBook } from '../domain/library';
import { awaitsCover } from '../domain/picks';
import { useLibrary } from './library';

export interface Importing {
  /** Books Shelf shows that had no cover when it began. */
  shelf: readonly string[];
  /** Every other book without one. */
  rest: readonly string[];
  /** Books tried so far. */
  tried: ReadonlySet<string>;
  /** When each was tried, oldest first. */
  finishes: readonly number[];
  /** When something last came, or it began, or the app came back: a long gap means a hold-up. */
  movedAt: number;
}

interface ImportingState {
  now: Importing | null;
  /** The Importing page is on screen. */
  open: boolean;
  /**
   * Starts getting what an import lacks; with `details`, page counts and titles too. False when
   * Shelf has every cover already, so there is nothing to wait for.
   */
  begin(details: boolean): boolean;
  show(): void;
  close(): void;
  /** Back from off screen, where an iPhone pauses: the wait and the pace start again. */
  resume(): void;
}

const left = (ids: readonly string[], tried: ReadonlySet<string>) =>
  ids.filter(id => !tried.has(id)).length;

/** How far Shelf's covers and the others are. */
export function importCounts(now: Importing) {
  const shelfLeft = left(now.shelf, now.tried);
  return {
    shelfDone: now.shelf.length - shelfLeft,
    shelfTotal: now.shelf.length,
    ready: shelfLeft === 0,
    restLeft: left(now.rest, now.tried),
  };
}

let stopWatching: (() => void) | null = null;

export const useImporting = create<ImportingState>()((set, get) => {
  /** Notes every book tried since the last look; ends once all are and the page is closed. */
  function look(): void {
    const { now, open } = get();
    if (!now) return;
    const { books, covers, coverOutcomes } = useLibrary.getState();
    const here = new Set(books.map(book => book.id));
    const came = [...now.shelf, ...now.rest].filter(
      id =>
        !now.tried.has(id) &&
        (covers[id] || coverOutcomes[id] || !here.has(id)),
    );
    if (came.length > 0) {
      const at = Date.now();
      const tried = new Set([...now.tried, ...came]);
      set({
        now: {
          ...now,
          tried,
          finishes: [...now.finishes, ...came.map(() => at)],
          movedAt: at,
        },
      });
    }
    const { tried } = get().now ?? now;
    if (!open && tried.size === now.shelf.length + now.rest.length) end();
  }

  function end(): void {
    stopWatching?.();
    stopWatching = null;
    set({ now: null, open: false });
  }

  return {
    now: null,
    open: false,

    begin(details) {
      end();
      const { books, covers, coverOutcomes } = useLibrary.getState();
      const coverless = books.filter(
        book => !covers[book.id] && !coverOutcomes[book.id],
      );
      const onShelf = new Set(shownOnShelf(books).map(book => book.id));
      // Every Stoddle pick is waited for: none shows before its cover is here (1.2).
      const waits = (b: LibraryBook) =>
        onShelf.has(b.id) || awaitsCover(b, covers);
      const shelf = coverless.filter(waits).map(b => b.id);
      const rest = coverless.filter(b => !waits(b)).map(b => b.id);
      if (coverless.length > 0) {
        set({
          now: {
            shelf,
            rest,
            tried: new Set(),
            finishes: [],
            movedAt: Date.now(),
          },
          open: shelf.length > 0,
        });
        stopWatching = useLibrary.subscribe(look);
      }
      useLibrary
        .getState()
        .startImport(
          streamBooks(books).map(book => book.id),
          details,
        )
        .catch(error => console.warn('[import]', error));
      return shelf.length > 0;
    },

    show: () => {
      if (get().now) set({ open: true });
    },

    close() {
      set({ open: false });
      look();
    },

    resume: () =>
      set(({ now }) => ({
        now: now && { ...now, finishes: [], movedAt: Date.now() },
      })),
  };
});
