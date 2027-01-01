// SPDX-License-Identifier: AGPL-3.0-or-later
/** What the app keeps on this phone, for Settings → General → Storage. Read only. */
import type { Db } from './schema';

export interface StorageSummary {
  /** The whole database, which holds everything but your saved choices' few bytes. */
  bytes: number;
  books: number;
  sessions: number;
  words: number;
  covers: number;
  messages: number;
  circles: number;
  people: number;
}

async function number(db: Db, sql: string): Promise<number> {
  const { rows } = await db.execute(sql);
  return Number(Object.values(rows[0] ?? {})[0] ?? 0);
}

const rowsIn = (db: Db, table: string) =>
  number(db, `SELECT COUNT(*) FROM ${table}`);

export async function storageSummary(db: Db): Promise<StorageSummary> {
  const [
    pages,
    pageSize,
    books,
    sessions,
    words,
    covers,
    messages,
    circles,
    people,
  ] = await Promise.all([
    number(db, 'PRAGMA page_count'),
    number(db, 'PRAGMA page_size'),
    rowsIn(db, 'books'),
    rowsIn(db, 'book_sessions'),
    rowsIn(db, 'book_words'),
    // The same picture can be a book's cover and one of its unlocks: it counts once.
    number(
      db,
      `SELECT COUNT(*) FROM (SELECT image FROM book_covers
           UNION SELECT image FROM cover_unlocks
           UNION SELECT image FROM circle_covers
           UNION SELECT image FROM edition_images WHERE image IS NOT NULL
           UNION SELECT image FROM sharp_fronts WHERE image IS NOT NULL
           UNION SELECT image FROM circle_photos WHERE image IS NOT NULL
           UNION SELECT front FROM book_copies WHERE front IS NOT NULL
           UNION SELECT spine FROM book_copies WHERE spine IS NOT NULL
           UNION SELECT back FROM book_copies WHERE back IS NOT NULL)`,
    ),
    rowsIn(db, 'messages'),
    rowsIn(db, 'rooms'),
    rowsIn(db, 'people'),
  ]);
  return {
    bytes: pages * pageSize,
    books,
    sessions,
    words,
    covers,
    messages,
    circles,
    people,
  };
}
