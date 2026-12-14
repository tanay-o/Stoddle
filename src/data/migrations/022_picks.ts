// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Stoddle picks (2026-12-03): which books are still untouched picks, and the picks' covers by
 * Open Library cover id, kept so adding the picks again never downloads them twice. Never
 * replicated or exported.
 */
export const migration022: string[] = [
  'ALTER TABLE books ADD COLUMN pick INTEGER NOT NULL DEFAULT 0',
  `CREATE TABLE pick_covers (
     cover_id INTEGER PRIMARY KEY NOT NULL,
     image TEXT NOT NULL
   )`,
];
