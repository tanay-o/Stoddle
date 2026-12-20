// SPDX-License-Identifier: AGPL-3.0-or-later
import { mirrorForget } from './circleMirror';
import { kvGet, kvSet } from './kv';
import type { Db } from './schema';

export interface CircleRow {
  id: string;
  name: string;
  unread: number;
}

export async function listCircleIds(db: Db): Promise<string[]> {
  const { rows } = await db.execute('SELECT id FROM rooms');
  return rows.map(row => String(row.id));
}

export async function hasCircle(db: Db, id: string): Promise<boolean> {
  const { rows } = await db.execute('SELECT 1 FROM rooms WHERE id = ?', [id]);
  return rows.length > 0;
}

export async function addCircle(db: Db, id: string, name: string, joinedAt: number): Promise<void> {
  await db.execute('INSERT OR IGNORE INTO rooms (id, name, joined_at, last_read) VALUES (?, ?, ?, 0)', [
    id,
    name,
    joinedAt,
  ]);
}

export async function removeCircle(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM rooms WHERE id = ?', [id]);
  await db.execute('DELETE FROM chat_reads WHERE room_id = ?', [id]);
  await db.execute('DELETE FROM circle_shared WHERE room_id = ?', [id]);
  // Invites this phone still owed for it, and requests to join it (2026-12-05).
  await db.execute('DELETE FROM pending_invites WHERE room_id = ?', [id]);
  await db.execute("DELETE FROM circle_requests WHERE kind = 'join' AND circle_id = ?", [id]);
  // Its last copy, kept for while the mesh is off (2026-12-15).
  await mirrorForget(db, id);
}

/** Circles taken off this phone that the SDK still holds (1.1). */
const KV_CIRCLES_REMOVED = 'circles_removed';

export async function removedCircles(db: Db): Promise<string[]> {
  const raw = await kvGet(db, KV_CIRCLES_REMOVED);
  return raw ? (JSON.parse(raw) as string[]) : [];
}

/** Remembers that a circle was removed, so nothing brings it back. */
export async function keepRemoved(db: Db, id: string): Promise<void> {
  const removed = await removedCircles(db);
  if (!removed.includes(id)) await kvSet(db, KV_CIRCLES_REMOVED, JSON.stringify([...removed, id]));
}

/** Deletes a circle's chats on this phone, for a circle that is gone for good. */
export async function deleteCircleMessages(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM messages WHERE room_id = ?', [id]);
}

/**
 * Where you stopped reading a message: its chat's own mark, or, for a chat never opened since
 * 0.9.2, the circle's mark from before.
 */
const READ_MARK = `COALESCE(
  (SELECT c.last_read FROM chat_reads c
   WHERE c.room_id = m.room_id AND c.book_id = COALESCE(m.book_id, '')),
  r.last_read, 0)`;

/**
 * Unread counts use arrival order (rowid). A sender's timestamp can be hours old
 * by the time a message reaches this phone, so it cannot mark what has been read.
 */
export async function listCircles(db: Db, me: string): Promise<CircleRow[]> {
  const { rows } = await db.execute(
    `SELECT r.id, r.name,
       (SELECT COUNT(*) FROM messages m
        WHERE m.room_id = r.id AND m.sender != ? AND m.rowid > ${READ_MARK}) AS unread
     FROM rooms r ORDER BY r.joined_at DESC`,
    [me],
  );
  return rows.map(row => ({ id: String(row.id), name: String(row.name), unread: Number(row.unread) }));
}

/** Unread messages of a circle per chat: by circle book id, and '' for the circle's own chat. */
export async function listChatUnread(
  db: Db,
  circleId: string,
  me: string,
): Promise<Record<string, number>> {
  const { rows } = await db.execute(
    `SELECT COALESCE(m.book_id, '') AS chat, COUNT(*) AS unread
     FROM messages m JOIN rooms r ON r.id = m.room_id
     WHERE m.room_id = ? AND m.sender != ? AND m.rowid > ${READ_MARK}
     GROUP BY chat`,
    [circleId, me],
  );
  const unread: Record<string, number> = {};
  for (const row of rows) unread[String(row.chat)] = Number(row.unread);
  return unread;
}

/** Marks one chat of a circle read: a book's (`bookId`) or the circle's own (null). */
export async function markChatRead(
  db: Db,
  circleId: string,
  bookId: string | null,
): Promise<void> {
  const chat = bookId ?? '';
  await db.execute(
    `INSERT INTO chat_reads (room_id, book_id, last_read)
     VALUES (?, ?, COALESCE((SELECT MAX(rowid) FROM messages
       WHERE room_id = ? AND COALESCE(book_id, '') = ?), 0))
     ON CONFLICT(room_id, book_id) DO UPDATE SET last_read = excluded.last_read`,
    [circleId, chat, circleId, chat],
  );
}
