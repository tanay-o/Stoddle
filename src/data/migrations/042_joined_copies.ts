// SPDX-License-Identifier: AGPL-3.0-or-later
/** 1.2: the ISBN, page count and date of each copy joined into a book, as JSON; null for none. */
export const migration042: string[] = [
  'ALTER TABLE books ADD COLUMN joined TEXT',
];
