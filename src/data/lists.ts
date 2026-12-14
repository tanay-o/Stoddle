// SPDX-License-Identifier: AGPL-3.0-or-later
/** The `lists` and `list_books` tables: your own lists of books. On this phone only. */
import type { BookList } from '../domain/lists';
import { clearPick } from './library';
import type { Db } from './schema';

export async function listLists(db: Db): Promise<BookList[]> {
  const { rows } = await db.execute(
    'SELECT * FROM lists ORDER BY position, created_at',
  );
  return rows.map(row => ({
    id: String(row.id),
    name: String(row.name),
    createdAt: Number(row.created_at),
    position: Number(row.position),
  }));
}

/** A new list, after the others. */
export async function createList(
  db: Db,
  list: { id: string; name: string; createdAt: number },
): Promise<void> {
  await db.execute(
    `INSERT INTO lists (id, name, created_at, position)
     VALUES (?, ?, ?, (SELECT COALESCE(MAX(position) + 1, 0) FROM lists))`,
    [list.id, list.name, list.createdAt],
  );
}

export async function renameList(
  db: Db,
  id: string,
  name: string,
): Promise<void> {
  await db.execute('UPDATE lists SET name = ? WHERE id = ?', [name, id]);
}

/** Deletes the list and its memberships; its books stay in the library. */
export async function deleteList(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM list_books WHERE list_id = ?', [id]);
  await db.execute('DELETE FROM lists WHERE id = ?', [id]);
}

/** Puts a book on a list; already there, it moves to the top. */
export async function addToList(
  db: Db,
  listId: string,
  bookId: string,
  at: number,
): Promise<void> {
  // Something of the reader's own: a Stoddle pick becomes their book (2026-12-03).
  await clearPick(db, bookId);
  await db.execute(
    `INSERT INTO list_books (list_id, book_id, added_at) VALUES (?, ?, ?)
     ON CONFLICT(list_id, book_id) DO UPDATE SET added_at = excluded.added_at`,
    [listId, bookId, at],
  );
}

export async function dropFromList(
  db: Db,
  listId: string,
  bookId: string,
): Promise<void> {
  await db.execute('DELETE FROM list_books WHERE list_id = ? AND book_id = ?', [
    listId,
    bookId,
  ]);
}

/** Each list's book ids, newest added first. Lists with no books are left out. */
export async function listMembers(db: Db): Promise<Record<string, string[]>> {
  const { rows } = await db.execute(
    'SELECT list_id, book_id FROM list_books ORDER BY added_at DESC',
  );
  const members: Record<string, string[]> = {};
  for (const row of rows)
    (members[String(row.list_id)] ??= []).push(String(row.book_id));
  return members;
}
