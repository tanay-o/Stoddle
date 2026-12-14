// SPDX-License-Identifier: AGPL-3.0-or-later
/** Lending (2026-12-02): books lent to friends and borrowed from them, on both phones. */
export const migration021: string[] = [
  `CREATE TABLE loans (
     id TEXT PRIMARY KEY NOT NULL,
     book_id TEXT NOT NULL,
     role TEXT NOT NULL,
     peer_address TEXT,
     peer TEXT NOT NULL,
     profile_id TEXT NOT NULL,
     edition TEXT NOT NULL,
     state TEXT NOT NULL,
     return_by INTEGER,
     progress TEXT,
     progress_at INTEGER,
     extras TEXT,
     cover_file_id TEXT,
     restored INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL,
     closed_at INTEGER
   )`,
  'CREATE INDEX loans_book ON loans (book_id)',
  'CREATE INDEX loans_peer ON loans (peer_address)',
];
