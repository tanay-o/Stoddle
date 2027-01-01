// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The personal library: your books and every session you log, kept on this phone. A book linked
 * to a circle's book also writes its sessions to that circle, so they count there too.
 */
import { AppState } from 'react-native';
import { ulid } from 'ulid';
import { useMemo } from 'react';
import { create } from 'zustand';

import { listCircleIds } from '../data/circles';
import { kvGet, kvSet } from '../data/kv';
import {
  deleteBook,
  deleteLink,
  deleteLinksForCircle,
  deleteRead,
  importBooks as insertImported,
  deleteSessionRow,
  insertBook,
  setOlWork,
  listBooks,
  listCovers,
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
  nextCover,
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
import type { BookDetails } from '../domain/bookLookup';
import { ISBN_BATCH_SIZE } from '../domain/bookLookup';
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
import { editionToJoin, joinCopies, joinsSomething } from '../domain/joined';
import {
  awaitsCover,
  choosePicks,
  pickKey,
  placePicks,
  planPicks,
} from '../domain/picks';
import type { PickPlace } from '../domain/picks';
import { QUOTED_PICKS } from '../domain/quotedPicks';
import { PICKS_CATALOG } from '../domain/picksCatalog';
import { coverOrder, coverPaused, shownOnShelf } from '../domain/coverStatus';
import type { CoverOutcome } from '../domain/coverStatus';
import { reachedGoal } from '../domain/celebrations';
import { listCircleCovers } from '../data/circleCovers';
import {
  NO_GOALS,
  cleanGoals,
  goalProgress,
  parseMoreGoals,
} from '../domain/goals';
import type { Goals } from '../domain/goals';
import { coversAllowed } from '../domain/look';
import {
  bookLog,
  bookFromCircle,
  countedBooks,
  editBook,
  finishBook,
  furthestLogged,
  isPageIn,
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
import { useOnboardingDraft } from './onboardingDraft';
import { services } from './services';
import { deviceTimeZone } from './stats';
import { celebrate } from './celebrate';
import { earnBloom, useBloom } from './bloom';
import { bloomDone } from './bloomFacts';
import { useUnlocks } from './unlocks';
import { useLists } from './lists';
import { useAppearance } from './appearance';
import { timesAway, trackProgress, untilActive } from './backgroundWork';

/** Set once the first 0.9 launch has added each circle's book to the library. */
export const KV_LIBRARY_IMPORTED = 'library_imported';
/** The book Log shows. */
export const KV_LIBRARY_SELECTED = 'library_selected';
/** How many books you mean to finish this year; unset for no goal. */
export const KV_READING_GOAL = 'reading.goal';
/** The other goals (1.2), as JSON: new authors a year, days a week, minutes a day. */
export const KV_READING_GOALS = 'reading.goals';

/** A session in the library, with its notes; `sessionsOf` leaves the notes out. */
export type LibrarySession = StoredSession;

interface LibraryState {
  books: LibraryBook[];
  sessions: LibrarySession[];
  links: BookLink[];
  /** Earlier reads of every book, oldest first. */
  reads: StoredRead[];
  /** The reading goals, each null when not set. */
  goals: Goals;
  /** Covers from the ISBN lookup, by book id, as `data:` URIs. Kept on this phone only. */
  covers: Record<string, string>;
  /** What Get details found, by book id. Kept on this phone only. */
  details: Record<string, BookDetails>;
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
  /** Sets every goal; null clears one. */
  setGoals(goals: Goals): Promise<void>;
  /** Whether you own a copy of the book (0.11.0). */
  setOwned(id: string, owned: boolean): Promise<void>;
  addBook(
    input: BookInput,
  ): Promise<
    { ok: true; id: string } | { ok: false; errors: BookInputError[] }
  >;
  /**
   * Edits a book's title, author, page count and binding (`editBook`), and its cover: a new
   * image, null to take the one it wears off, or left out to keep it. Nothing else changes, and a
   * circle's own book stays as its admins set it. A book never goes back to its binding
   * (2026-12-16): a cover taken off makes way for the next one the phone holds, else one looked
   * up online; with none, it stays on and `coverKept` says so.
   */
  editBook(
    id: string,
    edit: BookEdit,
    cover?: string | null,
  ): Promise<
    { ok: true; coverKept?: true } | { ok: false; errors: BookEditError[] }
  >;
  /**
   * After Edit book changed a book's ISBN (2026-12-16): unless Internet is Never or the phone is
   * offline, its details and editions are looked up again by the new ISBN, and with
   * `replaceCover` the cover it wears is swapped for the new ISBN's once that one has come (the
   * old one stays in Your covers, and stays on if none comes). A book with no cover goes to the
   * front of the cover run. The same after its Open Library ID changed (2026-12-16); `byWork`
   * then finds the new cover by the work, not by an ISBN that didn't change.
   */
  isbnChanged(
    id: string,
    replaceCover: boolean,
    byWork?: boolean,
  ): Promise<void>;
  /** Sets a book's page count, for one that came without it. */
  setPages(id: string, totalPages: number): Promise<void>;
  /**
   * The page you are on, forward or back (1.1). Logs nothing, changes no session and earns no
   * Bloom; the book's circles follow. A page outside the book is ignored.
   */
  setPage(id: string, page: number): Promise<void>;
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
  /** Keeps details that came with a book, from Search in the other libraries (2026-12-30). */
  keepDetails(
    id: string,
    details: Omit<BookDetails, 'fetchedAt'>,
  ): Promise<void>;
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
  /** Joins other editions into books on the shelf (1.2): each keeps the ISBN and page count. */
  joinEditions(
    editions: { bookId: string; isbn: string | null; pages: number }[],
  ): Promise<void>;
  /**
   * Adds the Stoddle picks for `genres` (the active profile's, 2026-12-16; none means every genre)
   * that aren't here yet, each on its own shelf (2026-12-03), with any cover already downloaded.
   * They pay no Bloom and no stat counts them: they are examples. `missingCovers` is how many
   * still have no cover: the cover run fetches them.
   */
  addPicks(
    genres: readonly string[],
    place: PickPlace,
  ): Promise<{
    added: number;
    already: number;
    missingCovers: number;
  }>;
  /** Untouched picks with no cover yet. */
  picksWithoutCover(): LibraryBook[];
  /**
   * Books with no cover the cover run looks for now, in the order it does (2026-12-16): Shelf's
   * books first (`coverOrder`). Left out: covers the reader took off, and books Open Library had
   * no cover for in the last day (`coverPaused`). Picks are in: their own cover id comes first.
   */
  booksWithoutCover(): LibraryBook[];
  /**
   * The cover run (2026-12-16): looks each of `booksWithoutCover` up on Open Library, one at a
   * time and in that order, picking the next book again after each one, and shows each cover as it
   * comes. A pick asks for its own cover id first; any book then by its ISBN, or its title and
   * author. Never replaces a cover the book already has, even one added while the lookup ran. One
   * run at a time: a second call joins it. A book Open Library refused is marked unreachable and
   * the run goes on; busy, a timeout or no network ends the run, and `sweepCovers` tries again.
   * On iOS the run waits while the app is off screen; on Android the progress notification keeps
   * it going. Call only once the user has agreed.
   */
  fetchMissingCovers(): Promise<{ fetched: number; missing: number }>;
  /**
   * Find missing covers (Settings → Covers, 2026-12-05): forgets this launch's tries and looks
   * every coverless book up now. Sends nothing with Internet set to Never, or offline.
   */
  retryMissingCovers(): Promise<CoverRetry>;
  /** Removes the picks the reader hasn't touched; returns how many. */
  removePicks(): Promise<number>;
  /**
   * Imported books with an ISBN and no cover, page count or title yet (a file that gave only the
   * ISBN, 2026-12-15): what Get covers and page counts would look up.
   */
  missingDetails(): LibraryBook[];
  /**
   * Looks each of `missingDetails` up by its ISBN, in the order covers are looked for, and fills
   * only a page count of 0, a missing cover, an `ISBN 978…` placeholder title and an empty author.
   * Call only once the user has agreed. It waits while the app is in the background, and stops at
   * the first lookup that shows Open Library can't be reached or is busy: `left` books weren't
   * tried, and calling it again goes on with them (2026-12-14). `only` leaves other books out.
   */
  fillDetails(only?: (book: LibraryBook) => boolean): Promise<FillResult>;
  /**
   * Starts getting what an import lacks (1.1): covers for every book, Shelf's first and `first`
   * before those, and with `details` (the reader agreed) the titles and page counts of books with
   * an ISBN. Off screen, offline and busy are the cover run's (`sweepCovers`); what is left goes
   * on at the next launch, without asking again.
   */
  startImport(first: readonly string[], details: boolean): Promise<void>;
  /**
   * Starts reading a circle's book: links `bookId` from the library to it, or adds the circle's
   * book to the library first. Your sessions of it go to the circle from then on. It moves to
   * Reading now, unless `move` is false: then it is only linked (1.1). A linked book with no page
   * count takes the circle's.
   */
  readCircleBook(
    circleId: string,
    circleBook: CircleBook,
    bookId?: string,
    options?: { move?: boolean },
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
  goals: NO_GOALS,
  covers: {},
  details: {},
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

const db = () => services().db;

/** Where the books Open Library had no cover for are kept, with when (2026-12-16). */
export const KV_COVER_MISSES = 'covers.notFound';

/**
 * Books Open Library had no cover for, and when it last said so: they wait a day
 * (`coverPaused`), across launches. Read from kv at the first cover run.
 */
const coverMisses = new Map<string, number>();

/** Where the books an import may still get details for are kept (1.1). */
export const KV_IMPORT_DETAILS = 'import.details';
/**
 * Books the reader agreed to look up when importing, until each has been asked about: the cover
 * run asks for them, Shelf's first, also after the app was closed.
 */
const importDetails = new Set<string>();
let importDetailsLoaded: Promise<void> | null = null;
/** Of the books Shelf shows, the ones whose covers drift across an import's page: they go first. */
let importFirst: ReadonlySet<string> = new Set();

function loadImportDetails(): Promise<void> {
  importDetailsLoaded ??= (async () => {
    const raw = await kvGet(await db(), KV_IMPORT_DETAILS);
    for (const id of raw ? (JSON.parse(raw) as string[]) : [])
      importDetails.add(id);
  })().catch(error => {
    console.warn('[import]', error);
  });
  return importDetailsLoaded;
}

async function saveImportDetails(): Promise<void> {
  await kvSet(
    await db(),
    KV_IMPORT_DETAILS,
    JSON.stringify([...importDetails]),
  ).catch(error => console.warn('[import]', error));
}

/** Forgets what an import still had to get: Reset this phone, and tests. */
export function forgetImport(): void {
  importDetails.clear();
  importDetailsLoaded = null;
  importFirst = new Set();
}

/** Asks for the details an import may still get, of `only` these books. */
async function fillImport(only: (book: LibraryBook) => boolean): Promise<void> {
  await loadImportDetails();
  if (importDetails.size === 0) return;
  const wanted = (book: LibraryBook) =>
    importDetails.has(book.id) && only(book);
  await useLibrary
    .getState()
    .fillDetails(wanted)
    .catch(error => console.warn('[import]', error));
  // Those no longer missing anything, or gone, need no asking.
  const missing = new Set(
    useLibrary
      .getState()
      .missingDetails()
      .map(book => book.id),
  );
  for (const id of importDetails)
    if (!missing.has(id)) importDetails.delete(id);
  await saveImportDetails();
}
let missesLoaded: Promise<void> | null = null;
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

/**
 * Failures that end a cover run: every book after would fail the same way, or make it worse. A
 * book that was too slow, or whose cover failed, is marked and the run goes on to the next
 * (2026-12-16): one slow book never holds up the rest.
 */
const ENDS_COVER_RUN: ReadonlySet<LookupFailure> = new Set<LookupFailure>([
  'busy',
  'offline',
]);

/** This many books in a row too slow or out of reach end the run: Open Library is down. */
export const COVER_RUN_FAILURES_IN_ROW = 3;

/**
 * While Open Library couldn't be reached for some book and the app is open, the sweep runs again
 * after these waits, then every 10 minutes (2026-12-15; user's decision 2026-12-16: a server
 * problem is always tried again).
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

/** Called after each sweep: circle covers follow the library's (2026-12-16). */
const afterSweep = new Set<() => void>();

/** Calls `fn` after each cover sweep. Returns a function that stops it. */
export function onCoverSweep(fn: () => void): () => void {
  afterSweep.add(fn);
  return () => {
    afterSweep.delete(fn);
  };
}

/**
 * Every way a binding gets its cover, in one run (2026-12-15, 2026-12-16): at launch, when the
 * app comes to the front, when the phone comes back online, when Shelf opens or a book comes in,
 * and on the retry timer. Unless Internet is Never or the phone is offline. While Open Library
 * couldn't be reached for some book, it runs again on its own while the app is open, as
 * `COVER_RETRY_DELAYS_MS` says. Circle covers go after it.
 */
export async function sweepCovers(): Promise<void> {
  if (coversHeld()) return;
  if (!coversAllowed(useAppearance.getState().internet)) return;
  if (
    !(await bookLookup()
      .online()
      .catch(() => false))
  )
    return;
  await useLibrary.getState().fetchMissingCovers();
  if (unreachableLeft() || importDetails.size > 0) scheduleCoverRetry();
  else stopCoverRetries();
  for (const fn of afterSweep) fn();
}

/**
 * Books restored or imported during setup wait for its Internet page: nothing is looked up before
 * the reader has said whether Stoddle may (2026-12-26).
 */
export function coversHeld(): boolean {
  return (
    useIdentity.getState().phase === 'onboarding' &&
    !useOnboardingDraft.getState().internetAnswered
  );
}

/** The import fill under way, if any: the cover run waits for it, then goes on. */
let fillRun: Promise<FillResult> | null = null;
let coverRun: Promise<{
  fetched: number;
  missing: number;
}> | null = null;
/** Bumped when every try is forgotten: a running cover run looks at every book again. */
let coverEpoch = 0;

/**
 * Lets every coverless book be looked for again at once: Find missing covers, and tests. What
 * the last tries found is forgotten too, until the next try says again.
 */
export function clearCoverTries(): void {
  coverMisses.clear();
  missesLoaded = Promise.resolve();
  coverEpoch++;
  useLibrary.setState({ coverOutcomes: {} });
  saveMisses();
}

/** Lets one book be looked for again at once: its ISBN, title or author changed. */
function forgetCoverMiss(id: string): void {
  if (!coverMisses.delete(id)) return;
  useLibrary.setState(state => {
    const rest = { ...state.coverOutcomes };
    delete rest[id];
    return { coverOutcomes: rest };
  });
  saveMisses();
}

function saveMisses(): void {
  const value = JSON.stringify(Object.fromEntries(coverMisses));
  Promise.resolve()
    .then(db)
    .then(database => kvSet(database, KV_COVER_MISSES, value))
    .catch(error => console.warn('[covers]', error));
}

/** Reads the books that found nothing from kv, once a launch, and says so on Settings → Covers. */
function loadMisses(): Promise<void> {
  missesLoaded ??= (async () => {
    const raw = await kvGet(await db(), KV_COVER_MISSES);
    const saved = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const outcomes: Record<string, CoverOutcome> = {};
    for (const [id, at] of Object.entries(saved)) {
      if (typeof at !== 'number' || coverMisses.has(id)) continue;
      coverMisses.set(id, at);
      outcomes[id] = 'notFound';
    }
    useLibrary.setState(state => ({
      coverOutcomes: { ...outcomes, ...state.coverOutcomes },
    }));
  })().catch(error => {
    console.warn('[covers]', error);
  });
  return missesLoaded;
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

/** A pick's own Open Library cover id, if it is one. */
function pickCoverId(book: LibraryBook): number | undefined {
  if (!(book.pick || book.stoddle) || !book.importKey) return undefined;
  const same = (pick: { title: string; author: string }) =>
    pickKey(pick) === book.importKey;
  return (QUOTED_PICKS.find(same) ?? PICKS_CATALOG.find(same))?.coverId;
}

/**
 * One book's cover: a pick's own by its cover id (kept for good, or already kept), then by its
 * ISBN, or its title and author, as for any book.
 */
async function findCover(book: LibraryBook): Promise<string | null> {
  const coverId = pickCoverId(book);
  if (coverId !== undefined) {
    const database = await db();
    const kept = (await listPickCovers(database)).get(coverId);
    if (kept) return kept;
    let own: string | null = null;
    try {
      own = await bookLookup().cover(coverId);
    } catch (error) {
      console.warn('[picks]', error);
    }
    if (own) {
      await putPickCover(database, coverId, own);
      return own;
    }
  }
  return bookLookup().coverFor(
    {
      isbn: book.isbn ?? isbnOfImport(book),
      title: book.title,
      author: book.author,
      olWork: book.olWork ?? null,
    },
    { background: true },
  );
}

/**
 * Covers for the books that have an ISBN, the cheap way (2026-12-16): Open Library is asked
 * about `ISBN_BATCH_SIZE` of them to a request, in the cover run's order, then each cover is
 * fetched by its cover id, which has no limit. Returns how many it kept; the rest go the usual
 * way, book by book.
 */
async function coversByBatch(
  books: readonly LibraryBook[],
  held: () => boolean,
): Promise<number> {
  const isbnOf = (book: LibraryBook) => book.isbn ?? isbnOfImport(book);
  const withIsbn = books.filter(
    book => pickCoverId(book) === undefined && isbnOf(book) !== null,
  );
  let fetched = 0;
  for (let i = 0; i < withIsbn.length; i += ISBN_BATCH_SIZE) {
    if (!lookupsOn()) break;
    if (!held()) await untilActive();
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
      // One that fails to download goes the usual way next, and is marked there.
      const image = await bookLookup()
        .cover(coverId)
        .catch(() => null);
      if (image && (await keepFoundCover(book.id, image))) {
        forgetCoverMiss(book.id);
        fetched++;
      }
    }
  }
  return fetched;
}

/**
 * The books the cover run looks for now, in its order: books not tried yet first, then those Open
 * Library was slow for or couldn't be reached for (2026-12-16), so a slow book never holds up the
 * rest.
 */
function coverQueue(now: number): LibraryBook[] {
  const { books, covers, coverOutcomes } = useLibrary.getState();
  const queue = coverOrder(
    books.filter(
      book => !covers[book.id] && !coverPaused(coverMisses.get(book.id), now),
    ),
    importFirst,
  );
  const again = (book: LibraryBook) => TRIED_AGAIN.has(coverOutcomes[book.id]);
  return [...queue.filter(b => !again(b)), ...queue.filter(again)];
}

/** Whether Settings still allows lookups: Never ends a run under way, too. */
const lookupsOn = () => coversAllowed(useAppearance.getState().internet);

/**
 * The run goes in two parts (1.1): the books Shelf shows, then every other. In each, an import's
 * details come first, since they bring the covers of books with an ISBN along.
 */
async function runCovers(): Promise<{ fetched: number; missing: number }> {
  await loadMisses();
  let fetched = 0;
  let missing = 0;
  let epoch = coverEpoch;
  /** Books this run has had an answer for. */
  const done = new Set<string>();
  /** Books in a row too slow or out of reach. */
  let failedInRow = 0;
  /** How many of the two parts have begun. */
  let part = 0;
  const progress = trackProgress('covers');
  try {
    // Up from the start, so Android keeps the app going between the details and the covers.
    progress.step(0, coverQueue(Date.now()).length);
    for (;;) {
      if (!lookupsOn()) break;
      // An import's fill gets the same covers: asking twice would only make Open Library busy.
      if (fillRun) await fillRun.catch(() => undefined);
      if (epoch !== coverEpoch) {
        epoch = coverEpoch;
        done.clear();
        part = 0;
      }
      const queue = coverQueue(Date.now()).filter(b => !done.has(b.id));
      const book = queue[0];
      const shelf = new Set(
        shownOnShelf(useLibrary.getState().books).map(b => b.id),
      );
      if (part === 0 || (part === 1 && !(book && shelf.has(book.id)))) {
        const inPart = (b: LibraryBook) => part === 2 || shelf.has(b.id);
        part++;
        await fillImport(inPart);
        fetched += await coversByBatch(
          coverQueue(Date.now()).filter(b => !done.has(b.id) && inPart(b)),
          progress.held,
        );
        continue;
      }
      if (!book) break;
      // Its cover waits on the ISBN covers limit, and the search found none: not again yet.
      if (
        useLibrary.getState().coverOutcomes[book.id] === 'isbnLimited' &&
        isbnCoversPaused()
      ) {
        done.add(book.id);
        continue;
      }
      progress.step(done.size, done.size + queue.length);
      // iOS stops the app off screen and every lookup would fail: wait, then pick again.
      if (!progress.held() && AppState.currentState === 'background') {
        await untilActive();
        continue;
      }
      const away = timesAway();
      let image: string | null;
      try {
        image = await findCover(book);
      } catch (error) {
        // The app went off screen mid-lookup: no answer, so it is asked again on return.
        if (timesAway() !== away && !progress.held()) continue;
        console.warn('[covers]', error);
        done.add(book.id);
        const failure = toLookupError(error);
        markCover(book.id, failedOutcome(failure));
        // Only covers by ISBN are held: the search goes on for the books after (2026-12-16).
        if (failure.kind === 'busy' && failure.busy === 'isbnLimit') continue;
        // Busy or offline would fail the rest too: they wait for the next try.
        if (ENDS_COVER_RUN.has(failure.kind)) break;
        // A slow book goes on to the next; several in a row mean Open Library is down.
        if (++failedInRow >= COVER_RUN_FAILURES_IN_ROW) break;
        continue;
      }
      failedInRow = 0;
      done.add(book.id);
      if (image) {
        if (await keepFoundCover(book.id, image)) fetched++;
        forgetCoverMiss(book.id);
      } else {
        missing++;
        coverMisses.set(book.id, Date.now());
        saveMisses();
        markCover(book.id, 'notFound');
      }
    }
  } finally {
    progress.end();
  }
  return { fetched, missing };
}

/**
 * The import fill's work (`fillDetails`), one book at a time. Android's progress notification
 * shows it and keeps it going off screen (2026-12-16); on iOS it waits while the app is off screen.
 */
async function fillAll(
  only: (book: LibraryBook) => boolean = () => true,
): Promise<FillResult> {
  const todo = coverOrder(
    useLibrary.getState().missingDetails().filter(only),
    importFirst,
  );
  let filled = 0;
  let failed = 0;
  const database = await db();
  const progress = trackProgress('details');
  try {
    // ISBN_BATCH_SIZE books to a request (2026-12-16): a big import asks a twentieth as often.
    for (let start = 0; start < todo.length; start += ISBN_BATCH_SIZE) {
      const batch = todo.slice(start, start + ISBN_BATCH_SIZE);
      progress.step(start, todo.length);
      // Backgrounded, iOS suspends the app and every lookup would time out: wait instead. On
      // Android the progress notification keeps it going.
      if (!progress.held()) await untilActive();
      if (!lookupsOn()) return { filled, failed, left: todo.length - start };
      let found;
      try {
        found = await bookLookup().findMany(
          batch.map(book => isbnOfImport(book)!),
        );
      } catch (error) {
        const failure = toLookupError(error);
        if (STOPS_FILL.has(failure.kind)) {
          await useLibrary.getState().refresh();
          return {
            filled,
            failed,
            left: todo.length - start,
            stoppedBy: failure.kind,
            ...(failure.kind === 'busy' ? { stoppedBusy: failure.busy } : {}),
          };
        }
        failed += batch.length;
        continue;
      }
      for (const wanted of batch) {
        const hit = found[isbnOfImport(wanted)!];
        // Read the book again: it may have changed while the lookup ran.
        const book = useLibrary.getState().books.find(b => b.id === wanted.id);
        if (!hit || !book) continue;
        let changed = false;
        // A file that gave only the ISBN (2026-12-15): the title and author come from Open
        // Library. A title or author the reader has is never replaced.
        const named = isPlaceholderTitle(book.title) && hit.title !== '';
        const authored = book.author === '' && hit.author !== '';
        if ((book.totalPages === 0 && hit.totalPages) || named || authored) {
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
        // The cover by its id: Open Library sets no limit on those. Shown as soon as it comes
        // (2026-12-16), not at the next refresh.
        if (hit.coverId && !useLibrary.getState().covers[book.id]) {
          // One that fails to download is left to the cover run.
          const cover = await bookLookup()
            .cover(hit.coverId)
            .catch(() => null);
          if (cover && (await keepFoundCover(book.id, cover))) changed = true;
        }
        if (changed) filled++;
      }
      // Asked about: a page count Open Library lacks isn't asked for again by this import.
      for (const book of batch) importDetails.delete(book.id);
      await useLibrary.getState().refresh();
    }
    await useLibrary.getState().refresh();
    return { filled, failed, left: 0 };
  } finally {
    progress.end();
  }
}

/** Resolves once no cover run is going: circle covers wait for the library's (2026-12-16). */
export function coversIdle(): Promise<void> {
  return (coverRun ?? Promise.resolve()).then(
    () => undefined,
    () => undefined,
  );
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
  const found = await useLibrary.getState().fetchMissingCovers();
  return {
    kind: 'done',
    fetched: found.fetched,
    missing: found.missing,
    left: bindingsLeft(),
  };
}

/** How many of a book's edition covers a removed cover's replacement is looked for among. */
const OTHER_COVER_TRIES = 10;

/**
 * A cover for `book` other than `worn`, from Open Library (2026-12-16): its editions' covers in
 * turn, then the usual lookup. Null when lookups aren't allowed, the phone is offline, or none
 * differs. Never throws.
 */
async function otherCoverOnline(
  book: LibraryBook,
  worn: string,
): Promise<string | null> {
  if (!coversAllowed(useAppearance.getState().internet)) return null;
  const lookup = bookLookup();
  if (!(await lookup.online().catch(() => false))) return null;
  const query = {
    isbn: book.isbn ?? isbnOfImport(book),
    title: book.title,
    author: book.author,
    olWork: book.olWork ?? null,
  };
  try {
    const editions = await lookup.editions(query).catch(() => []);
    for (const edition of editions.slice(0, OTHER_COVER_TRIES)) {
      const image = await lookup.cover(edition.coverId).catch(() => null);
      if (image && image !== worn) return image;
    }
    const found = await lookup.coverFor(query);
    return found && found !== worn ? found : null;
  } catch (error) {
    console.warn('[covers]', error);
    return null;
  }
}

/**
 * Dresses every book on its binding from a cover the phone already holds (`wearKeptCovers`), and
 * shows them at once (2026-12-16): after a circle's cover arrives, say. Sends nothing.
 */
export async function dressBindings(): Promise<number> {
  const database = await db();
  const dressed = await wearKeptCovers(database);
  if (dressed > 0) useLibrary.setState({ covers: await listCovers(database) });
  return dressed;
}

/** Keeps a found cover unless the book is gone or already wears one; true when it was kept. */
export async function keepFoundCover(
  id: string,
  image: string,
): Promise<boolean> {
  const state = useLibrary.getState();
  if (!state.books.some(b => b.id === id) || state.covers[id]) return false;
  if (!(await putCover(await db(), id, image))) return false;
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

/** The books on Shelf and in lists: all but the picks whose covers aren't here yet (1.2). */
export function useShownBooks(): LibraryBook[] {
  const books = useLibrary(state => state.books);
  const covers = useLibrary(state => state.covers);
  return useMemo(
    () =>
      books.some(book => awaitsCover(book, covers))
        ? books.filter(book => !awaitsCover(book, covers))
        : books,
    [books, covers],
  );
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
    ...(input.olWork ? { olWork: input.olWork } : {}),
    ...(input.borrowed ? { borrowed: true } : {}),
  };
  const database = await db();
  await insertBook(database, book);
  if (input.cover) await putCover(database, book.id, input.cover);
  return book;
}

/**
 * The furthest page a circle book must hold to fill in this library book's missing page count
 * (1.1); 0 when there is no book or it has a count of its own.
 */
export function pagesNeeded(bookId: string | null | undefined): number {
  const book = useLibrary.getState().books.find(b => b.id === bookId);
  return book?.totalPages === 0 ? furthestOf(book) : 0;
}

/** The furthest page logged in a book, also after its page was moved back (1.1). */
function furthestOf(book: LibraryBook): number {
  return furthestLogged(
    book,
    sessionsOf(useLibrary.getState().sessions, book.id),
  );
}

/** The page a book's log has reached. */
export function pageOf(book: LibraryBook): number {
  return bookLog(
    sessionsOf(useLibrary.getState().sessions, book.id),
    deviceTimeZone(),
    book,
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
      moreGoals,
    ] = await Promise.all([
      listBooks(database),
      listSessions(database),
      listLinks(database),
      listReads(database),
      listCovers(database),
      listDetails(database),
      kvGet(database, KV_LIBRARY_SELECTED),
      kvGet(database, KV_READING_GOAL),
      kvGet(database, KV_READING_GOALS),
    ]);
    set(state => ({
      books,
      sessions,
      links,
      reads,
      goals: cleanGoals({
        books: goal ? Number(goal) : null,
        ...parseMoreGoals(moreGoals),
      }),
      covers,
      details,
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
    // A Stoddle pick stays one: it is never owned (1.2).
    if (get().books.some(b => b.id === id && b.stoddle)) return;
    await setOwnedRow(await db(), id, owned);
    set(state => ({
      books: state.books.map(b => (b.id === id ? { ...b, owned } : b)),
    }));
  },

  async setGoals(wanted) {
    const goals = cleanGoals(wanted);
    const { books, ...more } = goals;
    const database = await db();
    await kvSet(database, KV_READING_GOAL, books === null ? '' : String(books));
    await kvSet(database, KV_READING_GOALS, JSON.stringify(more));
    set({ goals });
  },

  async addBook(input) {
    const errors = validateLibraryBook(input);
    if (errors.length > 0) return { ok: false, errors };
    const book = await newBook(input);
    await get().refresh();
    // A new book's ISBN comes from the camera (Edit book can type one later, 2026-12-16): the
    // scan pays Bloom for this book.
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
    // Shelf's middle book is one on Reading now: a book added to another shelf leaves it (1.2).
    if (book.status === 'reading' || get().selectedId === null)
      get().select(book.id);
    celebrate('bookAdded');
    return { ok: true, id: book.id };
  },

  async editBook(id, changes, cover) {
    const book = get().books.find(b => b.id === id);
    if (!book) return { ok: true };
    const result = editBook(book, changes, furthestOf(book));
    if (!result.ok) return result;
    // A new ISBN may be another work: the old ID goes, and the next lookup finds the new one,
    // unless the reader typed an ID too (2026-12-16).
    const edited =
      result.book.isbn !== book.isbn &&
      changes.olWork === undefined &&
      book.olWork
        ? { ...result.book, olWork: null }
        : result.book;
    const database = await db();
    await updateBook(database, edited);
    // A new title or author may find what the old one couldn't: looked for again at once.
    if (
      edited.title !== book.title ||
      edited.author !== book.author ||
      edited.isbn !== book.isbn ||
      (edited.olWork ?? null) !== (book.olWork ?? null)
    )
      forgetCoverMiss(id);
    let coverKept = false;
    if (book.lentCover) {
      // It stays its owner's (1.2), so nothing is looked up for it either.
      coverKept = cover !== undefined;
    } else if (cover === null) {
      // Never back to the binding (2026-12-16): the next cover the phone holds goes on, else one
      // looked up online; with none, this one stays.
      const worn = get().covers[id];
      if (worn) {
        const next =
          (await nextCover(database, id, worn)) ??
          (await otherCoverOnline(edited, worn));
        if (next && get().books.some(b => b.id === id))
          await putCover(database, id, next);
        else coverKept = true;
      }
    } else if (cover !== undefined) {
      await putCover(database, id, cover);
    }
    await get().refresh();
    return coverKept ? { ok: true, coverKept: true } : { ok: true };
  },

  async isbnChanged(id, replaceCover, byWork = false) {
    if (!coversAllowed(useAppearance.getState().internet)) return;
    if (
      !(await bookLookup()
        .online()
        .catch(() => false))
    )
      return;
    const book = get().books.find(b => b.id === id);
    const worn = get().covers[id];
    if (book && worn && replaceCover && !book.lentCover) {
      const image = await bookLookup()
        .coverFor({
          isbn: byWork ? null : book.isbn ?? isbnOfImport(book),
          title: book.title,
          author: book.author,
          olWork: book.olWork ?? null,
        })
        .catch(error => {
          console.warn('[covers]', error);
          return null;
        });
      // Only if the reader hasn't changed it meanwhile.
      if (image && image !== worn && get().covers[id] === worn) {
        await useUnlocks.getState().keepWorn(id, worn);
        if (await putCover(await db(), id, image))
          set(state => ({ covers: { ...state.covers, [id]: image } }));
      }
    }
    await get()
      .fetchDetails(id)
      .catch(error => console.warn('[details]', error));
    if (!get().covers[id]) await sweepCovers();
  },

  async setPages(id, totalPages) {
    const book = get().books.find(b => b.id === id);
    if (!book || !Number.isInteger(totalPages) || totalPages <= 0) return;
    await updateBook(await db(), { ...book, totalPages });
    await get().refresh();
  },

  async setPage(id, page) {
    const book = get().books.find(b => b.id === id);
    if (!book || !isPageIn(page, book.totalPages)) return;
    await updateBook(await db(), {
      ...book,
      pageSet: page,
      pageSetAt: Date.now(),
    });
    await get().refresh();
    await syncBook(id);
  },

  async move(id, to) {
    const book = get().books.find(b => b.id === id);
    if (!book) return { ok: true };
    const result = moveBook(book, to, Date.now(), pageOf(book));
    if (!result.ok) return result;
    // Moved to Want to read, a pick leaves the picks' own shelf (1.2).
    if (book.stoddle) result.book = { ...result.book, stoddle: 'spread' };
    await saveMove(result);
    // A re-read starts at page 0, in the book's circles too (1.1).
    if (result.book.pageSetAt !== book.pageSetAt) await syncBook(id);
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
    const before = progressNow();
    await saveMove(finishBook(book, answers, Date.now(), pageOf(book)));
    const after = progressNow();
    const { goals } = get();
    celebrate(
      reachedGoal(before.books, after.books, goals.books) ||
        reachedGoal(before.authors, after.authors, goals.authors)
        ? 'goal'
        : 'finished',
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
    // A Stoddle pick is never the reader's own copy, so theirs comes in beside it (1.2).
    const own = get().books.filter(book => !book.stoddle);
    const plan = planImport(own, imported, importContext(get()));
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

  async joinEditions(editions) {
    const database = await db();
    const books = new Map(
      (await listBooks(database)).map(book => [book.id, book]),
    );
    const now = Date.now();
    for (const edition of editions) {
      const book = books.get(edition.bookId);
      if (!book || !joinsSomething(book, edition)) continue;
      const one = {
        ...book,
        ...joinCopies(book, editionToJoin(book, edition), now),
      };
      await updateBook(database, one);
      books.set(one.id, one);
    }
    if (editions.length > 0) await get().refresh();
  },

  async addPicks(genres, place) {
    const picks = placePicks(choosePicks(genres), place);
    const now = Date.now();
    // Each id is later than the one before, so a shelf keeps the order they were chosen in.
    let made = 0;
    const newId = () => ulid(now + made++, Math.random);
    const plan = planPicks(get().books, picks, now, newId, place);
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

  booksWithoutCover() {
    return coverQueue(Date.now());
  },

  fetchMissingCovers() {
    coverRun ??= runCovers().finally(() => {
      coverRun = null;
    });
    return coverRun;
  },

  retryMissingCovers() {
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

  async startImport(first, details) {
    importFirst = new Set(first);
    if (details) {
      await loadImportDetails();
      for (const book of get().missingDetails()) importDetails.add(book.id);
      await saveImportDetails();
    }
    // A run already going starts over with Shelf's books.
    coverEpoch++;
    await sweepCovers();
  },

  fillDetails(only) {
    const run = fillAll(only);
    fillRun = run;
    return run.finally(() => {
      if (fillRun === run) fillRun = null;
    });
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

  async keepDetails(id, found) {
    const details = { ...found, fetchedAt: Date.now() };
    await putDetails(await db(), id, details);
    set(state => ({ details: { ...state.details, [id]: details } }));
  },

  async fetchDetailsNow(id) {
    const book = get().books.find(b => b.id === id);
    if (!book) return false;
    const query = {
      isbn: book.isbn ?? isbnOfImport(book),
      title: book.title,
      author: book.author,
      olWork: book.olWork ?? null,
    };
    // The editions list comes with the details, in the same allowed lookup. Losing it only
    // leaves the old list (or no locked cards) in place; losing the details keeps the editions
    // and the cover they give (2026-12-16).
    const [asked, listed] = await Promise.allSettled([
      bookLookup().details(query),
      Promise.resolve().then(() => bookLookup().editions(query)),
    ]);
    const editions = listed.status === 'fulfilled' ? listed.value : null;
    if (editions && editions.length > 0 && get().books.some(b => b.id === id)) {
      await putEditions(await db(), id, editions, Date.now());
      await useUnlocks.getState().refresh();
    }
    // A book with no cover gets the work's, or else each edition's in turn until one downloads,
    // in the same lookup (2026-12-16).
    const coverIds = [
      ...(asked.status === 'fulfilled' && asked.value?.coverId
        ? [asked.value.coverId]
        : []),
      ...(editions ?? []).map(e => e.coverId),
    ];
    let failed = 0;
    for (const coverId of new Set(coverIds)) {
      // Two that fail to download leave the rest to the cover run.
      if (get().covers[id] || failed >= 2) break;
      const image = await Promise.resolve()
        .then(() => bookLookup().cover(coverId))
        .catch(() => {
          failed++;
          return null;
        });
      if (image) await keepFoundCover(id, image);
    }
    if (asked.status === 'rejected') throw asked.reason;
    const found = asked.value;
    if (!found) return false;
    // The book may have been removed while the lookup ran.
    if (!get().books.some(b => b.id === id)) return false;
    // The work it found is the book's from now on, unless it has one (2026-12-16).
    if (found.workId && !book.olWork) {
      await setOlWork(await db(), id, found.workId, true);
      await get().refresh();
    }
    // An edition known already isn't lost to an answer without one.
    const edition = found.edition ?? get().details[id]?.edition;
    const details: BookDetails = {
      publisher: found.publisher,
      published: found.published,
      subjects: found.subjects,
      description: found.description,
      series: found.series ?? null,
      ...(edition ? { edition } : {}),
      fetchedAt: Date.now(),
    };
    await putDetails(await db(), id, details);
    set(state => ({ details: { ...state.details, [id]: details } }));
    return true;
  },

  async readCircleBook(circleId, circleBook, bookId, { move = true } = {}) {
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
    if (circleCover && !get().covers[id])
      await putCover(database, id, circleCover.image);
    await get().refresh();
    // A book you read in a circle is on Reading now, wherever it sat in the library before. A
    // move keeps its dates, rating and stops; one with no page count stays put until it has one.
    const linked = get().books.find(b => b.id === id);
    if (
      linked?.totalPages === 0 &&
      circleBook.book.totalPages >= furthestOf(linked)
    )
      await get().setPages(id, circleBook.book.totalPages);
    if (move && linked && linked.status !== 'reading')
      await get()
        .move(id, 'reading')
        .catch(error => console.warn('[library]', error));
    if (move) get().select(id);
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
    forgetImport();
    useUnlocks.getState().reset();
  },
}));

/** Where each goal's count is now, in your time zone. */
function progressNow() {
  const { books, reads, sessions } = useLibrary.getState();
  return goalProgress(books, reads, sessions, Date.now(), deviceTimeZone());
}

/**
 * Brings every circle a book is linked to in line with its sessions. A circle that can't be
 * written now (sync not running, say) catches up the next time the book is synced.
 */
export async function syncBook(bookId: string): Promise<void> {
  const { books, links, sessions } = useLibrary.getState();
  const place = books.find(b => b.id === bookId);
  const mine = sessionsOf(sessions, bookId);
  const targets = linksOf(links, bookId);
  if (targets.length === 0) return;
  await meshReady();
  const results = await Promise.allSettled(
    targets.map(link =>
      updateOwnCircleLog(link.circleId, link.circleBookId, log =>
        syncCircleLog(log, mine, Date.now(), deviceTimeZone(), place),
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
 * path, joins it, linked, with your sessions. A library book that surely matches is used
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
      // Nobody can be asked here, so only a sure match is used (1.1).
      let bookId = match?.kind === 'same' ? match.book.id : undefined;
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
      // Books Open Library couldn't be reached for are always due; ones it had no cover for
      // still wait their day (2026-12-16).
      offline = false;
      fetchIfAllowed();
    }
  });
  const appState = AppState.addEventListener('change', state => {
    if (state === 'active') fetchIfAllowed();
    else if (state === 'background') stopCoverRetries();
  });
  // At every launch too (2026-12-15), not only when the app comes back to the front: once the
  // library has loaded, so it knows which books are on their binding.
  // And once it is known whether this phone is still being set up: until then it may not ask.
  let stopLoaded: (() => void) | null = null;
  const begin = () => {
    if (
      !useLibrary.getState().loaded ||
      useIdentity.getState().phase === 'loading'
    )
      return false;
    stopLoaded?.();
    stopLoaded = null;
    fetchIfAllowed();
    return true;
  };
  if (!begin()) {
    const stopLibrary = useLibrary.subscribe(begin);
    const stopIdentity = useIdentity.subscribe(begin);
    stopLoaded = () => {
      stopLibrary();
      stopIdentity();
    };
  }
  const stopAnswer = useOnboardingDraft.subscribe((state, previous) => {
    if (state.internetAnswered && !previous.internetAnswered) fetchIfAllowed();
  });
  return () => {
    stopConnection();
    appState.remove();
    stopLoaded?.();
    stopAnswer();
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
