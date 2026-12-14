// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 0.9: what each edition says about itself, from the editions list the app already fetches:
 * publisher, language, page count and ISBN, for the book view's "This cover" tiles.
 */
export const migration011: string[] = [
  'ALTER TABLE book_editions ADD COLUMN publisher TEXT',
  'ALTER TABLE book_editions ADD COLUMN language TEXT',
  'ALTER TABLE book_editions ADD COLUMN pages INTEGER',
  'ALTER TABLE book_editions ADD COLUMN isbn TEXT',
];
