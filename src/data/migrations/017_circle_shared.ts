// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 0.11.0: what members shared with a circle (quotes, thoughts, cover ids), kept on this phone as
 * it arrives, so it stays after the giver leaves. Removed when this phone leaves the circle.
 */
export const migration017: string[] = [
  `CREATE TABLE circle_shared (
     room_id TEXT NOT NULL,
     by_address TEXT NOT NULL,
     item_key TEXT NOT NULL,
     item TEXT NOT NULL,
     at INTEGER NOT NULL,
     PRIMARY KEY (room_id, by_address, item_key)
   )`,
];
