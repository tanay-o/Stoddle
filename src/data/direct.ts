// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Direct messages and the People inbox (0.10.0). A direct message is a row of `messages` with the
 * other person's address in `peer` and an empty `room_id`; its body is the same chat envelope as a
 * circle message (text, quote, spoiler), or plain text. On this phone only.
 */
import { decodeChat } from '../domain/docs';
import type { IncomingDirect } from '../mesh/MeshService';
import type { MessageStatus } from './messages';
import type { Db, Row } from './schema';

export interface DirectMessage {
  id: string;
  /** The other person in the conversation. */
  peer: string;
  /** Who wrote it: `peer`, or you. */
  sender: string;
  text: string;
  replyTo: string | null;
  quote: { sender: string; text: string } | null;
  ts: number;
  status: MessageStatus;
  spoiler: boolean;
}

/** One conversation in the Messages inbox: a circle's chats together, or one person. */
export interface InboxRow {
  kind: 'circle' | 'direct';
  /** The circle's id, or the person's address. */
  id: string;
  /** The circle's name, or the person's name; null for someone whose name hasn't reached you. */
  title: string | null;
  /** The newest message's text; null for a circle with no messages yet. */
  last: string | null;
  /** Who wrote the newest message; null when there is none. */
  lastSender: string | null;
  /** When the newest message was sent; null when there is none. */
  ts: number | null;
  /** When you joined the circle (circles only): orders circles with no messages. */
  joinedAt: number | null;
  unread: number;
  /** The newest message is a spoiler: its preview is hidden. */
  spoiler: boolean;
}

function toDirect(row: Row): DirectMessage {
  return {
    id: String(row.id),
    peer: String(row.peer),
    sender: String(row.sender),
    text: String(row.text),
    replyTo: row.reply_to === null ? null : String(row.reply_to),
    quote:
      row.quote_text === null || row.quote_text === undefined
        ? null
        : { sender: String(row.quote_sender), text: String(row.quote_text) },
    ts: Number(row.ts),
    status: String(row.status) as MessageStatus,
    spoiler: Number(row.spoiler) === 1,
  };
}

export async function isBlocked(db: Db, address: string): Promise<boolean> {
  const { rows } = await db.execute(
    'SELECT 1 FROM blocked_peers WHERE address = ?',
    [address],
  );
  return rows.length > 0;
}

export async function listBlocked(db: Db): Promise<string[]> {
  const { rows } = await db.execute('SELECT address FROM blocked_peers');
  return rows.map(row => String(row.address));
}

export async function setBlocked(
  db: Db,
  address: string,
  blocked: boolean,
  at: number,
): Promise<void> {
  if (blocked)
    await db.execute(
      'INSERT OR IGNORE INTO blocked_peers (address, blocked_at) VALUES (?, ?)',
      [address, at],
    );
  else
    await db.execute('DELETE FROM blocked_peers WHERE address = ?', [address]);
}

/**
 * Stores a direct message that reached this phone, deduped on the SDK's id. Resolves false when
 * it was already stored or its sender is blocked.
 */
export async function saveIncomingDirect(
  db: Db,
  direct: IncomingDirect,
): Promise<boolean> {
  if (await isBlocked(db, direct.sender)) return false;
  const existing = await db.execute('SELECT 1 FROM messages WHERE id = ?', [
    direct.messageId,
  ]);
  if (existing.rows.length > 0) return false;
  const envelope = decodeChat(direct.body);
  await insertOutboundDirect(db, {
    id: direct.messageId,
    peer: direct.sender,
    sender: direct.sender,
    text: envelope.text,
    replyTo: direct.replyTo ?? null,
    quote: envelope.quote ?? null,
    ts: direct.ts,
    status: 'delivered',
    spoiler: envelope.spoiler === true,
  });
  return true;
}

/** Writes one direct message, yours or theirs. */
export async function insertOutboundDirect(
  db: Db,
  message: DirectMessage,
): Promise<void> {
  await db.execute(
    `INSERT OR IGNORE INTO messages
       (id, room_id, peer, sender, text, page, chapter, reply_to, ts, lamport, status,
        quote_sender, quote_text, book_id, spoiler)
     VALUES (?, '', ?, ?, ?, 0, NULL, ?, ?, NULL, ?, ?, ?, NULL, ?)`,
    [
      message.id,
      message.peer,
      message.sender,
      message.text,
      message.replyTo,
      message.ts,
      message.status,
      message.quote?.sender ?? null,
      message.quote?.text ?? null,
      message.spoiler ? 1 : 0,
    ],
  );
}

/** One conversation, oldest first. */
export async function listDirect(
  db: Db,
  peer: string,
): Promise<DirectMessage[]> {
  const { rows } = await db.execute(
    'SELECT * FROM messages WHERE peer = ? ORDER BY ts, id',
    [peer],
  );
  return rows.map(toDirect);
}

/** Marks a conversation read up to its newest message. */
export async function markDirectRead(db: Db, peer: string): Promise<void> {
  await db.execute(
    `INSERT INTO direct_reads (peer, last_read)
     VALUES (?, COALESCE((SELECT MAX(rowid) FROM messages WHERE peer = ?), 0))
     ON CONFLICT(peer) DO UPDATE SET last_read = excluded.last_read`,
    [peer, peer],
  );
}

/** Deletes a conversation's messages on this phone. The person stays in People. */
export async function deleteConversation(db: Db, peer: string): Promise<void> {
  await db.execute('DELETE FROM messages WHERE peer = ?', [peer]);
  await db.execute('DELETE FROM direct_reads WHERE peer = ?', [peer]);
}

/** The SDK's ids of a message you wrote, while it may still be on this phone. */
export async function sdkIdsOf(db: Db, messageId: string): Promise<string[]> {
  const { rows } = await db.execute(
    'SELECT sdk_id FROM outbound_ids WHERE message_id = ?',
    [messageId],
  );
  return rows.map(row => String(row.sdk_id));
}

/** Takes one message out of a conversation, with what ties it to the SDK. */
export async function deleteDirect(db: Db, messageId: string): Promise<void> {
  await db.execute(
    'DELETE FROM messages WHERE id = ? AND peer IS NOT NULL',
    [messageId],
  );
  await db.execute('DELETE FROM outbound_ids WHERE message_id = ?', [
    messageId,
  ]);
}

/**
 * Every conversation, newest first: each circle (all its chats together) and each person you have
 * messages with, except people you blocked. Unread counts what reached you after you last read it,
 * by arrival order; your own messages never count.
 */
export async function inbox(db: Db, me: string): Promise<InboxRow[]> {
  const directs = await db.execute(
    `SELECT m.peer AS id, p.name AS title, m.text AS last, m.sender AS last_sender, m.ts, m.spoiler,
       (SELECT COUNT(*) FROM messages u
        WHERE u.peer = m.peer AND u.sender != ?
          AND u.rowid > COALESCE((SELECT last_read FROM direct_reads d WHERE d.peer = m.peer), 0)
       ) AS unread
     FROM messages m
     LEFT JOIN people p ON p.address = m.peer
     WHERE m.peer IS NOT NULL
       AND m.peer NOT IN (SELECT address FROM blocked_peers)
       AND m.rowid = (SELECT MAX(rowid) FROM messages x WHERE x.peer = m.peer)`,
    [me],
  );
  const circles = await db.execute(
    `SELECT r.id, r.name AS title, m.text AS last, m.sender AS last_sender, m.ts, m.spoiler,
       r.joined_at AS joined_at,
       (SELECT COUNT(*) FROM messages u
        WHERE u.room_id = r.id AND u.sender != ?
          AND u.rowid > COALESCE(
            (SELECT c.last_read FROM chat_reads c
             WHERE c.room_id = u.room_id AND c.book_id = COALESCE(u.book_id, '')),
            r.last_read, 0)
       ) AS unread
     FROM rooms r
     LEFT JOIN messages m ON m.rowid = (SELECT MAX(rowid) FROM messages x WHERE x.room_id = r.id)`,
    [me],
  );
  const row = (kind: InboxRow['kind']) => (r: Row): InboxRow => ({
    kind,
    id: String(r.id),
    title: r.title === null || r.title === undefined ? null : String(r.title),
    last: r.last === null || r.last === undefined ? null : String(r.last),
    lastSender:
      r.last_sender === null || r.last_sender === undefined ? null : String(r.last_sender),
    ts: r.ts === null || r.ts === undefined ? null : Number(r.ts),
    joinedAt: r.joined_at === null || r.joined_at === undefined ? null : Number(r.joined_at),
    unread: Number(r.unread),
    spoiler: Number(r.spoiler) === 1,
  });
  return [
    ...directs.rows.map(row('direct')),
    ...circles.rows.map(row('circle')),
  ].sort(inboxOrder);
}

/**
 * Unread conversations first. Within unread and within read: dated rows newest first, then rows
 * with no messages by when you joined, newest first, nulls last.
 */
function inboxOrder(a: InboxRow, b: InboxRow): number {
  if (a.unread > 0 !== b.unread > 0) return a.unread > 0 ? -1 : 1;
  if (a.ts !== null || b.ts !== null) {
    if (a.ts === null) return 1;
    if (b.ts === null) return -1;
    return b.ts - a.ts;
  }
  if (a.joinedAt === null) return b.joinedAt === null ? 0 : 1;
  if (b.joinedAt === null) return -1;
  return b.joinedAt - a.joinedAt;
}
