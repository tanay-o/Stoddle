// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Import from any file (2026-12-15, user's decision): whatever file the reader picks, find each
 * book's title and ISBN in it, and its author, pile, dates, rating, review and pages when the file
 * has them. Goodreads and StoryGraph CSVs keep their own reader (`importCsv.ts`), which knows more
 * of their fields. Everything else is read here:
 *
 * - JSON of any shape: every object that looks like a book, however deep;
 * - tables (comma, semicolon, tab or bar), with any column names, or none;
 * - XML and HTML: elements and table rows;
 * - Excel rows (`xlsxRows.ts`);
 * - anything else as lines: one book per line, an ISBN anywhere on it.
 *
 * A book a file gives only an ISBN for is titled `ISBN 978…` until Open Library fills in its
 * title. A file with no book anywhere still gives every valid ISBN in it. Pure: no I/O.
 */
import {
  clean,
  dateOf,
  emptyRead,
  importKeyOf,
  isPlaceholderTitle,
  normalise,
  pagesOf,
  parseCsv,
  placeholderTitle,
  ratingOf,
  readImport,
  reviewOf,
} from './importCsv';
import type { ImportSource, ImportedBook } from './importCsv';
import { toIsbn13 } from './isbn';
import type { BookRead, BookStatus } from './library';
import { localDate } from './week';
import { descendants, parseXml, textOf } from './xmlTree';
import type { XmlNode } from './xmlTree';

// ---------------------------------------------------------------------------------------------
// Field names

/** A field name as compared: lower case, letters and digits only (`Date_Added` is `dateadded`). */
const keyOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

const TITLE = ['title', 'booktitle', 'titlename', 'bookname', 'book'];
/** `name` is a title only beside an author or an ISBN: alone it is anyone's name. */
const NAME = 'name';
const AUTHOR = [
  'author',
  'authors',
  'authorname',
  'authornames',
  'writer',
  'writers',
  'creator',
  'creators',
  'by',
];
const ISBN = [
  'isbn13',
  'isbn',
  'isbnuid',
  'isbn10',
  'isbns',
  'ean',
  'ean13',
  'industryidentifiers',
];
const PAGES = [
  'pages',
  'numpages',
  'numberofpages',
  'pagecount',
  'totalpages',
  'printlength',
];
/** A shelf says where the reader put the book; it beats a reading state when they disagree. */
const SHELF = [
  'exclusiveshelf',
  'shelf',
  'readstatus',
  'readingstatus',
  'status',
];
const STATE = ['state', 'readingstate'];
const RATING = [
  'rating',
  'myrating',
  'starrating',
  'stars',
  'userrating',
  'yourrating',
];
const REVIEW = ['review', 'myreview', 'reviewtext'];
const ADDED = ['dateadded', 'addedat', 'added', 'addedon', 'dateshelved'];
/** When a record was made: its date added only when it also has a shelf. */
const CREATED = ['createdat', 'datecreated'];
const STARTED = [
  'startedat',
  'datestarted',
  'started',
  'startdate',
  'startedon',
];
const FINISHED = [
  'finishedat',
  'endedat',
  'dateread',
  'datefinished',
  'finished',
  'finishdate',
  'enddate',
  'readat',
  'lastdateread',
  'datecompleted',
  'completedat',
  'finishedon',
];

const TITLE_KEYS = new Set([...TITLE, NAME]);
const ISBN_KEYS = new Set(ISBN);
const AUTHOR_KEYS = new Set(AUTHOR);
/** Fields that say a record is a book, beside its title. */
const BOOK_KEYS = new Set([
  ...AUTHOR,
  ...ISBN,
  ...PAGES,
  ...SHELF,
  ...STATE,
  ...RATING,
  ...REVIEW,
  ...ADDED,
  ...STARTED,
  ...FINISHED,
]);

/** Values that mean "nothing here". */
const ABSENT = new Set([
  '',
  'null',
  'undefined',
  '(not provided)',
  'not provided',
  'n/a',
  'none',
  '-',
]);

/** One record from a file: its fields by `keyOf` name, absent values left out. */
type Fields = Map<string, string>;

function put(fields: Fields, name: string, value: string): void {
  const key = keyOf(name);
  const text = value.replace(/^="(.*)"$/, '$1').trim();
  if (key && !ABSENT.has(text.toLowerCase()) && !fields.has(key))
    fields.set(key, text);
}

const first = (fields: Fields, names: string[]) => {
  for (const name of names) {
    const value = fields.get(name);
    if (value !== undefined) return value;
  }
  return undefined;
};

const hasLetter = (text: string) => /\p{L}/u.test(text);
/**
 * A title with no letters that is still a title (2026-12-16): "1984", "2001", "11/22/63". At most
 * four digits, or short groups of digits with separators; a longer number is an id, not a title.
 */
const NUMBER_TITLE = /^(\d{1,4}|\d{1,4}([/.:-]\d{1,4}){1,2})$/;
const titleText = (text: string) =>
  hasLetter(text) || NUMBER_TITLE.test(text.trim());

// ---------------------------------------------------------------------------------------------
// ISBNs anywhere

/** Runs of digits, with hyphens or spaces between, that may hold an ISBN. */
const DIGIT_RUN = /\d[\d -]*[\dXx]/g;

/** The ISBN-13 of each valid ISBN-10 or ISBN-13 in a text, in order, each once. */
export function isbnsIn(text: string): string[] {
  const found: string[] = [];
  const add = (isbn: string | null) => {
    if (isbn && !found.includes(isbn)) found.push(isbn);
  };
  for (const run of text.match(DIGIT_RUN) ?? []) {
    const whole = toIsbn13(run);
    if (whole) {
      add(whole);
      continue;
    }
    // `2024 978-0-441-17271-9`: try each part between spaces.
    for (const part of run.split(' ')) if (part) add(toIsbn13(part));
  }
  return found;
}

/** A text with each valid ISBN in it, and any `ISBN:` label, taken out. */
function withoutIsbns(text: string): string {
  return text
    .replace(DIGIT_RUN, run =>
      toIsbn13(run)
        ? ' '
        : run
            .split(' ')
            .map(part => (toIsbn13(part) ? '' : part))
            .join(' '),
    )
    .replace(/\b(?:isbn|ean)(?:[- ]?1[03])?\s*[:#]?/gi, ' ');
}

// ---------------------------------------------------------------------------------------------
// From fields to a book

/** A book as read, with how sure its pile is, for merging two records of it. */
export interface ReadBook {
  book: ImportedBook;
  /** 2: a shelf said so; 1: a reading state did; 0: nothing did. */
  statusRank: 0 | 1 | 2;
  /** Whether the file gave any of its dates. */
  dated: boolean;
}

/** read, finished, completed: Finished; reading: Reading; anything naming DNF: Did not finish. */
export function statusOf(text: string): BookStatus {
  const word = text.toLowerCase().replace(/[^a-z]/g, '');
  if (/dnf|didnotfinish|abandon|stopped|gaveup/.test(word)) return 'dnf';
  if (/^(currently)?reading$|^inprogress$|^started$/.test(word))
    return 'reading';
  if (/^(read|finished|completed|done|haveread|alreadyread)$/.test(word))
    return 'finished';
  return 'want';
}

const EXCEL_DAY_ZERO = Date.UTC(1899, 11, 30);
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A date that begins with year, month and day (`2024-03-15T10:00:00Z`, `2024/3/15`), an Excel
 * day number, or seconds or milliseconds since 1970, as noon that day in your time zone.
 */
export function dateIn(
  value: string | undefined,
  timeZone: string,
): number | null {
  const text = (value ?? '').trim();
  const ymd = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})/.exec(text);
  if (ymd) return dateOf(`${ymd[1]}/${ymd[2]}/${ymd[3]}`, timeZone);
  let instant: number | null = null;
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    const days = Math.floor(Number(text));
    // 1954 to 2119: an Excel date, not a page count or a year.
    if (days < 20_000 || days > 80_000) return null;
    const day = new Date(EXCEL_DAY_ZERO + days * DAY_MS).toISOString();
    return dateOf(day.slice(0, 10), timeZone);
  } else if (/^\d{10}$/.test(text)) instant = Number(text) * 1000;
  else if (/^\d{13}$/.test(text)) instant = Number(text);
  if (instant === null) return null;
  // 1990 to 2100 only: other numbers of that length are not dates.
  if (instant < 631_152_000_000 || instant > 4_102_444_800_000) return null;
  return dateOf(localDate(instant, timeZone), timeZone);
}

/** The record as a book, or null when it has neither a title nor a valid ISBN. */
function bookOf(
  fields: Fields,
  timeZone: string,
  now: number,
): ReadBook | null {
  const isbn =
    ISBN.map(name => fields.get(name))
      .filter((v): v is string => v !== undefined)
      .flatMap(isbnsIn)[0] ?? null;
  const author = clean(first(fields, AUTHOR));
  const titled = TITLE.map(name => fields.get(name)).find(
    (v): v is string => v !== undefined && titleText(v),
  );
  const named =
    (author || isbn) && hasLetter(fields.get(NAME) ?? '')
      ? fields.get(NAME)
      : undefined;
  const title = clean(titled ?? named);
  if (!title && !isbn) return null;

  const shelf = first(fields, SHELF);
  const state = first(fields, STATE);
  const started = dateIn(first(fields, STARTED), timeZone);
  const finished = dateIn(first(fields, FINISHED), timeZone);
  const added =
    dateIn(first(fields, ADDED), timeZone) ??
    (shelf !== undefined ? dateIn(first(fields, CREATED), timeZone) : null);
  const said = shelf ?? state;
  // Without a pile, a finished date says it was read.
  const status: BookStatus =
    said !== undefined
      ? statusOf(said)
      : finished !== null
      ? 'finished'
      : 'want';
  const ended = status === 'finished' || status === 'dnf';
  return {
    book: {
      title: title || placeholderTitle(isbn!),
      author,
      totalPages: pagesOf(first(fields, PAGES)),
      status,
      addedAt: added ?? now,
      startedAt: ended || status === 'reading' ? started : null,
      finishedAt: ended ? finished : null,
      rating: ratingOf(first(fields, RATING)),
      review: reviewOf(first(fields, REVIEW)),
      earlierReads:
        !ended && finished !== null ? [emptyRead(null, finished)] : [],
      isbn,
      importKey: importKeyOf(title, author, isbn),
    },
    statusRank: shelf !== undefined ? 2 : state !== undefined ? 1 : 0,
    dated: started !== null || finished !== null || added !== null,
  };
}

/** Whether a record is surely a book: an ISBN, or a title with another book field beside it. */
function surelyABook(fields: Fields): boolean {
  if (ISBN.some(name => isbnsIn(fields.get(name) ?? '').length > 0))
    return true;
  return [...fields.keys()].some(key => BOOK_KEYS.has(key));
}

/**
 * Records to books, record by record. Each group is a list from the file: a list with one record
 * that is surely a book is a list of books, and a list with none is left out (a list of people,
 * say), unless no list has one. A table's rows are all books (`every`): its columns already say
 * what they hold.
 */
function booksOf(
  groups: Fields[][],
  timeZone: string,
  now: number,
  every = false,
): ReadBook[] {
  const sure = every ? groups : groups.filter(g => g.some(surelyABook));
  return (sure.length > 0 ? sure : groups)
    .flat()
    .map(fields => bookOf(fields, timeZone, now))
    .filter((b): b is ReadBook => b !== null);
}

// ---------------------------------------------------------------------------------------------
// JSON

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Keys of an object nested in a field whose text stands for it (`{"name": "Ursula Le Guin"}`). */
const OWN_TEXT = ['name', 'title', 'text', 'value', 'identifier', 'fullname'];

function valueText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (Array.isArray(value))
    return value.map(valueText).filter(Boolean).join(', ');
  if (isObject(value)) {
    for (const [key, inner] of Object.entries(value))
      if (OWN_TEXT.includes(keyOf(key)) && typeof inner !== 'object')
        return valueText(inner);
  }
  return '';
}

/**
 * An object's fields: its own first, then those of objects inside it (`{"book": {"title": …}}`),
 * a few levels down, except an author's, whose `name` is not the book's.
 */
function fieldsOfObject(object: Record<string, unknown>): Fields {
  const fields: Fields = new Map();
  const add = (at: Record<string, unknown>, depth: number) => {
    for (const [key, value] of Object.entries(at))
      if (!isObject(value)) put(fields, key, valueText(value));
    for (const [key, value] of Object.entries(at)) {
      if (!isObject(value)) continue;
      if (!AUTHOR_KEYS.has(keyOf(key)) && depth < 3) add(value, depth + 1);
      put(fields, key, valueText(value));
    }
  };
  add(object, 0);
  return fields;
}

const titled = (fields: Fields) =>
  TITLE.some(name => fields.has(name)) ||
  ISBN.some(name => fields.has(name)) ||
  (fields.has(NAME) && AUTHOR.some(name => fields.has(name)));

/**
 * Every object in a parsed document that may be a book, however deep, grouped by the list it is
 * in. An object with a list of books somewhere inside it is the list's container, not a book.
 */
function recordsOfJson(document: unknown): Fields[][] {
  const groups: Fields[][] = [];
  /** The object as a record, or null when it is a container or not a book. */
  const record = (value: unknown): Fields | null => {
    if (!isObject(value)) return null;
    if (inLists(value)) return null;
    const fields = fieldsOfObject(value);
    return titled(fields) ? fields : null;
  };
  /** Collects the groups inside an object's lists; true when it found any. */
  const inLists = (object: Record<string, unknown>): boolean => {
    const before = groups.length;
    for (const value of Object.values(object)) {
      if (Array.isArray(value)) list(value);
      else if (isObject(value)) inLists(value);
    }
    return groups.length > before;
  };
  const list = (items: unknown[]) => {
    const group: Fields[] = [];
    for (const item of items) {
      if (Array.isArray(item)) list(item);
      else {
        const fields = record(item);
        if (fields) group.push(fields);
      }
    }
    if (group.length > 0) groups.push(group);
  };
  if (Array.isArray(document)) list(document);
  else {
    const fields = record(document);
    if (fields) groups.push([fields]);
  }
  return groups;
}

// ---------------------------------------------------------------------------------------------
// XML and HTML

/** An element as JSON: its text when it has no elements inside, else an object of its children. */
function elementValue(node: XmlNode): unknown {
  const elements = node.children;
  if (elements.length === 0 && Object.keys(node.attrs).length === 0)
    return textOf(node).trim();
  const object: Record<string, unknown> = { ...node.attrs };
  for (const child of elements) {
    const value = elementValue(child);
    const had = object[child.name];
    object[child.name] =
      had === undefined
        ? value
        : Array.isArray(had)
        ? [...had, value]
        : [had, value];
  }
  if (elements.length === 0) object.value = textOf(node).trim();
  return object;
}

/** The rows of every HTML table, cells as text. */
function tableRows(root: XmlNode): string[][][] {
  return descendants(root, 'table').map(table =>
    descendants(table, 'tr').map(row =>
      row.children
        .filter(cell => cell.name === 'td' || cell.name === 'th')
        .map(cell => textOf(cell).replace(/\s+/g, ' ').trim()),
    ),
  );
}

// ---------------------------------------------------------------------------------------------
// Tables

/** The delimiter a text's rows share, or null when it isn't a table of two columns or more. */
function sniffTable(text: string): string[][] | null {
  let best: { rows: string[][]; share: number; width: number } | null = null;
  for (const delimiter of [',', '\t', ';', '|']) {
    if (!text.includes(delimiter)) continue;
    const rows = parseCsv(text, delimiter);
    const sample = rows.slice(0, 50);
    if (sample.length === 0) continue;
    const widths = new Map<number, number>();
    for (const row of sample)
      widths.set(row.length, (widths.get(row.length) ?? 0) + 1);
    const [width, count] = [...widths.entries()].sort((a, b) => b[1] - a[1])[0];
    const share = count / sample.length;
    if (width < 2 || share < 0.6) continue;
    if (
      !best ||
      share > best.share ||
      (share === best.share && width > best.width)
    )
      best = { rows, share, width };
  }
  return best?.rows ?? null;
}

const isHeaderCell = (cell: string) => {
  const key = keyOf(cell);
  return TITLE_KEYS.has(key) || ISBN_KEYS.has(key);
};

/** A table's records: by its header row when it has one, else by what each column holds. */
function recordsOfTable(rows: string[][]): Fields[] {
  const at = rows.slice(0, 5).findIndex(row => row.some(isHeaderCell));
  if (at >= 0) {
    const names = rows[at];
    return rows.slice(at + 1).map(row => {
      const fields: Fields = new Map();
      names.forEach((name, i) => put(fields, name, row[i] ?? ''));
      return fields;
    });
  }
  // No header: the column of ISBNs, the text column with the most different values for titles,
  // and the next text column to its right for authors.
  const width = Math.max(...rows.map(row => row.length));
  const share = (col: number, test: (cell: string) => boolean) => {
    const cells = rows.map(row => (row[col] ?? '').trim()).filter(Boolean);
    return cells.length === 0 ? 0 : cells.filter(test).length / cells.length;
  };
  const columns = Array.from({ length: width }, (_, i) => i);
  const isbnColumn = columns.find(
    col => share(col, cell => isbnsIn(cell).length > 0) >= 0.5,
  );
  const textColumns = columns.filter(
    col => col !== isbnColumn && share(col, hasLetter) >= 0.5,
  );
  const distinct = (col: number) =>
    new Set(rows.map(row => normalise(row[col] ?? ''))).size;
  const titleColumn = [...textColumns].sort(
    (a, b) => distinct(b) - distinct(a) || a - b,
  )[0];
  const authorColumn = textColumns.find(col => col === (titleColumn ?? -2) + 1);
  return rows.map(row => {
    const fields: Fields = new Map();
    const title = titleColumn === undefined ? '' : row[titleColumn] ?? '';
    if (authorColumn === undefined) {
      const split = splitTitle(title);
      put(fields, 'title', split.title);
      put(fields, 'author', split.author);
    } else {
      put(fields, 'title', title);
      put(fields, 'author', row[authorColumn] ?? '');
    }
    if (isbnColumn !== undefined) put(fields, 'isbn', row[isbnColumn] ?? '');
    return fields;
  });
}

// ---------------------------------------------------------------------------------------------
// Lines

/** `Dune by Frank Herbert` or `Dune – Frank Herbert` as a title and an author. */
function splitTitle(text: string): { title: string; author: string } {
  const by = /^(.+?)\s+by\s+(.+)$/i.exec(text);
  if (by) return { title: by[1], author: by[2] };
  const dash = /^(.+?)\s+[–—-]\s+(.+)$/.exec(text);
  if (dash) return { title: dash[1], author: dash[2] };
  return { title: text, author: '' };
}

const BULLET = /^\s*(?:[-*•·>]+|\d{1,4}[.)]|\[[ xX]?\])\s*/;

/**
 * A list's lines as records, every line a book, except a heading: a first line with only a title
 * that a blank line follows, or that has no bullet when the lines under it do.
 */
function recordsOfLines(body: string): Fields[] {
  const lines = body.split(/\r\n|\r|\n/);
  const start = lines.findIndex(line => line.trim() !== '');
  const records = lines
    .map((line, i) => ({ fields: recordOfLine(line), i }))
    .filter((r): r is { fields: Fields; i: number } => r.fields !== null);
  const head = records[0];
  if (
    head &&
    head.i === start &&
    head.fields.size === 1 &&
    head.fields.has('title')
  ) {
    const rest = lines.slice(start + 1).filter(line => line.trim() !== '');
    const bulleted = rest.filter(line => BULLET.test(line)).length;
    const blankAfter =
      (lines[start + 1] ?? '').trim() === '' && rest.length > 0;
    if (
      blankAfter ||
      (!BULLET.test(lines[start]) && bulleted > rest.length / 2)
    )
      return records.slice(1).map(r => r.fields);
  }
  return records.map(r => r.fields);
}

/** A line of a list as a record: its ISBN, and the rest as title and author. */
function recordOfLine(line: string): Fields | null {
  if (line.length > 500) return null;
  const isbn = isbnsIn(line)[0];
  const rest = withoutIsbns(line)
    // Bullets, numbering and checkboxes at the start.
    .replace(BULLET, '')
    // Brackets the ISBN left empty.
    .replace(/\(\s*\)|\[\s*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'“‘,;:|–—-]+|[\s"'”’,;:|–—-]+$/g, '');
  const { title, author } = splitTitle(rest);
  const fields: Fields = new Map();
  // A line that only names a field (a heading such as "Title") is not a book.
  if (
    hasLetter(title) &&
    !TITLE_KEYS.has(keyOf(title)) &&
    !BOOK_KEYS.has(keyOf(title))
  ) {
    put(fields, 'title', title);
    put(fields, 'author', author);
  }
  if (isbn) put(fields, 'isbn', isbn);
  return fields.size > 0 ? fields : null;
}

// ---------------------------------------------------------------------------------------------
// Files

/** A file to import, as the picker read it. */
export type ImportFile =
  | { name: string; text: string }
  | { name: string; rows: string[][] }
  | { name: string; unreadable: true };

function readText(text: string, timeZone: string, now: number): ReadBook[] {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const trimmed = body.trim();
  if (trimmed === '') return [];

  const known = readImport(body, timeZone, now);
  if (known.ok)
    return known.books.map(book => ({ book, statusRank: 2, dated: true }));

  let books: ReadBook[] = [];
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      books = booksOf(recordsOfJson(JSON.parse(trimmed)), timeZone, now);
    } catch {
      // Damaged JSON: only its ISBNs, below.
      return isbnOnly(trimmed, now);
    }
  } else if (trimmed.startsWith('<')) {
    const root = parseXml(trimmed);
    const tables = tableRows(root).filter(rows => rows.length > 0);
    books =
      tables.length > 0
        ? tables.flatMap(rows =>
            booksOf([recordsOfTable(rows)], timeZone, now, true),
          )
        : booksOf(recordsOfJson(elementValue(root)), timeZone, now);
  } else {
    const rows = sniffTable(body);
    books = rows
      ? booksOf([recordsOfTable(rows)], timeZone, now, true)
      : booksOf([recordsOfLines(body)], timeZone, now, true);
  }
  return books.length > 0 ? books : isbnOnly(trimmed, now);
}

/** The last resort: every valid ISBN in the text as a book of its own. */
function isbnOnly(text: string, now: number): ReadBook[] {
  return isbnsIn(text).map(isbn => {
    const fields: Fields = new Map([['isbn', isbn]]);
    return bookOf(fields, 'UTC', now)!;
  });
}

// ---------------------------------------------------------------------------------------------
// Merging

/** Two records of one book as one (2026-12-15): what each knows, the surer pile, every read. */
function mergeTwo(a: ReadBook, b: ReadBook): ReadBook {
  const [sure, other] = b.statusRank > a.statusRank ? [b, a] : [a, b];
  const title =
    isPlaceholderTitle(a.book.title) && !isPlaceholderTitle(b.book.title)
      ? b.book.title
      : a.book.title;
  const author = a.book.author || b.book.author;
  const isbn = a.book.isbn ?? b.book.isbn;
  const status = sure.book.status;
  // Every finished read either record knows, once each, oldest first.
  const reads = new Map<number, BookRead>();
  for (const { book } of [a, b]) {
    for (const read of book.earlierReads) reads.set(read.finishedAt!, read);
    if (book.finishedAt !== null)
      reads.set(book.finishedAt, emptyRead(book.startedAt, book.finishedAt));
  }
  const all = [...reads.values()].sort((x, y) => x.finishedAt! - y.finishedAt!);
  const ended = status === 'finished' || status === 'dnf';
  const own = ended ? all[all.length - 1] : undefined;
  return {
    book: {
      title,
      author,
      totalPages: a.book.totalPages || b.book.totalPages,
      status,
      addedAt: Math.min(a.book.addedAt, b.book.addedAt),
      startedAt: own
        ? own.startedAt
        : status === 'reading'
        ? sure.book.startedAt ?? other.book.startedAt
        : null,
      finishedAt: own?.finishedAt ?? null,
      rating: a.book.rating ?? b.book.rating,
      review: a.book.review ?? b.book.review,
      earlierReads: own ? all.slice(0, -1) : all,
      isbn,
      importKey: importKeyOf(
        isPlaceholderTitle(title) ? '' : title,
        author,
        isbn,
      ),
    },
    statusRank: sure.statusRank,
    dated: a.dated || b.dated,
  };
}

/** A book's title as compared, or null for a placeholder or a title of only symbols. */
function titleKey(title: string): string | null {
  if (isPlaceholderTitle(title)) return null;
  const key = normalise(title);
  return key === '' ? null : key;
}

/**
 * Records of the same book, in one file or several, as one: the same ISBN, else the same title
 * and first author, or the same title when one of them has no author. The first file's order is
 * kept.
 */
export function mergeBooks(books: ReadBook[]): ReadBook[] {
  const merged: ReadBook[] = [];
  const byIsbn = new Map<string, number>();
  const byTitleAndAuthor = new Map<string, number>();
  /** Any record with this title. */
  const byTitle = new Map<string, number>();
  /** Records with this title and no author. */
  const byTitleAlone = new Map<string, number>();
  const find = ({ book }: ReadBook): number | undefined => {
    const title = titleKey(book.title);
    return (
      (book.isbn ? byIsbn.get(book.isbn) : undefined) ??
      (title === null
        ? undefined
        : byTitleAndAuthor.get(importKeyOf(book.title, book.author, null)) ??
          (book.author === '' ? byTitle.get(title) : byTitleAlone.get(title)))
    );
  };
  const keep = ({ book }: ReadBook, index: number) => {
    if (book.isbn) byIsbn.set(book.isbn, index);
    const title = titleKey(book.title);
    if (title === null) return;
    byTitleAndAuthor.set(importKeyOf(book.title, book.author, null), index);
    if (!byTitle.has(title)) byTitle.set(title, index);
    if (book.author === '' && !byTitleAlone.has(title))
      byTitleAlone.set(title, index);
  };
  for (const book of books) {
    const index = find(book);
    if (index === undefined) {
      merged.push(book);
      keep(book, merged.length - 1);
    } else {
      merged[index] = mergeTwo(merged[index], book);
      keep(merged[index], index);
    }
  }
  return merged;
}

// ---------------------------------------------------------------------------------------------
// The whole import

/** What a file held besides titles, for the preview's line. */
export interface Found {
  authors: boolean;
  isbns: boolean;
  dates: boolean;
  ratings: boolean;
  /** Books with only an ISBN, whose titles Open Library can fill in. */
  isbnOnly: number;
}

export type ImportFilesError = 'EMPTY' | 'UNREADABLE';

/**
 * The books in the files the reader picked, merged, or why there are none. `source` names
 * Goodreads or StoryGraph when one file came from there; otherwise it is `files`.
 */
export function readImportFiles(
  files: ImportFile[],
  timeZone: string,
  now: number,
):
  | {
      ok: true;
      source: ImportSource | 'files';
      books: ImportedBook[];
      found: Found;
    }
  | { ok: false; error: ImportFilesError } {
  const readable = files.filter(
    (f): f is Exclude<ImportFile, { unreadable: true }> => !('unreadable' in f),
  );
  if (readable.length === 0) return { ok: false, error: 'UNREADABLE' };
  const read = readable.flatMap(file =>
    'text' in file
      ? readText(file.text, timeZone, now)
      : booksOf([recordsOfTable(file.rows)], timeZone, now, true),
  );
  const books = mergeBooks(read);
  if (books.length === 0)
    return {
      ok: false,
      error: readable.length < files.length ? 'UNREADABLE' : 'EMPTY',
    };
  let source: ImportSource | 'files' = 'files';
  if (files.length === 1 && 'text' in readable[0]) {
    const known = readImport(readable[0].text, timeZone, now);
    if (known.ok) source = known.source;
  }
  return {
    ok: true,
    source,
    books: books.map(b => b.book),
    found: {
      authors: books.some(b => b.book.author !== ''),
      isbns: books.some(b => b.book.isbn !== null),
      dates: books.some(b => b.dated),
      ratings: books.some(b => b.book.rating !== null),
      isbnOnly: books.filter(b => isPlaceholderTitle(b.book.title)).length,
    },
  };
}

/**
 * The books in a pasted list (1.1), one per line: a title, "Title by Author" or an ISBN. A comma
 * belongs to the title ("Eats, Shoots & Leaves"), so only text copied from a spreadsheet, or with
 * a line naming its columns, is read as a table. The same book twice is one.
 */
export function readPastedList(
  text: string,
  timeZone: string,
  now: number,
): ImportedBook[] {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows = sniffTable(body);
  const structured =
    /^\s*[{[<]/.test(body) ||
    body.includes('\t') ||
    (rows !== null && rows[0].some(isHeaderCell));
  let read = structured
    ? readText(body, timeZone, now)
    : booksOf([recordsOfLines(body)], timeZone, now, true);
  // A line such as "[ ] Dune" only looks like JSON.
  if (read.length === 0)
    read = booksOf([recordsOfLines(body)], timeZone, now, true);
  return mergeBooks(read).map(b => b.book);
}
