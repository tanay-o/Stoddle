// SPDX-License-Identifier: AGPL-3.0-or-later
import { decodeChat } from '../domain/docs';
import type { ChatStatus, IncomingChat } from '../mesh/MeshService';
import type { Db, Row } from './schema';

export type MessageStatus = 'pending' | ChatStatus;

export interface StoredMessage {
  id: string;
  circleId: string;
  sender: string;
  text: string;
  page: number;
  chapter: string | null;
  replyTo: string | null;
  quote: { sender: string; text: string } | null;
  ts: number;
  status: MessageStatus;
  /** The circle book whose chat it belongs to, or null for the circle's own chat. */
  bookId: string | null;
  /** The sender marked it a spoiler: hidden until the reader taps it. */
  spoiler: boolean;
}

function toMessage(row: Row): StoredMessage {
  return {
    id: String(row.id),
    circleId: String(row.room_id),
    sender: String(row.sender),
    text: String(row.text),
    page: Number(row.page),
    chapter: row.chapter === null ? null : String(row.chapter),
    replyTo: row.reply_to === null ? null : String(row.reply_to),
    quote: row.quote_text === null ? null : { sender: String(row.quote_sender), text: String(row.quote_text) },
    ts: Number(row.ts),
    status: String(row.status) as MessageStatus,
    bookId: row.book_id === null || row.book_id === undefined ? null : String(row.book_id),
    spoiler: Number(row.spoiler) === 1,
  };
}

async function insert(db: Db, message: StoredMessage): Promise<void> {
  await db.execute(
    `INSERT OR IGNORE INTO messages
       (id, room_id, sender, text, page, chapter, reply_to, ts, lamport, status, quote_sender, quote_text,
        book_id, spoiler)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
    [
      message.id,
      message.circleId,
      message.sender,
      message.text,
      message.page,
      message.chapter,
      message.replyTo,
      message.ts,
      message.status,
      message.quote?.sender ?? null,
      message.quote?.text ?? null,
      message.bookId,
      message.spoiler ? 1 : 0,
    ],
  );
}

/** Stores an inbound message, deduped on the SDK's id. Resolves false if it was already there. */
export async function saveIncomingChat(db: Db, chat: IncomingChat): Promise<boolean> {
  const existing = await db.execute('SELECT 1 FROM messages WHERE id = ?', [chat.messageId]);
  if (existing.rows.length > 0) return false;
  const envelope = decodeChat(chat.body);
  await insert(db, {
    id: chat.messageId,
    circleId: chat.circle,
    sender: chat.sender,
    text: envelope.text,
    page: envelope.page,
    chapter: envelope.chapter ?? null,
    replyTo: chat.replyTo ?? null,
    quote: envelope.quote ?? null,
    ts: chat.ts,
    status: 'delivered',
    bookId: envelope.book ?? null,
    spoiler: envelope.spoiler === true,
  });
  return true;
}

export const insertOutbound = insert;

export async function linkOutboundIds(db: Db, messageId: string, sdkIds: string[]): Promise<void> {
  for (const sdkId of sdkIds) {
    await db.execute('INSERT OR IGNORE INTO outbound_ids (sdk_id, message_id) VALUES (?, ?)', [sdkId, messageId]);
  }
}

/** The statuses a message may move to each status from: a status never goes back (2026-12-05). */
const MOVES_FROM: Record<MessageStatus, readonly MessageStatus[]> = {
  pending: ['pending', 'waiting', 'sent', 'delivered', 'failed'],
  waiting: ['pending', 'sent'],
  sent: ['pending', 'waiting', 'failed'],
  delivered: ['pending', 'waiting', 'sent', 'delivered', 'failed'],
  failed: ['pending', 'waiting', 'sent'],
};

export async function setMessageStatus(db: Db, id: string, status: MessageStatus): Promise<void> {
  const from = MOVES_FROM[status];
  await db.execute(
    `UPDATE messages SET status = ? WHERE id = ? AND status IN (${from.map(() => '?').join(', ')})`,
    [status, id, ...from],
  );
}

/**
 * Applies a per-recipient SDK status to the local message. Delivered on the first ack.
 * Failed only once every recipient has failed. Resolves false if the id is not known yet.
 */
export async function applySdkStatus(db: Db, sdkId: string, status: ChatStatus): Promise<boolean> {
  const { rows } = await db.execute('SELECT message_id FROM outbound_ids WHERE sdk_id = ?', [sdkId]);
  if (rows.length === 0) return false;
  const messageId = String(rows[0].message_id);
  if (status === 'delivered') {
    await setMessageStatus(db, messageId, 'delivered');
  } else if (status === 'waiting') {
    await setMessageStatus(db, messageId, 'waiting');
  } else if (status === 'failed') {
    await db.execute('UPDATE outbound_ids SET failed = 1 WHERE sdk_id = ?', [sdkId]);
    const left = await db.execute('SELECT 1 FROM outbound_ids WHERE message_id = ? AND failed = 0 LIMIT 1', [messageId]);
    if (left.rows.length === 0) {
      await db.execute("UPDATE messages SET status = 'failed' WHERE id = ? AND status != 'delivered'", [messageId]);
    }
  }
  return true;
}

/**
 * One chat of a circle: a book's (`bookId`) or the circle's own (null). The SDK gives group
 * messages no Lamport clock, so order is sender time, then id.
 */
export async function listMessages(
  db: Db,
  circleId: string,
  bookId: string | null = null,
): Promise<StoredMessage[]> {
  const { rows } = await db.execute(
    "SELECT * FROM messages WHERE room_id = ? AND COALESCE(book_id, '') = ? ORDER BY ts, id",
    [circleId, bookId ?? ''],
  );
  return rows.map(toMessage);
}
