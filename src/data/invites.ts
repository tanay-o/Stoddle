// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Db } from './schema';

export async function addPendingInvite(db: Db, peer: string, circleId: string, createdAt: number): Promise<void> {
  await db.execute('INSERT OR REPLACE INTO pending_invites (peer, room_id, created_at) VALUES (?, ?, ?)', [
    peer,
    circleId,
    createdAt,
  ]);
}

export async function pendingCirclesFor(db: Db, peer: string): Promise<string[]> {
  const { rows } = await db.execute('SELECT room_id FROM pending_invites WHERE peer = ?', [peer]);
  return rows.map(row => String(row.room_id));
}

/** Every peer this phone still owes an invite, so they are sent at start and when next seen. */
export async function pendingInvitePeers(db: Db): Promise<string[]> {
  const { rows } = await db.execute('SELECT DISTINCT peer FROM pending_invites');
  return rows.map(row => String(row.peer));
}

export async function deletePendingInvite(db: Db, peer: string, circleId: string): Promise<void> {
  await db.execute('DELETE FROM pending_invites WHERE peer = ? AND room_id = ?', [peer, circleId]);
}
