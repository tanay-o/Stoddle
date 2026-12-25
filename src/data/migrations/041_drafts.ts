// SPDX-License-Identifier: AGPL-3.0-or-later
/** 1.2: a page or a quote still being written is a draft until it is put in the book. */
export const migration041: string[] = [
  'ALTER TABLE book_pages ADD COLUMN draft INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE book_quotes ADD COLUMN draft INTEGER NOT NULL DEFAULT 0',
];
