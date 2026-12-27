// SPDX-License-Identifier: AGPL-3.0-or-later
/** The `loan_files` table (1.2): what goes with a lent book, each way. On this phone only. */
import { LOAN_FILE_KINDS } from '../domain/loanFiles';
import type { LoanFile } from '../domain/loanFiles';
import type { Db, Row } from './schema';

/** A file without what is in it, for lists. */
export type LoanFileNote = Omit<LoanFile, 'body'>;

const toNote = (row: Row): LoanFileNote => ({
  loanId: String(row.loan_id),
  name: String(row.name),
  way: row.way === 'in' ? 'in' : 'out',
  kind: LOAN_FILE_KINDS.find(kind => kind === row.kind) ?? 'inside',
  label: String(row.label),
  place: Number(row.place),
  done: Number(row.done) === 1,
  size: Number(row.size),
});

/** Every loan's files, without what is in them. */
export async function listLoanFiles(db: Db): Promise<LoanFileNote[]> {
  const { rows } = await db.execute(
    `SELECT loan_id, name, way, kind, label, place, done, size FROM loan_files
     ORDER BY loan_id, place, name`,
  );
  return rows.map(toNote);
}

/** What one loan brought to this phone. */
export async function filesIn(db: Db, loanId: string): Promise<LoanFile[]> {
  const { rows } = await db.execute(
    `SELECT * FROM loan_files WHERE loan_id = ? AND way = 'in'
     ORDER BY place, name`,
    [loanId],
  );
  return rows.map(row => ({ ...toNote(row), body: String(row.body) }));
}

export async function fileBody(
  db: Db,
  loanId: string,
  name: string,
): Promise<string | null> {
  const { rows } = await db.execute(
    'SELECT body FROM loan_files WHERE loan_id = ? AND name = ?',
    [loanId, name],
  );
  return rows[0] ? String(rows[0].body) : null;
}

/** Keeps a file; one already there stays as it is. */
export async function putFile(db: Db, file: LoanFile): Promise<void> {
  await db.execute(
    `INSERT OR IGNORE INTO loan_files
       (loan_id, name, way, kind, label, place, body, done, size)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      file.loanId,
      file.name,
      file.way,
      file.kind,
      file.label,
      file.place,
      file.body,
      file.done ? 1 : 0,
      file.size,
    ],
  );
}

/** The other phone has it: it is never sent again, so this copy of it goes. */
export async function fileArrived(
  db: Db,
  loanId: string,
  name: string,
): Promise<void> {
  await db.execute(
    `UPDATE loan_files SET done = 1, body = ''
     WHERE loan_id = ? AND name = ? AND way = 'out'`,
    [loanId, name],
  );
}

/** The reader answered for a page that came back: it is in the book, or gone. */
export async function fileDecided(
  db: Db,
  loanId: string,
  name: string,
): Promise<void> {
  await db.execute(
    `UPDATE loan_files SET done = 1, body = ''
     WHERE loan_id = ? AND name = ? AND way = 'in'`,
    [loanId, name],
  );
}

export async function dropFiles(
  db: Db,
  loanId: string,
  way: LoanFile['way'],
): Promise<void> {
  await db.execute('DELETE FROM loan_files WHERE loan_id = ? AND way = ?', [
    loanId,
    way,
  ]);
}
