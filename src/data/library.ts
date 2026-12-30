// SPDX-License-Identifier: AGPL-3.0-or-later
import { BINDING_NAMES } from '../domain/bindings';
import type { BindingName } from '../domain/bindings';
import type { BookDetails } from '../domain/bookLookup';
import { readFacts, readSeries } from '../domain/editionFacts';
import type { BookFill } from '../domain/importCsv';
import { isBookStatus } from '../domain/library';
import type { BookRead, LibraryBook, StoredRead } from '../domain/library';
import { NO_NOTES, isFeeling } from '../domain/sessionNotes';
import type { SessionNotes } from '../domain/sessionNotes';
import { parseJoined } from '../domain/joined';
import type { JoinedCopy } from '../domain/joined';
import type { MergePlan } from '../domain/mergeBooks';
import type { Session } from '../domain/types';
import { fillCopy } from '../domain/bookCopy';
import { addBloom } from './bloom';
import { getCopy, noteCopyFront, putCopy } from './bookCopies';
import type { Db, Row } from './schema';
import { keepCover } from './unlocks';

/** A library book linked to one of a circle's books. */
export interface BookLink {
  bookId: string;
  circleId: string;
  circleBookId: string;
}

const asBinding = (value: unknown): BindingName | null =>
  BINDING_NAMES.find(name => name === value) ?? null;

const numberOrNull = (value: unknown): number | null =>
  value == null ? null : Number(value);
const textOrNull = (value: unknown): string | null =>
  value == null ? null : String(value);

function toBook(row: Row): LibraryBook {
  return {
    id: String(row.id),
    isbn: row.isbn == null ? null : String(row.isbn),
    title: String(row.title),
    author: String(row.author),
    totalPages: Number(row.total_pages),
    binding: asBinding(row.binding),
    status: isBookStatus(row.status) ? row.status : 'reading',
    addedAt: Number(row.added_at),
    finishedAt: numberOrNull(row.finished_at),
    pageFloor: Number(row.page_floor ?? 0),
    startedAt: numberOrNull(row.started_at),
    rating: numberOrNull(row.rating),
    review: textOrNull(row.review),
    stoppedPage: numberOrNull(row.stopped_page),
    dnfReason: textOrNull(row.dnf_reason),
    importKey: textOrNull(row.import_key),
    owned: Number(row.owned ?? 0) === 1,
    // Only a pick carries the flag, so a reader's own book reads back as it was written.
    ...(Number(row.pick ?? 0) === 1 && { pick: true }),
    ...((row.stoddle === 'shelf' || row.stoddle === 'spread') && {
      stoddle: row.stoddle,
    }),
    // Likewise its Open Library ID (2026-12-16), only once it has one.
    ...(row.ol_work != null && { olWork: String(row.ol_work) }),
    // The page the reader set (1.1), only once they have.
    ...(row.page_set != null && {
      pageSet: Number(row.page_set),
      pageSetAt: Number(row.page_set_at ?? 0),
    }),
    ...(Number(row.borrowed ?? 0) === 1 && { borrowed: true }),
    ...(Number(row.lent_cover ?? 0) === 1 && { lentCover: true }),
    ...(row.joined != null && { joined: parseJoined(String(row.joined)) }),
  };
}

/** A session in the library, with its notes. */
export type StoredSession = Session & { bookId: string; notes: SessionNotes };

function toNotes(row: Row): SessionNotes {
  return {
    chapter: textOrNull(row.chapter),
    feeling: isFeeling(row.feeling) ? row.feeling : null,
    note: textOrNull(row.note),
    quote: textOrNull(row.quote),
    quotePage: numberOrNull(row.quote_page),
  };
}

function toSession(row: Row): StoredSession {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    startPage: Number(row.start_page),
    endPage: Number(row.end_page),
    minutes: Number(row.minutes),
    endedAt: Number(row.ended_at),
    source: row.source === 'timer' ? 'timer' : 'manual',
    notes: toNotes(row),
  };
}

export async function listBooks(db: Db): Promise<LibraryBook[]> {
  const { rows } = await db.execute(
    'SELECT * FROM books ORDER BY added_at DESC, id DESC',
  );
  return rows.map(toBook);
}

const BOOK_COLUMNS =
  'id, isbn, title, author, total_pages, binding, status, added_at, finished_at, page_floor, started_at, rating, review, stopped_page, import_key, dnf_reason';

const bookValues = (book: LibraryBook) => [
  book.id,
  book.isbn,
  book.title,
  book.author,
  book.totalPages,
  book.binding,
  book.status,
  book.addedAt,
  book.finishedAt,
  book.pageFloor,
  book.startedAt,
  book.rating,
  book.review,
  book.stoppedPage,
  book.importKey,
  book.dnfReason,
];

export async function insertBook(db: Db, book: LibraryBook): Promise<void> {
  await db.execute(
    `INSERT INTO books (${BOOK_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    bookValues(book),
  );
  // A scanned book is owned (0.11.0); an import's ISBN says nothing of owning it.
  if (book.owned ?? (book.isbn !== null && book.importKey === null))
    await setOwned(db, book.id, true);
  if (book.pick)
    await db.execute('UPDATE books SET pick = 1 WHERE id = ?', [book.id]);
  if (book.stoddle)
    await db.execute('UPDATE books SET stoddle = ? WHERE id = ?', [
      book.stoddle,
      book.id,
    ]);
  if (book.olWork) await setOlWork(db, book.id, book.olWork);
  if (book.pageSet !== undefined)
    await putPageSet(db, book.id, book.pageSet, book.pageSetAt ?? 0);
  if (book.borrowed)
    await db.execute(
      'UPDATE books SET borrowed = 1, lent_cover = ? WHERE id = ?',
      [book.lentCover ? 1 : 0, book.id],
    );
  if (book.joined) await putJoined(db, book.id, book.joined);
}

/** Keeps what is known of the copies joined into a book (1.2). */
async function putJoined(
  db: Db,
  id: string,
  joined: JoinedCopy[],
): Promise<void> {
  await db.execute('UPDATE books SET joined = ? WHERE id = ?', [
    joined.length > 0 ? JSON.stringify(joined) : null,
    id,
  ]);
}

/** Keeps the page the reader says they are on, from `at` (1.1). */
export async function putPageSet(
  db: Db,
  id: string,
  page: number,
  at: number,
): Promise<void> {
  await db.execute(
    'UPDATE books SET page_set = ?, page_set_at = ? WHERE id = ?',
    [page, at, id],
  );
}

/** Forgets the page set by hand: the book's sessions say where you are again. */
export async function clearPageSet(db: Db, id: string): Promise<void> {
  await db.execute(
    'UPDATE books SET page_set = NULL, page_set_at = NULL WHERE id = ?',
    [id],
  );
}

/**
 * Keeps a book's Open Library work ID (2026-12-16). `onlyIfNone` is a lookup's: it never
 * replaces one the book has, from a pick or typed by the reader.
 */
export async function setOlWork(
  db: Db,
  id: string,
  olWork: string | null,
  onlyIfNone = false,
): Promise<void> {
  await db.execute(
    `UPDATE books SET ol_work = ? WHERE id = ?${
      onlyIfNone ? ' AND ol_work IS NULL' : ''
    }`,
    [olWork, id],
  );
}

/** Marks a Stoddle pick as the reader's own book (2026-12-03): it counts from now on. */
export async function clearPick(db: Db, id: string): Promise<void> {
  await db.execute('UPDATE books SET pick = 0 WHERE id = ? AND pick = 1', [id]);
}

/** Removes the Stoddle picks the reader hasn't touched, with their covers. Returns how many. */
export async function removePicks(db: Db): Promise<number> {
  const { rows } = await db.execute('SELECT id FROM books WHERE pick = 1');
  for (const row of rows) await deleteBook(db, String(row.id));
  return rows.length;
}

/** The picks' covers already downloaded, by Open Library cover id. */
export async function listPickCovers(db: Db): Promise<Map<number, string>> {
  const { rows } = await db.execute('SELECT cover_id, image FROM pick_covers');
  return new Map(rows.map(row => [Number(row.cover_id), String(row.image)]));
}

export async function putPickCover(
  db: Db,
  coverId: number,
  image: string,
): Promise<void> {
  await db.execute(
    `INSERT INTO pick_covers (cover_id, image) VALUES (?, ?)
     ON CONFLICT(cover_id) DO UPDATE SET image = excluded.image`,
    [coverId, image],
  );
}

/** Whether you own a copy of the book (0.11.0). A Stoddle pick is never owned (1.2). */
export async function setOwned(
  db: Db,
  id: string,
  owned: boolean,
): Promise<void> {
  // Something of the reader's own: a Stoddle pick becomes their book (2026-12-03).
  await clearPick(db, id);
  await db.execute(
    'UPDATE books SET owned = ? WHERE id = ? AND stoddle IS NULL',
    [owned ? 1 : 0, id],
  );
  await noteCopyFront(db, id);
}

/**
 * Adds imported books and their earlier reads in one transaction. A book whose import key is
 * already in the library is skipped, with its reads: an import never overwrites. Returns the ids
 * added.
 */
export async function importBooks(
  db: Db,
  books: LibraryBook[],
  reads: StoredRead[],
  /** Books already here that gain only what they lacked (2026-12-16), in the same transaction. */
  fills: readonly BookFill[] = [],
): Promise<string[]> {
  const added: string[] = [];
  await db.execute('BEGIN');
  try {
    for (const book of books) {
      if (book.importKey) {
        const { rows } = await db.execute(
          // The reader's own book and Stoddle's pick of the same one are two books (1.2).
          'SELECT 1 FROM books WHERE import_key = ? AND (stoddle IS NULL) = ? LIMIT 1',
          [book.importKey, book.stoddle ? 0 : 1],
        );
        if (rows.length > 0) continue;
      }
      await insertBook(db, book);
      added.push(book.id);
    }
    const kept = new Set(added);
    for (const { bookId, ...read } of reads)
      if (kept.has(bookId)) await insertRead(db, bookId, read);
    for (const fill of fills) {
      await updateBook(db, fill.book);
      for (const read of fill.reads) await insertRead(db, fill.bookId, read);
    }
    await db.execute('COMMIT');
  } catch (error) {
    await db.execute('ROLLBACK');
    throw error;
  }
  return added;
}

/** Rewrites a book's fields; its sessions, links and cover stay. */
export async function updateBook(db: Db, book: LibraryBook): Promise<void> {
  // Something of the reader's own: a Stoddle pick becomes their book (2026-12-03).
  await clearPick(db, book.id);
  const [id, ...rest] = bookValues(book);
  await db.execute(
    `UPDATE books SET isbn = ?, title = ?, author = ?, total_pages = ?, binding = ?, status = ?,
       added_at = ?, finished_at = ?, page_floor = ?, started_at = ?, rating = ?, review = ?,
       stopped_page = ?, import_key = ?, dnf_reason = ?,
       -- A pick that is started or finished has left the picks' own shelf for good (1.2).
       stoddle = CASE WHEN stoddle = 'shelf' AND ? = 'want' THEN ? WHEN stoddle IS NULL THEN NULL
                      ELSE 'spread' END
     WHERE id = ?`,
    [...rest, book.status, book.stoddle ?? 'spread', id],
  );
  if (book.olWork !== undefined) await setOlWork(db, book.id, book.olWork);
  if (book.pageSet !== undefined)
    await putPageSet(db, book.id, book.pageSet, book.pageSetAt ?? 0);
  if (book.joined !== undefined) await putJoined(db, book.id, book.joined);
}

/** An earlier read of a book, kept when it moves off Finished or Didn't finish. */
export async function insertRead(
  db: Db,
  bookId: string,
  read: BookRead,
): Promise<void> {
  await db.execute(
    `INSERT OR IGNORE INTO book_reads
       (book_id, started_at, finished_at, stopped_page, rating, review, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      bookId,
      read.startedAt,
      read.finishedAt,
      read.stoppedPage,
      read.rating,
      read.review,
      read.reason,
    ],
  );
}

/** Takes an earlier read back out, when it goes back on its book. */
export async function deleteRead(
  db: Db,
  bookId: string,
  finishedAt: number,
): Promise<void> {
  await db.execute(
    'DELETE FROM book_reads WHERE book_id = ? AND finished_at = ?',
    [bookId, finishedAt],
  );
}

export async function listReads(db: Db): Promise<StoredRead[]> {
  const { rows } = await db.execute(
    'SELECT * FROM book_reads ORDER BY finished_at',
  );
  return rows.map(row => ({
    bookId: String(row.book_id),
    startedAt: numberOrNull(row.started_at),
    finishedAt: Number(row.finished_at),
    stoppedPage: numberOrNull(row.stopped_page),
    rating: numberOrNull(row.rating),
    review: textOrNull(row.review),
    reason: textOrNull(row.reason),
  }));
}

/** Nothing was read, said, kept or made in this book since it was put on Reading now. */
export async function isUntouched(db: Db, id: string): Promise<boolean> {
  const { rows } = await db.execute(
    `SELECT 1 FROM books WHERE id = ? AND status = 'reading' AND owned = 0
       AND rating IS NULL AND (review IS NULL OR review = '')`,
    [id],
  );
  if (rows.length === 0) return false;
  for (const table of [
    'book_sessions',
    'book_reads',
    'book_links',
    'book_words',
    'book_quotes',
    'book_pages',
    'book_picks',
    'book_copies',
    'list_books',
    'cover_unlocks',
  ]) {
    const held = await db.execute(
      `SELECT 1 FROM ${table} WHERE book_id = ? LIMIT 1`,
      [id],
    );
    if (held.rows.length > 0) return false;
  }
  return true;
}

/** Removes a book with its sessions, links, cover, details, cover unlocks and list places. */
export async function deleteBook(db: Db, id: string): Promise<void> {
  for (const table of [
    'book_editions',
    'cover_unlocks',
    'unlock_tokens',
    'list_books',
    'book_words',
    'book_quotes',
    'covers_removed',
    'book_copies',
    'book_pages',
    'book_picks',
  ])
    await db.execute(`DELETE FROM ${table} WHERE book_id = ?`, [id]);
  await db.execute('DELETE FROM book_sessions WHERE book_id = ?', [id]);
  await db.execute('DELETE FROM book_covers WHERE book_id = ?', [id]);
  await db.execute('DELETE FROM book_details WHERE book_id = ?', [id]);
  await db.execute('DELETE FROM sharp_fronts WHERE book_id = ?', [id]);
  await db.execute('DELETE FROM book_links WHERE book_id = ?', [id]);
  await db.execute('DELETE FROM book_reads WHERE book_id = ?', [id]);
  await db.execute('DELETE FROM books WHERE id = ?', [id]);
  // Edition covers downloaded ahead go with the last book that lists them (2026-12-16).
  await db.execute(
    'DELETE FROM edition_images WHERE cover_id NOT IN (SELECT cover_id FROM book_editions)',
  );
}

/**
 * Makes two copies of a book one, as `planMerge` worked out, in one transaction: all of it or
 * none (1.1). Everything the other copy holds moves to the one that stays; where both have the
 * same thing, the staying copy's is kept. A cover that differs is kept as an unlocked one. Run it
 * through Bloom's write queue. A new table with a library `book_id` must be moved here: the
 * "every table" test fails until it is.
 */
export async function mergeBooks(
  db: Db,
  plan: MergePlan,
  now: number,
): Promise<void> {
  const { keepId, dropId, book, reads, dropSessions, settled, wearsDropped } =
    plan;
  const ids = [keepId, dropId];
  await db.execute('BEGIN');
  try {
    const { rows } = await db.execute(
      'SELECT id FROM books WHERE id IN (?, ?)',
      ids,
    );
    if (rows.length !== 2) throw new Error('A copy is no longer on the shelf');

    for (const id of dropSessions) await deleteSessionRow(db, id);
    await db.execute('DELETE FROM book_reads WHERE book_id IN (?, ?)', ids);
    for (const read of reads) await insertRead(db, keepId, read);

    // A cover of the reader's own, kept in both, stays once.
    await db.execute(
      `DELETE FROM cover_unlocks WHERE book_id = ? AND cover_id IS NULL AND image IN (
         SELECT image FROM cover_unlocks WHERE book_id = ?)`,
      [dropId, keepId],
    );
    // The editions are one list in Open Library's order: two are never mixed.
    const listed = await db.execute(
      'SELECT 1 FROM book_editions WHERE book_id = ? LIMIT 1',
      [keepId],
    );
    if (listed.rows.length > 0)
      await db.execute('DELETE FROM book_editions WHERE book_id = ?', [dropId]);
    const worn = await db.execute(
      'SELECT image FROM book_covers WHERE book_id = ?',
      [dropId],
    );
    const copy = await getCopy(db, keepId);
    const otherCopy = await getCopy(db, dropId);

    // Ignored where the staying copy already has it: `deleteBook` takes the rest.
    for (const table of [
      'book_sessions',
      'book_links',
      'book_covers',
      'book_details',
      'sharp_fronts',
      'book_editions',
      'cover_unlocks',
      'unlock_tokens',
      'list_books',
      'book_words',
      'book_quotes',
      'covers_removed',
      'loans',
      'book_copies',
      'book_pages',
      'book_picks',
    ])
      await db.execute(
        `UPDATE OR IGNORE ${table} SET book_id = ? WHERE book_id = ?`,
        ids,
      );
    const image = worn.rows[0]?.image;
    const mine = await db.execute(
      'SELECT image FROM book_covers WHERE book_id = ?',
      [keepId],
    );
    const own = mine.rows[0]?.image;
    if (image != null && own !== image) {
      // The edition's own cover goes on, but never over one the reader photographed.
      const photographed = copy?.frontSource === 'photo' && copy.front === own;
      if (wearsDropped && !photographed) {
        await db.execute('UPDATE book_covers SET image = ? WHERE book_id = ?', [
          String(image),
          keepId,
        ]);
        if (own != null) await keepCover(db, keepId, String(own), now);
      } else await keepCover(db, keepId, String(image), now);
    }
    // Your copy (1.2): what one lacks comes from the other, and the front not kept stays a cover.
    if (copy && otherCopy) {
      const one = fillCopy(copy, otherCopy);
      await putCopy(db, one);
      for (const { front } of [copy, otherCopy])
        if (front && front !== one.front && front !== mine.rows[0]?.image)
          await keepCover(db, keepId, front, now);
    }

    await updateBook(db, book);
    await setOwned(db, keepId, book.owned ?? false);
    await deleteBook(db, dropId);
    await addBloom(db, settled);
    await db.execute('COMMIT');
  } catch (error) {
    await db.execute('ROLLBACK');
    throw error;
  }
}

/** Every library cover, by book id: `data:` URIs from the ISBN lookup. */
export async function listCovers(db: Db): Promise<Record<string, string>> {
  const { rows } = await db.execute('SELECT book_id, image FROM book_covers');
  const covers: Record<string, string> = {};
  for (const row of rows) covers[String(row.book_id)] = String(row.image);
  return covers;
}

/**
 * Puts a cover on a book; false when it wears its lender's, which stays (1.2). The check is part of
 * the write, so a lookup that ends late can't replace a cover that came meanwhile.
 */
export async function putCover(
  db: Db,
  bookId: string,
  image: string,
): Promise<boolean> {
  // An owned book's copy keeps the cover it had before this one goes on, or takes its first (1.2).
  await noteCopyFront(db, bookId);
  await db.execute(
    `INSERT INTO book_covers (book_id, image)
     SELECT ?, ? WHERE NOT EXISTS (
       SELECT 1 FROM books WHERE id = ? AND lent_cover = 1)
     ON CONFLICT(book_id) DO UPDATE SET image = excluded.image`,
    [bookId, image, bookId],
  );
  await noteCopyFront(db, bookId);
  const { rows } = await db.execute(
    'SELECT 1 FROM books WHERE id = ? AND lent_cover = 1',
    [bookId],
  );
  return rows.length === 0;
}

/** Puts the lender's own cover on a borrowed book, over any other, to stay (1.2). */
export async function putLentCover(
  db: Db,
  bookId: string,
  image: string,
): Promise<void> {
  await db.execute(
    'UPDATE books SET lent_cover = 1 WHERE id = ? AND borrowed = 1',
    [bookId],
  );
  await db.execute(
    `INSERT INTO book_covers (book_id, image) VALUES (?, ?)
     ON CONFLICT(book_id) DO UPDATE SET image = excluded.image`,
    [bookId, image],
  );
}

/**
 * A binding is never kept while the phone holds a picture for the book (2026-12-15, 2026-12-16,
 * user's decisions): each book with no cover wears its newest unlocked or kept cover, else its
 * circle's cover, else an edition cover downloaded ahead. A worn cover is never replaced. Returns
 * how many books it dressed.
 */
export async function wearKeptCovers(db: Db): Promise<number> {
  const bare = 'b.id NOT IN (SELECT book_id FROM book_covers)';
  const before = await db.execute('SELECT COUNT(*) AS n FROM book_covers');
  await db.execute(
    `INSERT OR IGNORE INTO book_covers (book_id, image)
     SELECT b.id, (SELECT u.image FROM cover_unlocks u WHERE u.book_id = b.id
                   ORDER BY u.unlocked_at DESC, u.rowid DESC LIMIT 1)
     FROM books b
     WHERE ${bare} AND EXISTS (SELECT 1 FROM cover_unlocks u WHERE u.book_id = b.id)`,
  );
  await db.execute(
    `INSERT OR IGNORE INTO book_covers (book_id, image)
     SELECT b.id, (SELECT c.image FROM book_links l
                   JOIN circle_covers c
                     ON c.room_id = l.room_id AND c.circle_book_id = l.circle_book_id
                   WHERE l.book_id = b.id LIMIT 1)
     FROM books b
     WHERE ${bare} AND EXISTS (
       SELECT 1 FROM book_links l
       JOIN circle_covers c
         ON c.room_id = l.room_id AND c.circle_book_id = l.circle_book_id
       WHERE l.book_id = b.id)`,
  );
  // Last, an edition cover downloaded ahead of an unlock (2026-12-16).
  await db.execute(
    `INSERT OR IGNORE INTO book_covers (book_id, image)
     SELECT b.id, (SELECT i.image FROM book_editions e
                   JOIN edition_images i ON i.cover_id = e.cover_id
                   WHERE e.book_id = b.id AND i.image IS NOT NULL
                   ORDER BY e.position LIMIT 1)
     FROM books b
     WHERE ${bare} AND EXISTS (
       SELECT 1 FROM book_editions e
       JOIN edition_images i ON i.cover_id = e.cover_id
       WHERE e.book_id = b.id AND i.image IS NOT NULL)`,
  );
  await noteCopyFront(db, null);
  const after = await db.execute('SELECT COUNT(*) AS n FROM book_covers');
  return Number(after.rows[0]?.n ?? 0) - Number(before.rows[0]?.n ?? 0);
}

/**
 * The cover a book wears next when the reader removes `except` (2026-12-16): its newest unlocked
 * or kept cover that isn't that one, else its circle's cover. Null when the phone holds no other.
 */
export async function nextCover(
  db: Db,
  bookId: string,
  except: string,
): Promise<string | null> {
  const kept = await db.execute(
    `SELECT image FROM cover_unlocks WHERE book_id = ? AND image <> ?
     ORDER BY unlocked_at DESC, rowid DESC LIMIT 1`,
    [bookId, except],
  );
  if (kept.rows[0]) return String(kept.rows[0].image);
  const circle = await db.execute(
    `SELECT c.image FROM book_links l
     JOIN circle_covers c ON c.room_id = l.room_id AND c.circle_book_id = l.circle_book_id
     WHERE l.book_id = ? AND c.image <> ? LIMIT 1`,
    [bookId, except],
  );
  return circle.rows[0] ? String(circle.rows[0].image) : null;
}

function subjectsOf(value: unknown): string[] {
  try {
    const parsed: unknown = JSON.parse(String(value ?? '[]'));
    return Array.isArray(parsed)
      ? parsed.filter((s): s is string => typeof s === 'string')
      : [];
  } catch {
    return [];
  }
}

function jsonOf(value: unknown): unknown {
  if (typeof value !== 'string') return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/** Every book's details from Get details, by book id. */
export async function listDetails(
  db: Db,
): Promise<Record<string, BookDetails>> {
  const { rows } = await db.execute('SELECT * FROM book_details');
  const details: Record<string, BookDetails> = {};
  for (const row of rows) {
    const edition = readFacts(jsonOf(row.edition));
    details[String(row.book_id)] = {
      publisher: textOrNull(row.publisher),
      published: textOrNull(row.published),
      subjects: subjectsOf(row.subjects),
      description: textOrNull(row.description),
      series: readSeries(jsonOf(row.series)),
      ...(edition ? { edition } : {}),
      fetchedAt: Number(row.fetched_at),
    };
  }
  return details;
}

/** Saves what Get details found, replacing the last fetch. */
export async function putDetails(
  db: Db,
  bookId: string,
  details: BookDetails,
): Promise<void> {
  await db.execute(
    `INSERT INTO book_details (book_id, publisher, published, subjects, description, series, edition, fetched_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(book_id) DO UPDATE SET publisher = excluded.publisher,
       published = excluded.published, subjects = excluded.subjects,
       description = excluded.description, series = excluded.series,
       edition = excluded.edition, fetched_at = excluded.fetched_at`,
    [
      bookId,
      details.publisher,
      details.published,
      JSON.stringify(details.subjects),
      details.description,
      details.series ? JSON.stringify(details.series) : null,
      details.edition ? JSON.stringify(details.edition) : null,
      details.fetchedAt,
    ],
  );
}

export async function listSessions(db: Db): Promise<StoredSession[]> {
  const { rows } = await db.execute(
    'SELECT * FROM book_sessions ORDER BY ended_at, id',
  );
  return rows.map(toSession);
}

/**
 * Inserts a session, or replaces the one with its id. Its notes are written only when given:
 * left out, a new session has none and an existing one keeps its own.
 */
export async function putSession(
  db: Db,
  bookId: string,
  session: Session,
  notes?: SessionNotes,
): Promise<void> {
  // Something of the reader's own: a Stoddle pick becomes their book (2026-12-03).
  await clearPick(db, bookId);
  const n = notes ?? NO_NOTES;
  const keep = notes === undefined;
  await db.execute(
    `INSERT INTO book_sessions
       (id, book_id, start_page, end_page, minutes, ended_at, source,
        chapter, feeling, note, quote, quote_page)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET book_id = excluded.book_id, start_page = excluded.start_page,
       end_page = excluded.end_page, minutes = excluded.minutes, ended_at = excluded.ended_at,
       source = excluded.source${
         keep
           ? ''
           : `, chapter = excluded.chapter, feeling = excluded.feeling,
       note = excluded.note, quote = excluded.quote, quote_page = excluded.quote_page`
       }`,
    [
      session.id,
      bookId,
      session.startPage,
      session.endPage,
      session.minutes,
      session.endedAt,
      session.source,
      n.chapter,
      n.feeling,
      n.note,
      n.quote,
      n.quotePage,
    ],
  );
}

export async function deleteSessionRow(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM book_sessions WHERE id = ?', [id]);
}

export async function listLinks(db: Db): Promise<BookLink[]> {
  const { rows } = await db.execute('SELECT * FROM book_links');
  return rows.map(row => ({
    bookId: String(row.book_id),
    circleId: String(row.room_id),
    circleBookId: String(row.circle_book_id),
  }));
}

/** Links a library book to a circle's book; a circle's book has at most one library book. */
export async function putLink(db: Db, link: BookLink): Promise<void> {
  // Something of the reader's own: a Stoddle pick becomes their book (2026-12-03).
  await clearPick(db, link.bookId);
  await db.execute(
    `INSERT INTO book_links (book_id, room_id, circle_book_id) VALUES (?, ?, ?)
     ON CONFLICT(room_id, circle_book_id) DO UPDATE SET book_id = excluded.book_id`,
    [link.bookId, link.circleId, link.circleBookId],
  );
}

export async function deleteLink(
  db: Db,
  circleId: string,
  circleBookId: string,
): Promise<void> {
  await db.execute(
    'DELETE FROM book_links WHERE room_id = ? AND circle_book_id = ?',
    [circleId, circleBookId],
  );
}

export async function deleteLinksForCircle(
  db: Db,
  circleId: string,
): Promise<void> {
  await db.execute('DELETE FROM book_links WHERE room_id = ?', [circleId]);
}
