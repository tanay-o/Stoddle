// SPDX-License-Identifier: AGPL-3.0-or-later
/** The `notice_seen` table (0.12.0): which notices were seen, on this phone only. */
import type { Db } from './schema';

export async function listSeenNotices(db: Db): Promise<string[]> {
  const { rows } = await db.execute('SELECT id FROM notice_seen');
  return rows.map(row => String(row.id));
}

export async function markNoticesSeen(
  db: Db,
  ids: string[],
  at: number,
): Promise<void> {
  for (const id of ids)
    await db.execute(
      'INSERT OR IGNORE INTO notice_seen (id, at) VALUES (?, ?)',
      [id, at],
    );
}
