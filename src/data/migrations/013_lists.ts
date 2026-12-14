// SPDX-License-Identifier: AGPL-3.0-or-later
/** Lists you make yourself (0.10.0): a name, and which books are on it. */
export const migration013: string[] = [
  `CREATE TABLE lists (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     position INTEGER NOT NULL
   )`,
  `CREATE TABLE list_books (
     list_id TEXT NOT NULL,
     book_id TEXT NOT NULL,
     added_at INTEGER NOT NULL,
     PRIMARY KEY (list_id, book_id)
   )`,
];
