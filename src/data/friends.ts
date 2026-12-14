// SPDX-License-Identifier: AGPL-3.0-or-later
/** The `friends` table: each friendship's term, and the card they last sent. On this phone only. */
import type { Friend, FriendState } from '../domain/friends';
import { cardToFields, fieldsToCard } from '../domain/shareCard';
import type { Db, Row } from './schema';

const STATES: readonly FriendState[] = ['pending_out', 'pending_in', 'active', 'lapsed'];

function toFriend(row: Row): Friend {
  let card: Friend['card'] = null;
  if (typeof row.card === 'string' && row.card !== '') {
    try {
      card = fieldsToCard(JSON.parse(row.card) as Record<string, unknown>);
    } catch {
      card = null;
    }
  }
  const state = String(row.state) as FriendState;
  return {
    address: String(row.address),
    profileId: String(row.profile_id),
    days: Number(row.days),
    since: Number(row.since),
    lapsesAt: Number(row.lapses_at),
    lastReviewed: Number(row.last_reviewed),
    state: STATES.includes(state) ? state : 'lapsed',
    card,
  };
}

export async function listFriends(db: Db): Promise<Friend[]> {
  const { rows } = await db.execute('SELECT * FROM friends ORDER BY since DESC');
  return rows.map(toFriend);
}

export async function upsertFriend(db: Db, f: Friend): Promise<void> {
  await db.execute(
    `INSERT INTO friends (address, profile_id, days, since, lapses_at, last_reviewed, state, card)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(address) DO UPDATE SET profile_id = excluded.profile_id, days = excluded.days,
       since = excluded.since, lapses_at = excluded.lapses_at,
       last_reviewed = excluded.last_reviewed, state = excluded.state, card = excluded.card`,
    [
      f.address,
      f.profileId,
      f.days,
      f.since,
      f.lapsesAt,
      f.lastReviewed,
      f.state,
      f.card ? JSON.stringify(cardToFields(f.card)) : null,
    ],
  );
}

export async function deleteFriend(db: Db, address: string): Promise<void> {
  await db.execute('DELETE FROM friends WHERE address = ?', [address]);
}
