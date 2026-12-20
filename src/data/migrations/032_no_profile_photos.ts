// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 1.1: no profile photos. A profile that showed its photo goes back to its emoji, or to its
 * initials without one, and every photo is deleted, also where the one profile before 0.10.0 kept
 * it (`kv`). The `photo` column stays, always empty.
 */
export const migration032: string[] = [
  `UPDATE profiles
     SET picture = CASE WHEN COALESCE(symbol, '') <> '' THEN 'symbol' ELSE 'initials' END
     WHERE picture = 'photo'`,
  'UPDATE profiles SET photo = NULL',
  `UPDATE kv
     SET v = CASE WHEN EXISTS (SELECT 1 FROM kv WHERE k = 'profile_symbol' AND v <> '')
       THEN 'symbol' ELSE 'initials' END
     WHERE k = 'profile_picture' AND v = 'photo'`,
  "DELETE FROM kv WHERE k = 'profile_photo'",
];
