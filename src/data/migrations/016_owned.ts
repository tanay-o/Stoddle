// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * 0.11.0: books you own. A book you scanned is owned (its ISBN only ever comes from the camera, or
 * from an import, which says nothing of owning it); you can say so of any other in its Edit menu.
 * Kept on this phone.
 */
export const migration016: string[] = [
  'ALTER TABLE books ADD COLUMN owned INTEGER NOT NULL DEFAULT 0',
  'UPDATE books SET owned = 1 WHERE isbn IS NOT NULL AND import_key IS NULL',
];
