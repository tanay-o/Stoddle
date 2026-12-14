// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  getLoan,
  listLoans,
  loansWithPeer,
  openLoanForBook,
  upsertLoan,
} from '../../src/data/loans';
import type { Loan } from '../../src/domain/loans';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const loan = (patch: Partial<Loan> = {}): Loan => ({
  id: 'L1',
  bookId: 'b1',
  role: 'lender',
  peer: { address: 'off1ana', name: 'Ana', emoji: '🦊', colour: 'teal' },
  profileId: 'p1',
  edition: {
    isbn: '9780141439549',
    title: 'Middlemarch',
    author: 'George Eliot',
    totalPages: 880,
    published: '2003',
    publisher: 'Penguin',
    coverId: 7,
  },
  state: 'active',
  returnBy: 99,
  progress: { page: 4, totalPages: 880, status: 'reading', lastReadAt: 3 },
  progressAt: 5,
  extras: { rating: 4, quotes: [{ text: 'q', page: 2 }] },
  coverFileId: 'f1',
  restored: false,
  createdAt: 1,
  closedAt: null,
  ...patch,
});

test('a loan round trips', async () => {
  const db = await migratedMemoryDb();
  await upsertLoan(db, loan());
  expect(await getLoan(db, 'L1')).toEqual(loan());
  await upsertLoan(db, loan({ state: 'returned', closedAt: 9 }));
  expect(await listLoans(db)).toEqual([
    loan({ state: 'returned', closedAt: 9 }),
  ]);
});

test('openLoanForBook skips closed loans and other roles', async () => {
  const db = await migratedMemoryDb();
  await upsertLoan(db, loan({ id: 'old', state: 'returned', closedAt: 2 }));
  await upsertLoan(db, loan({ id: 'b', role: 'borrower' }));
  expect(await openLoanForBook(db, 'b1', 'lender')).toBeNull();
  await upsertLoan(db, loan({ id: 'new' }));
  expect((await openLoanForBook(db, 'b1', 'lender'))?.id).toBe('new');
});

test('loansWithPeer finds by address; a restored loan has none', async () => {
  const db = await migratedMemoryDb();
  await upsertLoan(db, loan());
  await upsertLoan(
    db,
    loan({
      id: 'R',
      restored: true,
      peer: { address: null, name: 'Ana', emoji: '', colour: '' },
    }),
  );
  expect((await loansWithPeer(db, 'off1ana')).map(l => l.id)).toEqual(['L1']);
  expect((await getLoan(db, 'R'))?.peer.address).toBeNull();
});

test('a corrupt progress row reads as no progress', async () => {
  const db = await migratedMemoryDb();
  await upsertLoan(db, loan());
  await db.execute("UPDATE loans SET progress = '{oops'");
  expect((await getLoan(db, 'L1'))?.progress).toBeNull();
});
