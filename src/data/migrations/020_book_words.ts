// SPDX-License-Identifier: AGPL-3.0-or-later
/** 0.13.0: new words a reader keeps from a book, with their page and meaning. */
export const migration020: string[] = [
  `CREATE TABLE book_words (
     id TEXT PRIMARY KEY NOT NULL,
     book_id TEXT NOT NULL,
     word TEXT NOT NULL,
     meaning TEXT,
     page INTEGER,
     created_at INTEGER NOT NULL
   )`,
  'CREATE INDEX book_words_book ON book_words (book_id)',
];
