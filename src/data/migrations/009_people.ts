// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 0.9.3: people this phone has crossed paths with: circle mates, people who messaged you, and
 * phones seen nearby. Never replicated.
 */
export const migration009: string[] = [
  `CREATE TABLE people (
    address TEXT PRIMARY KEY,
    name TEXT,
    first_seen INTEGER NOT NULL,
    last_near INTEGER,
    near_count INTEGER NOT NULL DEFAULT 0,
    last_message INTEGER
  )`,
];
