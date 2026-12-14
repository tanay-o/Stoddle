// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Covers everywhere (2026-12-05): books whose cover the reader took off on purpose, so missing
 * covers are never fetched back for them, in this launch or a later one. Setting a cover clears
 * the mark. Never replicated or exported.
 */
export const migration023: string[] = [
  `CREATE TABLE covers_removed (
     book_id TEXT PRIMARY KEY NOT NULL
   )`,
];
