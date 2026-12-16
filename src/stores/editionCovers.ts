// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Locked edition covers downloaded ahead of an unlock (2026-12-16, user's decisions). Only when the
 * reader taps a book's Find more covers box: that book's next `EDITIONS_AHEAD` locked editions'
 * covers download, one at a time, by Open Library cover id through `src/data/bookLookup.ts`, and
 * stay on the phone. Nothing downloads on its own, for any book. The cover pull then offers only
 * covers that are there, and opening one sends nothing. Never while Internet is Never. A cover
 * Open Library has no picture for is marked and the next edition is tried; a download too slow is
 * left for the next tap.
 */
import { create } from 'zustand';

import { bookLookup, toLookupError } from '../data/bookLookup';
import { markEditionMissing, putEditionImage } from '../data/unlocks';
import { MAX_FAILED_COVERS, openLibraryLanguage } from '../domain/bookLookup';
import { coversAllowed } from '../domain/look';
import { editionsToFetch, lockedEditions } from '../domain/unlocks';
import type { Edition } from '../data/unlocks';
import { useAppearance } from './appearance';
import { deviceLocale } from './device';
import { dressBindings, useLibrary } from './library';
import { services } from './services';
import { useUnlocks } from './unlocks';

/**
 * How a book's download went: `done` when it has covers ready, `none` when Open Library has no
 * more for it, `off` under Internet Never, `offline`, `busy` (a limit), or `failed` (too slow, or
 * out of reach).
 */
export type FindResult =
  | 'done'
  | 'none'
  | 'off'
  | 'offline'
  | 'busy'
  | 'failed';

interface EditionCoversState {
  /** Books whose edition covers download now, and how far along: the box's bar and the gem. */
  finding: Record<string, { done: number; total: number }>;
  /** The reader tapped Find more covers: this book's covers download. */
  findMore(bookId: string): Promise<FindResult>;
  reset(): void;
}

export const useEditionCovers = create<EditionCoversState>()(set => ({
  finding: {},
  findMore: findMore,
  reset() {
    set({ finding: {} });
  },
}));

const db = () => services().db;

/** Books waiting to download, first first. */
const waiting: string[] = [];
/** Who waits on each book's result: a Find more covers tap. */
const waiters = new Map<string, ((result: FindResult) => void)[]>();
let running: Promise<void> | null = null;

/** Tests start with nothing queued. */
export function resetEditionCovers(): void {
  waiting.splice(0);
  waiters.clear();
  running = null;
  useEditionCovers.getState().reset();
}

function setFinding(
  bookId: string,
  step: { done: number; total: number } | null,
) {
  useEditionCovers.setState(state => {
    const finding = { ...state.finding };
    if (step) finding[bookId] = step;
    else delete finding[bookId];
    return { finding };
  });
}

function settle(bookId: string, result: FindResult): void {
  for (const resolve of waiters.get(bookId) ?? []) resolve(result);
  waiters.delete(bookId);
}

/** The editions of `bookId` to download next, less those `skip` names. */
function toFetch(bookId: string, skip: Set<number>): Edition[] {
  const { editions, unlocks, ahead } = useUnlocks.getState();
  const list = editions[bookId];
  if (!list) return [];
  const unlocked = new Set(
    unlocks.filter(u => u.bookId === bookId).map(u => u.coverId),
  );
  const locked = lockedEditions(
    list,
    unlocked,
    openLibraryLanguage(deviceLocale()),
  );
  const tried = new Set([...ahead.downloaded, ...ahead.missing, ...skip]);
  return editionsToFetch(locked, new Set(ahead.ready[bookId] ?? []), tried);
}

function readyCount(bookId: string): number {
  return useUnlocks.getState().ahead.ready[bookId]?.length ?? 0;
}

/** Downloads one book's covers until `EDITIONS_AHEAD` are ready or none are left to try. */
async function fetchBook(bookId: string): Promise<FindResult> {
  const lookup = bookLookup();
  const skip = new Set<number>();
  let failures = 0;
  let done = 0;
  let total = toFetch(bookId, skip).length;
  try {
    for (;;) {
      const edition = toFetch(bookId, skip)[0];
      if (!edition) break;
      total = Math.max(total, done + toFetch(bookId, skip).length);
      setFinding(bookId, { done, total });
      skip.add(edition.coverId);
      try {
        const image = await lookup.cover(edition.coverId);
        const database = await db();
        if (image) await putEditionImage(database, edition.coverId, image);
        else await markEditionMissing(database, edition.coverId, Date.now());
      } catch (error) {
        const failure = toLookupError(error);
        if (failure.kind === 'offline') return 'offline';
        if (failure.kind === 'busy') return 'busy';
        if (++failures >= MAX_FAILED_COVERS) return 'failed';
        continue;
      }
      done++;
      await useUnlocks.getState().refresh();
    }
  } finally {
    setFinding(bookId, null);
  }
  // A book still on its binding wears one of them (a binding is the last option).
  // The worn one is then no longer offered.
  if (done > 0 && (await dressBindings()) > 0)
    await useUnlocks.getState().refresh();
  if (readyCount(bookId) > 0) return 'done';
  return failures > 0 ? 'failed' : 'none';
}

function run(): void {
  running ??= (async () => {
    try {
      while (waiting.length > 0) {
        const bookId = waiting.shift()!;
        let result: FindResult;
        try {
          result = useLibrary.getState().books.some(b => b.id === bookId)
            ? await fetchBook(bookId)
            : 'none';
        } catch (error) {
          console.warn('[editions]', error);
          result = 'failed';
        }
        settle(bookId, result);
      }
    } finally {
      running = null;
    }
  })();
}

async function findMore(bookId: string): Promise<FindResult> {
  if (!coversAllowed(useAppearance.getState().internet)) return 'off';
  if (
    !(await bookLookup()
      .online()
      .catch(() => false))
  )
    return 'offline';
  // No editions list yet: it comes with the book's details, in the same allowed lookup.
  if (!useUnlocks.getState().editions[bookId])
    await useLibrary
      .getState()
      .fetchDetails(bookId)
      .catch(() => false);
  if (toFetch(bookId, new Set()).length === 0)
    return readyCount(bookId) > 0 ? 'done' : 'none';
  setFinding(bookId, { done: 0, total: toFetch(bookId, new Set()).length });
  const result = new Promise<FindResult>(resolve => {
    waiters.set(bookId, [...(waiters.get(bookId) ?? []), resolve]);
  });
  // In turn, after any other book tapped before it.
  if (!waiting.includes(bookId)) waiting.push(bookId);
  run();
  return result;
}

/** Resolves once nothing downloads: tests. */
export function editionsIdle(): Promise<void> {
  return running ?? Promise.resolve();
}
