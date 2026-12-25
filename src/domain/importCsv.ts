// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reading a library exported from Goodreads or StoryGraph: their CSV files, mapped onto the four
 * piles. Only what 0.9.2 keeps is read (title, author, pages, pile, dates, rating and review);
 * moods, pace, tags and the rest are ignored. Each book gets an import key, its ISBN or its
 * normalised title and author, so importing the same file again adds nothing twice.
 */
import { toIsbn13 } from './isbn';
import type { BookRead, BookStatus, LibraryBook, StoredRead } from './library';
import { localTime } from './week';

/**
 * The rows of a CSV file (RFC 4180): quoted fields, doubled quotes, line breaks inside quotes.
 * `delimiter` is a comma unless a file uses another (`;`, a tab or `|`, 2026-12-15).
 */
export function parseCsv(text: string, delimiter = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && body[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter(r => r.some(cell => cell.trim() !== ''));
}

export type ImportSource = 'goodreads' | 'storygraph';

export function detectSource(headers: string[]): ImportSource | null {
  const has = (name: string) => headers.includes(name);
  if (has('Exclusive Shelf') && has('Title')) return 'goodreads';
  if (has('Read Status') && has('Title')) return 'storygraph';
  return null;
}

/** A book read from an export, ready to go into the library. */
export interface ImportedBook {
  title: string;
  author: string;
  /** 0 when the export doesn't say. */
  totalPages: number;
  status: BookStatus;
  addedAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  rating: number | null;
  review: string | null;
  /** Reads before the latest one, oldest first. */
  earlierReads: BookRead[];
  /** The ISBN-13, kept to look up a cover and page count later; never the book's scanned ISBN. */
  isbn: string | null;
  importKey: string;
}

const MAX_TEXT = 200;
const MAX_REVIEW = 20_000;

export function clean(value: string | undefined, max = MAX_TEXT): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/**
 * Words only, lower case, without Latin accents: how two spellings of a title are compared.
 * Letters, marks and digits of every script stay (2026-12-15): before, only a-z and 0-9 did, so
 * every non-Latin title became empty and two such books with no author looked like one.
 */
export function normalise(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
}

/** A key from before 2026-12-15 whose title part came out empty: it says nothing about the book. */
function emptyTitleKey(key: string): boolean {
  return key.startsWith('title:|');
}

/**
 * The title of a book a file gave only an ISBN for (2026-12-15), until Open Library fills in its
 * real title; `isPlaceholderTitle` tells such a title from one the reader gave.
 */
export function placeholderTitle(isbn: string): string {
  return `ISBN ${isbn}`;
}

export function isPlaceholderTitle(title: string): boolean {
  return /^ISBN 97[89]\d{10}$/.test(title);
}

/** A book's import key: its ISBN-13, else its normalised title and first author. */
export function importKeyOf(
  title: string,
  author: string,
  isbn: string | null,
): string {
  if (isbn) return isbn;
  const firstAuthor = author.split(',')[0] ?? '';
  return `title:${normalise(title)}|${normalise(firstAuthor)}`;
}

/** Goodreads writes `="0441172717"` so spreadsheets keep the leading zero. */
export function isbnOf(...values: (string | undefined)[]): string | null {
  for (const value of values) {
    const digits = (value ?? '').replace(/[="\s-]/g, '');
    const isbn = digits ? toIsbn13(digits) : null;
    if (isbn) return isbn;
  }
  return null;
}

/** `2024/03/15` (or `2024-03-15`) as noon that day in your time zone, or null. */
export function dateOf(
  value: string | undefined,
  timeZone: string,
): number | null {
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(
    (value ?? '').trim(),
  );
  if (!match) return null;
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(
    2,
    '0',
  )}`;
  const at = localTime(iso, 12 * 60, timeZone);
  return Number.isFinite(at) ? at : null;
}

/** A star rating to the nearest half star (StoryGraph allows quarters), or null for none. */
export function ratingOf(value: string | undefined): number | null {
  const stars = Number((value ?? '').trim());
  if (!Number.isFinite(stars) || stars <= 0) return null;
  return Math.min(5, Math.max(0.5, Math.round(stars * 2) / 2));
}

export function pagesOf(value: string | undefined): number {
  const pages = Number((value ?? '').trim());
  return Number.isInteger(pages) && pages > 0 && pages < 100_000 ? pages : 0;
}

/** Goodreads reviews carry `<br/>` for line breaks; other tags are dropped. */
export function reviewOf(value: string | undefined): string | null {
  const text = (value ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .trim()
    .slice(0, MAX_REVIEW);
  return text === '' ? null : text;
}

function goodreadsStatus(shelf: string): BookStatus {
  switch (shelf.trim().toLowerCase()) {
    case 'read':
      return 'finished';
    case 'currently-reading':
      return 'reading';
    case 'to-read':
      return 'want';
    default:
      return /dnf|did-not-finish|abandon/.test(shelf.toLowerCase())
        ? 'dnf'
        : 'want';
  }
}

function storyGraphStatus(status: string): BookStatus {
  switch (status.trim().toLowerCase()) {
    case 'read':
      return 'finished';
    case 'currently-reading':
      return 'reading';
    case 'did-not-finish':
      return 'dnf';
    default:
      return 'want';
  }
}

type Row = Record<string, string>;

function mapGoodreads(
  row: Row,
  timeZone: string,
  now: number,
): ImportedBook | null {
  const title = clean(row.Title);
  if (!title) return null;
  const author = clean(row.Author);
  const isbn = isbnOf(row.ISBN13, row.ISBN);
  const status = goodreadsStatus(row['Exclusive Shelf'] ?? '');
  const read = dateOf(row['Date Read'], timeZone);
  return {
    title,
    author,
    totalPages: pagesOf(row['Number of Pages']),
    status,
    addedAt: dateOf(row['Date Added'], timeZone) ?? now,
    startedAt: null,
    finishedAt: status === 'finished' || status === 'dnf' ? read : null,
    rating: ratingOf(row['My Rating']),
    review: reviewOf(row['My Review']),
    // Goodreads keeps only the latest read's date; earlier ones aren't in the export.
    earlierReads:
      status === 'finished' || status === 'dnf' || read === null
        ? []
        : [emptyRead(null, read)],
    isbn,
    importKey: importKeyOf(title, author, isbn),
  };
}

export function emptyRead(
  startedAt: number | null,
  finishedAt: number,
): BookRead {
  return {
    startedAt,
    finishedAt,
    stoppedPage: null,
    rating: null,
    review: null,
    reason: null,
  };
}

/** StoryGraph's "Dates Read": `2024/01/05-2024/01/20, 2024/06/01`, oldest first after sorting. */
function readsOf(value: string | undefined, timeZone: string) {
  const reads: { startedAt: number | null; finishedAt: number }[] = [];
  for (const part of (value ?? '').split(',')) {
    const [first, second] = part.split(/-(?=\d{4}[/-])/);
    const end = dateOf(second ?? first, timeZone);
    if (end === null) continue;
    reads.push({
      startedAt: second === undefined ? null : dateOf(first, timeZone),
      finishedAt: end,
    });
  }
  return reads.sort((a, b) => a.finishedAt - b.finishedAt);
}

function mapStoryGraph(
  row: Row,
  timeZone: string,
  now: number,
): ImportedBook | null {
  const title = clean(row.Title);
  if (!title) return null;
  const author = clean(row.Authors);
  const isbn = isbnOf(row['ISBN/UID']);
  const status = storyGraphStatus(row['Read Status'] ?? '');
  const reads = readsOf(row['Dates Read'], timeZone);
  if (reads.length === 0) {
    const last = dateOf(row['Last Date Read'], timeZone);
    if (last !== null) reads.push({ startedAt: null, finishedAt: last });
  }
  // The latest read is the book's own when it is finished or stopped; any other is earlier.
  const own =
    (status === 'finished' || status === 'dnf') && reads.length > 0
      ? reads[reads.length - 1]
      : null;
  return {
    title,
    author,
    totalPages: 0,
    status,
    addedAt: dateOf(row['Date Added'], timeZone) ?? now,
    startedAt: own?.startedAt ?? null,
    finishedAt: own?.finishedAt ?? null,
    rating: ratingOf(row['Star Rating']),
    review: reviewOf(row.Review),
    earlierReads: (own ? reads.slice(0, -1) : reads).map(r =>
      emptyRead(r.startedAt, r.finishedAt),
    ),
    isbn,
    importKey: importKeyOf(title, author, isbn),
  };
}

export type ImportError = 'EMPTY' | 'UNKNOWN_SOURCE';

/** The books in an exported CSV file, or why it can't be read. Rows without a title are skipped. */
export function readImport(
  text: string,
  timeZone: string,
  now: number,
):
  | { ok: true; source: ImportSource; books: ImportedBook[]; skipped: number }
  | { ok: false; error: ImportError } {
  const [headers, ...rows] = parseCsv(text);
  if (!headers || rows.length === 0) return { ok: false, error: 'EMPTY' };
  const names = headers.map(h => h.trim());
  const source = detectSource(names);
  if (!source) return { ok: false, error: 'UNKNOWN_SOURCE' };
  const map = source === 'goodreads' ? mapGoodreads : mapStoryGraph;
  const books: ImportedBook[] = [];
  let skipped = 0;
  for (const cells of rows) {
    const row: Row = {};
    names.forEach((name, i) => {
      row[name] = cells[i] ?? '';
    });
    const book = map(row, timeZone, now);
    if (book) books.push(book);
    else skipped++;
  }
  return { ok: true, source, books, skipped };
}

/** What a fill gave a book already here, in this order, for the preview. */
export type FillField =
  | 'title'
  | 'author'
  | 'isbn'
  | 'pages'
  | 'rating'
  | 'review'
  | 'dates';

/**
 * A book already in the library that the file knows more about (2026-12-16): `book` is it with
 * only its empty fields filled, and `reads` the earlier reads it gains.
 */
export interface BookFill {
  bookId: string;
  book: LibraryBook;
  reads: BookRead[];
  fields: FillField[];
}

/** What the library holds besides its books, so a fill never contradicts it. */
export interface ImportContext {
  /** Earlier reads already kept: a book with any gets none from the file. */
  reads?: readonly StoredRead[];
  /** The furthest page logged, by book id: a page count below it is left out. */
  pagesRead?: Readonly<Record<string, number>>;
}

const FINISHED_PILES: ReadonlySet<BookStatus> = new Set<BookStatus>([
  'finished',
  'dnf',
]);

/**
 * The book `here` with only what it lacks taken from `from` (2026-12-16, user's decision: an
 * import never replaces what the reader has). Its pile, binding, sessions and added date stay.
 * Null when there is nothing to fill. `isbnTaken` says whether another book already has an ISBN.
 */
function fillFrom(
  here: LibraryBook,
  from: ImportedBook,
  context: ImportContext,
  isbnTaken: (isbn: string) => boolean,
): BookFill | null {
  const book: LibraryBook = { ...here };
  const fields: FillField[] = [];
  if (
    isPlaceholderTitle(here.title) &&
    from.title !== '' &&
    !isPlaceholderTitle(from.title)
  ) {
    book.title = from.title;
    fields.push('title');
  }
  if (here.author === '' && from.author !== '') {
    book.author = from.author;
    fields.push('author');
  }
  // An imported ISBN lives in the import key: `isbn` is the camera's alone.
  if (
    here.isbn === null &&
    isbnOfImport(here) === null &&
    from.isbn !== null &&
    !isbnTaken(from.isbn)
  ) {
    book.importKey = from.isbn;
    fields.push('isbn');
  }
  const logged = Math.max(
    context.pagesRead?.[here.id] ?? 0,
    here.pageFloor,
    here.stoppedPage ?? 0,
  );
  if (
    here.totalPages === 0 &&
    from.totalPages > 0 &&
    from.totalPages >= logged
  ) {
    book.totalPages = from.totalPages;
    fields.push('pages');
  }
  if (here.rating === null && from.rating !== null) {
    book.rating = from.rating;
    fields.push('rating');
  }
  if (here.review === null && from.review !== null) {
    book.review = from.review;
    fields.push('review');
  }
  // Dates only where the reader's own pile has a place for them.
  let dated = false;
  if (
    FINISHED_PILES.has(here.status) &&
    here.finishedAt === null &&
    FINISHED_PILES.has(from.status) &&
    from.finishedAt !== null
  ) {
    book.finishedAt = from.finishedAt;
    dated = true;
  }
  if (
    here.status !== 'want' &&
    here.status !== 'next' &&
    here.startedAt === null &&
    from.startedAt !== null &&
    (book.finishedAt === null || from.startedAt <= book.finishedAt)
  ) {
    book.startedAt = from.startedAt;
    dated = true;
  }
  const hasReads = (context.reads ?? []).some(r => r.bookId === here.id);
  const reads = hasReads
    ? []
    : from.earlierReads.filter(r => r.finishedAt !== book.finishedAt);
  if (reads.length > 0) dated = true;
  if (dated) fields.push('dates');
  return fields.length > 0 ? { bookId: here.id, book, reads, fields } : null;
}

const usableKey = (key: string | null): key is string =>
  key !== null && !emptyTitleKey(key);
const titleKeyOf = (title: string, author: string) =>
  isPlaceholderTitle(title) ? null : importKeyOf(title, author, null);

/**
 * Finds an imported book among the library's (`planImport` says how): the reader's own copy first,
 * then one a friend lent them (1.2).
 */
function libraryIndex(library: readonly LibraryBook[]) {
  const own = indexOf(library.filter(book => !book.borrowed));
  const lent = indexOf(library.filter(book => book.borrowed));
  return {
    index: (book: LibraryBook) => (book.borrowed ? lent : own).index(book),
    matchOf: (book: ImportedBook) => own.matchOf(book) ?? lent.matchOf(book),
    hasIsbn: (isbn: string) => own.hasIsbn(isbn) || lent.hasIsbn(isbn),
  };
}

function indexOf(library: readonly LibraryBook[]) {
  const titleOnly = (title: string) =>
    isPlaceholderTitle(title) ? '' : normalise(title);

  const byIsbn = new Map<string, LibraryBook>();
  const byKey = new Map<string, LibraryBook>();
  const byTitle = new Map<string, LibraryBook[]>();
  const index = (book: LibraryBook) => {
    for (const isbn of [
      book.isbn,
      isbnOfImport(book),
      ...(book.joined ?? []).map(copy => copy.isbn),
    ])
      if (isbn && !byIsbn.has(isbn)) byIsbn.set(isbn, book);
    for (const key of [book.importKey, titleKeyOf(book.title, book.author)])
      if (usableKey(key) && !byKey.has(key)) byKey.set(key, book);
    const title = titleOnly(book.title);
    if (title === '') return;
    // A filled book is indexed again under what it gained: once per title, by its id.
    const same = (byTitle.get(title) ?? []).filter(b => b.id !== book.id);
    byTitle.set(title, [...same, book]);
  };
  library.forEach(index);

  /** The book here, 'unsure' when two could be it, or null when none is. */
  const matchOf = (book: ImportedBook): LibraryBook | 'unsure' | null => {
    const byTheIsbn = book.isbn ? byIsbn.get(book.isbn) : undefined;
    if (byTheIsbn) return byTheIsbn;
    for (const key of [book.importKey, titleKeyOf(book.title, book.author)])
      if (usableKey(key) && byKey.has(key)) return byKey.get(key)!;
    const title = titleOnly(book.title);
    if (title === '') return null;
    const same = (byTitle.get(title) ?? []).filter(
      here => here.author === '' || book.author === '',
    );
    if (same.length === 1) return same[0];
    return same.length > 1 ? 'unsure' : null;
  };

  return { index, matchOf, hasIsbn: (isbn: string) => byIsbn.has(isbn) };
}

const indexes = new WeakMap<
  readonly LibraryBook[],
  ReturnType<typeof libraryIndex>
>();

/** The library book an imported one is, or null when there is none or two could be it (1.1). */
export function bookHere(
  library: readonly LibraryBook[],
  book: ImportedBook,
): LibraryBook | null {
  // One index for a whole pasted list: the library's array is new whenever it changes.
  let index = indexes.get(library);
  if (!index) indexes.set(library, (index = libraryIndex(library)));
  const here = index.matchOf(book);
  return here === 'unsure' ? null : here;
}

/**
 * What an import would do (2026-12-16). Each book in the file is matched to one already here: by
 * ISBN (scanned or imported) first, then its import key, then its title and author, then its
 * title alone when one side has no author and only one book here has that title. A match fills
 * only what that book lacks (`fillFrom`); a title two books here share, with no author to tell
 * them apart, is left alone. Anything else is added, once, however often the file repeats it.
 */
export function planImport(
  library: LibraryBook[],
  imported: ImportedBook[],
  context: ImportContext = {},
): { add: ImportedBook[]; already: number; fills: BookFill[] } {
  const { index, matchOf, hasIsbn } = libraryIndex(library);
  const added = new Set<string>();
  const filled = new Map<string, BookFill>();
  const add: ImportedBook[] = [];
  let already = 0;
  for (const book of imported) {
    const here = matchOf(book);
    if (here !== null) {
      already++;
      if (here === 'unsure' || here.pick || filled.has(here.id)) continue;
      const fill = fillFrom(here, book, context, hasIsbn);
      if (!fill) continue;
      filled.set(here.id, fill);
      // What it gained finds it from now on, for the rest of the file.
      index(fill.book);
      continue;
    }
    const keys = [
      book.importKey,
      book.isbn,
      titleKeyOf(book.title, book.author),
    ];
    if (keys.some(key => usableKey(key) && added.has(key))) {
      already++;
      continue;
    }
    for (const key of keys) if (usableKey(key)) added.add(key);
    add.push(book);
  }
  return { add, already, fills: [...filled.values()] };
}

/** How many of each pile an import adds, for its preview. */
export function pileCounts(books: ImportedBook[]): Record<BookStatus, number> {
  const counts: Record<BookStatus, number> = {
    reading: 0,
    next: 0,
    want: 0,
    finished: 0,
    dnf: 0,
  };
  for (const book of books) counts[book.status]++;
  return counts;
}

/**
 * An imported book as a library book with its earlier reads. Its ISBN stays in the import key:
 * the book's own ISBN only ever comes from the camera.
 */
export function libraryBookFromImport(
  imported: ImportedBook,
  id: string,
): { book: LibraryBook; reads: StoredRead[] } {
  return {
    book: {
      id,
      isbn: null,
      title: imported.title,
      author: imported.author,
      totalPages: imported.totalPages,
      binding: null,
      status: imported.status,
      addedAt: imported.addedAt,
      finishedAt: imported.finishedAt,
      pageFloor: 0,
      startedAt: imported.startedAt,
      rating: imported.rating,
      review: imported.review,
      stoppedPage: null,
      dnfReason: null,
      importKey: imported.importKey,
    },
    reads: imported.earlierReads.map(read => ({ ...read, bookId: id })),
  };
}

/** An imported book's ISBN, from its import key, to look up its cover and page count. */
export function isbnOfImport(
  book: Pick<LibraryBook, 'importKey'>,
): string | null {
  return book.importKey && /^97[89]\d{10}$/.test(book.importKey)
    ? book.importKey
    : null;
}
