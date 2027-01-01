// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Exporting your data (0.16.0): the library as a Goodreads or StoryGraph CSV file, or everything
 * about your reading as a Stoddle export, a JSON file that the Import screen restores.
 *
 * A Stoddle export holds the library (books, reads, sessions with their notes and quotes,
 * lists, words, quotes kept on their own, covers, your copies and their pages (1.2), details, editions and unlocked covers), the Bloom ledger, the reading
 * goal and the profiles you pick. It never holds circles, chats, messages, friends, people seen
 * nearby or any address: Bloom rows that name a circle, a message or a person are kept under a
 * one-way hash of their key, with no reference.
 *
 * A restore never overwrites or deletes. A book new to the phone comes in whole. A book the phone
 * already has (the same id, import key, ISBN, or title and author) keeps its own fields, gets
 * what it lacks (a cover, details, a rating, a review, a page count) and gets the file's sessions,
 * earlier reads, words, quotes, list places and unlocked covers that the phone doesn't have yet.
 *
 * The one thing a restore may change is which profile is the main one, as the reader chooses, and
 * the private label, @handle and colour that would then be the same on two profiles.
 */
import { isBindingName } from './bindings';
import type { BloomRow } from './bloom';
import { fillCopy, isCopyCondition } from './bookCopy';
import type { BookCopy } from './bookCopy';
import { PAGE_KINDS, readMarks, readStuck } from './bookPages';
import type { OwnPage } from './bookPages';
import { PICK_KINDS, pickKey } from './bookPicks';
import type { BookPick } from './bookPicks';
import { readDrawing } from './drawing';
import type { BookDetails, EditionCover } from './bookLookup';
import { readFacts, readSeries, readSize } from './editionFacts';
import { MAX_SUBJECTS, parseOlWork } from './bookLookup';
import { cleanGoals } from './goals';
import type { Goals } from './goals';
import { importKeyOf, isbnOfImport } from './importCsv';
import { readJoined } from './joined';
import { countedBooks, isBookStatus } from './library';
import { readPass } from './loans';
import type { Loan } from './loans';
import type { LibraryBook, StoredRead } from './library';
import type { BookList } from './lists';
import { isPictureKind } from './profile';
import { freeColour, freeLabel } from './profiles';
import type { ReaderProfile } from './profiles';
import type { BookQuote } from './quotes';
import { isFeeling } from './sessionNotes';
import type { SessionNotes } from './sessionNotes';
import type { Session } from './types';
import { localDate } from './week';
import type { BookWord } from './words';

export type ExportFormat = 'stoddle' | 'goodreads' | 'storygraph';

export const EXPORT_FORMAT_ID = 'stoddle-export';
/** What exports said before the app was renamed Stoddle (2026-12-01); still restored. */
export const LEGACY_EXPORT_FORMAT_IDS: readonly string[] = [
  'reading-circle-export',
];
export const EXPORT_VERSION = 1;
/** Five profiles at most on a phone, as Profiles allows. */
export const MAX_PROFILES = 5;

export type ExportedSession = Session & { bookId: string; notes: SessionNotes };

export interface ListPlace {
  listId: string;
  bookId: string;
  addedAt: number;
}

export interface ExportedUnlock {
  bookId: string;
  coverId: number | null;
  /** The rarity from before 1.2, so an old cover comes back as it was. */
  tier: string | null;
  readNumber: number;
  unlockedAt: number;
  image: string;
}

/** Everything an export reads from the phone. */
export interface ExportInput {
  books: LibraryBook[];
  reads: StoredRead[];
  sessions: ExportedSession[];
  lists: BookList[];
  listPlaces: ListPlace[];
  words: BookWord[];
  /** Quotes kept on their own (1.1); files from before have none. */
  quotes: BookQuote[];
  covers: Record<string, string>;
  /** Your copies of owned books (1.2); files from before have none. */
  copies: BookCopy[];
  /** Pages added to your copies (1.2); files from before have none. */
  pages: OwnPage[];
  /** Quotes and words that are pages of a copy (1.2); files from before have none. */
  picks: BookPick[];
  details: Record<string, BookDetails>;
  editions: Record<string, EditionCover[]>;
  unlocks: ExportedUnlock[];
  bloom: BloomRow[];
  readingGoal: number | null;
  /** New authors, days and minutes (1.2); files from before have none. */
  readingGoals: MoreGoals;
  /** Lending (2026-12-02): written without the friend's address; restored, they never sync. */
  loans: Loan[];
  /** Only the profiles the reader picked. */
  profiles: ReaderProfile[];
}

type MoreGoals = Omit<Goals, 'books'>;

const readMoreGoals = (value: unknown): MoreGoals => {
  const { authors, days, minutes } = cleanGoals(isObj(value) ? value : {});
  return { authors, days, minutes };
};

/** The keys of `record` whose book is in `books`. */
function forBooks<T>(
  record: Record<string, T>,
  books: LibraryBook[],
): Record<string, T> {
  const ids = new Set(books.map(book => book.id));
  return Object.fromEntries(
    Object.entries(record).filter(([id]) => ids.has(id)),
  );
}

/**
 * An export holds the reader's own reading (2026-12-03): untouched Stoddle picks, which are
 * examples, are left out with their covers and details.
 */
export function withoutPicks(input: ExportInput): ExportInput {
  const books = countedBooks(input.books);
  return {
    ...input,
    books,
    covers: forBooks(input.covers, books),
    copies: input.copies.filter(c => books.some(b => b.id === c.bookId)),
    pages: input.pages.filter(p => books.some(b => b.id === p.bookId)),
    picks: input.picks.filter(p => books.some(b => b.id === p.bookId)),
    details: forBooks(input.details, books),
    editions: forBooks(input.editions, books),
  };
}

export interface AppExport {
  format: typeof EXPORT_FORMAT_ID;
  version: number;
  exportedAt: number;
  appVersion: string;
  profiles: ReaderProfile[];
  library: Omit<ExportInput, 'profiles'>;
}

// ---------------------------------------------------------------------------------------------
// File names

export function exportFileName(
  format: ExportFormat,
  now: number,
  timeZone: string,
): string {
  const day = localDate(now, timeZone);
  switch (format) {
    case 'stoddle':
      return `Stoddle export ${day}.json`;
    case 'goodreads':
      return `Stoddle for Goodreads ${day}.csv`;
    case 'storygraph':
      return `Stoddle for StoryGraph ${day}.csv`;
  }
}

export const EXPORT_MIME: Record<ExportFormat, string> = {
  stoddle: 'application/json',
  goodreads: 'text/csv',
  storygraph: 'text/csv',
};

// ---------------------------------------------------------------------------------------------
// CSV

/** One CSV field (RFC 4180): quoted when it holds a comma, a quote or a line break. */
export function csvField(value: string | number | null | undefined): string {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvFile(header: string[], rows: (string | number | null)[][]): string {
  return [header, ...rows]
    .map(row => row.map(csvField).join(','))
    .join('\r\n')
    .concat('\r\n');
}

const slashDate = (at: number | null, timeZone: string) =>
  at === null ? '' : localDate(at, timeZone).replace(/-/g, '/');

/** The book's ISBN-13: scanned, or kept from an import. */
const isbnOfBook = (book: LibraryBook) => book.isbn ?? isbnOfImport(book);

/** Each book's list names, in list order. */
function listNamesByBook(input: ExportInput): Record<string, string[]> {
  const order = new Map(input.lists.map(l => [l.id, l.position]));
  const names = new Map(input.lists.map(l => [l.id, l.name]));
  const byBook: Record<string, string[]> = {};
  const places = [...input.listPlaces].sort(
    (a, b) => (order.get(a.listId) ?? 0) - (order.get(b.listId) ?? 0),
  );
  for (const place of places) {
    const name = names.get(place.listId);
    if (name) (byBook[place.bookId] ??= []).push(name);
  }
  return byBook;
}

/** A Goodreads shelf name: lower case, words joined with hyphens. */
export function shelfName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/** "Frank Herbert" as "Herbert, Frank", as Goodreads writes its first author. */
function lastFirst(author: string): string {
  const first = (author.split(',')[0] ?? '').trim();
  const parts = first.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return first;
  const last = parts.pop() ?? '';
  return `${last}, ${parts.join(' ')}`;
}

/** Every read of a book, oldest first: its earlier reads, then its own when it is done. */
function readsOfBook(
  book: LibraryBook,
  reads: StoredRead[],
): { startedAt: number | null; finishedAt: number }[] {
  const all: { startedAt: number | null; finishedAt: number }[] = reads
    .filter(r => r.bookId === book.id)
    .map(r => ({ startedAt: r.startedAt, finishedAt: r.finishedAt }));
  if (
    (book.status === 'finished' || book.status === 'dnf') &&
    book.finishedAt !== null
  )
    all.push({ startedAt: book.startedAt, finishedAt: book.finishedAt });
  return all.sort((a, b) => a.finishedAt - b.finishedAt);
}

export const GOODREADS_HEADER = [
  'Book Id',
  'Title',
  'Author',
  'Author l-f',
  'Additional Authors',
  'ISBN',
  'ISBN13',
  'My Rating',
  'Average Rating',
  'Publisher',
  'Binding',
  'Number of Pages',
  'Year Published',
  'Original Publication Year',
  'Date Read',
  'Date Added',
  'Bookshelves',
  'Bookshelves with positions',
  'Exclusive Shelf',
  'My Review',
  'Spoiler',
  'Private Notes',
  'Read Count',
  'Owned Copies',
];

const GOODREADS_SHELF: Record<LibraryBook['status'], string> = {
  finished: 'read',
  reading: 'currently-reading',
  next: 'to-read',
  want: 'to-read',
  dnf: 'did-not-finish',
};

/**
 * The library in Goodreads' export layout, which Goodreads' own import reads. Goodreads keeps
 * whole stars and one read date, so a half star rounds up and only the latest read is dated.
 */
export function toGoodreadsCsv(input: ExportInput, timeZone: string): string {
  const lists = listNamesByBook(input);
  const rows = input.books.map(book => {
    const reads = readsOfBook(book, input.reads);
    const latest = reads[reads.length - 1] ?? null;
    const isbn = isbnOfBook(book);
    const shelves = (lists[book.id] ?? []).map(shelfName).filter(Boolean);
    if (book.status === 'next') shelves.unshift('up-next');
    return [
      '',
      book.title,
      book.author.split(',')[0]?.trim() ?? '',
      lastFirst(book.author),
      book.author
        .split(',')
        .slice(1)
        .map(a => a.trim())
        .filter(Boolean)
        .join(', '),
      '=""',
      isbn ? `="${isbn}"` : '=""',
      book.rating === null ? 0 : Math.round(book.rating),
      '',
      input.details[book.id]?.publisher ?? '',
      '',
      book.totalPages > 0 ? book.totalPages : '',
      '',
      input.details[book.id]?.published ?? '',
      slashDate(latest?.finishedAt ?? null, timeZone),
      slashDate(book.addedAt, timeZone),
      shelves.join(', '),
      '',
      GOODREADS_SHELF[book.status],
      (book.review ?? '').replace(/\r?\n/g, '<br/>'),
      '',
      book.dnfReason ?? '',
      reads.length,
      book.owned ? 1 : 0,
    ];
  });
  return csvFile(GOODREADS_HEADER, rows);
}

export const STORYGRAPH_HEADER = [
  'Title',
  'Authors',
  'Contributors',
  'ISBN/UID',
  'Format',
  'Read Status',
  'Date Added',
  'Last Date Read',
  'Dates Read',
  'Read Count',
  'Moods',
  'Pace',
  'Character- or Plot-Driven?',
  'Strong Character Development?',
  'Loveable Characters?',
  'Diverse Characters?',
  'Flawed Characters?',
  'Star Rating',
  'Review',
  'Content Warnings',
  'Content Warning Description',
  'Tags',
  'Owned?',
];

const STORYGRAPH_STATUS: Record<LibraryBook['status'], string> = {
  finished: 'read',
  reading: 'currently-reading',
  next: 'to-read',
  want: 'to-read',
  dnf: 'did-not-finish',
};

/** The library in StoryGraph's export layout: every read dated, half stars kept, lists as tags. */
export function toStoryGraphCsv(input: ExportInput, timeZone: string): string {
  const lists = listNamesByBook(input);
  const rows = input.books.map(book => {
    const reads = readsOfBook(book, input.reads);
    const latest = reads[reads.length - 1] ?? null;
    const dates = reads
      .map(r =>
        r.startedAt === null
          ? slashDate(r.finishedAt, timeZone)
          : `${slashDate(r.startedAt, timeZone)}-${slashDate(
              r.finishedAt,
              timeZone,
            )}`,
      )
      .join(', ');
    return [
      book.title,
      book.author,
      '',
      isbnOfBook(book) ?? '',
      '',
      STORYGRAPH_STATUS[book.status],
      slashDate(book.addedAt, timeZone),
      slashDate(latest?.finishedAt ?? null, timeZone),
      dates,
      reads.length,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      book.rating ?? '',
      book.review ?? '',
      '',
      '',
      (lists[book.id] ?? []).join(', '),
      book.owned ? 'Yes' : 'No',
    ];
  });
  return csvFile(STORYGRAPH_HEADER, rows);
}

// ---------------------------------------------------------------------------------------------
// The Stoddle export

/** Bloom keys that name a circle, a message or a person nearby. */
const PRIVATE_BLOOM = /^(chat|circle_create|circle_join|nearby):/;

/** FNV-1a, twice with two seeds: a one-way 16-hex-digit fingerprint. Not for security. */
/* eslint-disable no-bitwise -- a hash is bit arithmetic */
function fingerprint(text: string): string {
  const run = (seed: number) => {
    let hash = seed >>> 0;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
  };
  return run(0x811c9dc5) + run(0x050c5d1f);
}
/* eslint-enable no-bitwise */

/** A Bloom key as an export writes it: one that names a circle, message or person is hashed. */
export function exportedBloomKey(key: string): string {
  const match = PRIVATE_BLOOM.exec(key);
  if (!match || key.startsWith(`${match[1]}:h~`)) return key;
  return `${match[1]}:h~${fingerprint(key)}`;
}

export function toAppExport(
  input: ExportInput,
  now: number,
  appVersion: string,
): AppExport {
  const { profiles, ...library } = input;
  return {
    format: EXPORT_FORMAT_ID,
    version: EXPORT_VERSION,
    exportedAt: now,
    appVersion,
    profiles,
    library: {
      ...library,
      loans: library.loans.map(l => ({
        ...l,
        peer: { ...l.peer, address: null },
        coverFileId: null,
        peerFiles: undefined,
        pageHidden: undefined,
        pagesBack: undefined,
        coming: undefined,
      })),
      bloom: library.bloom.map(row =>
        PRIVATE_BLOOM.test(row.key)
          ? { ...row, key: exportedBloomKey(row.key), ref: null }
          : row,
      ),
    },
  };
}

export function toExportText(
  format: ExportFormat,
  input: ExportInput,
  now: number,
  timeZone: string,
  appVersion: string,
): string {
  switch (format) {
    case 'stoddle':
      return JSON.stringify(toAppExport(input, now, appVersion));
    case 'goodreads':
      return toGoodreadsCsv(input, timeZone);
    case 'storygraph':
      return toStoryGraphCsv(input, timeZone);
  }
}

// ---------------------------------------------------------------------------------------------
// Reading a Stoddle export back

export type AppExportError = 'NOT_STODDLE' | 'NEWER_VERSION' | 'DAMAGED';

const MAX_TEXT = 200;
const MAX_LONG = 20_000;
const MAX_IMAGE = 2_000_000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

class Damaged extends Error {}
const fail = (): never => {
  throw new Damaged();
};

const str = (v: unknown, max = MAX_TEXT): string =>
  typeof v === 'string' ? v.slice(0, max) : fail();
const strOrNull = (v: unknown, max = MAX_TEXT): string | null =>
  v == null ? null : str(v, max);
const num = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fail();
const numOrNull = (v: unknown): number | null => (v == null ? null : num(v));
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : fail());
const obj = (v: unknown): Obj => (isObj(v) ? v : fail());
const image = (v: unknown): string => {
  const text = str(v, MAX_IMAGE);
  return text.startsWith('data:image/') ? text : fail();
};

function readBook(v: unknown): LibraryBook {
  const o = obj(v);
  const status = isBookStatus(o.status) ? o.status : fail();
  return {
    id: str(o.id),
    isbn: strOrNull(o.isbn),
    title: str(o.title),
    author: str(o.author),
    totalPages: Math.max(0, Math.floor(num(o.totalPages))),
    binding: isBindingName(o.binding) ? o.binding : null,
    status,
    addedAt: num(o.addedAt),
    finishedAt: numOrNull(o.finishedAt),
    pageFloor: Math.max(0, Math.floor(num(o.pageFloor ?? 0))),
    startedAt: numOrNull(o.startedAt),
    rating: numOrNull(o.rating),
    review: strOrNull(o.review, MAX_LONG),
    stoppedPage: numOrNull(o.stoppedPage),
    dnfReason: strOrNull(o.dnfReason, MAX_LONG),
    importKey: strOrNull(o.importKey),
    owned: o.owned === true && o.stoddle == null,
    // Its Open Library ID (2026-12-16), only when it is one.
    ...(typeof o.olWork === 'string' &&
      parseOlWork(o.olWork) && { olWork: parseOlWork(o.olWork)! }),
    // The page the reader set (1.1); exports from before have none.
    ...(o.pageSet != null && {
      pageSet: Math.max(0, Math.floor(num(o.pageSet))),
      pageSetAt: num(o.pageSetAt ?? 0),
    }),
    // A friend's copy (1.2) stays a book of its own.
    ...(o.joined != null &&
      readJoined(o.joined).length > 0 && { joined: readJoined(o.joined) }),
    // It stays Stoddle's pick (1.2), never the reader's own copy.
    ...((o.stoddle === 'shelf' || o.stoddle === 'spread') && {
      stoddle: o.stoddle,
    }),
    ...(o.borrowed === true && { borrowed: true }),
    ...(o.borrowed === true && o.lentCover === true && { lentCover: true }),
  };
}

function readRead(v: unknown): StoredRead {
  const o = obj(v);
  return {
    bookId: str(o.bookId),
    startedAt: numOrNull(o.startedAt),
    finishedAt: num(o.finishedAt),
    stoppedPage: numOrNull(o.stoppedPage),
    rating: numOrNull(o.rating),
    review: strOrNull(o.review, MAX_LONG),
    reason: strOrNull(o.reason, MAX_LONG),
  };
}

function readSession(v: unknown): ExportedSession {
  const o = obj(v);
  const n = obj(o.notes ?? {});
  return {
    id: str(o.id),
    bookId: str(o.bookId),
    startPage: num(o.startPage),
    endPage: num(o.endPage),
    minutes: num(o.minutes),
    endedAt: num(o.endedAt),
    source: o.source === 'timer' ? 'timer' : 'manual',
    notes: {
      chapter: strOrNull(n.chapter),
      feeling: isFeeling(n.feeling) ? n.feeling : null,
      note: strOrNull(n.note, MAX_LONG),
      quote: strOrNull(n.quote, MAX_LONG),
      quotePage: numOrNull(n.quotePage),
    },
  };
}

function readList(v: unknown): BookList {
  const o = obj(v);
  return {
    id: str(o.id),
    name: str(o.name),
    createdAt: num(o.createdAt),
    position: num(o.position),
  };
}

function readPlace(v: unknown): ListPlace {
  const o = obj(v);
  return {
    listId: str(o.listId),
    bookId: str(o.bookId),
    addedAt: num(o.addedAt),
  };
}

function readWord(v: unknown): BookWord {
  const o = obj(v);
  return {
    id: str(o.id),
    bookId: str(o.bookId),
    word: str(o.word),
    meaning: strOrNull(o.meaning, MAX_LONG),
    page: numOrNull(o.page),
    createdAt: num(o.createdAt),
  };
}

function readQuote(v: unknown): BookQuote {
  const o = obj(v);
  return {
    id: str(o.id),
    bookId: str(o.bookId),
    text: str(o.text, MAX_LONG),
    page: numOrNull(o.page),
    createdAt: num(o.createdAt),
    ...(o.draft === true ? { draft: true } : {}),
  };
}

function readCopy(v: unknown): BookCopy {
  const o = obj(v);
  const picture = (side: unknown) => (side == null ? null : image(side));
  return {
    bookId: str(o.bookId),
    front: picture(o.front),
    frontSource: o.frontSource === 'photo' ? 'photo' : 'guess',
    spine: picture(o.spine),
    back: picture(o.back),
    cameFrom: strOrNull(o.cameFrom, MAX_LONG),
    condition: isCopyCondition(o.condition) ? o.condition : null,
    updatedAt: num(o.updatedAt),
  };
}

function readPage(v: unknown): OwnPage {
  const o = obj(v);
  const text = str(o.text, MAX_LONG);
  return {
    id: str(o.id),
    bookId: str(o.bookId),
    page: num(o.page),
    kind: PAGE_KINDS.find(kind => kind === o.kind) ?? 'printed',
    text,
    marks: readMarks(o.marks, text),
    stuck: readStuck(o.stuck),
    drawing: readDrawing(o.drawing),
    photo: o.photo == null ? null : image(o.photo),
    ...(isObj(o.leftBy)
      ? { leftBy: { name: str(o.leftBy.name), loanId: str(o.leftBy.loanId) } }
      : {}),
    ...(o.draft === true ? { draft: true } : {}),
    createdAt: num(o.createdAt),
    updatedAt: num(o.updatedAt),
  };
}

function readPick(v: unknown): BookPick[] {
  const o = obj(v);
  const kind = PICK_KINDS.find(k => k === o.kind);
  return kind
    ? [
        {
          bookId: str(o.bookId),
          kind,
          ref: str(o.ref),
          createdAt: num(o.createdAt),
        },
      ]
    : [];
}

function readDetails(v: unknown): BookDetails {
  const o = obj(v);
  const edition = readFacts(o.edition);
  return {
    publisher: strOrNull(o.publisher),
    published: strOrNull(o.published),
    subjects: arr(o.subjects ?? [])
      .map(s => str(s))
      .slice(0, MAX_SUBJECTS),
    description: strOrNull(o.description, MAX_LONG),
    series: readSeries(o.series),
    ...(edition ? { edition } : {}),
    fetchedAt: num(o.fetchedAt),
  };
}

function readEdition(v: unknown): EditionCover {
  const o = obj(v);
  const edition: EditionCover = {
    editionKey: str(o.editionKey),
    coverId: num(o.coverId),
    year: numOrNull(o.year),
  };
  if (o.publisher != null) edition.publisher = str(o.publisher);
  if (o.language != null) edition.language = str(o.language);
  if (o.pages != null) edition.pages = num(o.pages);
  if (o.isbn != null) edition.isbn = str(o.isbn);
  return edition;
}

/** The rarities covers were opened with before 1.2. */
const OLD_TIERS = ['common', 'uncommon', 'rare', 'legendary'];

function readUnlock(v: unknown): ExportedUnlock {
  const o = obj(v);
  return {
    bookId: str(o.bookId),
    coverId: numOrNull(o.coverId),
    tier: OLD_TIERS.find(t => t === o.tier) ?? null,
    readNumber: num(o.readNumber),
    unlockedAt: num(o.unlockedAt),
    image: image(o.image),
  };
}

function readBloom(v: unknown): BloomRow {
  const o = obj(v);
  return {
    key: exportedBloomKey(str(o.key)),
    amount: num(o.amount),
    kind: str(o.kind) as BloomRow['kind'],
    ref: PRIVATE_BLOOM.test(str(o.key)) ? null : strOrNull(o.ref),
    day: str(o.day),
    createdAt: num(o.createdAt),
  };
}

/**
 * A profile as the file has it; the profile store's reader cleans any odd detail on load. A file
 * from before 1.1 may hold a photo: it is left out, and the emoji or initials show instead.
 */
function readProfile(v: unknown): ReaderProfile {
  const o = obj(v);
  const shares = obj(o.shares ?? {});
  return {
    id: str(o.id),
    label: str(o.label),
    name: str(o.name),
    handle: str(o.handle),
    about: str(o.about ?? ''),
    picture: isPictureKind(o.picture)
      ? o.picture
      : strOrNull(o.symbol)
      ? 'symbol'
      : 'initials',
    symbol: strOrNull(o.symbol) as ReaderProfile['symbol'],
    colour: isBindingName(o.colour) ? o.colour : fail(),
    genres: arr(o.genres ?? []).map(s => str(s)),
    formats: arr(o.formats ?? []).map(s => str(s)) as ReaderProfile['formats'],
    pace: strOrNull(o.pace) as ReaderProfile['pace'],
    languages: arr(o.languages ?? []).map(s => str(s)),
    interests: arr(o.interests ?? []).map(s => str(s)),
    favourites: arr(o.favourites ?? []).map(f => {
      const fav = obj(f);
      return { ...fav, title: str(fav.title) };
    }) as ReaderProfile['favourites'],
    shares: Object.fromEntries(
      Object.entries(shares).filter(([, on]) => typeof on === 'boolean'),
    ) as ReaderProfile['shares'],
    createdAt: num(o.createdAt),
  };
}

function recordOf<T>(v: unknown, read: (v: unknown) => T): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, value] of Object.entries(obj(v ?? {})))
    out[key] = read(value);
  return out;
}

const LOAN_STATES = [
  'offered',
  'active',
  'giving_back',
  'returned',
  'declined',
  'withdrawn',
];

/** A loan as an export wrote it: no address, and only well-formed fields. */
function readLoan(v: unknown): Loan {
  const o = obj(v);
  const peer = obj(o.peer);
  const e = obj(o.edition);
  const state = str(o.state);
  if (!LOAN_STATES.includes(state)) fail();
  const json = <T>(x: unknown): T | null => (isObj(x) ? (x as T) : null);
  const pass = readPass(o.pass);
  const size = readSize(e.size);
  return {
    id: str(o.id),
    bookId: str(o.bookId),
    role: o.role === 'borrower' ? 'borrower' : 'lender',
    peer: {
      address: null,
      name: str(peer.name ?? ''),
      emoji: str(peer.emoji ?? ''),
      colour: str(peer.colour ?? ''),
    },
    profileId: str(o.profileId ?? ''),
    edition: {
      isbn: str(e.isbn),
      title: str(e.title),
      author: str(e.author),
      totalPages: num(e.totalPages),
      published: strOrNull(e.published),
      publisher: strOrNull(e.publisher),
      coverId: numOrNull(e.coverId),
      ...(size ? { size } : {}),
    },
    state: state as Loan['state'],
    returnBy: numOrNull(o.returnBy),
    progress: json<Loan['progress']>(o.progress),
    progressAt: numOrNull(o.progressAt),
    extras: json<Loan['extras']>(o.extras),
    coverFileId: null,
    ...(pass ? { pass } : {}),
    restored: true,
    createdAt: num(o.createdAt),
    closedAt: numOrNull(o.closedAt),
  };
}

/** A Stoddle export's contents, or why it can't be read. */
export function readAppExport(
  text: string,
): { ok: true; data: AppExport } | { ok: false; error: AppExportError } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'NOT_STODDLE' };
  }
  if (
    !isObj(parsed) ||
    typeof parsed.format !== 'string' ||
    (parsed.format !== EXPORT_FORMAT_ID &&
      !LEGACY_EXPORT_FORMAT_IDS.includes(parsed.format))
  )
    return { ok: false, error: 'NOT_STODDLE' };
  if (typeof parsed.version !== 'number' || parsed.version > EXPORT_VERSION)
    return { ok: false, error: 'NEWER_VERSION' };
  try {
    const lib = obj(parsed.library);
    const goal = numOrNull(lib.readingGoal);
    return {
      ok: true,
      data: {
        format: EXPORT_FORMAT_ID,
        version: parsed.version,
        exportedAt: num(parsed.exportedAt),
        appVersion:
          typeof parsed.appVersion === 'string' ? parsed.appVersion : '',
        profiles: arr(parsed.profiles ?? []).map(readProfile),
        library: {
          books: arr(lib.books).map(readBook),
          reads: arr(lib.reads ?? []).map(readRead),
          sessions: arr(lib.sessions ?? []).map(readSession),
          lists: arr(lib.lists ?? []).map(readList),
          listPlaces: arr(lib.listPlaces ?? []).map(readPlace),
          words: arr(lib.words ?? []).map(readWord),
          quotes: arr(lib.quotes ?? []).map(readQuote),
          covers: recordOf(lib.covers, image),
          copies: arr(lib.copies ?? []).map(readCopy),
          pages: arr(lib.pages ?? []).map(readPage),
          picks: arr(lib.picks ?? []).flatMap(readPick),
          details: recordOf(lib.details, readDetails),
          editions: recordOf(lib.editions, e => arr(e).map(readEdition)),
          unlocks: arr(lib.unlocks ?? []).map(readUnlock),
          bloom: arr(lib.bloom ?? []).map(readBloom),
          readingGoal:
            goal !== null && Number.isInteger(goal) && goal > 0 ? goal : null,
          readingGoals: readMoreGoals(lib.readingGoals),
          loans: arr(lib.loans ?? []).map(readLoan),
        },
      },
    };
  } catch (error) {
    if (error instanceof Damaged) return { ok: false, error: 'DAMAGED' };
    throw error;
  }
}

/**
 * A file is a Stoddle export when it is a JSON object carrying the export's `format` mark
 * (2026-12-15): other JSON files are imported as lists of books. The mark comes first in the
 * file, so an export cut short after it still reads as a damaged export.
 */
export function looksLikeAppExport(text: string): boolean {
  return (
    /^﻿?\s*\{/.test(text) &&
    new RegExp(`"format"\\s*:\\s*"${EXPORT_FORMAT_ID}"`).test(text)
  );
}

// ---------------------------------------------------------------------------------------------
// Planning a restore

/** What the phone has now, to restore against. */
export interface PhoneState {
  books: LibraryBook[];
  reads: StoredRead[];
  sessions: { id: string }[];
  lists: BookList[];
  listPlaces: { listId: string; bookId: string }[];
  words: { id: string }[];
  quotes: { id: string }[];
  pages: { id: string }[];
  picks: Pick<BookPick, 'kind' | 'ref'>[];
  covers: Record<string, string>;
  copies: BookCopy[];
  details: Record<string, BookDetails>;
  editions: Record<string, EditionCover[]>;
  loans: { id: string }[];
  unlocks: { bookId: string; coverId: number | null; image: string }[];
  bloomKeys: string[];
  readingGoal: number | null;
  /** New authors, days and minutes (1.2); files from before have none. */
  readingGoals: MoreGoals;
  /** In list order, the main one first. */
  profiles: PhoneProfile[];
}

export interface PhoneProfile {
  id: string;
  label: string;
  name: string;
  handle: string;
  colour: ReaderProfile['colour'];
  /** A circle or a friend sees it, so its @handle and colour stay. */
  inUse: boolean;
}

/** A profile's parts that no two on a phone share. */
export type ProfileNames = Pick<
  ReaderProfile,
  'id' | 'label' | 'handle' | 'colour'
>;

/** One of the profiles the reader can make the main one, as it was before any renaming. */
export interface MainChoice {
  id: string;
  label: string;
  name: string;
  /** From the file rather than already on this phone. */
  restored: boolean;
}

/** What a restore writes. Every book id in it is the phone's id for that book. */
export interface RestorePlan {
  /** Books new to the phone. */
  newBooks: LibraryBook[];
  /** Books already here, with only their empty fields filled from the file. */
  filledBooks: LibraryBook[];
  reads: StoredRead[];
  sessions: ExportedSession[];
  words: BookWord[];
  quotes: BookQuote[];
  covers: Record<string, string>;
  /** Whole copies as they will be, with what the phone's own lacked filled in. */
  copies: BookCopy[];
  pages: OwnPage[];
  picks: BookPick[];
  details: Record<string, BookDetails>;
  editions: Record<string, EditionCover[]>;
  unlocks: ExportedUnlock[];
  /** Loans as history: no address, never synced. */
  loans: Loan[];
  newLists: BookList[];
  listPlaces: ListPlace[];
  bloom: BloomRow[];
  readingGoal: number | null;
  /** New authors, days and minutes (1.2); files from before have none. */
  readingGoals: MoreGoals;
  /** Whether `readingGoals` holds one the phone lacked. */
  newGoals: boolean;
  profiles: ReaderProfile[];
  /** The main profile once restored; null on a phone left with none. */
  mainId: string | null;
  /** Profiles already here that give up a label, @handle or colour to the new main one. */
  patchedProfiles: ProfileNames[];
  /** Empty when no profile is being added, so there is nothing to choose. */
  mainChoices: MainChoice[];
  counts: {
    newBooks: number;
    alreadyHere: number;
    sessions: number;
    reads: number;
    words: number;
    /** Quotes kept on their own; a session's come with the session. */
    quotes: number;
    lists: number;
    profiles: number;
    /** Profiles left out: five is the most. */
    profilesSkipped: number;
  };
}

function bookKeys(book: LibraryBook): string[] {
  const keys = [`id:${book.id}`, importKeyOf(book.title, book.author, null)];
  if (book.importKey) keys.push(book.importKey);
  if (book.isbn) keys.push(book.isbn);
  const isbn = isbnOfImport(book);
  if (isbn) keys.push(isbn);
  for (const copy of book.joined ?? []) if (copy.isbn) keys.push(copy.isbn);
  // A friend's copy is never the reader's own of the same book (1.2).
  if (book.borrowed) return keys.map(key => `lent:${key}`);
  // Nor is a Stoddle pick (1.2).
  return book.stoddle ? keys.map(key => `pick:${key}`) : keys;
}

const readKey = (bookId: string, finishedAt: number) =>
  `${bookId}|${finishedAt}`;

/** A handle not yet used on the phone: the file's, or the file's with _2, _3… */
function freeHandle(handle: string, taken: Set<string>): string {
  if (!taken.has(handle)) return handle;
  const base = handle.slice(0, 17);
  for (let n = 2; ; n++) if (!taken.has(`${base}_${n}`)) return `${base}_${n}`;
}

/**
 * Settles which profile is main and gives each a label, @handle and colour of its own. Whoever
 * comes first keeps theirs: for handles and colours, profiles others see, then the main one,
 * then the rest of the phone's, then the rest of the file's. Labels are private, so the main one
 * comes first, then the phone's, then the file's.
 */
function settleProfiles(
  phone: PhoneProfile[],
  incoming: ReaderProfile[],
  wanted: string | undefined,
): Pick<
  RestorePlan,
  'profiles' | 'mainId' | 'patchedProfiles' | 'mainChoices'
> {
  const current = phone[0]?.id ?? null;
  if (incoming.length === 0)
    return {
      profiles: [],
      mainId: current,
      patchedProfiles: [],
      mainChoices: [],
    };

  // A phone just set up has one profile that nobody sees: the file's is the likely main one.
  const fresh = phone.length === 1 && !phone[0].inUse;
  const fallback = fresh ? incoming[0].id : current ?? incoming[0].id;
  const all = [...phone, ...incoming];
  const mainId = all.some(p => p.id === wanted) ? wanted! : fallback;
  const here = new Set(phone.map(p => p.id));
  const mainFirst = <T extends { id: string }>(list: T[]) => [
    ...list.filter(p => p.id === mainId),
    ...list.filter(p => p.id !== mainId),
  ];

  const labels = new Map<string, string>();
  for (const p of mainFirst(all))
    labels.set(p.id, freeLabel(p.label, [...labels.values()]));

  const seen = phone.filter(p => p.inUse);
  const handles = new Map<string, string>();
  const colours = new Map<string, ReaderProfile['colour']>();
  for (const p of [
    ...seen,
    ...mainFirst(all.filter(q => !seen.includes(q as PhoneProfile))),
  ]) {
    const takenHandles = new Set(handles.values());
    handles.set(p.id, freeHandle(p.handle, takenHandles));
    const takenColours = [...colours.values()];
    colours.set(
      p.id,
      takenColours.includes(p.colour)
        ? freeColour(takenColours, p.name) ?? p.colour
        : p.colour,
    );
  }

  const settled = (id: string): ProfileNames => ({
    id,
    label: labels.get(id)!,
    handle: handles.get(id)!,
    colour: colours.get(id)!,
  });
  return {
    mainId,
    profiles: incoming.map(p => ({ ...p, ...settled(p.id) })),
    patchedProfiles: phone
      .map(p => ({ p, next: settled(p.id) }))
      .filter(
        ({ p, next }) =>
          next.label !== p.label ||
          next.handle !== p.handle ||
          next.colour !== p.colour,
      )
      .map(({ next }) => next),
    mainChoices: all.map(({ id, label, name }) => ({
      id,
      label,
      name,
      restored: !here.has(id),
    })),
  };
}

/**
 * What restoring `data` adds to the phone, with `mainId` as the main profile (left out, the
 * likely one). Nothing on the phone is overwritten or deleted; see the module comment for how a
 * book already here is merged.
 */
export function planRestore(
  phone: PhoneState,
  data: AppExport,
  mainId?: string,
): RestorePlan {
  const lib = data.library;
  const byKey = new Map<string, LibraryBook>();
  for (const book of phone.books)
    for (const key of bookKeys(book)) if (!byKey.has(key)) byKey.set(key, book);

  // Map each book in the file to the phone's id for it.
  const idOf = new Map<string, string>();
  const newBooks: LibraryBook[] = [];
  const filledBooks: LibraryBook[] = [];
  const merged = new Set<string>();
  for (const book of lib.books) {
    if (idOf.has(book.id)) continue;
    const here = bookKeys(book)
      .map(key => byKey.get(key))
      .find(Boolean);
    if (here) {
      idOf.set(book.id, here.id);
      if (merged.has(here.id)) continue;
      merged.add(here.id);
      const filled: LibraryBook = {
        ...here,
        rating: here.rating ?? book.rating,
        review: here.review ?? book.review,
        totalPages: here.totalPages > 0 ? here.totalPages : book.totalPages,
        isbn: here.isbn ?? book.isbn,
        owned: here.owned || book.owned,
        ...((here.olWork ?? book.olWork) && {
          olWork: here.olWork ?? book.olWork,
        }),
        ...(!here.joined && book.joined && { joined: book.joined }),
      };
      if (JSON.stringify(filled) !== JSON.stringify(here))
        filledBooks.push(filled);
      continue;
    }
    idOf.set(book.id, book.id);
    newBooks.push(book);
    for (const key of bookKeys(book)) if (!byKey.has(key)) byKey.set(key, book);
  }
  const mapped = (bookId: string) => idOf.get(bookId) ?? null;

  // A merged book whose sessions run past its page count grows to the file's count.
  const sessionIds = new Set(phone.sessions.map(s => s.id));
  const sessions: ExportedSession[] = [];
  for (const s of lib.sessions) {
    const bookId = mapped(s.bookId);
    if (bookId === null || sessionIds.has(s.id)) continue;
    sessionIds.add(s.id);
    sessions.push({ ...s, bookId });
  }
  for (const s of sessions) {
    const at = filledBooks.findIndex(b => b.id === s.bookId);
    const here = phone.books.find(b => b.id === s.bookId);
    const current = at >= 0 ? filledBooks[at] : here;
    if (
      !current ||
      newBooks.includes(current) ||
      current.totalPages >= s.endPage
    )
      continue;
    const grown = { ...current, totalPages: s.endPage };
    if (at >= 0) filledBooks[at] = grown;
    else filledBooks.push(grown);
  }

  const readKeys = new Set(
    phone.reads.map(r => readKey(r.bookId, r.finishedAt)),
  );
  const reads: StoredRead[] = [];
  for (const r of lib.reads) {
    const bookId = mapped(r.bookId);
    if (bookId === null) continue;
    const key = readKey(bookId, r.finishedAt);
    const here = phone.books.find(b => b.id === bookId);
    // The phone's own finish of the book is no earlier read.
    if (readKeys.has(key) || (here && here.finishedAt === r.finishedAt))
      continue;
    readKeys.add(key);
    reads.push({ ...r, bookId });
  }

  const wordIds = new Set(phone.words.map(w => w.id));
  const words: BookWord[] = [];
  for (const w of lib.words) {
    const bookId = mapped(w.bookId);
    if (bookId === null || wordIds.has(w.id)) continue;
    wordIds.add(w.id);
    words.push({ ...w, bookId });
  }

  const quoteIds = new Set(phone.quotes.map(q => q.id));
  const quotes: BookQuote[] = [];
  for (const q of lib.quotes) {
    const bookId = mapped(q.bookId);
    if (bookId === null || quoteIds.has(q.id)) continue;
    quoteIds.add(q.id);
    quotes.push({ ...q, bookId });
  }

  const pageIds = new Set(phone.pages.map(p => p.id));
  const pages: OwnPage[] = [];
  for (const p of lib.pages) {
    const bookId = mapped(p.bookId);
    if (bookId === null || pageIds.has(p.id)) continue;
    pageIds.add(p.id);
    pages.push({ ...p, bookId });
  }

  const pickKeys = new Set(phone.picks.map(pickKey));
  const picks: BookPick[] = [];
  for (const p of lib.picks) {
    const bookId = mapped(p.bookId);
    if (bookId === null || pickKeys.has(pickKey(p))) continue;
    pickKeys.add(pickKey(p));
    picks.push({ ...p, bookId });
  }

  const loanIds = new Set(phone.loans.map(l => l.id));
  const loans: Loan[] = [];
  for (const l of lib.loans) {
    const bookId = mapped(l.bookId);
    if (bookId === null || loanIds.has(l.id)) continue;
    loanIds.add(l.id);
    loans.push({
      ...l,
      bookId,
      peer: { ...l.peer, address: null },
      coverFileId: null,
      restored: true,
    });
  }

  const covers: Record<string, string> = {};
  const details: Record<string, BookDetails> = {};
  const editions: Record<string, EditionCover[]> = {};
  for (const [fileId, cover] of Object.entries(lib.covers)) {
    const bookId = mapped(fileId);
    if (bookId !== null && !phone.covers[bookId] && !covers[bookId])
      covers[bookId] = cover;
  }
  for (const [fileId, d] of Object.entries(lib.details)) {
    const bookId = mapped(fileId);
    if (bookId !== null && !phone.details[bookId] && !details[bookId])
      details[bookId] = d;
  }
  for (const [fileId, list] of Object.entries(lib.editions)) {
    const bookId = mapped(fileId);
    if (bookId !== null && !phone.editions[bookId]?.length && !editions[bookId])
      editions[bookId] = list;
  }

  const copies = new Map<string, BookCopy>();
  for (const c of lib.copies) {
    const bookId = mapped(c.bookId);
    if (bookId === null) continue;
    const here =
      copies.get(bookId) ?? phone.copies.find(p => p.bookId === bookId);
    const next = here ? fillCopy(here, c) : { ...c, bookId };
    if (JSON.stringify(next) !== JSON.stringify(here)) copies.set(bookId, next);
  }

  const unlockKeys = new Set(
    phone.unlocks.map(u => `${u.bookId}|${u.coverId ?? u.image}`),
  );
  const unlocks: ExportedUnlock[] = [];
  for (const u of lib.unlocks) {
    const bookId = mapped(u.bookId);
    if (bookId === null) continue;
    const key = `${bookId}|${u.coverId ?? u.image}`;
    if (unlockKeys.has(key)) continue;
    unlockKeys.add(key);
    unlocks.push({ ...u, bookId });
  }

  const listIds = new Set(phone.lists.map(l => l.id));
  const newLists = lib.lists.filter(l => !listIds.has(l.id));
  const knownLists = new Set([...listIds, ...newLists.map(l => l.id)]);
  const placeKeys = new Set(
    phone.listPlaces.map(p => `${p.listId}|${p.bookId}`),
  );
  const listPlaces: ListPlace[] = [];
  for (const p of lib.listPlaces) {
    const bookId = mapped(p.bookId);
    if (bookId === null || !knownLists.has(p.listId)) continue;
    const key = `${p.listId}|${bookId}`;
    if (placeKeys.has(key)) continue;
    placeKeys.add(key);
    listPlaces.push({ ...p, bookId });
  }

  const bloomKeys = new Set(phone.bloomKeys.map(exportedBloomKey));
  const bloom: BloomRow[] = [];
  for (const fileRow of lib.bloom) {
    // A row about a book merged under the phone's id is about that id now.
    const to = fileRow.ref === null ? undefined : idOf.get(fileRow.ref);
    const row =
      to !== undefined && fileRow.ref !== null && to !== fileRow.ref
        ? { ...fileRow, key: fileRow.key.split(fileRow.ref).join(to), ref: to }
        : fileRow;
    if (bloomKeys.has(row.key)) continue;
    bloomKeys.add(row.key);
    bloom.push(row);
  }

  const profileIds = new Set(phone.profiles.map(p => p.id));
  let room = MAX_PROFILES - phone.profiles.length;
  const profiles: ReaderProfile[] = [];
  let profilesSkipped = 0;
  for (const p of data.profiles) {
    if (profileIds.has(p.id)) continue;
    if (room <= 0) {
      profilesSkipped++;
      continue;
    }
    profileIds.add(p.id);
    profiles.push(p);
    room--;
  }
  const settled = settleProfiles(phone.profiles, profiles, mainId);

  return {
    newBooks,
    filledBooks,
    reads,
    sessions,
    words,
    quotes,
    covers,
    copies: [...copies.values()],
    pages,
    picks,
    details,
    editions,
    unlocks,
    loans,
    newLists,
    listPlaces,
    bloom,
    readingGoal: phone.readingGoal === null ? lib.readingGoal : null,
    // Only the goals the phone has none for.
    readingGoals: {
      authors: phone.readingGoals.authors ?? lib.readingGoals.authors,
      days: phone.readingGoals.days ?? lib.readingGoals.days,
      minutes: phone.readingGoals.minutes ?? lib.readingGoals.minutes,
    },
    newGoals:
      (phone.readingGoals.authors === null &&
        lib.readingGoals.authors !== null) ||
      (phone.readingGoals.days === null && lib.readingGoals.days !== null) ||
      (phone.readingGoals.minutes === null &&
        lib.readingGoals.minutes !== null),
    ...settled,
    counts: {
      newBooks: newBooks.length,
      alreadyHere: merged.size,
      sessions: sessions.length,
      reads: reads.length,
      words: words.length,
      quotes: quotes.length,
      lists: newLists.length,
      profiles: profiles.length,
      profilesSkipped,
    },
  };
}

/** Whether a restore would change nothing. */
export function restoreIsEmpty(plan: RestorePlan): boolean {
  return (
    plan.newBooks.length === 0 &&
    plan.filledBooks.length === 0 &&
    plan.reads.length === 0 &&
    plan.sessions.length === 0 &&
    plan.words.length === 0 &&
    plan.quotes.length === 0 &&
    Object.keys(plan.covers).length === 0 &&
    plan.copies.length === 0 &&
    plan.pages.length === 0 &&
    plan.picks.length === 0 &&
    Object.keys(plan.details).length === 0 &&
    Object.keys(plan.editions).length === 0 &&
    plan.unlocks.length === 0 &&
    plan.loans.length === 0 &&
    plan.newLists.length === 0 &&
    plan.listPlaces.length === 0 &&
    plan.bloom.length === 0 &&
    plan.readingGoal === null &&
    !plan.newGoals &&
    plan.profiles.length === 0
  );
}
