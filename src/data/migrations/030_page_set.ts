// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The page a reader says they are on (1.1, 2026-12-18, user's decision), and when they said it.
 * Until then a book's page was always the furthest one logged, so nothing could take it back.
 * Null until the reader sets one or starts a re-read.
 */
export const migration030: string[] = [
  'ALTER TABLE books ADD COLUMN page_set INTEGER',
  'ALTER TABLE books ADD COLUMN page_set_at INTEGER',
];
