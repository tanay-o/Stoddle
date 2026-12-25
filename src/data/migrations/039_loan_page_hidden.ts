// SPDX-License-Identifier: AGPL-3.0-or-later
/** 1.2: whether a borrower keeps the page they're on from the lender. Off at first, as before. */
export const migration039: string[] = [
  'ALTER TABLE loans ADD COLUMN page_hidden INTEGER NOT NULL DEFAULT 0',
];
