// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The phone's last copy of a circle's mesh reads (`stores/mirroredMesh.ts`), shown while the mesh
 * isn't running. It stays on the phone: no export, no backup, gone when the circle is left.
 */
import type { Db } from './schema';

export type MirrorKind = 'info' | 'roles' | 'docs' | 'doc' | 'map';

export async function mirrorPut(
  db: Db,
  circle: string,
  kind: MirrorKind,
  key: string,
  json: string,
  now: number,
): Promise<void> {
  await db.execute(
    `INSERT INTO circle_mirror (circle_id, kind, key, json, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(circle_id, kind, key) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at`,
    [circle, kind, key, json, now],
  );
}

/** The kept JSON, or null when nothing was kept. */
export async function mirrorGet(
  db: Db,
  circle: string,
  kind: MirrorKind,
  key: string,
): Promise<string | null> {
  const { rows } = await db.execute(
    'SELECT json FROM circle_mirror WHERE circle_id = ? AND kind = ? AND key = ?',
    [circle, kind, key],
  );
  return rows.length > 0 ? String(rows[0].json) : null;
}

export async function mirrorForget(db: Db, circle: string): Promise<void> {
  await db.execute('DELETE FROM circle_mirror WHERE circle_id = ?', [circle]);
}
