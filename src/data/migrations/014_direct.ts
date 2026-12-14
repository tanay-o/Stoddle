// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Direct messages (0.10.0). A message to or from one person keeps the other person's address in
 * `peer`, with an empty `room_id`. `direct_reads` marks how far each conversation has been read,
 * by arrival order. `blocked_peers` is kept apart from `people`, so forgetting someone, or
 * clearing people nearby, never unblocks them.
 */
export const migration014: string[] = [
  'ALTER TABLE messages ADD COLUMN peer TEXT',
  'CREATE INDEX messages_peer ON messages(peer)',
  `CREATE TABLE direct_reads (
     peer TEXT PRIMARY KEY,
     last_read INTEGER NOT NULL
   )`,
  `CREATE TABLE blocked_peers (
     address TEXT PRIMARY KEY,
     blocked_at INTEGER NOT NULL
   )`,
];
