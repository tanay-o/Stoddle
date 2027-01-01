// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * After 1.2 (2026-12-30): what is known about the reader's own edition and the series it is in, as
 * JSON beside the book's other details. `edition` is NULL until its record was asked for. And the
 * large picture of the cover on a book's 3D copy: `worn` marks which cover it is of, and `image` is
 * NULL when Open Library had no larger one, so it isn't asked for again. Kept on this phone only.
 */
export const migration045: string[] = [
  'ALTER TABLE book_details ADD COLUMN series TEXT',
  'ALTER TABLE book_details ADD COLUMN edition TEXT',
  `CREATE TABLE sharp_fronts (
     book_id TEXT PRIMARY KEY NOT NULL,
     worn TEXT NOT NULL,
     image TEXT
   )`,
];
