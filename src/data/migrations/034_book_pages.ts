// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 1.2 (F24): pages the reader adds to their own copy. `marks` and `stuck` are lists as JSON
 * (`domain/bookPages` reads them), and `photo` is a `data:` URI.
 */
export const migration034: string[] = [
  `CREATE TABLE book_pages (
     id TEXT PRIMARY KEY,
     book_id TEXT NOT NULL,
     page INTEGER NOT NULL,
     kind TEXT NOT NULL,
     text TEXT NOT NULL DEFAULT '',
     marks TEXT NOT NULL DEFAULT '[]',
     stuck TEXT NOT NULL DEFAULT '[]',
     photo TEXT,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  'CREATE INDEX book_pages_book ON book_pages (book_id)',
];
