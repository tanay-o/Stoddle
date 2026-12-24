// SPDX-License-Identifier: AGPL-3.0-or-later
/** 1.2: what the reader drew on a page of their copy, strokes as JSON (`domain/drawing` reads them). */
export const migration036: string[] = [
  "ALTER TABLE book_pages ADD COLUMN drawing TEXT NOT NULL DEFAULT '[]'",
];
