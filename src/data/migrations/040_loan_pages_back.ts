// SPDX-License-Identifier: AGPL-3.0-or-later
/** 1.2: how many pages the borrower sends back with the book, so both phones know when all are there. */
export const migration040: string[] = [
  'ALTER TABLE loans ADD COLUMN pages_back INTEGER NOT NULL DEFAULT 0',
];
