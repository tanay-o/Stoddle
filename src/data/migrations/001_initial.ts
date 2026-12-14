// SPDX-License-Identifier: AGPL-3.0-or-later
export const migration001: string[] = [
  `CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    sender TEXT NOT NULL,
    text TEXT NOT NULL,
    page INTEGER NOT NULL,
    chapter TEXT,
    reply_to TEXT,
    ts INTEGER NOT NULL,
    lamport INTEGER,
    status TEXT NOT NULL
  )`,
  'CREATE INDEX messages_room_ts ON messages(room_id, lamport, ts)',
  'CREATE TABLE rooms (id TEXT PRIMARY KEY, name TEXT, joined_at INTEGER, last_read INTEGER)',
  'CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT)',
  `CREATE TABLE outbound_ids (
    sdk_id TEXT PRIMARY KEY,
    message_id TEXT NOT NULL
  )`,
  `CREATE TABLE pending_invites (
    peer TEXT NOT NULL,
    room_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (peer, room_id)
  )`,
];
