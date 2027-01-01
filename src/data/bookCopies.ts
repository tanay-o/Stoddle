// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `book_copies` table (1.2, F27): your copy of a book you own. Its rows hold pictures, so they
 * are read one book at a time, never all at once for the shelf.
 */
import { isCopyCondition } from '../domain/bookCopy';
import type { BookCopy, CopyCondition, CopySide } from '../domain/bookCopy';
import { demoBookIds } from './demoMark';
import type { Db, Row } from './schema';

const textOrNull = (value: unknown): string | null =>
  value == null ? null : String(value);

const toCopy = (row: Row): BookCopy => ({
  bookId: String(row.book_id),
  front: textOrNull(row.front),
  frontSource: row.front_source === 'photo' ? 'photo' : 'guess',
  spine: textOrNull(row.spine),
  back: textOrNull(row.back),
  cameFrom: textOrNull(row.came_from),
  condition: isCopyCondition(row.condition) ? row.condition : null,
  updatedAt: Number(row.updated_at),
});

export async function getCopy(
  db: Db,
  bookId: string,
): Promise<BookCopy | null> {
  const { rows } = await db.execute(
    'SELECT * FROM book_copies WHERE book_id = ?',
    [bookId],
  );
  return rows[0] ? toCopy(rows[0]) : null;
}

/** Every copy, for an export. */
export async function listCopies(db: Db): Promise<BookCopy[]> {
  const { rows } = await db.execute(
    'SELECT * FROM book_copies ORDER BY book_id',
  );
  return rows.map(toCopy);
}

/**
 * The owned books whose front, spine and back are all photographed (`missingSides` finds none), for
 * Bloom. The demo's are left out: it never earns. Ids only, as this runs at every library refresh.
 */
export async function photographedBooks(db: Db): Promise<string[]> {
  const { rows } = await db.execute(
    `SELECT c.book_id FROM book_copies c JOIN books b ON b.id = c.book_id
     WHERE b.owned = 1 AND c.front_source = 'photo' AND c.front IS NOT NULL
       AND c.spine IS NOT NULL AND c.back IS NOT NULL
     ORDER BY c.book_id`,
  );
  if (rows.length === 0) return [];
  const demo = new Set(await demoBookIds(db));
  return rows.map(row => String(row.book_id)).filter(id => !demo.has(id));
}

/** Writes a whole copy, over the one the book has. */
export async function putCopy(db: Db, copy: BookCopy): Promise<void> {
  await db.execute(
    `INSERT OR REPLACE INTO book_copies
       (book_id, front, front_source, spine, back, came_from, condition, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      copy.bookId,
      copy.front,
      copy.frontSource,
      copy.spine,
      copy.back,
      copy.cameFrom,
      copy.condition,
      copy.updatedAt,
    ],
  );
}

const ensure = (db: Db, bookId: string, now: number) =>
  db.execute(
    'INSERT OR IGNORE INTO book_copies (book_id, updated_at) VALUES (?, ?)',
    [bookId, now],
  );

/** A photo of one side of the copy, over the one it had. */
export async function setCopySide(
  db: Db,
  bookId: string,
  side: CopySide,
  image: string,
  now: number,
): Promise<void> {
  await ensure(db, bookId, now);
  await db.execute(
    `UPDATE book_copies SET ${side} = ?, updated_at = ?${
      side === 'front' ? ", front_source = 'photo'" : ''
    } WHERE book_id = ?`,
    [image, now, bookId],
  );
}

/** Where the copy came from, and its condition. */
export async function setCopyStory(
  db: Db,
  bookId: string,
  story: { cameFrom?: string | null; condition?: CopyCondition | null },
  now: number,
): Promise<void> {
  await ensure(db, bookId, now);
  if (story.cameFrom !== undefined)
    await db.execute(
      'UPDATE book_copies SET came_from = ?, updated_at = ? WHERE book_id = ?',
      [story.cameFrom, now, bookId],
    );
  if (story.condition !== undefined)
    await db.execute(
      'UPDATE book_copies SET condition = ?, updated_at = ? WHERE book_id = ?',
      [story.condition, now, bookId],
    );
}

/**
 * Gives an owned book's copy its front, by the same best guess as migration 033, unless it has one:
 * one book's, or every owned book's. All that puts a cover on a book calls it, so the copy's cover
 * is written down before another goes on, and an owned book with a cover always has its 3D book.
 */
export async function noteCopyFront(
  db: Db,
  bookId: string | null,
): Promise<void> {
  await db.execute(
    `INSERT INTO book_copies (book_id, front, updated_at)
     SELECT b.id, CASE
       WHEN NOT EXISTS (SELECT 1 FROM cover_unlocks u
                        WHERE u.book_id = b.id AND u.cover_id IS NOT NULL AND u.image = c.image)
         THEN c.image
       ELSE COALESCE((SELECT u.image FROM cover_unlocks u
                      WHERE u.book_id = b.id AND u.cover_id IS NULL
                      ORDER BY u.unlocked_at, u.rowid LIMIT 1), c.image) END, 0
     FROM books b JOIN book_covers c ON c.book_id = b.id
     WHERE b.owned = 1 AND (b.id = ? OR ? IS NULL)
       AND NOT EXISTS (SELECT 1 FROM book_copies k
                       WHERE k.book_id = b.id AND k.front IS NOT NULL)
     ON CONFLICT(book_id) DO UPDATE SET front = excluded.front
       WHERE book_copies.front IS NULL`,
    [bookId, bookId],
  );
}

/** The cover that goes with the copy when it is lent; null for a book not marked as owned. */
export async function copyFront(
  db: Db,
  bookId: string,
): Promise<string | null> {
  const { rows } = await db.execute(
    `SELECT c.front FROM book_copies c JOIN books b ON b.id = c.book_id
     WHERE c.book_id = ? AND b.owned = 1`,
    [bookId],
  );
  return textOrNull(rows[0]?.front);
}
