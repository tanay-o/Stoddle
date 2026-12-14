// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Bloom: the ledger of earned and spent Bloom (one row per reason key, so nothing pays twice),
 * and the profile fields a person can share: a symbol, a colour and an About line.
 */
export const migration012: string[] = [
  `CREATE TABLE bloom_ledger (
     key TEXT PRIMARY KEY,
     amount INTEGER NOT NULL,
     kind TEXT NOT NULL,
     ref TEXT,
     day TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  'ALTER TABLE people ADD COLUMN symbol TEXT',
  'ALTER TABLE people ADD COLUMN colour TEXT',
  'ALTER TABLE people ADD COLUMN about TEXT',
];
