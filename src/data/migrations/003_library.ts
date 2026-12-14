// SPDX-License-Identifier: AGPL-3.0-or-later
/** 0.9: the personal library. Never replicated. */
export const migration003: string[] = [
  `CREATE TABLE books (
    id TEXT PRIMARY KEY,
    isbn TEXT,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    total_pages INTEGER NOT NULL,
    binding TEXT,
    status TEXT NOT NULL,
    added_at INTEGER NOT NULL,
    finished_at INTEGER,
    page_floor INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE book_sessions (
    id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL,
    start_page INTEGER NOT NULL,
    end_page INTEGER NOT NULL,
    minutes INTEGER NOT NULL,
    ended_at INTEGER NOT NULL,
    source TEXT NOT NULL
  )`,
  'CREATE INDEX book_sessions_book ON book_sessions(book_id, ended_at)',
  `CREATE TABLE book_links (
    book_id TEXT NOT NULL,
    room_id TEXT NOT NULL,
    circle_book_id TEXT NOT NULL,
    PRIMARY KEY (room_id, circle_book_id)
  )`,
];
