// SPDX-License-Identifier: AGPL-3.0-or-later
/** The `book_words` table (0.13.0): words kept from a book, on this phone only. */
import type { BookWord } from '../domain/words';
import { clearPick } from './library';
import type { Db } from './schema';

const toWord = (row: Record<string, unknown>): BookWord => ({
  id: String(row.id),
  bookId: String(row.book_id),
  word: String(row.word),
  meaning: row.meaning == null ? null : String(row.meaning),
  page: row.page == null ? null : Number(row.page),
  createdAt: Number(row.created_at),
});

export async function listWords(db: Db): Promise<BookWord[]> {
  const { rows } = await db.execute(
    'SELECT * FROM book_words ORDER BY created_at DESC',
  );
  return rows.map(toWord);
}

/** Inserts a word, or replaces the one with its id. */
export async function saveWord(db: Db, word: BookWord): Promise<void> {
  // Something of the reader's own: a Stoddle pick becomes their book (2026-12-03).
  await clearPick(db, word.bookId);
  await db.execute(
    `INSERT OR REPLACE INTO book_words (id, book_id, word, meaning, page, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [word.id, word.bookId, word.word, word.meaning, word.page, word.createdAt],
  );
}

export async function deleteWord(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM book_words WHERE id = ?', [id]);
}
