// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 1.2: a book that came as a Stoddle pick stays one. `shelf` when it was put on the picks' own
 * shelf, `spread` when it went across the reader's, as every pick before this did; null for any
 * other book. One the reader had already made their own isn't marked: nothing told it apart.
 */
export const migration043: string[] = [
  'ALTER TABLE books ADD COLUMN stoddle TEXT',
  "UPDATE books SET stoddle = 'spread', owned = 0 WHERE pick = 1",
];
