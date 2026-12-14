// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Covers of a circle's books, as `data:` URIs: from this phone's own copy, Open Library, or since
 * 2026-12-05 a member over the mesh, by its attachment hash.
 */
import type { Db } from './schema';

export interface CircleCover {
  /**
   * What the cover was found by (`cover:<id>`, `mine`, an ISBN, `title:…`, or `mesh:<hash>`): a
   * changed key needs a new cover. The column keeps its first name.
   */
  isbn: string;
  image: string;
  /** Its attachment hash, once worked out or received (2026-12-05). */
  hash?: string | null;
}

/** A circle's covers, by circle book id. */
export async function listCircleCovers(
  db: Db,
  circleId: string,
): Promise<Record<string, CircleCover>> {
  const { rows } = await db.execute(
    'SELECT circle_book_id, isbn, image, hash FROM circle_covers WHERE room_id = ?',
    [circleId],
  );
  const covers: Record<string, CircleCover> = {};
  for (const row of rows) {
    covers[String(row.circle_book_id)] = {
      isbn: String(row.isbn),
      image: String(row.image),
      ...(row.hash == null ? {} : { hash: String(row.hash) }),
    };
  }
  return covers;
}

/** Keeps a circle book's cover, replacing the one it had. */
export async function putCircleCover(
  db: Db,
  circleId: string,
  circleBookId: string,
  cover: CircleCover,
): Promise<void> {
  await db.execute(
    `INSERT INTO circle_covers (room_id, circle_book_id, isbn, image, hash) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(room_id, circle_book_id) DO UPDATE SET isbn = excluded.isbn, image = excluded.image, hash = excluded.hash`,
    [circleId, circleBookId, cover.isbn, cover.image, cover.hash ?? null],
  );
}

/** Notes a kept cover's attachment hash. */
export async function setCircleCoverHash(
  db: Db,
  circleId: string,
  circleBookId: string,
  hash: string,
): Promise<void> {
  await db.execute(
    'UPDATE circle_covers SET hash = ? WHERE room_id = ? AND circle_book_id = ?',
    [hash, circleId, circleBookId],
  );
}

/** The bytes, as base64, of a cover this phone holds for a circle, by attachment hash; else null. */
export async function circleCoverBytes(
  db: Db,
  circleId: string,
  hash: string,
): Promise<string | null> {
  const { rows } = await db.execute(
    'SELECT image FROM circle_covers WHERE room_id = ? AND hash = ? LIMIT 1',
    [circleId, hash],
  );
  const image = rows[0] ? String(rows[0].image) : '';
  const comma = image.indexOf(';base64,');
  return comma === -1 ? null : image.slice(comma + 8);
}

/** Drops one circle book's cover: its ISBN was taken away. */
export async function deleteCircleCover(
  db: Db,
  circleId: string,
  circleBookId: string,
): Promise<void> {
  await db.execute(
    'DELETE FROM circle_covers WHERE room_id = ? AND circle_book_id = ?',
    [circleId, circleBookId],
  );
}

/** Drops every cover of a circle you have left. */
export async function deleteCircleCoversFor(
  db: Db,
  circleId: string,
): Promise<void> {
  await db.execute('DELETE FROM circle_covers WHERE room_id = ?', [circleId]);
}
