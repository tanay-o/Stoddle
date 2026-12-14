// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 0.9.2: the library's four piles and what a log can hold, a chat per circle book with the
 * sender's spoiler flag, and circle covers fetched on this phone. Never replicated.
 */
export const migration005: string[] = [
  // Status is now reading, want, finished or dnf. total_pages 0 means not known yet.
  'ALTER TABLE books ADD COLUMN rating REAL',
  'ALTER TABLE books ADD COLUMN review TEXT',
  'ALTER TABLE books ADD COLUMN started_at INTEGER',
  'ALTER TABLE books ADD COLUMN import_key TEXT',
  'ALTER TABLE books ADD COLUMN stopped_page INTEGER',
  'ALTER TABLE books ADD COLUMN dnf_reason TEXT',
  'CREATE INDEX books_import_key ON books(import_key)',
  'ALTER TABLE book_sessions ADD COLUMN chapter TEXT',
  'ALTER TABLE book_sessions ADD COLUMN feeling TEXT',
  'ALTER TABLE book_sessions ADD COLUMN note TEXT',
  'ALTER TABLE book_sessions ADD COLUMN quote TEXT',
  'ALTER TABLE book_sessions ADD COLUMN quote_page INTEGER',
  `CREATE TABLE book_reads (
    book_id TEXT NOT NULL,
    started_at INTEGER,
    finished_at INTEGER NOT NULL,
    PRIMARY KEY (book_id, finished_at)
  )`,
  // A null book_id is the circle's own chat.
  'ALTER TABLE messages ADD COLUMN book_id TEXT',
  'ALTER TABLE messages ADD COLUMN spoiler INTEGER NOT NULL DEFAULT 0',
  'CREATE INDEX messages_room_book_ts ON messages(room_id, book_id, lamport, ts)',
  `CREATE TABLE circle_covers (
    room_id TEXT NOT NULL,
    circle_book_id TEXT NOT NULL,
    isbn TEXT NOT NULL,
    image TEXT NOT NULL,
    PRIMARY KEY (room_id, circle_book_id)
  )`,
];
