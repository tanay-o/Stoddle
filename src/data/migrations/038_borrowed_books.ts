// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 1.2: a book a friend lent you is a book of its own, also beside your copy of the same one.
 * `borrowed` marks it for good, and `lent_cover` says it wears the lender's own cover, which
 * nothing here replaces. Books lent before this stay as they are.
 */
export const migration038: string[] = [
  'ALTER TABLE books ADD COLUMN borrowed INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE books ADD COLUMN lent_cover INTEGER NOT NULL DEFAULT 0',
];
