// SPDX-License-Identifier: AGPL-3.0-or-later
/** 0.9.3: what Get details found about a library book on Open Library. Never replicated. */
export const migration008: string[] = [
  `CREATE TABLE book_details (
    book_id TEXT PRIMARY KEY,
    publisher TEXT,
    published TEXT,
    subjects TEXT NOT NULL DEFAULT '[]',
    description TEXT,
    fetched_at INTEGER NOT NULL
  )`,
];
