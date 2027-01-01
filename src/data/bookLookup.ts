// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The app's internet lookups, only as Settings allows: an ISBN sent to Open Library, or a book's
 * title and author when it has no ISBN, or the words typed in Search (1.2), then, if Open Library has one, that book's cover image by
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

import {
  BUSY_RETRIES,
  COVER_RETRY_WAITS_MS,
  COVER_TIMEOUT_MS,
  ISBN_BATCH_SIZE,
  MAX_FAILED_COVERS,
  ISBN_COVERS_PAUSE_MS,
  OPEN_LIBRARY_PACE_MS,
  OPEN_LIBRARY_SLOW_PACE_MS,
  OPEN_LIBRARY_SWEEP_PACE_MS,
  busyWaitMs,
  isIsbnCoverLimit,
  openLibraryBatchUrl,
  openLibraryCoverUrl,
  openLibraryIsbnCoverUrl,
  openLibraryLargeCoverUrl,
  openLibraryDetailsUrl,
  parseOlWork,
  openLibraryEditionsUrl,
  openLibraryWorkUrl,
  openLibraryFindUrl,
  openLibraryLanguagesUrl,
  openLibraryTryUrl,
  openLibraryWorkTryUrl,
  openLibraryUrl,
  parseEditions,
  parseOpenLibrary,
  parseLanguage,
  parseOpenLibraryBatch,
  parseSearch,
  parseSearchPage,
  matchesBook,
  parseWorkDescription,
  parseWorkHit,
  searchTries,
} from '../domain/bookLookup';
import { isPlaceholderTitle } from '../domain/importCsv';
import { toIsbn13 } from '../domain/isbn';
import { inOwnScript, mayBeSpelled } from '../domain/nativeScript';
import type {
  BusyReason,
  Connection,
  LookupFailure,
} from '../domain/lookupErrorText';
import {
  NO_FACTS,
  openLibraryEditionUrl,
  parseEdition,
} from '../domain/editionFacts';
import type { LibraryHit } from '../domain/otherLibraries';
import type {
  BookDetails,
  EditionCover,
  FoundBook,
  SearchHit,
  SearchPage,
  SearchTry,
  WorkHit,
} from '../domain/bookLookup';

import { USER_AGENT, dataUri } from './lookupHttp';
import {
  libraryBookByIsbn,
  libraryBooksByIsbn,
  libraryBooksByTitle,
  libraryCover,
  libraryCoverFor,
  mayAskOthers,
  searchLibraries,
} from './otherLibraries';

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
  /**
   * One page of Search (F25, 1.2), five books, for the words typed or an ISBN; pages count from 1.
   * An ISBN gives that edition's title, page count and cover. Throws when unreachable.
   */
  searchPage(query: string, page: number): Promise<SearchPage>;
  /**
   * Search in the other libraries (2026-12-30): when Open Library found nothing, or the reader taps
   * Look in other libraries. Throws when none of them answered.
   */
  searchElsewhere(query: string): Promise<LibraryHit[]>;
  /** A cover from Inventaire, by its name there; null when it has none. */
  elsewhereCover(hash: string): Promise<string | null>;
  /** A work's description by its Open Library ID, or null if it has none. Throws when unreachable. */
  description(workId: string): Promise<string | null>;
  /**
   * One cover by its Open Library id, or null when Open Library has no image there. Throws a
   * `LookupError` when it couldn't be downloaded (too slow, no network, a server error), after
   * trying again: a failure is never "no cover" (2026-12-16).
   */
  cover(coverId: number): Promise<string | null>;
  /**
   * One cover by the book's ISBN, straight from the covers server (2026-12-15), or null if it
   * has none or the ISBN isn't one. Throws as `cover` when it couldn't be downloaded.
   */
  coverByIsbn(isbn: string | null): Promise<string | null>;
  /**
   * The large image of a cover (2026-12-30), by its id or the book's ISBN, for the 3D book. Null
   * when there is none; throws as `cover` when it couldn't be downloaded.
   */
  largeCover(
    cover: { coverId: number } | { isbn: string },
  ): Promise<string | null>;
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
   * details make, then the work's cover by its cover id; then every edition's cover in turn until
   * one downloads; last, any book of this title, even by another author (2026-12-16: a binding is
   * the last option). Null only when Open Library has no image for any of them. Throws when the
   * API server is unreachable, or when covers failed to download: tried again later.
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
let coverRetryWaits: readonly number[] = COVER_RETRY_WAITS_MS;
/** A medium cover is about 10 to 30 KB, a large one 30 to 150; anything far bigger isn't one. */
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

/**
 * Tests only: the least time between API requests, for the reader's and background ones, and the
 * waits before a failed cover is asked for again (none unless given).
 */
export function setLookupPace(
  ms: number,
  sweepMs: number = ms,
  coverWaits: readonly number[] = [],
): void {
  paceMs = ms;
  coverRetryWaits = coverWaits;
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
  timeoutMs = TIMEOUT_MS,
): Promise<T> {
  const api = accept !== 'image/*';
  for (let attempt = 0; ; attempt++) {
    if (api) await paceOpenLibrary(background);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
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

/**
 * What asking for one cover image gave (2026-12-16): the image; `missing` when Open Library has no
 * image there (a 404, its blank placeholder, a file far too big to be a cover); or `failed` when it
 * couldn't be downloaded (too slow, no network, a server error, a limit), to be tried again later.
 */
export type CoverFetch =
  | { image: string }
  | { missing: true }
  | { failed: LookupError };

/** One cover image by its cover id. */
function fetchCover(coverId: number): Promise<CoverFetch> {
  return fetchCoverAt(openLibraryCoverUrl(coverId));
}

/** An image's answer as a value: the image, a missing one, or the failure to throw. */
function imageOrNull(got: CoverFetch): string | null {
  if ('image' in got) return got.image;
  if ('failed' in got) throw got.failed;
  return null;
}

/**
 * The cover by its ISBN from the covers server. `limited` when its limit for covers by ISBN was
 * reached just now or a little while ago (2026-12-16): then no request goes for a while.
 */
async function isbnCover(
  isbn: string | null,
): Promise<CoverFetch | { limited: true }> {
  const url = openLibraryIsbnCoverUrl(isbn);
  if (!url) return { missing: true };
  if (Date.now() < isbnCoversPausedUntil) return { limited: true };
  let limited = false;
  const cover = await fetchCoverAt(url, status => {
    if (!isIsbnCoverLimit(status)) return;
    limited = true;
    isbnCoversPausedUntil = Date.now() + ISBN_COVERS_PAUSE_MS;
  });
  return limited && !('image' in cover) ? { limited: true } : cover;
}

/** The cover by its ISBN from the covers server, as `cover` gives it. */
async function fetchCoverByIsbn(isbn: string | null): Promise<string | null> {
  const got = await isbnCover(isbn);
  if ('limited' in got)
    throw new LookupError(
      'busy',
      "Open Library's limit for covers by ISBN was reached",
      'isbnLimit',
    );
  return imageOrNull(got);
}

const wait = (ms: number) =>
  ms > 0 ? new Promise<void>(resolve => setTimeout(resolve, ms)) : Promise.resolve();

/**
 * One cover image, taking its time (`COVER_TIMEOUT_MS`), and asked for again after each of
 * `COVER_RETRY_WAITS_MS` while it fails for a reason other than a limit (2026-12-16).
 */
async function fetchCoverAt(
  url: string,
  refused?: (status: number) => void,
): Promise<CoverFetch> {
  let got = await fetchCoverOnce(url, refused);
  for (const ms of coverRetryWaits) {
    if (!('failed' in got) || got.failed.kind === 'busy') return got;
    await wait(ms);
    got = await fetchCoverOnce(url, refused);
  }
  return got;
}

async function fetchCoverOnce(
  url: string,
  refused?: (status: number) => void,
): Promise<CoverFetch> {
  try {
    return await get<CoverFetch>(
      url,
      'image/*',
      async response => {
        if (!response.ok) {
          refused?.(response.status);
          const status = response.status;
          if (status === 403 || status === 429)
            return {
              failed: new LookupError(
                'busy',
                `The covers server answered ${status}`,
                'limit',
              ),
            };
          if (status >= 500 || status === 408)
            return {
              failed: new LookupError(
                'server',
                `The covers server answered ${status}`,
              ),
            };
          return { missing: true };
        }
        // Somewhere that isn't Open Library's covers (a Wi-Fi sign-in page, say): not an answer.
        if (response.url && !COVER_HOST.test(response.url))
          return {
            failed: new LookupError('network', 'A cover request ended elsewhere'),
          };
        const type = response.headers.get('content-type') ?? '';
        if (!/^image\/(jpeg|png)/.test(type))
          // Its blank placeholder is a GIF: no image for this cover.
          return /^image\//.test(type)
            ? { missing: true }
            : {
                failed: new LookupError(
                  'server',
                  `A cover came as ${type || 'nothing'}`,
                ),
              };
        const blob = await response.blob();
        if (blob.size > MAX_COVER_BYTES) return { missing: true };
        if (blob.size === 0)
          return { failed: new LookupError('server', 'An empty cover') };
        // Android's blobs carry no type, so its reader says `application/octet-stream`: the image's
        // type comes from the answer's content type, checked above, on both platforms.
        const kind = /^image\/png/.test(type) ? 'png' : 'jpeg';
        const uri = await dataUri(blob);
        const at = uri.indexOf(';base64,');
        const body = at === -1 ? '' : uri.slice(at + ';base64,'.length);
        return uri.startsWith('data:') && body
          ? { image: `data:image/${kind};base64,${body}` }
          : { failed: new LookupError('server', 'An unreadable cover') };
      },
      false,
      COVER_TIMEOUT_MS,
    );
  } catch (error) {
    return { failed: toLookupError(error) };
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
    const found = await editionBy(isbn, options?.background);
    if (!found) {
      const other = await libraryBookByIsbn(isbn);
      if (!other) return null;
      const cover = other.coverHash
        ? await libraryCover(other.coverHash).catch(() => null)
        : null;
      return { ...other, cover };
    }
    const got = found.coverId ? await fetchCover(found.coverId) : null;
    if (got && 'image' in got) return { ...found, cover: got.image };
    // A cover that failed to download is Open Library's to give later.
    const none = !got || 'missing' in got;
    return {
      ...found,
      cover: none ? await libraryCoverFor({ ...found, isbn }) : null,
    };
  },

  async search(title, author) {
    const found = await searchBooks(title, author);
    // None of them is the book: another library may have it.
    const others = found.some(book => matchesBook(book, title, ''))
      ? []
      : await libraryBooksByTitle(title, author);
    return [
      ...others,
      ...found.map(book => inOwnScript(book, { title, author })),
    ];
  },

  async searchPage(query, page) {
    const isbn = toIsbn13(query);
    const search = () =>
      get(openLibraryFindUrl(query, page), 'application/json', async response => {
        // Words it finds too vague to look for, such as "the", are refused with a 422.
        if (response.status === 422) return { hits: [], total: 0 };
        if (!response.ok)
          throw new Error(`Open Library answered ${response.status}`);
        const { hits, total } = parseSearchPage(await response.json());
        const asked = { title: query, author: '' };
        return { hits: hits.map(hit => inOwnScript(hit, asked)), total };
      });
    if (!isbn) return search();
    // The edition has the title, pages and cover; the search has its work and the year. Either
    // alone will do.
    const [work, edition] = await Promise.allSettled([
      search(),
      editionBy(isbn),
    ]);
    if (work.status === 'rejected' && edition.status === 'rejected')
      throw work.reason;
    const hit = work.status === 'fulfilled' ? work.value.hits[0] : undefined;
    const own = edition.status === 'fulfilled' ? edition.value : null;
    if (!hit && !own) {
      // One failed, so this isn't "not found".
      if (work.status === 'rejected') throw work.reason;
      if (edition.status === 'rejected') throw edition.reason;
      return { hits: [], total: 0 };
    }
    const book: SearchHit = {
      title: own?.title ?? hit!.title,
      author: own?.author || (hit?.author ?? ''),
      totalPages: own?.totalPages ?? hit?.totalPages ?? null,
      coverId: own?.coverId ?? hit?.coverId ?? null,
      workId: hit?.workId ?? null,
      year: hit?.year ?? null,
      isbn,
    };
    return { hits: [book], total: 1 };
  },

  searchElsewhere: searchLibraries,
  elsewhereCover: libraryCover,

  async description(workId) {
    const url = openLibraryWorkUrl(`/works/${workId}`);
    if (!url) return null;
    return get(url, 'application/json', async response => {
      if (response.status === 404) return null;
      if (!response.ok)
        throw new Error(`Open Library answered ${response.status}`);
      return parseWorkDescription(await response.json());
    });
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
    const missing = mayAskOthers()
      ? isbns.filter(isbn => !found[isbn])
      : [];
    return {
      ...(await inTheirScript(found, true)),
      ...(await libraryBooksByIsbn(missing)),
    };
  },

  async cover(coverId) {
    return imageOrNull(await fetchCover(coverId));
  },

  coverByIsbn: fetchCoverByIsbn,

  async largeCover(cover) {
    const url = openLibraryLargeCoverUrl(cover);
    if (!url) return null;
    if ('isbn' in cover && isbnCoversPaused())
      throw new LookupError(
        'busy',
        "Open Library's limit for covers by ISBN was reached",
        'isbnLimit',
      );
    return imageOrNull(
      await fetchCoverAt(url, status => {
        if ('isbn' in cover && isIsbnCoverLimit(status))
          isbnCoversPausedUntil = Date.now() + ISBN_COVERS_PAUSE_MS;
      }),
    );
  },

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
    if (!hit) {
      const other =
        (book.isbn ? await libraryBookByIsbn(book.isbn) : null) ??
        (isPlaceholderTitle(book.title.trim())
          ? undefined
          : (await libraryBooksByTitle(book.title, book.author))[0]);
      return other
        ? {
            publisher: other.facts.publisher,
            published: other.year,
            subjects: [],
            description: null,
            series: null,
            edition: other.facts,
            coverId: null,
            workId: null,
          }
        : null;
    }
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
    const own = await ownEdition(book, hit);
    return {
      publisher: hit.publisher,
      published: hit.published,
      subjects: hit.subjects,
      description,
      ...own,
      coverId: hit.coverId,
      workId: hit.workKey ? parseOlWork(hit.workKey) : null,
    };
  },

  async coverFor(book, options) {
    const background = options?.background ?? false;
    /** Covers that failed to download: the lookup ends in the first of them, to try again. */
    const failures: LookupError[] = [];
    const tried = new Set<number>();
    const enoughFailed = () => failures.length >= MAX_FAILED_COVERS;
    const byId = async (coverId: number): Promise<string | null> => {
      if (tried.has(coverId) || enoughFailed()) return null;
      tried.add(coverId);
      const got = await fetchCover(coverId);
      if ('image' in got) return got.image;
      if ('failed' in got) failures.push(got.failed);
      return null;
    };
    const finish = (limited: boolean): null => {
      if (failures.length > 0) throw failures[0];
      // The covers server may well have it: not "not found", only not yet (2026-12-16).
      if (limited)
        throw new LookupError(
          'busy',
          "Open Library's limit for covers by ISBN was reached",
          'isbnLimit',
        );
      return null;
    };
    const byIsbn = await isbnCover(book.isbn);
    if ('image' in byIsbn) return byIsbn.image;
    const limited = 'limited' in byIsbn;
    if ('failed' in byIsbn) failures.push(byIsbn.failed);
    const hit = await workHit(book, background);
    const own = hit?.coverId ? await byId(hit.coverId) : null;
    if (own) return own;
    // The search made above is the one the editions need: it isn't asked twice (2026-12-16), nor
    // again when it found no work (2026-12-30).
    // Every edition's cover in turn, until one downloads (2026-12-16).
    for (const edition of hit ? await editionsOf(book, hit, background) : []) {
      if (enoughFailed()) break;
      const cover = await byId(edition.coverId);
      if (cover) return cover;
    }
    // Then this very book at Inventaire (user's decision 2026-12-30), once Open Library has answered
    // that it has no picture: never because it was slow or busy.
    if (failures.length === 0 && !limited) {
      const other = await libraryCoverFor(book, background);
      if (other) return other;
    }
    // Last, any book of this title, even by another author: a binding is the last option, and a
    // wrong book's cover is a risk the reader takes (user's decision 2026-12-16).
    const title = book.title.trim();
    if (enoughFailed() || !title || isPlaceholderTitle(title))
      return finish(limited);
    for (const found of await searchFor({ title, author: '' }, background)) {
      if (enoughFailed()) break;
      const cover = found.coverId ? await byId(found.coverId) : null;
      if (cover) return cover;
    }
    return finish(limited);
  },
};

/**
 * Indian books in the script printed on them (2026-12-30). The answer by ISBN leaves the language
 * out, so one more request asks it, by the same ISBNs, and only for titles that look like a library
 * spelling. When it fails the titles stay as they came.
 */
async function inTheirScript(
  found: Record<string, FoundBook>,
  background: boolean,
): Promise<Record<string, FoundBook>> {
  const isbns = Object.keys(found).filter(isbn =>
    mayBeSpelled(found[isbn]!.title),
  );
  const out = { ...found };
  for (let i = 0; i < isbns.length; i += ISBN_BATCH_SIZE) {
    const batch = isbns.slice(i, i + ISBN_BATCH_SIZE);
    const url = openLibraryLanguagesUrl(batch);
    if (!url) continue;
    const json: unknown = await get(
      url,
      'application/json',
      async response => (response.ok ? response.json() : null),
      background,
    ).catch(() => null);
    for (const isbn of batch) {
      const language = parseLanguage(json, isbn);
      if (language) out[isbn] = inOwnScript({ ...found[isbn]!, language });
    }
  }
  return out;
}

/** The edition with this ISBN, from the Books API, or null if Open Library doesn't know it. */
async function editionBy(
  isbn: string,
  background = false,
): Promise<FoundBook | null> {
  const book = await get(
    openLibraryUrl(isbn),
    'application/json',
    async response => {
      if (!response.ok)
        throw new Error(`Open Library answered ${response.status}`);
      return parseOpenLibrary(await response.json(), isbn);
    },
    background,
  );
  return book && (await inTheirScript({ [isbn]: book }, background))[isbn]!;
}

/**
 * The reader's own edition, by its ISBN (2026-12-30), and the series: the search's own, else the
 * edition's. A translation's original title is the work's, when the edition doesn't say. An answer
 * that can't be had leaves `edition` out, so it is asked for again another time.
 */
async function ownEdition(
  book: BookQuery,
  hit: WorkHit,
): Promise<Pick<BookDetails, 'series' | 'edition'>> {
  const url = openLibraryEditionUrl(book.isbn);
  if (!url) return { series: hit.series };
  try {
    const said = await get(url, 'application/json', async response => {
      if (response.status === 404) return null;
      if (!response.ok)
        throw new Error(`Open Library answered ${response.status}`);
      return parseEdition(await response.json());
    });
    const facts = said?.facts ?? NO_FACTS;
    const first =
      said?.translated &&
      hit.title &&
      !matchesBook({ title: hit.title, author: '' }, book.title, '')
        ? hit.title
        : null;
    return {
      series: hit.series ?? said?.series ?? null,
      edition: { ...facts, originalTitle: facts.originalTitle ?? first },
    };
  } catch {
    return { series: hit.series };
  }
}

/** One search, as Open Library answers it. */
function searchFor(ask: SearchTry, background = false): Promise<FoundBook[]> {
  return get(
    openLibraryTryUrl(ask),
    'application/json',
    async response => {
      // Words it finds too vague to look for are refused with a 422, as in Search.
      if (response.status === 422) return [];
      if (!response.ok)
        throw new Error(`Open Library answered ${response.status}`);
      return parseSearch(await response.json());
    },
    background,
  );
}

/**
 * The books found for a title and author, asking in turn as `searchTries` says until one of them
 * is the book (2026-12-30). When none is, the ones of that title by someone else, marked so the
 * author can be checked (0.11.0); else whatever came nearest, for the reader to judge.
 */
async function searchBooks(
  title: string,
  author: string,
  background = false,
): Promise<FoundBook[]> {
  /** What both the title and the author found: nearer than what a looser search does. */
  let both: FoundBook[] = [];
  let last: FoundBook[] = [];
  for (const [i, ask] of searchTries(title, author, background).entries()) {
    const found = await searchFor(ask, background);
    const right = found.filter(f => matchesBook(f, title, author));
    if (right.length > 0)
      return [...right, ...found.filter(f => !right.includes(f))];
    if (i === 0 && author.trim()) both = found;
    else {
      const same = found.filter(f => matchesBook(f, title, ''));
      if (same.length > 0)
        return same.map(f => ({ ...f, titleOnly: true as const }));
    }
    if (found.length > 0) last = found;
  }
  return both.length > 0 ? both : last;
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
  // An ISBN-only import's "ISBN 978…" title would only find other books.
  if (isPlaceholderTitle(book.title.trim())) return [];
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
 * The book's work: by its own ID, its ISBN, or its title and author as `searchTries` asks. A looser
 * search is only believed when its hit has the book's title (2026-12-30), so a book never gets
 * another's details; one with an ISBN Open Library doesn't know needs the author to agree as well.
 */
async function workHit(
  book: BookQuery,
  background = false,
): Promise<WorkHit | null> {
  const ask = (url: string): Promise<unknown> =>
    get(
      url,
      'application/json',
      async response => {
        // Words too vague to look for, as in Search.
        if (response.status === 422) return null;
        if (!response.ok)
          throw new Error(`Open Library answered ${response.status}`);
        return response.json();
      },
      background,
    );
  // Its own ID first (2026-12-16); one Open Library doesn't know falls back to the ISBN or title.
  if (book.olWork && parseOlWork(book.olWork)) {
    const own = parseWorkHit(await ask(openLibraryDetailsUrl(book)));
    if (own) return own;
  }
  const { isbn, title, author } = book;
  if (isbn) {
    const hit = parseWorkHit(
      await ask(openLibraryDetailsUrl({ ...book, olWork: null })),
    );
    if (hit) return hit;
  }
  // An ISBN-only import's "ISBN 978…" title would only find other books.
  if (isPlaceholderTitle(title.trim())) return null;
  for (const [i, by] of searchTries(title, author, background).entries()) {
    const json = await ask(openLibraryWorkTryUrl(by));
    const hit =
      parseWorkHit(json, found => matchesBook(found, title, author)) ??
      (isbn
        ? null
        : parseWorkHit(json, found => matchesBook(found, title, '')) ??
          // Open Library matched both the title and the author, only spelled otherwise.
          (i === 0 && author.trim() ? parseWorkHit(json) : null));
    if (hit) return hit;
  }
  return null;
}

let current: BookLookup = openLibrary;

/** Tests swap in a fake. */
export function setBookLookup(lookup: BookLookup): void {
  current = lookup;
}

export function bookLookup(): BookLookup {
  return current;
}
