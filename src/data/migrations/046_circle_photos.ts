// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * After 1.2 (2026-12-30): photos of an admin's copy of a circle's book. `image` is NULL while the
 * reader has asked for it and it is still to come. The sharer's phone keeps what it shares here
 * too, so a photo retaken later doesn't change what the circle was given.
 */
export const migration046: string[] = [
  `CREATE TABLE circle_photos (
     room_id TEXT NOT NULL,
     circle_book_id TEXT NOT NULL,
     side TEXT NOT NULL,
     hash TEXT NOT NULL,
     image TEXT,
     PRIMARY KEY (room_id, circle_book_id, side)
   )`,
];
