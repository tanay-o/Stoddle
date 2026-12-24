// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `book_pages` table (1.2, F24): pages the reader added to their own copy. They can hold photos,
 * so they are read one book at a time.
 */
import {
  PAGE_KINDS,
  inBookOrder,
  readMarks,
  readStuck,
} from '../domain/bookPages';
import type { OwnPage } from '../domain/bookPages';
import { clearPick } from './library';
import type { Db, Row } from './schema';

function toPage(row: Row): OwnPage {
  const text = String(row.text);
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    page: Number(row.page),
    kind: PAGE_KINDS.find(kind => kind === row.kind) ?? 'printed',
    text,
    marks: readMarks(row.marks, text),
    stuck: readStuck(row.stuck),
    photo: row.photo == null ? null : String(row.photo),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

/** One book's pages, in its order. */
export async function pagesOfBook(db: Db, bookId: string): Promise<OwnPage[]> {
  const { rows } = await db.execute(
    'SELECT * FROM book_pages WHERE book_id = ?',
    [bookId],
  );
  return inBookOrder(rows.map(toPage));
}

/** Every page, for an export. */
export async function listPages(db: Db): Promise<OwnPage[]> {
  const { rows } = await db.execute(
    'SELECT * FROM book_pages ORDER BY book_id, page, created_at, id',
  );
  return rows.map(toPage);
}

/** Writes a whole page, over the one with its id. */
export async function putPage(db: Db, page: OwnPage): Promise<void> {
  // Something of the reader's own: a Stoddle pick becomes their book.
  await clearPick(db, page.bookId);
  await db.execute(
    `INSERT OR REPLACE INTO book_pages
       (id, book_id, page, kind, text, marks, stuck, photo, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      page.id,
      page.bookId,
      page.page,
      page.kind,
      page.text,
      JSON.stringify(page.marks),
      JSON.stringify(page.stuck),
      page.photo,
      page.createdAt,
      page.updatedAt,
    ],
  );
}

/** What was changed on a page. Its photo, which can be large, isn't written again. */
export async function changePage(
  db: Db,
  id: string,
  { text, marks, stuck }: Pick<OwnPage, 'text' | 'marks' | 'stuck'>,
  now: number,
): Promise<void> {
  await db.execute(
    'UPDATE book_pages SET text = ?, marks = ?, stuck = ?, updated_at = ? WHERE id = ?',
    [text, JSON.stringify(marks), JSON.stringify(stuck), now, id],
  );
}

export async function deletePage(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM book_pages WHERE id = ?', [id]);
}
