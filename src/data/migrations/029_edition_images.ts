// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Locked edition covers downloaded ahead of an unlock (2026-12-16, user's decision), by Open
 * Library cover id: `image` once downloaded, or `missing_at` when Open Library has no picture for
 * it. Unlocking takes the image from here and sends nothing. Never replicated or exported.
 */
export const migration029: string[] = [
  `CREATE TABLE edition_images (
     cover_id INTEGER PRIMARY KEY NOT NULL,
     image TEXT,
     missing_at INTEGER
   )`,
];
