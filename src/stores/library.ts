// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The personal library: your books and every session you log, kept on this phone. A book linked
 * to a circle's book also writes its sessions to that circle, so they count there too.
 */
import { AppState } from 'react-native';
import { ulid } from 'ulid';
import { create } from 'zustand';

import { listCircleIds } from '../data/circles';
import { kvGet, kvSet } from '../data/kv';
import {
  deleteBook,
  deleteCover,
  deleteLink,
  deleteLinksForCircle,
  deleteRead,
  importBooks as insertImported,
  deleteSessionRow,
  insertBook,
  listBooks,
  listCovers,
  listRemovedCovers,
  clearAllCoversRemoved,
  clearCoverRemoved,
  markCoverRemoved,
  listDetails,
  listLinks,
  listReads,
  listSessions,
  putCover,
  putDetails,
  putLink,
  insertRead,
  putSession,
  updateBook,
  setOwned as setOwnedRow,
  listPickCovers,
  putPickCover,
  removePicks as removePickRows,
  wearKeptCovers,
} from '../data/library';
import type { BookLink, StoredSession } from '../data/library';
import {
  bookLookup,
  isbnCoversPaused,
  toLookupError,
  watchConnection,
} from '../data/bookLookup';
import type { LookupError } from '../data/bookLookup';
import { putEditions } from '../data/unlocks';
import { ISBN_BATCH_SIZE } from '../domain/bookLookup';
import type { BookDetails } from '../domain/bookLookup';
import type { BusyReason, LookupFailure } from '../domain/lookupErrorText';
import {
  MAIN_BOOK,
  circleBooksFromDoc,
  matchLibraryBook,
  readsCircleBook,
} from '../domain/circleBooks';
import type { CircleBook } from '../domain/circleBooks';
import { CIRCLE_DOC } from '../domain/docs';
import {
  isbnOfImport,
  isPlaceholderTitle,
  libraryBookFromImport,
  planImport,
} from '../domain/importCsv';
import type { ImportContext, ImportedBook } from '../domain/importCsv';
import { pickKey, planPicks, STODDLE_PICKS } from '../domain/picks';
import type { CoverOutcome } from '../domain/coverStatus';
import { reachedGoal } from '../domain/celebrations';
import { listCircleCovers } from '../data/circleCovers';
import { coversAllowed } from '../domain/look';
import { localDate } from '../domain/week';
import {
  bookLog,
  bookFromCircle,
  countedBooks,
  editBook,
  finishBook,
  finishedInYear,
  moveBook,
  restoreRead,
  stopBook,
  syncCircleLog,
  validateLibraryBook,
} from '../domain/library';
import type {
  BookEdit,
  BookEditError,
  BookInput,
  BookInputError,
  BookRead,
  BookStatus,
  FinishAnswers,
  LibraryBook,
  MoveError,
  StoredRead,
} from '../domain/library';
import type { SessionNotes } from '../domain/sessionNotes';
import type { BloomAction } from '../domain/bloom';
import type { Session } from '../domain/types';
import { readOwnCircleLog, updateOwnCircleLog } from './circleLog';
import { meshReady, useIdentity } from './identity';
import { services } from './services';
import { deviceTimeZone } from './stats';
import { celebrate } from './celebrate';
import { earnBloom, useBloom } from './bloom';
import { bloomDone } from './bloomFacts';
import { useUnlocks } from './unlocks';
import { useLists } from './lists';
import { useAppearance } from './appearance';

/** Set once the first 0.9 launch has added each circle's book to the library. */
export const KV_LIBRARY_IMPORTED = 'library_imported';
/** The book Log shows. */
export const KV_LIBRARY_SELECTED = 'library_selected';
/** How many books you mean to finish this year; unset for no goal. */
export const KV_READING_GOAL = 'reading.goal';

/** A session in the library, with its notes; `sessionsOf` leaves the notes out. */
export type LibrarySession = StoredSession;

interface LibraryState {
  books: LibraryBook[];
  sessions: LibrarySession[];
  links: BookLink[];
  /** Earlier reads of every book, oldest first. */
  reads: StoredRead[];
  /** Books to finish a year, or null for no goal. */
  goal: number | null;
  /** Covers from the ISBN lookup, by book id, as `data:` URIs. Kept on this phone only. */
  covers: Record<string, string>;
  /** What Get details found, by book id. Kept on this phone only. */
  details: Record<string, BookDetails>;
  /** How many covers the reader took off on purpose (Settings → Covers). */
  coversTakenOff: number;
  /** Which books' covers the reader took off (Settings → Covers lists them, 2026-12-15). */
  coversTakenOffIds: string[];
  /**
   * What this launch's last cover lookup did for a book still on its binding (2026-12-15): Open
   * Library had none, or couldn't be reached. Settings → Covers says so under the book.
   */
  coverOutcomes: Record<string, CoverOutcome>;
  /** The book Log shows, or null with no book yet. */
  selectedId: string | null;
  loaded: boolean;
  refresh(): Promise<void>;
  select(id: string): void;
  /** Sets the yearly goal, or clears it with null. */
  setGoal(goal: number | null): Promise<void>;
  /** Whether you own a copy of the book (0.11.0). */
  setOwned(id: string, owned: boolean): Promise<void>;
  addBook(
    input: BookInput,
  ): Promise<
    { ok: true; id: string } | { ok: false; errors: BookInputError[] }
  >;
  /**
   * Edits a book's title, author, page count and binding (`editBook`), and its cover: a new
   * image, null to wear the binding again, or left out to keep it. Nothing else changes, and a
   * circle's own book stays as its admins set it.
   */
  editBook(
    id: string,
    edit: BookEdit,
    cover?: string | null,
  ): Promise<{ ok: true } | { ok: false; errors: BookEditError[] }>;
  /** Sets a book's page count, for one that came without it. */
  setPages(id: string, totalPages: number): Promise<void>;
  /** Moves a book to another pile. Reading needs its page count first. */
  move(
    id: string,
    to: BookStatus,
  ): Promise<{ ok: true } | { ok: false; error: MoveError }>;
  /**
   * Finishes a book with your rating and review: it moves to Finished, dated now, or, already
   * there, keeps its date and takes the new answers. An earlier read keeps its own in `book_reads`.
   * Right after a mis-tap off Finished, the earlier finish goes back on the book instead
   * (`restoreRead`), so it never counts twice.
   */
  finish(id: string, answers: FinishAnswers): Promise<void>;
  /**
   * Stops a book (Didn't finish) with why, at the page you reached; already there, it keeps its
   * date and page and takes the new reason.
   */
  stop(id: string, reason: string | null): Promise<void>;
  remove(id: string): Promise<void>;
  /**
   * Looks a book up on Open Library for its publisher, year, subjects and description, and keeps
   * them. Your title, author, pages and cover stay as they are. Call only once the user has agreed.
   * False when Open Library doesn't know the book; throws when it can't be reached.
   */
  fetchDetails(id: string): Promise<boolean>;
  /** The lookup itself, without the progress marks. */
  fetchDetailsNow(id: string): Promise<boolean>;
  /** Books whose details lookup is running now (0.10.0, the book view's details bubble). */
  detailsFetching: Record<string, boolean>;
  /** Books whose last lookup this launch found nothing or failed. */
  detailsFailed: Record<string, boolean>;
  /**
   * Adds the books from an export that aren't here yet (`planImport`), with their earlier reads,
   * and fills in only what books already here lack (2026-12-16), in one go. `filled` is how many
   * books already here gained something.
   */
  importBooks(
    books: ImportedBook[],
  ): Promise<{ added: number; already: number; filled: number }>;
  /**
   * Adds the Stoddle picks that aren't here yet, each on its own shelf (2026-12-03), with any
   * cover already downloaded. They pay no Bloom and no stat counts them: they are examples.
   * `missingCovers` is how many still need `fetchPickCovers`.
   */
  addPicks(): Promise<{
    added: number;
    already: number;
    missingCovers: number;
  }>;
  /** Untouched picks with no cover yet. */
  picksWithoutCover(): LibraryBook[];
  /**
   * Downloads the covers `picksWithoutCover` lacks, one at a time by Open Library cover id, and
   * keeps each for good. Call only once the user has agreed.
   */
  fetchPickCovers(): Promise<{ fetched: number; failed: number }>;
  /**
   * Books with no cover at all, not yet tried in this launch (2026-12-04). Picks are left out
   * (`fetchPickCovers` has those) until their own cover fails to come (2026-12-15).
   */
  booksWithoutCover(): LibraryBook[];
  /**
   * Looks each of `booksWithoutCover` up on Open Library, one at a time, by its ISBN or title and
   * author, and keeps the cover it finds. Never replaces a cover the book already has, even one
   * added while the lookup ran. Each book is tried once per launch, or again when the phone comes
   * back online. A book Open Library refused is marked unreachable and the run goes on, since the
   * next book's cover may come by its ISBN from the covers server (2026-12-15); a busy Open
   * Library, a timeout or no network ends the run and leaves the rest for later. Call only once
   * the user has agreed.
   */
  fetchMissingCovers(): Promise<{ fetched: number; missing: number }>;
  /**
   * Find missing covers (Settings → Covers, 2026-12-05): forgets this launch's tries and looks
   * every coverless book up now. Sends nothing with Internet set to Never, or offline.
   */
  retryMissingCovers(): Promise<CoverRetry>;
  /**
   * Bring back removed covers (2026-12-05): forgets which covers the reader took off, then looks
   * those books up with the rest, as `retryMissingCovers`.
   */
  bringBackCovers(): Promise<CoverRetry>;
  /** Removes the picks the reader hasn't touched; returns how many. */
  removePicks(): Promise<number>;
  /**
   * Imported books with an ISBN and no cover, page count or title yet (a file that gave only the
   * ISBN, 2026-12-15): what Get covers and page counts would look up.
   */
  missingDetails(): LibraryBook[];
  /**
   * Looks each of `missingDetails` up by its ISBN, one at a time, and fills only a page count of
   * 0, a missing cover, an `ISBN 978…` placeholder title and an empty author. Call only once the user has agreed. It waits while the app is in the
   * background, and stops at the first lookup that shows Open Library can't be reached or is
   * busy: `left` books weren't tried, and calling it again goes on with them (2026-12-14).
   */
  fillDetails(
    onProgress?: (done: number, total: number) => void,
  ): Promise<FillResult>;
  /**
   * Starts reading a circle's book: links `bookId` from the library to it, or adds the circle's
   * book to the library first. Your sessions of it go to the circle from then on.
   */
  readCircleBook(
    circleId: string,
    circleBook: CircleBook,
    bookId?: string,
  ): Promise<string>;
  /** Stops writing a library book's sessions to one circle book; the book stays in the library. */
  unlink(circleId: string, circleBookId: string): Promise<void>;
  /** Drops the links to a circle you have left. */
  forgetCircle(circleId: string): Promise<void>;
  /** Back to empty, without touching storage: Reset this phone has just wiped it. */
  forget(): void;
}

const EMPTY = {
  books: [],
  sessions: [],
  links: [],
  reads: [],
  goal: null,
  covers: {},
  details: {},
  coversTakenOff: 0,
  coversTakenOffIds: [],
  coverOutcomes: {},
  selectedId: null,
  loaded: false,
};

/** What Find missing covers did: why it sent nothing, or what it found. */
export type CoverRetry =
  | { kind: 'never' }
  | { kind: 'offline' }
  /** `left`: books still on their binding afterwards, picks included (2026-12-15). */
  | { kind: 'done'; fetched: number; missing: number; left: number };

/** A book whose lookup found nothing is asked again on Shelf after this long (2026-12-05). */
export const COVER_RETRY_MS = 10 * 60 * 1000;

const db = () => services().db;

/** Books whose missing cover was looked for in this launch (2026-12-04), and when. */
const triedCovers = new Map<string, number>();
/**
 * Covers the reader took off on purpose: never fetched back (kept in `covers_removed` since
 * 2026-12-05, read at each refresh).
 */
const takenOffCovers = new Set<string>();
/** What the import fill did: books filled, lookups that failed, and books left for later. */
export interface FillResult {
  filled: number;
  failed: number;
  left: number;
  /** Why it stopped early, when `left` is above 0. */
  stoppedBy?: LookupFailure;
  /** Which limit, when it stopped as busy (2026-12-16). */
  stoppedBusy?: BusyReason;
}

/** Failures that would fail every book after this one too: the fill stops and keeps the rest. */
const STOPS_FILL: ReadonlySet<LookupFailure> = new Set<LookupFailure>([
  'busy',
  'offline',
  'timeout',
  'network',
]);

/** Resolves at once unless the app is in the background, else once it comes back. */
function untilActive(): Promise<void> {
  if (AppState.currentState !== 'background') return Promise.resolve();
  return new Promise(resolve => {
    const listener = AppState.addEventListener('change', state => {
      if (state === 'background') return;
      listener.remove();
      resolve();
    });
  });
}

/** What an import checks a fill against: the reads kept, and the furthest page logged per book. */
export function importContext(state: {
  reads: StoredRead[];
  sessions: { bookId: string; endPage: number }[];
}): ImportContext {
  const pagesRead: Record<string, number> = {};
  for (const s of state.sessions)
    pagesRead[s.bookId] = Math.max(pagesRead[s.bookId] ?? 0, s.endPage);
  return { reads: state.reads, pagesRead };
}

/** Failures that end a cover run: every book after would fail the same way, or make it worse. */
const ENDS_COVER_RUN: ReadonlySet<LookupFailure> = new Set<LookupFailure>([
  'busy',
  'offline',
  'timeout',
]);

/**
 * While a cover sweep leaves books unreachable and the app is open, it runs again after these
 * waits, then every 10 minutes (2026-12-15: a binding is never left without trying).
 */
export const COVER_RETRY_DELAYS_MS = [30_000, 120_000, 300_000, 600_000];
let coverRetryTimer: ReturnType<typeof setTimeout> | null = null;
let coverRetryCount = 0;

/** Stops the cover retries: the app went to the background, and in tests. */
export function stopCoverRetries(): void {
  if (coverRetryTimer) clearTimeout(coverRetryTimer);
  coverRetryTimer = null;
  coverRetryCount = 0;
}

function scheduleCoverRetry(): void {
  if (coverRetryTimer) return;
  const wait =
    COVER_RETRY_DELAYS_MS[
      Math.min(coverRetryCount, COVER_RETRY_DELAYS_MS.length - 1)
    ];
  coverRetryCount++;
  coverRetryTimer = setTimeout(() => {
    coverRetryTimer = null;
    if (AppState.currentState === 'background') return;
    sweepCovers().catch(error => console.warn('[covers]', error));
  }, wait);
}

/** What a cover lookup that failed says on the Covers page: a reached limit names it (2026-12-16). */
function failedOutcome(error: LookupError): CoverOutcome {
  if (error.kind !== 'busy') return 'unreachable';
  if (error.busy === 'isbnLimit') return 'isbnLimited';
  return error.busy === 'limit' ? 'limited' : 'unreachable';
}

const TRIED_AGAIN: ReadonlySet<CoverOutcome | undefined> = new Set<
  CoverOutcome | undefined
>(['unreachable', 'limited', 'isbnLimited']);

/** Books still on their binding because Open Library couldn't be reached, or a limit was. */
function unreachableLeft(): boolean {
  const { books, covers, coverOutcomes } = useLibrary.getState();
  return books.some(
    book => !covers[book.id] && TRIED_AGAIN.has(coverOutcomes[book.id]),
  );
}

/**
 * Covers for the books that have an ISBN, the cheap way (2026-12-16): Open Library is asked
 * about `ISBN_BATCH_SIZE` of them to a request, then each cover is fetched by its cover id, which
 * has no limit. Returns how many it kept; the rest go the usual way, book by book.
 */
async function coversByBatch(
  books: readonly LibraryBook[],
): Promise<number> {
  const isbnOf = (book: LibraryBook) => book.isbn ?? isbnOfImport(book);
  const withIsbn = books.filter(book => isbnOf(book) !== null);
  if (withIsbn.length === 0) return 0;
  let fetched = 0;
  for (let i = 0; i < withIsbn.length; i += ISBN_BATCH_SIZE) {
    const batch = withIsbn.slice(i, i + ISBN_BATCH_SIZE);
    let found;
    try {
      found = await bookLookup().findMany(batch.map(book => isbnOf(book)!));
    } catch (error) {
      // Book by book meets the same failure, and says so on each book.
      console.warn('[covers] batch', error);
      return fetched;
    }
    for (const book of batch) {
      const coverId = found[isbnOf(book)!]?.coverId;
      if (!coverId) continue;
      const image = await bookLookup().cover(coverId);
      if (image && (await keepFoundCover(book.id, image))) {
        triedCovers.set(book.id, Date.now());
        fetched++;
      }
    }
  }
  return fetched;
}

/**
 * Every way a binding gets its cover, in one go (2026-12-15): at launch, when the app comes to
 * the front, when the phone comes back online, and when Shelf opens. Stoddle picks' own covers
 * first, then every other coverless book. Unless Internet is Never or the phone is offline. When
 * Open Library couldn't be reached for some book, it runs again on its own while the app is
 * open, as `COVER_RETRY_DELAYS_MS` says.
 */
export async function sweepCovers(): Promise<void> {
  if (!coversAllowed(useAppearance.getState().internet)) return;
  if (
    !(await bookLookup()
      .online()
      .catch(() => false))
  )
    return;
  const library = useLibrary.getState();
  if (library.picksWithoutCover().length > 0) await library.fetchPickCovers();
  if (useLibrary.getState().booksWithoutCover().length > 0)
    await useLibrary.getState().fetchMissingCovers();
  if (unreachableLeft()) scheduleCoverRetry();
  else stopCoverRetries();
}

/** The import fill is under way: the cover sweep leaves Open Library to it. */
let fillingDetails = false;
let fetchingMissingCovers: Promise<{
  fetched: number;
  missing: number;
}> | null = null;

/**
 * Lets every coverless book be looked for again: when the phone comes back online, and in tests.
 * What the last tries found is forgotten too, until the next try says again.
 */
export function clearCoverTries(): void {
  triedCovers.clear();
  useLibrary.setState({ coverOutcomes: {} });
}

/**
 * Shelf asks again each time it opens (2026-12-05), but not about a book tried less than
 * `COVER_RETRY_MS` ago, so Open Library isn't asked over and over.
 */
export function forgetStaleCoverTries(now: number): void {
  for (const [id, at] of triedCovers) {
    if (now - at >= COVER_RETRY_MS) triedCovers.delete(id);
  }
}

/** Notes what the last cover lookup for a book did, for Settings → Covers. */
function markCover(id: string, outcome: CoverOutcome): void {
  useLibrary.setState(state => ({
    coverOutcomes: { ...state.coverOutcomes, [id]: outcome },
  }));
}

/** Books on their binding, picks included: a binding never counts as done (2026-12-15). */
function bindingsLeft(): number {
  const { books, covers } = useLibrary.getState();
  return books.filter(book => !covers[book.id]).length;
}

/**
 * Looks every coverless book up now, picks included, unless Internet is Never or the phone is
 * offline, and says how many books are still on their binding.
 */
async function retryCovers(): Promise<CoverRetry> {
  if (!coversAllowed(useAppearance.getState().internet))
    return { kind: 'never' };
  if (
    !(await bookLookup()
      .online()
      .catch(() => false))
  )
    return { kind: 'offline' };
  clearCoverTries();
  const library = useLibrary.getState();
  const picks =
    library.picksWithoutCover().length > 0
      ? await library.fetchPickCovers()
      : { fetched: 0 };
  const found = await useLibrary.getState().fetchMissingCovers();
  return {
    kind: 'done',
    fetched: found.fetched + picks.fetched,
    missing: found.missing,
    left: bindingsLeft(),
  };
}

/** Keeps a found cover unless the book is gone or already wears one; true when it was kept. */
async function keepFoundCover(id: string, image: string): Promise<boolean> {
  const state = useLibrary.getState();
  if (!state.books.some(b => b.id === id) || state.covers[id]) return false;
  await putCover(await db(), id, image);
  useLibrary.setState(now => ({ covers: { ...now.covers, [id]: image } }));
  return true;
}

/** The reading milestones the last refresh paid, for a save that should go straight to its unlock. */
let lastEarned: BloomAction[] = [];

/** The reading milestones the last library refresh paid Bloom for. */
export function lastEarnedReading(): BloomAction[] {
  return lastEarned;
}

/** The book a session list is for, oldest first. */
export const sessionsOf = (
  sessions: LibrarySession[],
  bookId: string,
): Session[] =>
  sessions
    .filter(s => s.bookId === bookId)
    .map(s => ({
      id: s.id,
      startPage: s.startPage,
      endPage: s.endPage,
      minutes: s.minutes,
      endedAt: s.endedAt,
      source: s.source,
    }));

export function linksOf(links: BookLink[], bookId: string): BookLink[] {
  return links.filter(link => link.bookId === bookId);
}

function pickSelected(
  books: LibraryBook[],
  wanted: string | null,
): string | null {
  if (wanted && books.some(b => b.id === wanted)) return wanted;
  return books.find(b => b.status === 'reading')?.id ?? books[0]?.id ?? null;
}

function saveSelected(id: string | null): void {
  db()
    .then(d => kvSet(d, KV_LIBRARY_SELECTED, id ?? ''))
    .catch(error => console.warn('[library]', error));
}

async function newBook(input: BookInput, pageFloor = 0): Promise<LibraryBook> {
  const book: LibraryBook = {
    id: ulid(Date.now(), Math.random), // React Native has no crypto source for the default
    isbn: input.isbn ?? null,
    title: input.title.trim(),
    author: input.author.trim(),
    totalPages: input.totalPages,
    binding: input.binding ?? null,
    status: input.status ?? 'reading',
    addedAt: Date.now(),
    finishedAt: null,
    pageFloor,
    startedAt: (input.status ?? 'reading') === 'reading' ? Date.now() : null,
    rating: null,
    review: null,
    stoppedPage: null,
    dnfReason: null,
    importKey: null,
  };
  const database = await db();
  await insertBook(database, book);
  if (input.cover) await putCover(database, book.id, input.cover);
  return book;
}

/** The page you have reached in a book. */
/** The page a book's log has reached. */
export function pageOf(book: LibraryBook): number {
  return bookLog(
    sessionsOf(useLibrary.getState().sessions, book.id),
    deviceTimeZone(),
    book.pageFloor,
  ).page;
}

/** Saves the read a move takes the book off, then the book. */
async function saveMove(moved: {
  book: LibraryBook;
  previousRead: BookRead | null;
}): Promise<void> {
  const database = await db();
  if (moved.previousRead)
    await insertRead(database, moved.book.id, moved.previousRead);
  await updateBook(database, moved.book);
  await useLibrary.getState().refresh();
}

export const useLibrary = create<LibraryState>()((set, get) => ({
  ...EMPTY,

  async refresh() {
    const database = await db();
    // A picture the phone already holds always replaces a binding (2026-12-15).
    await wearKeptCovers(database).catch(error =>
      console.warn('[covers]', error),
    );
    const [
      books,
      sessions,
      links,
      reads,
      covers,
      details,
      saved,
      goal,
      removed,
    ] = await Promise.all([
      listBooks(database),
      listSessions(database),
      listLinks(database),
      listReads(database),
      listCovers(database),
      listDetails(database),
      kvGet(database, KV_LIBRARY_SELECTED),
      kvGet(database, KV_READING_GOAL),
      listRemovedCovers(database),
    ]);
    takenOffCovers.clear();
    for (const id of removed) takenOffCovers.add(id);
    set(state => ({
      books,
      sessions,
      links,
      reads,
      goal: goal ? Number(goal) || null : null,
      covers,
      details,
      coversTakenOff: removed.size,
      coversTakenOffIds: [...removed],
      selectedId: pickSelected(books, state.selectedId ?? saved),
      loaded: true,
    }));
    // Bloom first: the welcome and the move from unlock tokens the first time, and the one-time
    // actions already done. Then any milestone the reads have passed: back-pay on the first launch
    // after the update, then whatever the last save crossed. Never in the way of the library.
    try {
      await useBloom
        .getState()
        .start(Date.now(), deviceTimeZone(), await bloomDone());
    } catch (error) {
      console.warn('[bloom]', error);
    }
    try {
      lastEarned = await useUnlocks
        .getState()
        .syncProgress(countedBooks(books), sessions, reads, Date.now());
    } catch (error) {
      console.warn('[unlocks]', error);
    }
  },

  select(id) {
    set({ selectedId: id });
    saveSelected(id);
  },

  async setOwned(id, owned) {
    await setOwnedRow(await db(), id, owned);
    set(state => ({
      books: state.books.map(b => (b.id === id ? { ...b, owned } : b)),
    }));
  },

  async setGoal(goal) {
    const value =
      goal !== null && Number.isInteger(goal) && goal > 0 ? goal : null;
    await kvSet(
      await db(),
      KV_READING_GOAL,
      value === null ? '' : String(value),
    );
    set({ goal: value });
  },

  async addBook(input) {
    const errors = validateLibraryBook(input);
    if (errors.length > 0) return { ok: false, errors };
    const book = await newBook(input);
    await get().refresh();
    // An ISBN only ever comes from the camera: the scan pays Bloom for this book.
    if (book.isbn)
      await useUnlocks
        .getState()
        .earn(
          {
            bookId: book.id,
            readNumber: 1,
            milestone: 'scan',
            betterOdds: false,
          },
          Date.now(),
        )
        .catch(error => console.warn('[unlocks]', error));
    get().select(book.id);
    celebrate('bookAdded');
    return { ok: true, id: book.id };
  },

  async editBook(id, changes, cover) {
    const book = get().books.find(b => b.id === id);
    if (!book) return { ok: true };
    const result = editBook(book, changes, pageOf(book));
    if (!result.ok) return result;
    const database = await db();
    await updateBook(database, result.book);
    if (cover === null) {
      await deleteCover(database, id);
      // Taken off on purpose: never looked for again (2026-12-05), until a cover is set.
      await markCoverRemoved(database, id);
      takenOffCovers.add(id);
    } else if (cover !== undefined) {
      await putCover(database, id, cover);
      await clearCoverRemoved(database, id);
      takenOffCovers.delete(id);
    }
    await get().refresh();
    return { ok: true };
  },

  async setPages(id, totalPages) {
    const book = get().books.find(b => b.id === id);
    if (!book || !Number.isInteger(totalPages) || totalPages <= 0) return;
    await updateBook(await db(), { ...book, totalPages });
    await get().refresh();
  },

  async move(id, to) {
    const book = get().books.find(b => b.id === id);
    if (!book) return { ok: true };
    const result = moveBook(book, to, Date.now(), pageOf(book));
    if (!result.ok) return result;
    await saveMove(result);
    return { ok: true };
  },

  async finish(id, answers) {
    let book = get().books.find(b => b.id === id);
    if (!book) return;
    const back = restoreRead(
      book,
      get().reads.filter(read => read.bookId === id),
      sessionsOf(get().sessions, id),
    );
    if (back) {
      const database = await db();
      if (back.previousRead) await insertRead(database, id, back.previousRead);
      await deleteRead(database, id, back.restored.finishedAt);
      book = back.book;
    }
    const before = finishedThisYear();
    await saveMove(finishBook(book, answers, Date.now(), pageOf(book)));
    celebrate(
      reachedGoal(before, finishedThisYear(), get().goal) ? 'goal' : 'finished',
    );
    // A rating or a review pays once per read: the read just finished is the book's latest.
    if (answers.rating !== null || (answers.review ?? '').trim() !== '')
      await earnBloom({
        kind: 'rate',
        bookId: id,
        readNumber: Math.max(
          1,
          get().reads.filter(read => read.bookId === id).length,
        ),
      });
  },

  async stop(id, reason) {
    const book = get().books.find(b => b.id === id);
    if (book) await saveMove(stopBook(book, reason, Date.now(), pageOf(book)));
  },

  async importBooks(imported) {
    const plan = planImport(get().books, imported, importContext(get()));
    const made = plan.add.map(book =>
      libraryBookFromImport(book, ulid(Date.now(), Math.random)),
    );
    const added = await insertImported(
      await db(),
      made.map(m => m.book),
      made.flatMap(m => m.reads),
      plan.fills,
    );
    await get().refresh();
    if (added.length > 0) celebrate('bookAdded');
    // A book read before pays 1 Bloom, up to 50 an import.
    const batchId = ulid(Date.now(), Math.random);
    await useBloom
      .getState()
      .earnAll(added.map(bookId => ({ kind: 'import', batchId, bookId })))
      .catch(error => console.warn('[bloom]', error));
    return {
      added: added.length,
      already: plan.already + made.length - added.length,
      filled: plan.fills.length,
    };
  },

  async addPicks() {
    const plan = planPicks(get().books, STODDLE_PICKS, Date.now(), () =>
      ulid(Date.now(), Math.random),
    );
    const database = await db();
    const added = new Set(
      await insertImported(
        database,
        plan.add.map(a => a.book),
        [],
      ),
    );
    // A cover downloaded before (the picks were removed and added again) isn't fetched twice.
    const cached = await listPickCovers(database);
    for (const { book, coverId } of plan.add) {
      const image = cached.get(coverId);
      if (added.has(book.id) && image) await putCover(database, book.id, image);
    }
    await get().refresh();
    if (added.size > 0) celebrate('bookAdded');
    return {
      added: added.size,
      already: plan.already + plan.add.length - added.size,
      missingCovers: get().picksWithoutCover().length,
    };
  },

  picksWithoutCover() {
    const { books, covers } = get();
    return books.filter(book => book.pick && !covers[book.id]);
  },

  async fetchPickCovers() {
    const coverIds = new Map(
      STODDLE_PICKS.map(pick => [pickKey(pick), pick.coverId]),
    );
    let fetched = 0;
    let failed = 0;
    const database = await db();
    for (const book of get().picksWithoutCover()) {
      const coverId = book.importKey ? coverIds.get(book.importKey) : undefined;
      if (coverId === undefined) continue;
      try {
        const image =
          (await listPickCovers(database)).get(coverId) ??
          (await bookLookup().cover(coverId));
        if (!image) {
          failed++;
          markCover(book.id, 'unreachable');
          continue;
        }
        await putPickCover(database, coverId, image);
        // The pick may have been removed while the cover came; the cover is kept all the same.
        if (!get().books.some(b => b.id === book.id)) continue;
        await putCover(database, book.id, image);
        set(state => ({ covers: { ...state.covers, [book.id]: image } }));
        fetched++;
      } catch (error) {
        console.warn('[picks]', error);
        failed++;
        markCover(book.id, 'unreachable');
      }
    }
    return { fetched, failed };
  },

  booksWithoutCover() {
    const { books, covers, coverOutcomes } = get();
    return books.filter(
      book =>
        // A pick whose own cover didn't come is looked up like any other book (2026-12-15).
        (!book.pick || coverOutcomes[book.id] !== undefined) &&
        !covers[book.id] &&
        !triedCovers.has(book.id) &&
        !takenOffCovers.has(book.id),
    );
  },

  fetchMissingCovers() {
    // The import fill gets the same covers; asking twice would only make Open Library busy.
    if (fillingDetails) return Promise.resolve({ fetched: 0, missing: 0 });
    // One run at a time: Shelf, coming back online and the foreground can all ask together.
    fetchingMissingCovers ??= (async () => {
      const todo = get().booksWithoutCover();
      let fetched = await coversByBatch(todo);
      let missing = 0;
      for (const book of todo) {
        if (get().covers[book.id]) continue;
        // Its cover waits on the ISBN covers limit, and the search found none: not again yet.
        if (get().coverOutcomes[book.id] === 'isbnLimited' && isbnCoversPaused())
          continue;
        let image: string | null;
        try {
          image = await bookLookup().coverFor(
            {
              isbn: book.isbn ?? isbnOfImport(book),
              title: book.title,
              author: book.author,
            },
            { background: true },
          );
        } catch (error) {
          console.warn('[covers]', error);
          const failure = toLookupError(error);
          markCover(book.id, failedOutcome(failure));
          // Only covers by ISBN are held: the search goes on for the books after (2026-12-16).
          if (failure.busy === 'isbnLimit') continue;
          // Busy, too slow or no network would fail the rest too: they wait for the next try.
          if (ENDS_COVER_RUN.has(failure.kind)) break;
          continue;
        }
        triedCovers.set(book.id, Date.now());
        if (image && (await keepFoundCover(book.id, image))) fetched++;
        else if (!image) {
          missing++;
          markCover(book.id, 'notFound');
        }
      }
      return { fetched, missing };
    })().finally(() => {
      fetchingMissingCovers = null;
    });
    return fetchingMissingCovers;
  },

  retryMissingCovers() {
    return retryCovers();
  },

  async bringBackCovers() {
    await clearAllCoversRemoved(await db());
    takenOffCovers.clear();
    set({ coversTakenOff: 0, coversTakenOffIds: [] });
    return retryCovers();
  },

  async removePicks() {
    const removed = await removePickRows(await db());
    await get().refresh();
    await useLists.getState().refresh();
    return removed;
  },

  missingDetails() {
    const { books, covers } = get();
    return books.filter(
      book =>
        isbnOfImport(book) &&
        (book.totalPages === 0 ||
          !covers[book.id] ||
          isPlaceholderTitle(book.title)),
    );
  },

  async fillDetails(onProgress) {
    const todo = get().missingDetails();
    let filled = 0;
    let failed = 0;
    const database = await db();
    fillingDetails = true;
    try {
      // ISBN_BATCH_SIZE books to a request (2026-12-16): a big import asks a twentieth as often.
      for (let start = 0; start < todo.length; start += ISBN_BATCH_SIZE) {
        const batch = todo.slice(start, start + ISBN_BATCH_SIZE);
        // Backgrounded, the phone suspends the app and every lookup would time out: wait instead.
        await untilActive();
        let found;
        try {
          found = await bookLookup().findMany(
            batch.map(book => isbnOfImport(book)!),
          );
        } catch (error) {
          const failure = toLookupError(error);
          if (STOPS_FILL.has(failure.kind)) {
            await get().refresh();
            return {
              filled,
              failed,
              left: todo.length - start,
              stoppedBy: failure.kind,
              ...(failure.kind === 'busy' ? { stoppedBusy: failure.busy } : {}),
            };
          }
          failed += batch.length;
          onProgress?.(start + batch.length, todo.length);
          continue;
        }
        for (const wanted of batch) {
          const hit = found[isbnOfImport(wanted)!];
          // Read the book again: it may have changed while the lookup ran.
          const book = get().books.find(b => b.id === wanted.id);
          if (hit && book) {
            let changed = false;
            // A file that gave only the ISBN (2026-12-15): the title and author come from Open
            // Library. A title or author the reader has is never replaced.
            const named = isPlaceholderTitle(book.title) && hit.title !== '';
            const authored = book.author === '' && hit.author !== '';
            if (
              (book.totalPages === 0 && hit.totalPages) ||
              named ||
              authored
            ) {
              await updateBook(database, {
                ...book,
                title: named ? hit.title : book.title,
                author: authored ? hit.author : book.author,
                totalPages:
                  book.totalPages === 0 && hit.totalPages
                    ? hit.totalPages
                    : book.totalPages,
              });
              changed = true;
            }
            // The cover by its id: Open Library sets no limit on those.
            if (hit.coverId && !get().covers[book.id]) {
              const cover = await bookLookup().cover(hit.coverId);
              if (cover && !get().covers[book.id]) {
                await putCover(database, book.id, cover);
                changed = true;
              }
            }
            if (changed) filled++;
          }
        }
        onProgress?.(start + batch.length, todo.length);
        await get().refresh();
      }
      await get().refresh();
      return { filled, failed, left: 0 };
    } finally {
      fillingDetails = false;
    }
  },

  async remove(id) {
    await deleteBook(await db(), id);
    await get().refresh();
    // It came off every list too.
    await useLists.getState().refresh();
  },

  detailsFetching: {},
  detailsFailed: {},

  async fetchDetails(id) {
    const mark = (fetching: boolean, failed?: boolean) =>
      set(state => ({
        detailsFetching: { ...state.detailsFetching, [id]: fetching },
        ...(failed === undefined
          ? {}
          : { detailsFailed: { ...state.detailsFailed, [id]: failed } }),
      }));
    mark(true);
    try {
      const found = await get().fetchDetailsNow(id);
      mark(false, !found);
      return found;
    } catch (error) {
      mark(false, true);
      throw error;
    }
  },

  async fetchDetailsNow(id) {
    const book = get().books.find(b => b.id === id);
    if (!book) return false;
    const query = {
      isbn: book.isbn ?? isbnOfImport(book),
      title: book.title,
      author: book.author,
    };
    // The editions list comes with the details, in the same allowed lookup. Losing it only
    // leaves the old list (or no locked cards) in place.
    const [found, editions] = await Promise.all([
      bookLookup().details(query),
      Promise.resolve()
        .then(() => bookLookup().editions(query))
        .catch(() => null),
    ]);
    if (editions && editions.length > 0 && get().books.some(b => b.id === id)) {
      await putEditions(await db(), id, editions, Date.now());
      await useUnlocks.getState().refresh();
    }
    // A book with no cover gets the work's, or else its first edition's, in the same lookup.
    const coverId = found?.coverId ?? editions?.[0]?.coverId ?? null;
    if (coverId && !get().covers[id]) {
      const image = await Promise.resolve()
        .then(() => bookLookup().cover(coverId))
        .catch(() => null);
      if (image) await keepFoundCover(id, image);
    }
    if (!found) return false;
    // The book may have been removed while the lookup ran.
    if (!get().books.some(b => b.id === id)) return false;
    const details: BookDetails = {
      publisher: found.publisher,
      published: found.published,
      subjects: found.subjects,
      description: found.description,
      fetchedAt: Date.now(),
    };
    await putDetails(await db(), id, details);
    set(state => ({ details: { ...state.details, [id]: details } }));
    return true;
  },

  async readCircleBook(circleId, circleBook, bookId) {
    const id =
      bookId ??
      (await newBook(bookFromCircle(circleBook.book, circleBook.binding))).id;
    const database = await db();
    await putLink(database, {
      bookId: id,
      circleId,
      circleBookId: circleBook.id,
    });
    // The circle's cover comes with it, when the library book has none (2026-12-05).
    const circleCover = (await listCircleCovers(database, circleId))[
      circleBook.id
    ];
    if (circleCover && !get().covers[id] && !takenOffCovers.has(id))
      await putCover(database, id, circleCover.image);
    await get().refresh();
    // A book you read in a circle is on Reading now, wherever it sat in the library before. A
    // move keeps its dates, rating and stops; one with no page count stays put until it has one.
    const linked = get().books.find(b => b.id === id);
    if (linked && linked.status !== 'reading')
      await get()
        .move(id, 'reading')
        .catch(error => console.warn('[library]', error));
    get().select(id);
    await syncBook(id);
    return id;
  },

  async unlink(circleId, circleBookId) {
    await deleteLink(await db(), circleId, circleBookId);
    await get().refresh();
  },

  async forgetCircle(circleId) {
    await deleteLinksForCircle(await db(), circleId);
    await get().refresh();
  },

  forget() {
    set(EMPTY);
    useUnlocks.getState().reset();
  },
}));

/** How many books you have finished this calendar year, in your time zone. */
function finishedThisYear(): number {
  const { books, reads } = useLibrary.getState();
  const timeZone = deviceTimeZone();
  const year = Number(localDate(Date.now(), timeZone).slice(0, 4));
  return finishedInYear(books, reads, year, timeZone);
}

/**
 * Brings every circle a book is linked to in line with its sessions. A circle that can't be
 * written now (sync not running, say) catches up the next time the book is synced.
 */
export async function syncBook(bookId: string): Promise<void> {
  const { links, sessions } = useLibrary.getState();
  const mine = sessionsOf(sessions, bookId);
  const targets = linksOf(links, bookId);
  if (targets.length === 0) return;
  await meshReady();
  const results = await Promise.allSettled(
    targets.map(link =>
      updateOwnCircleLog(link.circleId, link.circleBookId, log =>
        syncCircleLog(log, mine, Date.now(), deviceTimeZone()),
      ),
    ),
  );
  for (const result of results) {
    if (result.status === 'rejected')
      console.warn('[library] circle not synced', result.reason);
  }
}

/** Syncs every linked book; run once sync is up, so missed writes catch up. */
export async function syncAllBooks(): Promise<void> {
  const ids = new Set(useLibrary.getState().links.map(link => link.bookId));
  for (const id of ids) await syncBook(id);
}

/**
 * A session saved on this phone, then sent to the book's circles without its notes. Notes left
 * out keep the ones the session already has.
 */
export async function saveSession(
  bookId: string,
  session: Session,
  notes?: SessionNotes,
  timedMinutes = 0,
): Promise<void> {
  await putSession(await db(), bookId, session, notes);
  await useLibrary.getState().refresh();
  // Keyed by the session: editing it later pays nothing more.
  await earnBloom({ kind: 'log', sessionId: session.id });
  if (timedMinutes > 0)
    await earnBloom({
      kind: 'timed',
      sessionId: session.id,
      minutes: timedMinutes,
    });
  // The 7th day of a reading streak (then every 7 more) pays the book logged today.
  const { sessions, reads } = useLibrary.getState();
  await useUnlocks
    .getState()
    .earnStreak(bookId, sessions, reads, Date.now(), deviceTimeZone())
    .catch(error => console.warn('[unlocks]', error));
  await syncBook(bookId);
}

export async function deleteSession(
  bookId: string,
  sessionId: string,
): Promise<void> {
  await deleteSessionRow(await db(), sessionId);
  await useLibrary.getState().refresh();
  await syncBook(bookId);
}

/**
 * The first 0.9 launch: each circle's main book joins the library, linked, with the sessions
 * this phone has logged in it. Circles whose book hasn't synced yet are left for the next launch.
 * Returns the circles imported, by id.
 */
export async function importCircleBooks(): Promise<string[]> {
  const database = await db();
  const raw = await kvGet(database, KV_LIBRARY_IMPORTED);
  const done = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
  const { mesh } = services();
  const imported: string[] = [];
  const linked = new Set(
    (await listLinks(database)).map(l => `${l.circleId}/${l.circleBookId}`),
  );
  for (const circleId of await listCircleIds(database)) {
    if (done.has(circleId)) continue;
    if (linked.has(`${circleId}/${MAIN_BOOK}`)) {
      done.add(circleId);
      continue;
    }
    const main = circleBooksFromDoc(
      await mesh.docJson(circleId, CIRCLE_DOC).catch(() => null),
    ).find(b => b.id === MAIN_BOOK);
    if (!main) continue;
    const log = await readOwnCircleLog(circleId, MAIN_BOOK).catch(() => null);
    const book = await newBook(
      bookFromCircle(main.book, main.binding),
      log?.pageFloor ?? 0,
    );
    for (const session of log?.sessions ?? [])
      await putSession(database, book.id, session);
    await putLink(database, {
      bookId: book.id,
      circleId,
      circleBookId: MAIN_BOOK,
    });
    done.add(circleId);
    imported.push(circleId);
  }
  await kvSet(database, KV_LIBRARY_IMPORTED, JSON.stringify([...done]));
  await useLibrary.getState().refresh();
  return imported;
}

/**
 * Every circle book you read (you have logged in it, or have a page in it) is in the library and
 * on Reading now: a book read in a circle but missing from Log, from an older version or another
 * path, joins it, linked, with your sessions. A library book of the same title and pages is used
 * rather than a second copy. Returns how many books joined.
 */
export async function adoptCircleReading(): Promise<number> {
  const database = await db();
  const { mesh } = services();
  let adopted = 0;
  for (const circleId of await listCircleIds(database)) {
    const books = circleBooksFromDoc(
      await mesh.docJson(circleId, CIRCLE_DOC).catch(() => null),
    );
    for (const circleBook of books) {
      const { links, books: library } = useLibrary.getState();
      if (
        links.some(
          l => l.circleId === circleId && l.circleBookId === circleBook.id,
        )
      )
        continue;
      const log = await readOwnCircleLog(circleId, circleBook.id).catch(
        () => null,
      );
      if (!readsCircleBook(log)) continue;
      const match = matchLibraryBook(library, links, circleId, circleBook.book);
      let bookId = match?.id;
      if (!bookId) {
        const book = await newBook(
          bookFromCircle(circleBook.book, circleBook.binding),
          log?.pageFloor ?? 0,
        );
        for (const session of log?.sessions ?? [])
          await putSession(database, book.id, session);
        bookId = book.id;
      }
      await useLibrary.getState().readCircleBook(circleId, circleBook, bookId);
      adopted++;
    }
  }
  return adopted;
}

/** Marks a circle as already in the library, so the 0.8 import leaves it alone. */
export async function markCircleImported(circleId: string): Promise<void> {
  const database = await db();
  const raw = await kvGet(database, KV_LIBRARY_IMPORTED);
  const done = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
  done.add(circleId);
  await kvSet(database, KV_LIBRARY_IMPORTED, JSON.stringify([...done]));
}

/**
 * Books with no cover look for one at launch (2026-12-15), when the phone comes back online, and
 * when the app comes to the front (2026-12-04), unless Internet is Never (2026-12-05: Ask Each
 * Time too). See `sweepCovers`.
 */
export function attachMissingCovers(): () => void {
  const fetchIfAllowed = () => {
    sweepCovers().catch(error => console.warn('[covers]', error));
  };
  let offline = false;
  const stopConnection = watchConnection(now => {
    if (now === 'offline') {
      offline = true;
    } else if (now !== 'unknown' && offline) {
      offline = false;
      clearCoverTries();
      fetchIfAllowed();
    }
  });
  const appState = AppState.addEventListener('change', state => {
    if (state === 'active') fetchIfAllowed();
    else if (state === 'background') stopCoverRetries();
  });
  // At every launch too (2026-12-15), not only when the app comes back to the front: once the
  // library has loaded, so it knows which books are on their binding.
  let stopLoaded: (() => void) | null = null;
  if (useLibrary.getState().loaded) fetchIfAllowed();
  else
    stopLoaded = useLibrary.subscribe(state => {
      if (!state.loaded) return;
      stopLoaded?.();
      stopLoaded = null;
      fetchIfAllowed();
    });
  return () => {
    stopConnection();
    appState.remove();
    stopLoaded?.();
    stopCoverRetries();
  };
}

/** Loads the library, and once sync is up imports 0.8 circles and catches circles up. */
export function attachLibrary(): void {
  useLibrary
    .getState()
    .refresh()
    .catch(error => console.warn('[library]', error));
  useIdentity.subscribe((state, previous) => {
    if (state.phase === 'onboarding' && previous.phase !== 'onboarding')
      useLibrary.getState().forget();
    if (state.meshStatus === 'running' && previous.meshStatus !== 'running') {
      importCircleBooks()
        .then(adoptCircleReading)
        .then(syncAllBooks)
        .catch(error => console.warn('[library]', error));
    }
  });
}
