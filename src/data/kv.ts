// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Db } from './schema';

export const KV_DISPLAY_NAME = 'display_name';

export async function kvGet(db: Db, key: string): Promise<string | null> {
  const { rows } = await db.execute('SELECT v FROM kv WHERE k = ?', [key]);
  return rows.length > 0 ? String(rows[0].v) : null;
}

/** Shared with the one save made outside a promise, `saveNow` in `db.ts`. */
export const KV_SET_SQL =
  'INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v';

export async function kvSet(db: Db, key: string, value: string): Promise<void> {
  await db.execute(KV_SET_SQL, [key, value]);
}

export async function kvDelete(db: Db, key: string): Promise<void> {
  await db.execute('DELETE FROM kv WHERE k = ?', [key]);
}
