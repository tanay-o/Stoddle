// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 0.9.2: each earlier read keeps its own rating and review, so a re-read can have different ones,
 * and can be one you stopped (Didn't finish), with the page you stopped on and why. A null stopped_page
 * is a finished read. Never replicated.
 */
export const migration006: string[] = [
  'ALTER TABLE book_reads ADD COLUMN stopped_page INTEGER',
  'ALTER TABLE book_reads ADD COLUMN rating REAL',
  'ALTER TABLE book_reads ADD COLUMN review TEXT',
  'ALTER TABLE book_reads ADD COLUMN reason TEXT',
];
