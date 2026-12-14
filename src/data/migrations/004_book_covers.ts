// SPDX-License-Identifier: AGPL-3.0-or-later
/** 0.9.1: library covers from the ISBN lookup, as `data:` URIs. Never replicated. */
export const migration004: string[] = [
  `CREATE TABLE book_covers (
    book_id TEXT PRIMARY KEY,
    image TEXT NOT NULL
  )`,
];
