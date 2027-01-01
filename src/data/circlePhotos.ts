// SPDX-License-Identifier: AGPL-3.0-or-later
/** Photos of an admin's copy of a circle's book, kept apart from the reader's own copy. */
import type { CopySide } from '../domain/bookCopy';
import type { Db } from './schema';

export interface KeptPhoto {
  book: string;
  side: CopySide;
  hash: string;
  /** Null while it is asked for and still to come. */
  image: string | null;
}

export async function listCirclePhotos(
  db: Db,
  circleId: string,
): Promise<KeptPhoto[]> {
  const { rows } = await db.execute(
    'SELECT circle_book_id, side, hash, image FROM circle_photos WHERE room_id = ?',
    [circleId],
  );
  return rows.map(row => ({
    book: String(row.circle_book_id),
    side: String(row.side) as CopySide,
    hash: String(row.hash),
    image: row.image == null ? null : String(row.image),
  }));
}

export async function putCirclePhoto(
  db: Db,
  circleId: string,
  { book, side, hash, image }: KeptPhoto,
): Promise<void> {
  await db.execute(
    `INSERT INTO circle_photos (room_id, circle_book_id, side, hash, image)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(room_id, circle_book_id, side)
       DO UPDATE SET hash = excluded.hash, image = excluded.image`,
    [circleId, book, side, hash, image],
  );
}

/** Fills in every photo of the circle that waits for these bytes. */
export async function photoCame(
  db: Db,
  circleId: string,
  hash: string,
  image: string,
): Promise<void> {
  await db.execute(
    'UPDATE circle_photos SET image = ? WHERE room_id = ? AND hash = ? AND image IS NULL',
    [image, circleId, hash],
  );
}

/** The bytes, as base64, of a photo this phone holds for a circle, by attachment hash; else null. */
export async function circlePhotoBytes(
  db: Db,
  circleId: string,
  hash: string,
): Promise<string | null> {
  const { rows } = await db.execute(
    'SELECT image FROM circle_photos WHERE room_id = ? AND hash = ? AND image IS NOT NULL LIMIT 1',
    [circleId, hash],
  );
  const image = rows[0] ? String(rows[0].image) : '';
  const comma = image.indexOf(';base64,');
  return comma === -1 ? null : image.slice(comma + 8);
}

/** Drops one book's photos, or with no book a whole circle's. */
export async function deleteCirclePhotos(
  db: Db,
  circleId: string,
  book?: string,
): Promise<void> {
  if (book === undefined)
    await db.execute('DELETE FROM circle_photos WHERE room_id = ?', [circleId]);
  else
    await db.execute(
      'DELETE FROM circle_photos WHERE room_id = ? AND circle_book_id = ?',
      [circleId, book],
    );
}
