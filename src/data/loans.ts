// SPDX-License-Identifier: AGPL-3.0-or-later
/** The `loans` table (2026-12-02): this phone's side of each loan. On this phone only. */
import { readComing } from '../domain/loanTransfer';
import { OPEN_STATES } from '../domain/loans';
import type {
  Loan,
  LoanEdition,
  LoanExtras,
  LoanPass,
  LoanPeer,
  LoanProgress,
  LoanRole,
  LoanState,
} from '../domain/loans';
import type { Db, Row } from './schema';

const STATES: readonly LoanState[] = [
  'offered',
  'active',
  'giving_back',
  'returned',
  'declined',
  'withdrawn',
];

function json<T>(value: unknown): T | null {
  if (typeof value !== 'string' || value === '') return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));

function toLoan(row: Row): Loan {
  const state = String(row.state) as LoanState;
  const peer = json<LoanPeer>(row.peer) ?? {
    address: null,
    name: '',
    emoji: '',
    colour: '',
  };
  const pass = json<LoanPass>(row.pass);
  const coming = readComing(json(row.coming));
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    role: (row.role === 'borrower' ? 'borrower' : 'lender') as LoanRole,
    peer: {
      ...peer,
      address: row.peer_address == null ? null : String(row.peer_address),
    },
    profileId: String(row.profile_id),
    edition: json<LoanEdition>(row.edition) as LoanEdition,
    // An unknown state reads as returned: closed, so it never sends.
    state: STATES.includes(state) ? state : 'returned',
    returnBy: numOrNull(row.return_by),
    progress: json<LoanProgress>(row.progress),
    progressAt: numOrNull(row.progress_at),
    extras: json<LoanExtras>(row.extras),
    coverFileId: row.cover_file_id == null ? null : String(row.cover_file_id),
    ...(pass ? { pass } : {}),
    ...(Number(row.peer_files) === 1 ? { peerFiles: true } : {}),
    ...(Number(row.page_hidden) === 1 ? { pageHidden: true } : {}),
    ...(Number(row.pages_back) > 0
      ? { pagesBack: Number(row.pages_back) }
      : {}),
    ...(coming ? { coming } : {}),
    restored: Number(row.restored) === 1,
    createdAt: Number(row.created_at),
    closedAt: numOrNull(row.closed_at),
  };
}

export async function listLoans(db: Db): Promise<Loan[]> {
  const { rows } = await db.execute(
    'SELECT * FROM loans ORDER BY created_at DESC',
  );
  return rows.map(toLoan);
}

export async function getLoan(db: Db, id: string): Promise<Loan | null> {
  const { rows } = await db.execute('SELECT * FROM loans WHERE id = ?', [id]);
  return rows[0] ? toLoan(rows[0]) : null;
}

export async function upsertLoan(db: Db, l: Loan): Promise<void> {
  const { address, ...peer } = l.peer;
  await db.execute(
    `INSERT OR REPLACE INTO loans (id, book_id, role, peer_address, peer, profile_id, edition,
       state, return_by, progress, progress_at, extras, cover_file_id, restored, created_at,
       closed_at, pass, peer_files, page_hidden, pages_back, coming)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      l.id,
      l.bookId,
      l.role,
      address,
      JSON.stringify(peer),
      l.profileId,
      JSON.stringify(l.edition),
      l.state,
      l.returnBy,
      l.progress ? JSON.stringify(l.progress) : null,
      l.progressAt,
      l.extras ? JSON.stringify(l.extras) : null,
      l.coverFileId,
      l.restored ? 1 : 0,
      l.createdAt,
      l.closedAt,
      l.pass ? JSON.stringify(l.pass) : null,
      l.peerFiles ? 1 : 0,
      l.pageHidden ? 1 : 0,
      l.pagesBack ?? 0,
      l.coming ? JSON.stringify(l.coming) : null,
    ],
  );
}

const OPEN = OPEN_STATES.map(s => `'${s}'`).join(', ');

/** The open loan on a book for this side, or null. */
export async function openLoanForBook(
  db: Db,
  bookId: string,
  role: LoanRole,
): Promise<Loan | null> {
  const { rows } = await db.execute(
    `SELECT * FROM loans WHERE book_id = ? AND role = ? AND state IN (${OPEN})
     ORDER BY created_at DESC LIMIT 1`,
    [bookId, role],
  );
  return rows[0] ? toLoan(rows[0]) : null;
}

export async function loansWithPeer(db: Db, address: string): Promise<Loan[]> {
  const { rows } = await db.execute(
    'SELECT * FROM loans WHERE peer_address = ? ORDER BY created_at DESC',
    [address],
  );
  return rows.map(toLoan);
}

export async function deleteLoan(db: Db, id: string): Promise<void> {
  await db.execute('DELETE FROM loans WHERE id = ?', [id]);
}
