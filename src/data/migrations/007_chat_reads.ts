// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 0.9.2: a circle has a chat per book as well as its own, so each chat keeps where you stopped
 * reading. `book_id` is '' for the circle's own chat. A chat with no row yet falls back to the
 * circle's `rooms.last_read`, so the unread counts from before carry over. Never replicated.
 */
export const migration007: string[] = [
  `CREATE TABLE chat_reads (
    room_id TEXT NOT NULL,
    book_id TEXT NOT NULL,
    last_read INTEGER NOT NULL,
    PRIMARY KEY (room_id, book_id)
  )`,
];
