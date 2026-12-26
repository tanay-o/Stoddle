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
import { readDrawing } from '../domain/drawing';
import { hasPlace } from '../domain/pagePlace';
import { unwritten } from '../domain/stuck';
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
    drawing: readDrawing(row.drawing),
    photo: row.photo == null ? null : String(row.photo),
    ...(row.left_loan == null
      ? {}
      : {
          leftBy: {
            name: String(row.left_by ?? ''),
            loanId: String(row.left_loan),
          },
        }),
    ...(Number(row.draft) === 1 ? { draft: true as const } : {}),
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

/** What is stuck on one page, without what is on the page. */
export type PageStuck = Pick<OwnPage, 'id' | 'page' | 'stuck'>;

/**
 * What is stuck on the pages of each owned book, for the tabs that stick out of it on Shelf. The
 * pages' photos and words aren't read. `worn` is false while the book wears another cover. A book
 * borrowed now has its lender's tabs beside the reader's own (1.2).
 */
export async function stuckByBook(
  db: Db,
): Promise<Record<string, { worn: boolean; pages: PageStuck[] }>> {
  const { rows } = await db.execute(
    `SELECT p.id, p.book_id, p.page, p.stuck, w.image = c.front AS worn
     FROM book_pages p
     JOIN books b ON b.id = p.book_id AND b.owned = 1
     JOIN book_copies c ON c.book_id = p.book_id
     LEFT JOIN book_covers w ON w.book_id = p.book_id
     WHERE p.stuck <> '[]' ORDER BY p.page, p.created_at, p.id`,
  );
  const BORROWED = `JOIN books b ON b.id = l.book_id AND b.borrowed = 1
     JOIN book_covers w ON w.book_id = b.id
     WHERE l.role = 'borrower' AND l.state IN ('active', 'giving_back')`;
  const { rows: added } = await db.execute(
    `SELECT p.id, p.book_id, p.page, p.stuck, 1 AS worn
     FROM loans l JOIN book_pages p ON p.book_id = l.book_id ${BORROWED}
       AND p.stuck <> '[]' ORDER BY p.page, p.created_at, p.id`,
  );
  // Only the tabs are taken out of each page: a photo of one is large.
  const part = (path: string) =>
    `CASE WHEN json_valid(f.body) THEN json_extract(f.body, '$.${path}') END`;
  const { rows: lent } = await db.execute(
    `SELECT 'lent ' || ${part('id')} AS id, l.book_id, ${part('page')} AS page,
       ${part('stuck')} AS stuck, 1 AS worn
     FROM loans l JOIN loan_files f ON f.loan_id = l.id AND f.way = 'in' AND f.kind = 'page'
     ${BORROWED} ORDER BY 3, 1`,
  );
  rows.push(
    ...added,
    ...lent.filter(row => row.id != null && hasPlace(row.page)),
  );
  const books: Record<string, { worn: boolean; pages: PageStuck[] }> = {};
  for (const row of rows) {
    const id = String(row.book_id);
    books[id] ??= { worn: Number(row.worn ?? 0) === 1, pages: [] };
    books[id].pages.push({
      id: String(row.id),
      page: Number(row.page),
      // Nobody can read a note on a closed book.
      stuck: readStuck(row.stuck).map(unwritten),
    });
  }
  return books;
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
       (id, book_id, page, kind, text, marks, stuck, drawing, photo, created_at, updated_at,
        left_by, left_loan, draft)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      page.id,
      page.bookId,
      page.page,
      page.kind,
      page.text,
      JSON.stringify(page.marks),
      JSON.stringify(page.stuck),
      JSON.stringify(page.drawing),
      page.photo,
      page.createdAt,
      page.updatedAt,
      page.leftBy?.name ?? null,
      page.leftBy?.loanId ?? null,
      page.draft ? 1 : 0,
    ],
  );
}

/** What the reader can change on a page. */
export type Changeable = 'text' | 'marks' | 'stuck' | 'drawing';

/** What was changed on a page. Its photo, which can be large, isn't written again. */
export async function changePage(
  db: Db,
  id: string,
  { text, marks, stuck, drawing }: Pick<OwnPage, Changeable>,
  now: number,
): Promise<void> {
  await db.execute(
    'UPDATE book_pages SET text = ?, marks = ?, stuck = ?, drawing = ?, updated_at = ? WHERE id = ?',
    [
      text,
      JSON.stringify(marks),
      JSON.stringify(stuck),
      JSON.stringify(drawing),
      now,
      id,
    ],
  );
}

/** Where the page goes in the book (1.2). */
export async function movePage(
  db: Db,
  id: string,
  page: number,
  now: number,
): Promise<void> {
  await db.execute(
    'UPDATE book_pages SET page = ?, updated_at = ? WHERE id = ?',
    [page, now, id],
  );
}

/** The page is put in the book: no longer a draft. */
export async function finishPage(db: Db, id: string): Promise<void> {
  await db.execute('UPDATE book_pages SET draft = 0 WHERE id = ?', [id]);
}

export async function deletePage(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM book_pages WHERE id = ?', [id]);
}
