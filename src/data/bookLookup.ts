// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The app's internet lookups, only as Settings allows: an ISBN sent to Open Library, or a book's
 * title and author when it has no ISBN, then, if Open Library has one, that book's cover image by
 * its cover id, its description by its work id, or, for Other covers, its editions' cover ids by
 * its work id. A book's cover by its ISBN goes straight to the covers server first (2026-12-15).
 * Nothing else goes with them: no device, reader or mesh data. Each request names
 * the app and how to reach its maker (`openLibraryUserAgent`, 2026-12-16), and API requests are
 * paced (2026-12-05). When Open Library says it's busy, every request waits, tries again up to three times, and the pace slows to 1 a
 * second for the rest of the launch (2026-12-14). Lookups nobody waits for (the cover sweep, the
 * import fill) go at most 1 a second and behind any the reader asked for, ISBNs go 20 to a request,
 * and a reached limit says which one it was (2026-12-16).
 */
import NetInfo from '@react-native-community/netinfo';

import { version as APP_VERSION } from '../../package.json';
import { REPORT_EMAIL, SOURCE_URL } from '../config';
import {
  BUSY_RETRIES,
  ISBN_BATCH_SIZE,
  ISBN_COVERS_PAUSE_MS,
  OPEN_LIBRARY_PACE_MS,
  OPEN_LIBRARY_SLOW_PACE_MS,
  OPEN_LIBRARY_SWEEP_PACE_MS,
  busyWaitMs,
  isIsbnCoverLimit,
  openLibraryBatchUrl,
  openLibraryCoverUrl,
  openLibraryIsbnCoverUrl,
  openLibraryUserAgent,
  openLibraryDetailsUrl,
  parseOlWork,
  openLibraryEditionsUrl,
  openLibraryWorkUrl,
  openLibrarySearchUrl,
  openLibraryUrl,
  parseEditions,
  parseOpenLibrary,
  parseOpenLibraryBatch,
  parseSearch,
  matchesBook,
  parseWorkDescription,
  parseWorkHit,
} from '../domain/bookLookup';
import type {
  BusyReason,
  Connection,
  LookupFailure,
} from '../domain/lookupErrorText';
import type {
  BookDetails,
  EditionCover,
  FoundBook,
} from '../domain/bookLookup';

/** A found book, with its cover as a `data:` URI when Open Library has one. */
export type FoundBookWithCover = FoundBook & { cover: string | null };

/**
 * `background`: nobody is waiting for this lookup (the cover sweep, the import fill, circle
 * covers), so it goes at the sweep pace and behind any the reader asked for (2026-12-16).
 */
export interface LookupOptions {
  background?: boolean;
}

export interface BookLookup {
  /** Whether the phone is online, from its own network state; checking sends nothing. */
  online(): Promise<boolean>;
  /**
   * What Open Library knows about an ISBN, or null if it doesn't know it. Throws when unreachable.
   * A cover that can't be fetched is left out; the details still come back.
   */
  find(
    isbn: string,
    options?: LookupOptions,
  ): Promise<FoundBookWithCover | null>;
  /**
   * What Open Library knows about many ISBNs, `ISBN_BATCH_SIZE` to a request, without covers
   * (2026-12-16), by the ISBN as given. An unknown ISBN is left out. Throws when unreachable.
   * Always a background lookup.
   */
  findMany(isbns: readonly string[]): Promise<Record<string, FoundBook>>;
  /** Up to five books by title and author, best first, without covers. Throws when unreachable. */
  search(title: string, author: string): Promise<FoundBook[]>;
  /** One cover by its Open Library id, or null if it can't be had. */
  cover(coverId: number): Promise<string | null>;
  /**
   * One cover by the book's ISBN, straight from the covers server (2026-12-15), or null if it
   * has none, can't be had, or the ISBN isn't one.
   */
  coverByIsbn(isbn: string | null): Promise<string | null>;
  /**
   * Every cover across the book's editions, for its locked cards: the same search the details
   * make, then the work's editions by its work id. Without a work, the title search's covers.
   * Throws when unreachable.
   */
  editions(book: BookQuery): Promise<EditionCover[]>;
  /**
   * More about a book (publisher, year, subjects, description): one search by its ISBN, or its
   * title and author, then its work by the work's id. Null when Open Library doesn't know it.
   * Throws when unreachable. A description that can't be had is left out. The same search gives
   * the work's cover id, for a book that has no cover yet (2026-12-04).
   */
  details(book: BookQuery): Promise<FoundDetails | null>;
  /**
   * The cover of a book that has none (2026-12-04): by its ISBN from the covers server first
   * (2026-12-15), which answers even while the API server is down; else the same search the
   * details make, then the work's cover by its cover id; without one, the first edition cover.
   * Null when Open Library has no cover for it. Throws when the API server is unreachable.
   */
  coverFor(book: BookQuery, options?: LookupOptions): Promise<string | null>;
}

/**
 * The book a lookup is for. `olWork`, its own Open Library work ID (2026-12-16), finds the work
 * exactly, before the ISBN or the title; editions then need no search at all.
 */
export interface BookQuery {
  isbn: string | null;
  title: string;
  author: string;
  olWork?: string | null;
}

/**
 * What the details lookup gives: the details to keep, the work's cover id, and the work's ID
 * (`OL…W`), which a book with none keeps (2026-12-16).
 */
export type FoundDetails = Omit<BookDetails, 'fetchedAt'> & {
  coverId: number | null;
  workId: string | null;
};

const TIMEOUT_MS = 10_000;
/** A medium cover is about 10 to 30 KB; anything far bigger isn't one. */
const MAX_COVER_BYTES = 300_000;
/** Open Library serves some covers from the Internet Archive, which runs it, after a redirect. */
const COVER_HOST =
  /^https:\/\/(covers\.openlibrary\.org|archive\.org|[a-z0-9-]+\.us\.archive\.org)\//;

/**
 * A lookup that failed, and why: so the reader is told what happened, not just that it did. A
 * `busy` failure says which: Open Library busy, its request limit, or the ISBN covers limit.
 */
export class LookupError extends Error {
  kind: LookupFailure;
  busy: BusyReason;
  constructor(kind: LookupFailure, message: string, busy: BusyReason = 'busy') {
    super(message);
    this.name = 'LookupError';
    this.kind = kind;
    this.busy = busy;
  }
}

/** Sorts what a request threw: too slow, no network, or Open Library itself. */
export function toLookupError(error: unknown): LookupError {
  if (error instanceof LookupError) return error;
  const { name, message } = (error ?? {}) as {
    name?: unknown;
    message?: unknown;
  };
  const text = typeof message === 'string' ? message : String(error);
  if (name === 'AbortError') return new LookupError('timeout', text);
  // React Native's fetch rejects with this TypeError when no request could be made.
  if (error instanceof TypeError || /network request failed/i.test(text))
    return new LookupError('network', text);
  return new LookupError('server', text);
}

const USER_AGENT = openLibraryUserAgent(APP_VERSION, SOURCE_URL, REPORT_EMAIL);

let paceMs = OPEN_LIBRARY_PACE_MS;
let sweepPaceMs = OPEN_LIBRARY_SWEEP_PACE_MS;
/** When the last API request left, and until when every one waits after a busy answer. */
let lastSentAt = -Infinity;
let holdUntil = 0;
/** API requests waiting their turn: the reader's first, then background ones, each in order. */
const turns: { background: boolean; go: () => void }[] = [];
let turnTimer: ReturnType<typeof setTimeout> | null = null;
/** Until when covers by ISBN are left alone, after the covers server's limit was reached. */
let isbnCoversPausedUntil = 0;

/** Tests only: the least time between API requests, for the reader's and background ones. */
export function setLookupPace(ms: number, sweepMs: number = ms): void {
  paceMs = ms;
  sweepPaceMs = sweepMs;
  lastSentAt = -Infinity;
  holdUntil = 0;
  isbnCoversPausedUntil = 0;
}

/** Whether covers by ISBN are being left alone, after the covers server's limit was reached. */
export function isbnCoversPaused(): boolean {
  return Date.now() < isbnCoversPausedUntil;
}

/** Sends the next waiting request when its turn comes. */
function nextTurn(): void {
  if (turnTimer) {
    clearTimeout(turnTimer);
    turnTimer = null;
  }
  const head = turns[0];
  if (!head) return;
  const now = Date.now();
  const gap = head.background ? Math.max(paceMs, sweepPaceMs) : paceMs;
  const at = Math.max(now, lastSentAt + gap, holdUntil);
  if (at > now) {
    turnTimer = setTimeout(nextTurn, at - now);
    return;
  }
  turns.shift();
  lastSentAt = now;
  head.go();
  nextTurn();
}

/**
 * Waits for this request's turn: API requests leave at least `paceMs` apart, background ones at
 * least the sweep pace, and the reader's go ahead of any background one still waiting. Cover
 * images by cover id aren't limited by Open Library, so they don't wait.
 */
function paceOpenLibrary(background: boolean): Promise<void> {
  return new Promise(resolve => {
    const turn = { background, go: resolve };
    const firstBackground = background
      ? -1
      : turns.findIndex(w => w.background);
    if (firstBackground === -1) turns.push(turn);
    else turns.splice(firstBackground, 0, turn);
    nextTurn();
  });
}

/** Open Library's answers that mean "fewer requests for a while". */
const BUSY_STATUS = new Set([429, 503]);

const waitListeners = new Set<(waiting: boolean) => void>();

/** Calls `fn` with true while lookups wait out a busy Open Library, then false. */
export function watchLookupWait(fn: (waiting: boolean) => void): () => void {
  waitListeners.add(fn);
  return () => {
    waitListeners.delete(fn);
  };
}

const tellWaiting = (waiting: boolean) =>
  waitListeners.forEach(fn => fn(waiting));

/**
 * One plain GET, read within the timeout. An API request Open Library refuses as busy holds every
 * API request for the wait it asks, then goes again, up to `BUSY_RETRIES` times.
 */
async function get<T>(
  url: string,
  accept: string,
  read: (response: Response) => Promise<T>,
  background = false,
): Promise<T> {
  const api = accept !== 'image/*';
  for (let attempt = 0; ; attempt++) {
    if (api) await paceOpenLibrary(background);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: accept, 'User-Agent': USER_AGENT },
        credentials: 'omit',
        signal: controller.signal,
      });
      if (api && BUSY_STATUS.has(response.status)) {
        paceMs = Math.max(paceMs, OPEN_LIBRARY_SLOW_PACE_MS);
        const wait =
          attempt < BUSY_RETRIES
            ? busyWaitMs(attempt, response.headers.get('retry-after'))
            : null;
        if (wait === null) {
          tellWaiting(false);
          throw new LookupError(
            'busy',
            `Open Library answered ${response.status}`,
            response.status === 429 ? 'limit' : 'busy',
          );
        }
        holdUntil = Math.max(holdUntil, Date.now() + wait);
        tellWaiting(true);
        continue;
      }
      if (attempt > 0) tellWaiting(false);
      return await read(response);
    } catch (error) {
      if (attempt > 0) tellWaiting(false);
      throw toLookupError(error);
    } finally {
      clearTimeout(timer);
    }
  }
}

function dataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Unreadable cover'));
    reader.onerror = () => reject(new Error('Unreadable cover'));
    reader.readAsDataURL(blob);
  });
}

/** The cover as a `data:` URI, or null if it can't be had or doesn't look like a cover. */
function fetchCover(coverId: number): Promise<string | null> {
  return fetchCoverAt(openLibraryCoverUrl(coverId));
}

/** What asking the covers server for a cover by ISBN gave. */
type IsbnCover =
  | { cover: string }
  | { cover: null; limited: boolean };

/**
 * The cover by its ISBN from the covers server. `limited` when its limit for covers by ISBN was
 * reached just now or a little while ago (2026-12-16): then no request goes for a while.
 */
async function isbnCover(isbn: string | null): Promise<IsbnCover> {
  const url = openLibraryIsbnCoverUrl(isbn);
  if (!url) return { cover: null, limited: false };
  if (Date.now() < isbnCoversPausedUntil) return { cover: null, limited: true };
  let limited = false;
  const cover = await fetchCoverAt(url, status => {
    if (!isIsbnCoverLimit(status)) return;
    limited = true;
    isbnCoversPausedUntil = Date.now() + ISBN_COVERS_PAUSE_MS;
  });
  return cover ? { cover } : { cover: null, limited };
}

/** The cover by its ISBN from the covers server, or null as `fetchCover`. */
async function fetchCoverByIsbn(isbn: string | null): Promise<string | null> {
  return (await isbnCover(isbn)).cover;
}

async function fetchCoverAt(
  url: string,
  refused?: (status: number) => void,
): Promise<string | null> {
  try {
    return await get(
      url,
      'image/*',
      async response => {
        if (!response.ok) refused?.(response.status);
        const type = response.headers.get('content-type') ?? '';
        if (!response.ok || !/^image\/(jpeg|png)/.test(type)) return null;
        if (response.url && !COVER_HOST.test(response.url)) return null;
        const blob = await response.blob();
        if (blob.size === 0 || blob.size > MAX_COVER_BYTES) return null;
        const uri = await dataUri(blob);
        return /^data:image\/(jpeg|png);base64,/.test(uri) ? uri : null;
      },
    );
  } catch {
    return null;
  }
}

let configured = false;

/** NetInfo pings a server by default to test reachability; the app turns that off. */
function configureNetInfo(): void {
  if (configured) return;
  configured = true;
  NetInfo.configure({
    reachabilityShouldRun: () => false,
    useNativeReachability: true,
    shouldFetchWiFiSSID: false,
  });
}

/** How the phone is connected now, for Settings. Reads the phone's state only: no request goes out. */
export async function connection(): Promise<Connection> {
  configureNetInfo();
  return connectionOf(await NetInfo.fetch());
}

/** Calls `fn` whenever the connection changes. Returns a function that stops listening. */
export function watchConnection(fn: (now: Connection) => void): () => void {
  configureNetInfo();
  return NetInfo.addEventListener(state => fn(connectionOf(state)));
}

function connectionOf(state: {
  isConnected: boolean | null;
  type: string;
}): Connection {
  if (state.isConnected !== true) return 'offline';
  if (state.type === 'wifi') return 'wifi';
  if (state.type === 'cellular') return 'cellular';
  return 'other';
}

export const openLibrary: BookLookup = {
  async online() {
    configureNetInfo();
    const state = await NetInfo.fetch();
    // Only `isConnected`: iOS never reports `isInternetReachable` itself, and with the pings off
    // NetInfo then sets it to false, so the iPhone always looked offline. A network with no real
    // internet ends in "Couldn't reach Open Library" instead.
    return state.isConnected === true;
  },

  async find(isbn, options) {
    const found = await get(
      openLibraryUrl(isbn),
      'application/json',
      async response => {
        if (!response.ok)
          throw new Error(`Open Library answered ${response.status}`);
        return parseOpenLibrary(await response.json(), isbn);
      },
      options?.background,
    );
    if (!found) return null;
    const cover = found.coverId ? await fetchCover(found.coverId) : null;
    return { ...found, cover };
  },

  search(title, author) {
    return searchBooks(title, author);
  },

  async findMany(isbns) {
    const found: Record<string, FoundBook> = {};
    for (let i = 0; i < isbns.length; i += ISBN_BATCH_SIZE) {
      const batch = isbns.slice(i, i + ISBN_BATCH_SIZE);
      const url = openLibraryBatchUrl(batch);
      if (!url) continue;
      Object.assign(
        found,
        await get(
          url,
          'application/json',
          async response => {
            if (!response.ok)
              throw new Error(`Open Library answered ${response.status}`);
            return parseOpenLibraryBatch(await response.json(), batch);
          },
          true,
        ),
      );
    }
    return found;
  },

  cover: fetchCover,

  coverByIsbn: fetchCoverByIsbn,

  async editions(book) {
    // Its own ID names the work: no search (2026-12-16).
    const own = book.olWork ? parseOlWork(book.olWork) : null;
    if (own) {
      const editions = await editionsOf(book, { workKey: `/works/${own}` });
      if (editions.length > 0) return editions;
    }
    return editionsOf(book, await workHit(book));
  },

  async details(book) {
    const hit = await workHit(book);
    if (!hit) return null;
    const workUrl = hit.workKey ? openLibraryWorkUrl(hit.workKey) : null;
    let description: string | null = null;
    if (workUrl) {
      try {
        description = await get(workUrl, 'application/json', async response =>
          response.ok ? parseWorkDescription(await response.json()) : null,
        );
      } catch {
        description = null;
      }
    }
    return {
      publisher: hit.publisher,
      published: hit.published,
      subjects: hit.subjects,
      description,
      coverId: hit.coverId,
      workId: hit.workKey ? parseOlWork(hit.workKey) : null,
    };
  },

  async coverFor(book, options) {
    const background = options?.background ?? false;
    const byIsbn = await isbnCover(book.isbn);
    if (byIsbn.cover) return byIsbn.cover;
    const hit = await workHit(book, background);
    const own = hit?.coverId ? await fetchCover(hit.coverId) : null;
    if (own) return own;
    // The search made above is the one the editions need: it isn't asked twice (2026-12-16).
    const editions = await editionsOf(book, hit, background);
    for (const edition of editions.slice(0, 3)) {
      if (edition.coverId === hit?.coverId) continue;
      const cover = await fetchCover(edition.coverId);
      if (cover) return cover;
    }
    // The covers server may well have it: not "not found", only not yet (2026-12-16).
    if (!('limited' in byIsbn) || !byIsbn.limited) return null;
    throw new LookupError(
      'busy',
      "Open Library's limit for covers by ISBN was reached",
      'isbnLimit',
    );
  },
};

async function searchBooks(
  title: string,
  author: string,
  background = false,
): Promise<FoundBook[]> {
  const ask = (t: string, a: string) =>
    get(
      openLibrarySearchUrl(t, a),
      'application/json',
      async response => {
        if (!response.ok)
          throw new Error(`Open Library answered ${response.status}`);
        return parseSearch(await response.json());
      },
      background,
    );
  const found = await ask(title, author);
  // Nothing that is this title by this author (0.11.0): the same title search without the
  // author, its hits marked so the author can be checked.
  if (!author.trim() || found.some(f => matchesBook(f, title, author)))
    return found;
  const byTitle = await ask(title, '');
  const same = byTitle.filter(f => matchesBook(f, title, ''));
  if (same.length === 0) return found;
  return same.map(f => ({ ...f, titleOnly: true as const }));
}

/**
 * Every cover across the book's editions, from the work `hit` already found; without a work, the
 * title search's covers.
 */
async function editionsOf(
  book: { title: string; author: string },
  hit: { workKey: string | null } | null,
  background = false,
): Promise<EditionCover[]> {
  const url = hit?.workKey ? openLibraryEditionsUrl(hit.workKey) : null;
  const fromEditions = url
    ? await get(
        url,
        'application/json',
        async response =>
          response.ok ? parseEditions(await response.json()) : [],
        background,
      ).catch(() => [] as EditionCover[])
    : [];
  if (fromEditions.length > 0) return fromEditions;
  const found = await searchBooks(book.title, book.author, background);
  return found
    .map(f => f.coverId)
    .filter((id): id is number => id !== null)
    .map(coverId => ({
      editionKey: `cover:${coverId}`,
      coverId,
      year: null,
    }));
}

/**
 * The book's work: by ISBN, or by title and author; with no ISBN and no hit, by the title alone
 * (0.11.0), as the title search does.
 */
async function workHit(book: BookQuery, background = false) {
  const ask = (b: BookQuery) =>
    get(
      openLibraryDetailsUrl(b),
      'application/json',
      async response => {
        if (!response.ok)
          throw new Error(`Open Library answered ${response.status}`);
        return parseWorkHit(await response.json());
      },
      background,
    );
  // Its own ID first (2026-12-16); one Open Library doesn't know falls back to the ISBN or title.
  if (book.olWork && parseOlWork(book.olWork)) {
    const own = await ask(book);
    if (own) return own;
  }
  const plain = { ...book, olWork: null };
  const hit = await ask(plain);
  if (hit || book.isbn || !book.author.trim()) return hit;
  return ask({ ...plain, author: '' });
}

let current: BookLookup = openLibrary;

/** Tests swap in a fake. */
export function setBookLookup(lookup: BookLookup): void {
  current = lookup;
}

export function bookLookup(): BookLookup {
  return current;
}
