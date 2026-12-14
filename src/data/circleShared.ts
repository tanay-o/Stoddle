// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What members shared with a circle (0.11.0), kept on this phone as it arrives: a giver who leaves
 * takes nothing back. Never sent anywhere; it came over the mesh from the giver's member doc.
 */
import type { ReceivedContribution } from '../domain/contributions';
import type { Db } from './schema';

/** Keeps what arrived; anything already kept stays as it was. */
export async function putShared(
  db: Db,
  circleId: string,
  items: ReceivedContribution[],
): Promise<void> {
  for (const item of items) {
    const { key, by, ...rest } = item;
    await db.execute(
      `INSERT OR IGNORE INTO circle_shared (room_id, by_address, item_key, item, at)
       VALUES (?, ?, ?, ?, ?)`,
      [circleId, by, key, JSON.stringify(rest), item.at],
    );
  }
}

/** Everything kept for a circle, oldest first. */
export async function listShared(
  db: Db,
  circleId: string,
): Promise<ReceivedContribution[]> {
  const { rows } = await db.execute(
    `SELECT by_address, item_key, item FROM circle_shared
     WHERE room_id = ? ORDER BY at, by_address, item_key`,
    [circleId],
  );
  const out: ReceivedContribution[] = [];
  for (const row of rows) {
    try {
      const item = JSON.parse(String(row.item));
      out.push({
        ...item,
        key: String(row.item_key),
        by: String(row.by_address),
      });
    } catch {
      // A row that no longer parses is left out.
    }
  }
  return out;
}
