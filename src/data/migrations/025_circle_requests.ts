// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Circle requests survive a restart (2026-12-05): an invite to a circle (`kind` 'invite', with the
 * circle's name as the inviter sent it) and a request to join one of this admin's circles
 * (`kind` 'join', with its id). They stay until answered.
 */
export const migration025: string[] = [
  `CREATE TABLE IF NOT EXISTS circle_requests (
    from_addr TEXT NOT NULL,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    circle_id TEXT NOT NULL DEFAULT '',
    circle_name TEXT NOT NULL,
    received_at INTEGER NOT NULL,
    PRIMARY KEY (from_addr, kind, circle_id, circle_name)
  )`,
];
