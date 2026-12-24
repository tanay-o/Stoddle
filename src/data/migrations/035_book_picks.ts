// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 1.2: the quotes and words the reader picked as pages of their copy. `ref` is the id of a quote
 * kept on its own, of the session a quote was saved with, or of a word.
 */
export const migration035: string[] = [
  `CREATE TABLE book_picks (
     book_id TEXT NOT NULL,
     kind TEXT NOT NULL,
     ref TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (kind, ref)
   )`,
  'CREATE INDEX book_picks_book ON book_picks (book_id)',
];
