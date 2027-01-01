// SPDX-License-Identifier: AGPL-3.0-or-later
/** Reading what Open Library says about an ISBN. The request itself lives in `data/bookLookup.ts`. */
import { isObject } from './docJson';
import { seriesOfDoc } from './editionFacts';
import type { EditionFacts, Series } from './editionFacts';
import { normalise } from './importCsv';
import { toIsbn13 } from './isbn';
import { hasDevanagari, romanise, soundKey } from './romanise';

export interface FoundBook {
  title: string;
  author: string;
  /** Null when Open Library doesn't know the page count. */
  totalPages: number | null;
  /** Open Library's id for the cover image, or null when it has none. */
  coverId: number | null;
  /** The cover at Inventaire, by its name there, when the book came from it (2026-12-30). */
  coverHash?: string;
  /** Who published it, as Open Library lists them: how a book with no author is known. */
  publishers?: string[];
  /** The language's code at Open Library, like `hin`, when it was asked for and is known. */
  language?: string;
  /**
   * Found by the title alone, after nothing matched the title and author together (0.11.0): the
   * author may differ, so it is shown to be checked.
   */
  titleOnly?: true;
}

/**
 * Lower case, accents and punctuation gone, a leading article dropped, single spaces. Letters of
 * every script stay (2026-12-30): only a-z and 0-9 did, so any two Hindi titles were the same.
 */
function plain(text: string): string {
  return normalise(text).replace(/^(the|a|an) /, '');
}

/**
 * The title as a catalogue has it: no subtitle (after a colon, a dash or brackets), and an article
 * put last back in front ("Mirror of the Sea, The").
 */
export function plainTitle(title: string): string {
  const main = title.split(/\s*[:([]|\s+[-–—]\s+/)[0]!.trim() || title.trim();
  const last = /^(.+), (the|a|an)$/i.exec(main);
  return last ? `${last[2]} ${last[1]}` : main;
}

const mainTitle = (title: string) => plain(plainTitle(title));

/**
 * The words of a name that count: initials and single letters are left out, also where a letter
 * carries a vowel sign.
 */
function nameWords(name: string): string[] {
  return plain(name)
    .split(' ')
    .filter(w => w.replace(/\p{M}/gu, '').length > 1);
}

/** A key shorter than this says too little to tell two books by. */
const MIN_SOUND_KEY = 3;

/** Whether one of the two is in Devanagari and they are the same words, by their sound. */
function soundsLike(a: string, b: string): boolean {
  if (hasDevanagari(a) === hasDevanagari(b)) return false;
  const key = soundKey(a);
  return key.length >= MIN_SOUND_KEY && key === soundKey(b);
}

/** Whether every name in `wanted` that counts is in `name`; in another script, one that is. */
function sameName(name: string, wanted: string): boolean {
  const words = nameWords(wanted);
  if (words.length === 0) return true;
  const have = nameWords(name);
  return (
    words.every(w => have.includes(w)) ||
    words.some(w => have.some(h => soundsLike(h, w)))
  );
}

/**
 * Whether a search hit is the book asked for (0.11.0): the same main title, and an author whose
 * surname and other full names are all among the hit's. Case, accents, punctuation, initials, a
 * leading article and a subtitle don't count. With no author asked for, the title alone decides.
 * A title in Devanagari also matches the same words in Latin letters, and a journal or guidebook
 * matches on who published it, which readers give as its author (2026-12-30).
 */
export function matchesBook(
  hit: { title: string; author: string; publishers?: readonly string[] },
  title: string,
  author: string,
): boolean {
  const wanted = mainTitle(title);
  if (wanted === '') return false;
  if (
    mainTitle(hit.title) !== wanted &&
    !soundsLike(plainTitle(hit.title), plainTitle(title))
  )
    return false;
  return [hit.author, ...(hit.publishers ?? [])].some(name =>
    sameName(name, author),
  );
}

/** One way of asking for a book: by its title and author, or by words found anywhere in it. */
export type SearchTry = { title: string; author: string } | { words: string };

/** How many searches one book may take: with the reader waiting, and in the background. */
const MAX_TRIES = 4;
const MAX_BACKGROUND_TRIES = 2;

/**
 * The searches to make for a book, one after another until one of them finds it (2026-12-30): its
 * title and author as given, its plain title, its title alone, and all its words together, which
 * finds what the title search misses ("The Book of Disquiet"). A title in Devanagari is asked for
 * in Latin letters too, as libraries file it.
 */
export function searchTries(
  title: string,
  author: string,
  background = false,
): SearchTry[] {
  const given = title.trim();
  const by = author.trim();
  if (given === '') return [];
  const main = plainTitle(given);
  const first: SearchTry = { title: given, author: by };
  const words = (...parts: string[]): SearchTry => ({
    words: parts.filter(Boolean).join(' '),
  });
  if (hasDevanagari(given)) {
    const spelled = words(romanise(main));
    if (background) return [first, spelled];
    return by
      ? [
          first,
          words(romanise(main), romanise(by)),
          spelled,
          { title: main, author: '' },
        ]
      : [first, spelled];
  }
  if (background) return [first, words(main, by)].slice(0, MAX_BACKGROUND_TRIES);
  const tries: SearchTry[] = [first];
  if (main !== given) tries.push({ title: main, author: by });
  if (by) tries.push({ title: main, author: '' });
  tries.push(words(main, by));
  return tries.slice(0, MAX_TRIES);
}

/** The one URL the app sends an ISBN to: Open Library's Books API, by ISBN only. */
export function openLibraryUrl(isbn: string): string {
  return `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`;
}

/**
 * How the app names itself to Open Library: Stoddle, its version, and how to reach whoever makes
 * it (2026-12-16, user's decision): the public repository and the report address, both public
 * already. Open Library allows an app that gives a contact 3 requests a second, else 1. Nothing
 * about the reader goes with it.
 */
export function openLibraryUserAgent(
  version: string,
  link: string,
  email: string | null,
): string {
  return `Stoddle/${version} (${email ? `${link}; ${email}` : link})`;
}

/** The least time between two Open Library API requests: it allows an identified app 3 a second. */
export const OPEN_LIBRARY_PACE_MS = 400;

/** The pace once Open Library has said it's busy, for the rest of the launch (2026-12-14). */
export const OPEN_LIBRARY_SLOW_PACE_MS = 1000;

/**
 * The pace of lookups nobody is waiting for, the cover sweep and the import fill (2026-12-16): a
 * big library then never uses up Open Library's limit, and a lookup the reader asks for goes first.
 */
export const OPEN_LIBRARY_SWEEP_PACE_MS = 1000;

/** How many ISBNs one Books API request asks about, for the import fill and the cover sweep. */
export const ISBN_BATCH_SIZE = 20;

/**
 * How long covers by ISBN are left alone after the covers server said its limit was reached
 * (2026-12-16). Covers by cover id have no limit, so they go on.
 */
export const ISBN_COVERS_PAUSE_MS = 5 * 60_000;

/** The covers server's answers to a cover by ISBN that mean its limit was reached. */
export function isIsbnCoverLimit(status: number): boolean {
  return status === 403 || status === 429;
}

/**
 * How long a cover image may take (2026-12-16, user's decision: "take your time"): many covers
 * come from the Internet Archive after two redirects, which took up to 8 seconds on a good line.
 * API requests keep 10 seconds.
 */
export const COVER_TIMEOUT_MS = 30_000;

/**
 * The waits before a cover image that failed (too slow, no network, a server error) is asked for
 * again, once after each: a failure is never taken for "no cover" (2026-12-16).
 */
export const COVER_RETRY_WAITS_MS = [2_000, 6_000];

/**
 * How many covers of one book may fail to download before its lookup stops and says Open Library
 * couldn't be reached, to be tried again later. Covers Open Library has no image for don't count.
 */
export const MAX_FAILED_COVERS = 2;

/** How many times a request Open Library refused as busy is sent again before giving up. */
export const BUSY_RETRIES = 3;

const BUSY_WAITS_MS = [5_000, 15_000, 45_000];
/** The longest a `Retry-After` is followed; a longer one ends the lookup instead. */
const MAX_BUSY_WAIT_MS = 120_000;

/**
 * How long to hold every Open Library request after a busy answer: its `Retry-After` in seconds
 * when it gives one, else 5, 15, then 45 seconds. Null when the wait is too long to sit through.
 */
export function busyWaitMs(
  attempt: number,
  retryAfter: string | null,
): number | null {
  const given = retryAfter?.trim() ?? '';
  const seconds = given === '' ? NaN : Number(given);
  const wait =
    Number.isFinite(seconds) && seconds >= 0
      ? seconds * 1000
      : BUSY_WAITS_MS[Math.min(Math.max(0, attempt), BUSY_WAITS_MS.length - 1)];
  return wait > MAX_BUSY_WAIT_MS ? null : wait;
}

/**
 * The cover image for a cover id, medium size. The app builds this URL itself rather than
 * fetching one from the answer, so the second request can only ever go to Open Library's covers.
 */
export function openLibraryCoverUrl(coverId: number): string {
  return `https://covers.openlibrary.org/b/id/${coverId}-M.jpg`;
}

/**
 * A book's cover by its ISBN, straight from Open Library's covers server (2026-12-15, user's
 * decision): it answers while the API server is down, and needs no search first. `default=false`
 * makes a missing cover a 404 rather than a blank picture. Null for anything that isn't an ISBN.
 */
export function openLibraryIsbnCoverUrl(isbn: string | null): string | null {
  const digits = isbn?.replace(/[^0-9X]/gi, '').toUpperCase() ?? '';
  return ISBN.test(digits)
    ? `https://covers.openlibrary.org/b/isbn/${digits}-M.jpg?default=false`
    : null;
}

/**
 * The large image of a cover (2026-12-30), for the 3D book: by its cover id, or by the book's ISBN.
 */
export function openLibraryLargeCoverUrl(
  cover: { coverId: number } | { isbn: string },
): string | null {
  const medium =
    'coverId' in cover
      ? openLibraryCoverUrl(cover.coverId)
      : openLibraryIsbnCoverUrl(cover.isbn);
  return medium?.replace('-M.jpg', '-L.jpg') ?? null;
}

const COVER_URL =
  /^https:\/\/covers\.openlibrary\.org\/b\/id\/(\d{1,12})-[SML]\.jpg$/;

function coverIdOf(cover: unknown): number | null {
  if (!isObject(cover)) return null;
  for (const size of ['medium', 'large', 'small']) {
    const url = cover[size];
    const match = typeof url === 'string' ? COVER_URL.exec(url) : null;
    const id = match ? Number(match[1]) : 0;
    if (Number.isSafeInteger(id) && id > 0) return id;
  }
  return null;
}

const MAX_TEXT = 200;

function clean(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  return text === '' ? null : text.slice(0, MAX_TEXT);
}

/** An ISBN as the batch asks for it: digits and X only. Null for anything that isn't one. */
function isbnDigits(isbn: string): string | null {
  const digits = isbn.replace(/[^0-9X]/gi, '').toUpperCase();
  return ISBN.test(digits) ? digits : null;
}

/**
 * One Books API request for many ISBNs (2026-12-16): at most `ISBN_BATCH_SIZE`, each once, as
 * digits. Null when none is an ISBN.
 */
export function openLibraryBatchUrl(isbns: readonly string[]): string | null {
  const keys = [
    ...new Set(
      isbns.map(isbnDigits).filter((d): d is string => d !== null),
    ),
  ].slice(0, ISBN_BATCH_SIZE);
  if (keys.length === 0) return null;
  return `https://openlibrary.org/api/books?bibkeys=${keys
    .map(k => `ISBN:${k}`)
    .join(',')}&format=json&jscmd=data`;
}

/**
 * The books in a batch answer, by the ISBN as each was asked for. An ISBN Open Library doesn't
 * know is left out.
 */
export function parseOpenLibraryBatch(
  json: unknown,
  isbns: readonly string[],
): Record<string, FoundBook> {
  const found: Record<string, FoundBook> = {};
  for (const isbn of isbns) {
    const digits = isbnDigits(isbn);
    const book = digits ? parseOpenLibrary(json, digits) : null;
    if (book) found[isbn] = book;
  }
  return found;
}

/** The request for the languages of the editions with these ISBNs, which the batch leaves out. */
export function openLibraryLanguagesUrl(
  isbns: readonly string[],
): string | null {
  return openLibraryBatchUrl(isbns)?.replace(/data$/, 'details') ?? null;
}

/** An edition's language code in that answer, or null when it has none or several. */
export function parseLanguage(json: unknown, isbn: string): string | null {
  const digits = isbnDigits(isbn);
  const record = isObject(json) && digits ? json[`ISBN:${digits}`] : null;
  const details = isObject(record) ? record.details : null;
  const listed = isObject(details) ? details.languages : null;
  if (!Array.isArray(listed) || listed.length !== 1) return null;
  const only: unknown = listed[0];
  return isObject(only) && typeof only.key === 'string'
    ? /^\/languages\/([a-z]{3})$/.exec(only.key)?.[1] ?? null
    : null;
}

/** The book in an Open Library Books API answer, or null if it doesn't know the ISBN. */
export function parseOpenLibrary(
  json: unknown,
  isbn: string,
): FoundBook | null {
  if (!isObject(json)) return null;
  const record = json[`ISBN:${isbn}`];
  if (!isObject(record)) return null;
  const title = clean(record.title);
  if (!title) return null;
  const subtitle = clean(record.subtitle);
  const authors = Array.isArray(record.authors)
    ? record.authors
        .map(a => (isObject(a) ? clean(a.name) : null))
        .filter((name): name is string => name !== null)
    : [];
  const pages = record.number_of_pages;
  const publisher = Array.isArray(record.publishers)
    ? record.publishers
        .map(p => (isObject(p) ? clean(p.name) : null))
        .find(name => name !== null)
    : null;
  return {
    title:
      subtitle && title.length + subtitle.length < 80
        ? `${title}: ${subtitle}`
        : title,
    // A journal or a guidebook is known by who published it (2026-12-30).
    author: authors.join(', ') || (publisher ?? ''),
    totalPages:
      typeof pages === 'number' &&
      Number.isInteger(pages) &&
      pages > 0 &&
      pages < 100_000
        ? pages
        : null,
    coverId: coverIdOf(record.cover),
  };
}

const MAX_RESULTS = 5;
/** A classic has hundreds of publishers; the first few are enough to know a journal by. */
const MAX_PUBLISHERS = 20;
/**
 * The edition that answered a search (2026-12-30): a translation has its own title and cover. Open
 * Library gives it only when `key` is asked for too.
 */
const EDITION_FIELDS =
  'language,editions,editions.title,editions.cover_i,editions.number_of_pages,editions.language';

/**
 * Open Library's search by title and author, for a book with no ISBN. Only these two go, with the
 * fields wanted back; the ISBN still comes from the barcode only, so it isn't asked for.
 */
export function openLibrarySearchUrl(title: string, author: string): string {
  return openLibraryTryUrl({ title, author });
}

/** The search request for one of `searchTries`. */
export function openLibraryTryUrl(ask: SearchTry): string {
  return `https://openlibrary.org/search.json?${[
    ...tryQuery(ask),
    `fields=key,title,author_name,number_of_pages_median,cover_i,publisher,${EDITION_FIELDS}`,
    `limit=${MAX_RESULTS}`,
  ].join('&')}`;
}

/** What one try sends: the title and author, or the words. */
function tryQuery(ask: SearchTry): string[] {
  if ('words' in ask) return [`q=${encodeURIComponent(ask.words)}`];
  const author = ask.author.trim();
  return [
    `title=${encodeURIComponent(ask.title.trim())}`,
    ...(author ? [`author=${encodeURIComponent(author)}`] : []),
  ];
}

/** The books in an Open Library search answer, best match first, at most five. */
export function parseSearch(json: unknown): FoundBook[] {
  if (!isObject(json) || !Array.isArray(json.docs)) return [];
  return json.docs
    .slice(0, MAX_RESULTS)
    .map(bookOfDoc)
    .filter((book): book is FoundBook => book !== null);
}

/** A whole number above zero, else null. */
const whole = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    ? value
    : null;

/** A believable page count, else null. */
function pageCount(value: unknown): number | null {
  const pages = whole(value);
  return pages !== null && pages < 100_000 ? pages : null;
}

/**
 * One book of a search answer, or null without a title. Open Library names a work by its first
 * title, so "The Book of Disquiet" comes back as "Livro do Desassossego": when the edition that
 * answered has another title, the book goes by that one, with its cover and pages (2026-12-30).
 */
function bookOfDoc(doc: unknown): FoundBook | null {
  if (!isObject(doc)) return null;
  const work = clean(doc.title);
  if (!work) return null;
  const authors = Array.isArray(doc.author_name)
    ? doc.author_name
        .map(clean)
        .filter((name): name is string => name !== null)
    : [];
  const publishers = texts(doc.publisher, MAX_PUBLISHERS);
  const listed = isObject(doc.editions) ? doc.editions.docs : null;
  const first: unknown = Array.isArray(listed) ? listed[0] : null;
  const named = isObject(first) ? clean(first.title) : null;
  const edition =
    isObject(first) && named && plain(named) !== plain(work) ? first : null;
  // The work's languages are all its editions' together: one alone is surely this book's.
  const languages = texts(isObject(first) ? first.language : doc.language, 2);
  return {
    title: edition && named ? named : work,
    author:
      authors.slice(0, 3).join(', ') ||
      (publishers.length === 1 ? publishers[0]! : ''),
    ...(publishers.length > 0 ? { publishers } : {}),
    ...(languages.length === 1 ? { language: languages[0] } : {}),
    totalPages:
      pageCount(edition?.number_of_pages) ??
      pageCount(doc.number_of_pages_median),
    coverId: whole(edition?.cover_i) ?? whole(doc.cover_i),
  };
}

/** How many books one page of Search asks for (F25, 1.2). */
export const SEARCH_PAGE_SIZE = 5;

/** A result of Search (F25, 1.2): a book, its Open Library work ID and the year it came out. */
export interface SearchHit extends FoundBook {
  workId: string | null;
  year: string | null;
  /** The ISBN typed to find it, as an ISBN-13. It is never saved on the book. */
  isbn?: string;
}

export interface SearchPage {
  hits: SearchHit[];
  /** How many books Open Library found in all. */
  total: number;
}

/**
 * The words typed, and when they are in Devanagari, in Latin letters too, in the one request
 * (2026-12-30): libraries file most Hindi and Marathi books that way.
 */
function bothSpellings(query: string): string {
  if (!hasDevanagari(query)) return query.trim();
  // Brackets and quotes mean something to its search.
  const words = query.replace(/[()":]+/g, ' ').replace(/\s+/g, ' ').trim();
  return `(${words}) OR (${romanise(words)})`;
}

/**
 * Search's request (F25, 1.2): the words typed, matched against titles and authors, or an ISBN
 * asked for as one. Nothing else goes, not even the phone's language (user's decision 2026-12-23).
 * Pages count from 1.
 */
export function openLibraryFindUrl(query: string, page: number): string {
  const isbn = toIsbn13(query);
  return `https://openlibrary.org/search.json?${[
    isbn ? `isbn=${isbn}` : `q=${encodeURIComponent(bothSpellings(query))}`,
    `fields=key,title,author_name,number_of_pages_median,cover_i,publisher,first_publish_year,${EDITION_FIELDS}`,
    `page=${page}`,
    `limit=${SEARCH_PAGE_SIZE}`,
  ].join('&')}`;
}

/** One page of Search's answer, best match first. */
export function parseSearchPage(json: unknown): SearchPage {
  if (!isObject(json) || !Array.isArray(json.docs))
    return { hits: [], total: 0 };
  const hits: SearchHit[] = [];
  for (const doc of json.docs.slice(0, SEARCH_PAGE_SIZE)) {
    const book = bookOfDoc(doc);
    if (!book || !isObject(doc)) continue;
    hits.push({
      ...book,
      workId: typeof doc.key === 'string' ? parseOlWork(doc.key) : null,
      year: yearOf(doc.first_publish_year),
    });
  }
  const total = json.numFound;
  return {
    hits,
    total: typeof total === 'number' && total > 0 ? total : hits.length,
  };
}

function yearOf(year: unknown): string | null {
  return typeof year === 'number' &&
    Number.isInteger(year) &&
    year > 0 &&
    year < 3000
    ? String(year)
    : null;
}

/** More about a book, from the book view's Get details. Kept on the phone only. */
export interface BookDetails {
  publisher: string | null;
  /** The year the work was first published, as Open Library has it. */
  published: string | null;
  /** At most eight, Open Library's own words. */
  subjects: string[];
  /** The work's description, or null when Open Library has none. */
  description: string | null;
  /** The series it is in, when it is known (2026-12-30). */
  series?: Series | null;
  /** The reader's own edition, by its ISBN; left out until its record was asked for. */
  edition?: EditionFacts;
  fetchedAt: number;
}

/**
 * What the details search gives: the work's key, to ask for its description next, and the work's
 * own cover id, for a book that has no cover yet (2026-12-04).
 */
export interface WorkHit {
  workKey: string | null;
  coverId: number | null;
  publisher: string | null;
  published: string | null;
  subjects: string[];
  /** The work's own title: a translation's first one. */
  title: string | null;
  series: Series | null;
}

/** Enough to tell a book's genres by (1.2, `bookGenres`): the first few are often shelf words. */
export const MAX_SUBJECTS = 40;
const MAX_DESCRIPTION = 2000;
const WORK_KEY = /^\/works\/OL\d{1,12}W$/;
const ISBN = /^[0-9]{9}[0-9X]$|^[0-9]{13}$/;

const DETAIL_FIELDS =
  'fields=key,title,first_publish_year,publisher,subject,cover_i,series_name,series_position';

/**
 * A book's Open Library work ID (2026-12-16), from what the reader typed in Edit book: the ID
 * itself (`OL45804W`), its key (`/works/OL45804W`) or a link to its page on openlibrary.org.
 * Null for anything else, so only an Open Library work can ever be asked for.
 */
export function parseOlWork(text: string): string | null {
  const t = text.trim();
  const m =
    /^(?:(?:https?:\/\/)?(?:www\.)?openlibrary\.org)?\/works\/(OL\d{1,12}W)(?:[/.?#][^\s]*)?$/i.exec(t) ??
    /^(OL\d{1,12}W)$/i.exec(t);
  return m ? m[1]!.toUpperCase() : null;
}

/**
 * The search that finds a book's work: by its own Open Library ID when it has one (2026-12-16),
 * else by its ISBN when it has one, or else by its title and
 * author, the same two the title search sends. Only the fields wanted come back.
 */
export function openLibraryDetailsUrl(book: {
  isbn: string | null;
  title: string;
  author: string;
  olWork?: string | null;
}): string {
  const isbn = book.isbn?.replace(/[^0-9X]/gi, '').toUpperCase() ?? '';
  const work = book.olWork ? parseOlWork(book.olWork) : null;
  const by = work
    ? [`q=${encodeURIComponent(`key:/works/${work}`)}`]
    : isbn && ISBN.test(isbn)
      ? [`isbn=${isbn}`]
      : null;
  if (!by) return openLibraryWorkTryUrl(book);
  return `https://openlibrary.org/search.json?${[
    ...by,
    DETAIL_FIELDS,
    'limit=1',
  ].join('&')}`;
}

/** One of `searchTries` for a book's work: enough hits, with their names, to tell the right one. */
export function openLibraryWorkTryUrl(ask: SearchTry): string {
  return `https://openlibrary.org/search.json?${[
    ...tryQuery(ask),
    `${DETAIL_FIELDS},author_name,${EDITION_FIELDS}`,
    `limit=${MAX_RESULTS}`,
  ].join('&')}`;
}

/**
 * A work's own record, for its description. The app checks the key's shape itself, so this can
 * only ever reach an Open Library work.
 */
export function openLibraryWorkUrl(workKey: string): string | null {
  return WORK_KEY.test(workKey)
    ? `https://openlibrary.org${workKey}.json`
    : null;
}

/** At most this many editions are read for their covers; a popular book has a few hundred. */
export const MAX_EDITIONS = 1000;

/**
 * A work's editions, for Other covers: each edition lists its covers. As with the work's own
 * record, the key's shape is checked, so this can only ever reach an Open Library work.
 */
export function openLibraryEditionsUrl(workKey: string): string | null {
  return WORK_KEY.test(workKey)
    ? `https://openlibrary.org${workKey}/editions.json?limit=${MAX_EDITIONS}`
    : null;
}

/** One edition's cover: a locked card until it is unlocked. */
export interface EditionCover {
  /** The edition's key, with `#<cover id>` for a second cover of the same edition. */
  editionKey: string;
  coverId: number;
  year: number | null;
  /** What the edition says about itself, when it says it. */
  publisher?: string;
  /** An Open Library language code, like `eng`. */
  language?: string;
  pages?: number;
  isbn?: string;
}

/**
 * Every distinct cover across a work's editions, in the order Open Library lists them, each with
 * its edition, the year it came out when the date has one, and its publisher, language, page count
 * and ISBN when the edition gives them.
 */
export function parseEditions(json: unknown): EditionCover[] {
  if (!isObject(json) || !Array.isArray(json.entries)) return [];
  const seen = new Set<number>();
  const out: EditionCover[] = [];
  for (const entry of json.entries) {
    if (!isObject(entry) || !Array.isArray(entry.covers)) continue;
    const key = typeof entry.key === 'string' ? entry.key : null;
    const year = /\b(\d{4})\b/.exec(String(entry.publish_date ?? ''));
    const about = editionFacts(entry);
    let first = true;
    for (const id of entry.covers) {
      if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0)
        continue;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        editionKey: key ? (first ? key : `${key}#${id}`) : `cover:${id}`,
        coverId: id,
        year: year ? Number(year[1]) : null,
        ...about,
      });
      first = false;
    }
  }
  return out;
}

function editionFacts(
  entry: Record<string, unknown>,
): Pick<EditionCover, 'publisher' | 'language' | 'pages' | 'isbn'> {
  const facts: Pick<EditionCover, 'publisher' | 'language' | 'pages' | 'isbn'> =
    {};
  const publisher = texts(entry.publishers, 1)[0];
  if (publisher) facts.publisher = publisher;
  const lang = Array.isArray(entry.languages) ? entry.languages[0] : null;
  const code =
    isObject(lang) && typeof lang.key === 'string'
      ? /^\/languages\/([a-z]{3})$/.exec(lang.key)?.[1]
      : undefined;
  if (code) facts.language = code;
  const pages = entry.number_of_pages;
  if (typeof pages === 'number' && Number.isSafeInteger(pages) && pages > 0)
    facts.pages = pages;
  const isbn = [
    ...(Array.isArray(entry.isbn_13) ? entry.isbn_13 : []),
    ...(Array.isArray(entry.isbn_10) ? entry.isbn_10 : []),
  ].find(
    (v): v is string =>
      typeof v === 'string' && /^(\d{13}|\d{9}[\dX])$/.test(v),
  );
  if (isbn) facts.isbn = isbn;
  return facts;
}

/** Device language (`en-GB`) to Open Library's code (`eng`), for the languages it knows best. */
const LANGUAGES: Record<string, string> = {
  en: 'eng',
  fr: 'fre',
  de: 'ger',
  es: 'spa',
  it: 'ita',
  pt: 'por',
  nl: 'dut',
  ru: 'rus',
  ja: 'jpn',
  zh: 'chi',
  ko: 'kor',
  hi: 'hin',
  bn: 'ben',
  mr: 'mar',
  ta: 'tam',
  te: 'tel',
  ml: 'mal',
  gu: 'guj',
  kn: 'kan',
  ur: 'urd',
  pa: 'pan',
  or: 'ori',
  as: 'asm',
  mai: 'mai',
  sa: 'san',
  ne: 'nep',
  kok: 'kok',
  doi: 'doi',
  ar: 'ara',
  pl: 'pol',
  sv: 'swe',
  tr: 'tur',
};

export function openLibraryLanguage(locale: string): string | null {
  const code = locale.split(/[-_]/)[0].toLowerCase();
  return LANGUAGES[code] ?? null;
}

const LANGUAGE_NAMES: Record<string, string> = {
  eng: 'English',
  fre: 'French',
  ger: 'German',
  spa: 'Spanish',
  ita: 'Italian',
  por: 'Portuguese',
  dut: 'Dutch',
  rus: 'Russian',
  jpn: 'Japanese',
  chi: 'Chinese',
  kor: 'Korean',
  hin: 'Hindi',
  ben: 'Bengali',
  mar: 'Marathi',
  tam: 'Tamil',
  tel: 'Telugu',
  mal: 'Malayalam',
  guj: 'Gujarati',
  kan: 'Kannada',
  urd: 'Urdu',
  pan: 'Punjabi',
  ori: 'Odia',
  asm: 'Assamese',
  mai: 'Maithili',
  san: 'Sanskrit',
  nep: 'Nepali',
  kok: 'Konkani',
  doi: 'Dogri',
  ara: 'Arabic',
  pol: 'Polish',
  swe: 'Swedish',
  tur: 'Turkish',
};

/** An Open Library language code's name, or the code itself when it isn't one of the common ones. */
export function languageName(code: string): string {
  return LANGUAGE_NAMES[code] ?? code;
}

/**
 * The covers worth showing, at most `max`: Open Library can't say which editions are famous, so
 * this keeps every edition already unlocked (`keep`, past the limit if it must), then the first
 * edition, then spreads the rest across the decades, an edition in your language first in each,
 * skipping near copies (the same year from the same publisher). Returned oldest first, undated last.
 */
export function pickEditions<E extends EditionCover>(
  editions: E[],
  {
    max,
    language,
    keep = new Set<number>(),
  }: { max: number; language: string | null; keep?: Set<number> },
): E[] {
  const copyKey = (e: E) =>
    e.year !== null && e.publisher
      ? `${e.year}|${e.publisher.toLowerCase()}`
      : null;
  const chosen: E[] = editions.filter(e => keep.has(e.coverId));
  const copies = new Set(chosen.map(copyKey).filter(k => k !== null));
  const rest: E[] = [];
  for (const e of editions) {
    if (keep.has(e.coverId)) continue;
    const k = copyKey(e);
    if (k !== null) {
      if (copies.has(k)) continue;
      copies.add(k);
    }
    rest.push(e);
  }
  const rank = (e: E) =>
    language && e.language === language ? 0 : e.language ? 2 : 1;
  const take = (e: E) => {
    chosen.push(e);
    rest.splice(rest.indexOf(e), 1);
  };
  const dated = rest.filter(e => e.year !== null);
  if (chosen.length < max && dated.length > 0)
    take(dated.reduce((a, b) => (b.year! < a.year! ? b : a)));
  // Round the decades, oldest first, undated last, taking the best-ranked left in each.
  const decadeOf = (e: E) =>
    e.year === null ? Infinity : Math.floor(e.year / 10);
  while (chosen.length < max && rest.length > 0) {
    const decades = [...new Set(rest.map(decadeOf))].sort((a, b) => a - b);
    for (const decade of decades) {
      if (chosen.length >= max) break;
      const best = rest
        .filter(e => decadeOf(e) === decade)
        .reduce((a, b) => (rank(b) < rank(a) ? b : a));
      take(best);
    }
  }
  return chosen.sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity));
}

function texts(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const text = clean(item);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    out.push(text);
    if (out.length === max) break;
  }
  return out;
}

/**
 * Subjects a reader can read: Open Library also files machine tags among them, like
 * `nyt:hardcover-fiction=2021-05-23`.
 */
export function readableSubjects(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is string =>
      typeof item === 'string' &&
      !item.includes('=') &&
      !/^[a-z_]+:/i.test(item.trim()),
  );
}

/**
 * The first hit of a details search, or the first that `isIt` says is the book (2026-12-30). Null
 * when there is none.
 */
export function parseWorkHit(
  json: unknown,
  isIt?: (hit: FoundBook) => boolean,
): WorkHit | null {
  if (!isObject(json) || !Array.isArray(json.docs)) return null;
  const doc = isIt
    ? json.docs.find(d => {
        const book = bookOfDoc(d);
        return book !== null && isIt(book);
      })
    : json.docs[0];
  if (!isObject(doc)) return null;
  const key =
    typeof doc.key === 'string' && WORK_KEY.test(doc.key) ? doc.key : null;
  return {
    workKey: key,
    coverId: bookOfDoc(doc)?.coverId ?? whole(doc.cover_i),
    publisher: texts(doc.publisher, 1)[0] ?? null,
    published: yearOf(doc.first_publish_year),
    subjects: texts(readableSubjects(doc.subject), MAX_SUBJECTS),
    title: clean(doc.title),
    series: seriesOfDoc(doc),
  };
}

/**
 * A work's description: a string, or `{ value }`. Paragraphs stay; other spacing folds. Open
 * Library writes them in Markdown: its bold marks go, and a link keeps only its words.
 */
export function parseWorkDescription(json: unknown): string | null {
  if (!isObject(json)) return null;
  const raw = isObject(json.description)
    ? json.description.value
    : json.description;
  if (typeof raw !== 'string') return null;
  const text = raw
    .replace(/\r/g, '')
    .replace(/\*\*|__/g, '')
    .replace(/\[([^\]]+)\]\([^)\s]*\)/g, '$1')
    .split(/\n\s*\n/)
    .map(part => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
  if (!text) return null;
  return text.length > MAX_DESCRIPTION
    ? `${text.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…`
    : text;
}
