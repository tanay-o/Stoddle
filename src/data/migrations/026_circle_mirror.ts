// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The last copy of each circle's mesh reads (2026-12-15): its info, roles, doc names, docs and map
 * values, as JSON. Read only while the mesh isn't running (Bluetooth off or refused), so a circle
 * still shows its books, members and meetups. `kind` is the read, `key` what it was read for.
 */
export const migration026: string[] = [
  `CREATE TABLE IF NOT EXISTS circle_mirror (
    circle_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    key TEXT NOT NULL,
    json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (circle_id, kind, key)
  )`,
];
