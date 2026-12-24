// SPDX-License-Identifier: AGPL-3.0-or-later
/** The `book_picks` table (1.2): the quotes and words that are pages of a copy. */
import { PICK_KINDS } from '../domain/bookPicks';
import type { BookPick } from '../domain/bookPicks';
import type { Db } from './schema';

export async function listPicks(db: Db): Promise<BookPick[]> {
  const { rows } = await db.execute(
    'SELECT * FROM book_picks ORDER BY created_at, kind, ref',
  );
  return rows.flatMap(row => {
    const kind = PICK_KINDS.find(k => k === row.kind);
    return kind
      ? [
          {
            bookId: String(row.book_id),
            kind,
            ref: String(row.ref),
            createdAt: Number(row.created_at),
          },
        ]
      : [];
  });
}

export async function putPick(db: Db, pick: BookPick): Promise<void> {
  await db.execute(
    'INSERT OR REPLACE INTO book_picks (book_id, kind, ref, created_at) VALUES (?, ?, ?, ?)',
    [pick.bookId, pick.kind, pick.ref, pick.createdAt],
  );
}

export async function deletePick(
  db: Db,
  { kind, ref }: Pick<BookPick, 'kind' | 'ref'>,
): Promise<void> {
  await db.execute('DELETE FROM book_picks WHERE kind = ? AND ref = ?', [
    kind,
    ref,
  ]);
}
