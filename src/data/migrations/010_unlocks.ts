// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 1.0.0: cover unlocks. Each book's edition list (the locked cards), the covers unlocked for it,
 * and the ledger of unlock tokens. The cover each book already shows is kept as "Your cover", with
 * no tier, so choosing an unlocked cover never loses it. Kept on the phone, never replicated.
 */
export const migration010: string[] = [
  `CREATE TABLE book_editions (
    book_id TEXT NOT NULL,
    edition_key TEXT NOT NULL,
    cover_id INTEGER NOT NULL,
    year INTEGER,
    position INTEGER NOT NULL,
    fetched_at INTEGER NOT NULL,
    PRIMARY KEY (book_id, edition_key)
  )`,
  `CREATE TABLE cover_unlocks (
    book_id TEXT NOT NULL,
    cover_id INTEGER,
    tier TEXT,
    read_number INTEGER NOT NULL,
    unlocked_at INTEGER NOT NULL,
    image TEXT NOT NULL
  )`,
  'CREATE UNIQUE INDEX cover_unlocks_cover ON cover_unlocks (book_id, cover_id)',
  `CREATE TABLE unlock_tokens (
    book_id TEXT NOT NULL,
    read_number INTEGER NOT NULL,
    milestone TEXT NOT NULL,
    better_odds INTEGER NOT NULL DEFAULT 0,
    earned_at INTEGER NOT NULL,
    spent_at INTEGER,
    PRIMARY KEY (book_id, read_number, milestone)
  )`,
  `INSERT INTO cover_unlocks (book_id, cover_id, tier, read_number, unlocked_at, image)
     SELECT book_id, NULL, NULL, 1, 0, image FROM book_covers`,
];
