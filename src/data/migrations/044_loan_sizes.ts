// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 1.2: how large each file of a loan is, kept once its contents are gone, and what the other phone
 * said is coming (`Coming` in `domain/loanTransfer`), for the waiting screen's bar on both phones.
 */
export const migration044: string[] = [
  'ALTER TABLE loan_files ADD COLUMN size INTEGER NOT NULL DEFAULT 0',
  `UPDATE loan_files SET size = CASE WHEN body LIKE 'data:image/%'
     THEN length(body) * 3 / 4 ELSE length(body) END`,
  'ALTER TABLE loans ADD COLUMN coming TEXT',
];
