// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 1.2: what goes with a lent book. Each file is written here before it is sent, and stays until the
 * other phone says it has it. `pass` is what the borrower lets later readers see, `peer_files`
 * whether the other phone knows about files, and a page that came back says who left it.
 */
export const migration037: string[] = [
  `CREATE TABLE IF NOT EXISTS loan_files (
     loan_id TEXT NOT NULL,
     name TEXT NOT NULL,
     way TEXT NOT NULL,
     kind TEXT NOT NULL,
     label TEXT NOT NULL,
     place INTEGER NOT NULL,
     body TEXT NOT NULL,
     done INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (loan_id, name)
   )`,
  'ALTER TABLE loans ADD COLUMN pass TEXT',
  'ALTER TABLE loans ADD COLUMN peer_files INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE book_pages ADD COLUMN left_by TEXT',
  'ALTER TABLE book_pages ADD COLUMN left_loan TEXT',
];
