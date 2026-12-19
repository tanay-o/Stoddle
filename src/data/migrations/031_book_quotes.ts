// SPDX-License-Identifier: AGPL-3.0-or-later
/** 1.1: quotes kept from a book on their own, such as from a scanned page, with their page. */
export const migration031: string[] = [
  `CREATE TABLE book_quotes (
     id TEXT PRIMARY KEY NOT NULL,
     book_id TEXT NOT NULL,
     text TEXT NOT NULL,
     page INTEGER,
     created_at INTEGER NOT NULL
   )`,
  'CREATE INDEX book_quotes_book ON book_quotes (book_id)',
];
