// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The large picture of the cover on a book's 3D copy (2026-12-30), beside the one it wears, which
 * stays what Shelf, circles and loans use. Never sent, nor exported: it can be fetched again.
 */
import type { Db } from './schema';

export interface SharpFront {
  /** Which cover it is of (`markOf`): another cover put on makes it stale. */
  worn: string;
  /** Null when Open Library had none, or another picture. */
  image: string | null;
}

/** Enough of a kept picture to tell it from another, without keeping it twice. */
export const markOf = (image: string): string =>
  `${image.length}:${image.slice(-80)}`;

export async function getSharpFront(
  db: Db,
  bookId: string,
): Promise<SharpFront | null> {
  const { rows } = await db.execute(
    'SELECT worn, image FROM sharp_fronts WHERE book_id = ?',
    [bookId],
  );
  const row = rows[0];
  return row
    ? {
        worn: String(row.worn),
        image: row.image == null ? null : String(row.image),
      }
    : null;
}

export async function putSharpFront(
  db: Db,
  bookId: string,
  { worn, image }: SharpFront,
): Promise<void> {
  await db.execute(
    `INSERT INTO sharp_fronts (book_id, worn, image) VALUES (?, ?, ?)
     ON CONFLICT(book_id) DO UPDATE SET worn = excluded.worn, image = excluded.image`,
    [bookId, worn, image],
  );
}

/** The Open Library cover id of a picture the book has, when it came from one. */
export async function coverIdOfImage(
  db: Db,
  bookId: string,
  image: string,
): Promise<number | null> {
  const { rows } = await db.execute(
    `SELECT cover_id FROM cover_unlocks
       WHERE book_id = ? AND image = ? AND cover_id IS NOT NULL
     UNION SELECT e.cover_id FROM book_editions e
       JOIN edition_images i ON i.cover_id = e.cover_id
       WHERE e.book_id = ? AND i.image = ? LIMIT 1`,
    [bookId, image, bookId, image],
  );
  return rows[0] ? Number(rows[0].cover_id) : null;
}
