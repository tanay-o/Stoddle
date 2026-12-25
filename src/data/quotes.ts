// SPDX-License-Identifier: AGPL-3.0-or-later
/** The `book_quotes` table (1.1): quotes kept from a book on their own, on this phone only. */
import type { BookQuote } from '../domain/quotes';
import { clearPick } from './library';
import type { Db } from './schema';

const toQuote = (row: Record<string, unknown>): BookQuote => ({
  id: String(row.id),
  bookId: String(row.book_id),
  text: String(row.text),
  page: row.page == null ? null : Number(row.page),
  createdAt: Number(row.created_at),
  ...(Number(row.draft) === 1 ? { draft: true as const } : {}),
});

/** Every quote, drafts too. */
export async function listQuotes(db: Db): Promise<BookQuote[]> {
  const { rows } = await db.execute(
    'SELECT * FROM book_quotes ORDER BY created_at DESC',
  );
  return rows.map(toQuote);
}

/** Inserts a quote, or replaces the one with its id. */
export async function saveQuote(db: Db, quote: BookQuote): Promise<void> {
  // Something of the reader's own: a Stoddle pick becomes their book.
  await clearPick(db, quote.bookId);
  await db.execute(
    `INSERT OR REPLACE INTO book_quotes (id, book_id, text, page, created_at, draft)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      quote.id,
      quote.bookId,
      quote.text,
      quote.page,
      quote.createdAt,
      quote.draft ? 1 : 0,
    ],
  );
}

export async function deleteQuote(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM book_quotes WHERE id = ?', [id]);
}
