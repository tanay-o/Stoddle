// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  DAY_MS,
  applyLoanSignal,
  decodeLoanSignal,
  dueLabel,
  historyLine,
  lendStep,
  lentOut,
  notLentOut,
  lentShelfCaption,
  lentSinceLabel,
  lendableBooks,
  loanLineText,
  encodeLoanSignal,
  loanReminderTime,
  matchScan,
  borrowedBefore,
  staleLoans,
  borrowedNow,
  borrowedOn,
  borrowedShelfCaption,
  copyOf,
  needsFriendshipExtension,
  returnByFrom,
  snapshotFor,
} from '../../src/domain/loans';
import type { Loan, LoanEdition, LoanSignal } from '../../src/domain/loans';
import type { LibraryBook } from '../../src/domain/library';

const TZ = 'Asia/Kolkata';
const edition: LoanEdition = {
  isbn: '9780141439549',
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 880,
  published: '2003',
  publisher: 'Penguin',
  coverId: 12345,
};

const loan = (patch: Partial<Loan> = {}): Loan => ({
  id: 'L1',
  bookId: 'b1',
  role: 'lender',
  peer: { address: 'off1ana', name: 'Ana', emoji: '🦊', colour: 'teal' },
  profileId: 'p1',
  edition,
  state: 'active',
  returnBy: null,
  progress: null,
  progressAt: null,
  extras: null,
  coverFileId: null,
  restored: false,
  createdAt: 0,
  closedAt: null,
  ...patch,
});

const book = (patch: Partial<LibraryBook> = {}): LibraryBook => ({
  id: 'b1',
  isbn: null,
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 880,
  binding: null,
  status: 'want',
  addedAt: 0,
  finishedAt: null,
  pageFloor: 0,
  startedAt: null,
  rating: null,
  review: null,
  stoppedPage: null,
  dnfReason: null,
  importKey: null,
  owned: false,
  ...patch,
});

const progress = (page: number, lastReadAt: number) => ({
  page,
  totalPages: 880,
  status: 'reading' as const,
  lastReadAt,
});

describe('codec', () => {
  const signals: LoanSignal[] = [
    {
      rc: 'loan',
      id: 'L1',
      t: 'offer',
      edition,
      returnBy: 5,
      from: { name: 'Dev' },
    },
    { rc: 'loan', id: 'L1', t: 'accept' },
    { rc: 'loan', id: 'L1', t: 'decline' },
    { rc: 'loan', id: 'L1', t: 'withdraw' },
    { rc: 'loan', id: 'L1', t: 'progress', progress: progress(10, 3) },
    { rc: 'loan', id: 'L1', t: 'due', returnBy: null },
    {
      rc: 'loan',
      id: 'L1',
      t: 'giveback',
      extras: { rating: 4, review: 'Good' },
    },
    { rc: 'loan', id: 'L1', t: 'returned' },
  ];
  test.each(signals)('round trips $t', s => {
    expect(decodeLoanSignal(encodeLoanSignal(s))).toEqual(s);
  });
  test('rejects other messages and bad fields', () => {
    expect(decodeLoanSignal('hello')).toBeNull();
    expect(
      decodeLoanSignal(JSON.stringify({ rc: 'friend', t: 'end' })),
    ).toBeNull();
    expect(
      decodeLoanSignal(JSON.stringify({ rc: 'loan', t: 'accept' })),
    ).toBeNull();
    expect(
      decodeLoanSignal(
        JSON.stringify({
          rc: 'loan',
          id: 'L1',
          t: 'progress',
          progress: { page: 'x' },
        }),
      ),
    ).toBeNull();
    expect(
      decodeLoanSignal(
        JSON.stringify({
          rc: 'loan',
          id: 'L1',
          t: 'giveback',
          extras: { review: 'x'.repeat(2001) },
        }),
      ),
    ).toBeNull();
    const quotes = Array.from({ length: 51 }, () => ({
      text: 'q',
      page: null,
    }));
    expect(
      decodeLoanSignal(
        JSON.stringify({
          rc: 'loan',
          id: 'L1',
          t: 'giveback',
          extras: { quotes },
        }),
      ),
    ).toBeNull();
  });
});

describe('applyLoanSignal', () => {
  test('borrower gets an offer, once', () => {
    const got = applyLoanSignal(
      null,
      {
        rc: 'loan',
        id: 'L1',
        t: 'offer',
        edition,
        returnBy: 9,
        from: { name: 'Dev' },
      },
      100,
    );
    expect(got).toMatchObject({
      id: 'L1',
      role: 'borrower',
      state: 'offered',
      returnBy: 9,
      createdAt: 100,
    });
    expect(
      applyLoanSignal(
        got,
        { rc: 'loan', id: 'L1', t: 'offer', edition, returnBy: 9, from: {} },
        200,
      ),
    ).toBeNull();
  });
  test('lender: accept, decline, progress, give back', () => {
    const offered = loan({ state: 'offered' });
    expect(
      applyLoanSignal(offered, { rc: 'loan', id: 'L1', t: 'accept' }, 1)?.state,
    ).toBe('active');
    expect(
      applyLoanSignal(offered, { rc: 'loan', id: 'L1', t: 'decline' }, 1),
    ).toMatchObject({
      state: 'declined',
      closedAt: 1,
    });
    const p = applyLoanSignal(
      loan(),
      { rc: 'loan', id: 'L1', t: 'progress', progress: progress(40, 5) },
      7,
    );
    expect(p).toMatchObject({
      state: 'active',
      progress: { page: 40 },
      progressAt: 7,
    });
    expect(
      applyLoanSignal(
        loan(),
        { rc: 'loan', id: 'L1', t: 'giveback', extras: { rating: 5 } },
        8,
      ),
    ).toMatchObject({ state: 'giving_back', extras: { rating: 5 } });
  });
  test('older progress never replaces newer', () => {
    const l = loan({ progress: progress(40, 50), progressAt: 60 });
    expect(
      applyLoanSignal(
        l,
        { rc: 'loan', id: 'L1', t: 'progress', progress: progress(10, 20) },
        70,
      ),
    ).toBeNull();
  });
  test('borrower: withdraw, due, returned', () => {
    const b = loan({ role: 'borrower', state: 'offered' });
    expect(
      applyLoanSignal(b, { rc: 'loan', id: 'L1', t: 'withdraw' }, 2)?.state,
    ).toBe('withdrawn');
    expect(
      applyLoanSignal(
        { ...b, state: 'active' },
        { rc: 'loan', id: 'L1', t: 'due', returnBy: 99 },
        2,
      )?.returnBy,
    ).toBe(99);
    expect(
      applyLoanSignal(
        { ...b, state: 'giving_back' },
        { rc: 'loan', id: 'L1', t: 'returned' },
        3,
      ),
    ).toMatchObject({ state: 'returned', closedAt: 3 });
  });
  test('borrower: taken back after the yes ends the loan', () => {
    for (const state of ['active', 'giving_back'] as const)
      expect(
        applyLoanSignal(
          loan({ role: 'borrower', state }),
          { rc: 'loan', id: 'L1', t: 'withdraw' },
          4,
        ),
      ).toMatchObject({ state: 'returned', closedAt: 4 });
  });
  test('closed loans and wrong roles take nothing', () => {
    const returned = loan({ state: 'returned', closedAt: 1 });
    expect(
      applyLoanSignal(
        returned,
        { rc: 'loan', id: 'L1', t: 'progress', progress: progress(1, 9) },
        9,
      ),
    ).toBeNull();
    expect(
      applyLoanSignal(
        loan({ role: 'borrower' }),
        { rc: 'loan', id: 'L1', t: 'accept' },
        1,
      ),
    ).toBeNull();
    expect(
      applyLoanSignal(loan(), { rc: 'loan', id: 'L1', t: 'returned' }, 1),
    ).toBeNull();
  });
});

describe('snapshotFor', () => {
  test('each side resends its own latest state', () => {
    expect(snapshotFor(loan({ state: 'offered' }))?.t).toBe('offer');
    expect(snapshotFor(loan({ state: 'active', returnBy: 4 }))).toMatchObject({
      t: 'due',
      returnBy: 4,
    });
    expect(snapshotFor(loan({ state: 'returned' }))?.t).toBe('returned');
    expect(snapshotFor(loan({ state: 'withdrawn' }))?.t).toBe('withdraw');
    expect(
      snapshotFor(loan({ role: 'borrower', progress: progress(3, 1) }))?.t,
    ).toBe('progress');
    expect(
      snapshotFor(loan({ role: 'borrower', state: 'giving_back', extras: {} }))
        ?.t,
    ).toBe('giveback');
    expect(snapshotFor(loan({ role: 'borrower', state: 'declined' }))?.t).toBe(
      'decline',
    );
    expect(snapshotFor(loan({ restored: true }))).toBeNull();
  });
});

describe('dates', () => {
  const now = Date.UTC(2026, 0, 31, 6); // 31 Jan, 11:30 in Kolkata
  test('returnByFrom', () => {
    expect(returnByFrom('none', now, TZ)).toBeNull();
    const oneMonth = returnByFrom('1m', now, TZ)!;
    expect(
      new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(oneMonth),
    ).toBe('2026-02-28');
    expect(returnByFrom({ at: 123 }, now, TZ)).toBe(123);
  });
  test('dueLabel is gentle', () => {
    const at = Date.UTC(2026, 1, 3, 12);
    expect(dueLabel(null, now, TZ)).toBeNull();
    expect(dueLabel(at, now, TZ)).toBe('Due back 3 Feb');
    const later = dueLabel(at, at + 10 * DAY_MS, TZ)!;
    expect(later).toBe('Was due back 3 Feb');
    expect(later.toLowerCase()).not.toContain('overdue');
  });
  test('reminder times', () => {
    const returnBy = now + 30 * DAY_MS;
    expect(loanReminderTime(loan({ returnBy }), now)).toBe(
      returnBy - 3 * DAY_MS,
    );
    expect(loanReminderTime(loan({ role: 'borrower', returnBy }), now)).toBe(
      returnBy - 7 * DAY_MS,
    );
    expect(loanReminderTime(loan({ returnBy: now + DAY_MS }), now)).toBeNull();
    expect(
      loanReminderTime(loan({ returnBy, state: 'returned' }), now),
    ).toBeNull();
    expect(loanReminderTime(loan(), now)).toBeNull();
  });
  test('friendship must cover the loan', () => {
    expect(needsFriendshipExtension(100, null)).toBe(true);
    expect(needsFriendshipExtension(100, 200)).toBe(true);
    expect(needsFriendshipExtension(300, 200)).toBe(false);
  });
});

describe('matching', () => {
  test('giving back says how many pages come with it; an older Stoddle says nothing', () => {
    const giving = loan({
      role: 'borrower',
      state: 'giving_back',
      extras: {},
      pagesBack: 3,
    });
    const heard = decodeLoanSignal(encodeLoanSignal(snapshotFor(giving)!))!;
    expect(heard).toMatchObject({ t: 'giveback', pages: 3 });
    expect(applyLoanSignal(loan(), heard, 10)).toMatchObject({
      state: 'giving_back',
      pagesBack: 3,
    });
    const old = { rc: 'loan', id: 'L1', t: 'giveback', extras: {} };
    const plain = decodeLoanSignal(JSON.stringify(old))!;
    expect(applyLoanSignal(loan(), plain, 10)!.pagesBack).toBeUndefined();
    for (const pages of [-1, 1.5, 'x', 21])
      expect(
        decodeLoanSignal(JSON.stringify({ ...old, pages })),
      ).not.toHaveProperty('pages');
  });

  test('a borrower who stops showing their page: the lender’s phone forgets it', () => {
    const page30 = {
      page: 30,
      totalPages: 880,
      status: 'reading' as const,
      lastReadAt: 5,
    };
    const hidden = snapshotFor(
      loan({ role: 'borrower', pageHidden: true, progress: page30 }),
    )!;
    expect(hidden).toEqual({ rc: 'loan', id: 'L1', t: 'accept', page: false });
    const heard = decodeLoanSignal(encodeLoanSignal(hidden))!;
    expect(heard).toEqual(hidden);
    const lent = loan({ progress: page30, progressAt: 9 });
    expect(applyLoanSignal(lent, heard, 10)).toMatchObject({
      state: 'active',
      progress: null,
      progressAt: null,
    });
    // Heard again, or a plain accept: nothing changes.
    expect(applyLoanSignal(loan(), heard, 10)).toBeNull();
    expect(
      applyLoanSignal(lent, { rc: 'loan', id: 'L1', t: 'accept' }, 10),
    ).toBeNull();
    // It can also be the first word that they accepted, and showing it again brings it back.
    expect(
      applyLoanSignal(loan({ state: 'offered' }), heard, 10),
    ).toMatchObject({ state: 'active' });
    expect(
      applyLoanSignal(
        loan(),
        { rc: 'loan', id: 'L1', t: 'progress', progress: page30 },
        11,
      ),
    ).toMatchObject({ progress: page30 });
  });

  test('borrowedBefore: the same copy from the same friend, also when its end never got here', () => {
    const peer = { address: 'off1ana', name: 'Ana', emoji: '', colour: '' };
    const past = (id: string, over: object = {}) =>
      ({
        id,
        role: 'borrower',
        state: 'returned',
        bookId: 'x',
        peer,
        edition,
        ...over,
      } as Loan);
    const lent = [book({ id: 'x', borrowed: true })];
    const now = past('L2', { state: 'offered', bookId: '' });
    expect(borrowedBefore(lent, [past('L1'), now], now)?.id).toBe('x');
    const open = past('L1', { state: 'active' });
    expect(borrowedBefore(lent, [open, now], now)?.id).toBe('x');
    expect(staleLoans([open, now], now)).toEqual([open]);
    for (const other of [
      past('L1', { state: 'declined' }),
      past('L1', { peer: { ...peer, address: 'off1ben' } }),
      past('L1', { edition: { ...edition, isbn: '9780000000002' } }),
      past('L1', { role: 'lender' }),
    ])
      expect(borrowedBefore(lent, [other, now], now)).toBeNull();
    // Joined to the reader's own book before 1.2.
    expect(
      borrowedBefore([book({ id: 'x' })], [past('L1'), now], now),
    ).toBeNull();
  });
  test('matchScan', () => {
    const owned = book({ isbn: edition.isbn, owned: true });
    expect(matchScan([owned], edition.isbn).kind).toBe('owned');
    expect(matchScan([book({ isbn: edition.isbn })], edition.isbn).kind).toBe(
      'unowned',
    );
    expect(
      matchScan(
        [book({ isbn: '9780000000002', owned: true })],
        edition.isbn,
        'Middlemarch',
        'George Eliot',
      ).kind,
    ).toBe('otherEdition');
    expect(
      matchScan([book()], edition.isbn, 'Middlemarch', 'George Eliot').kind,
    ).toBe('noIsbn');
    expect(matchScan([], edition.isbn).kind).toBe('new');
    // A friend's copy is never the one in hand.
    expect(
      matchScan([{ ...owned, borrowed: true }, owned], edition.isbn),
    ).toEqual({ kind: 'owned', book: owned });
    expect(matchScan([{ ...owned, borrowed: true }], edition.isbn).kind).toBe(
      'new',
    );
  });
});

describe('lendStep', () => {
  const owned = book({ isbn: edition.isbn, owned: true });
  test('what the lend flow does with a scan', () => {
    expect(lendStep({ kind: 'owned', book: owned }, true)).toBe('ready');
    expect(lendStep({ kind: 'unowned', book: owned }, true)).toBe(
      'confirmOwned',
    );
    expect(lendStep({ kind: 'noIsbn', book: owned }, true)).toBe('confirmSame');
    expect(lendStep({ kind: 'otherEdition', book: owned }, true)).toBe(
      'otherEdition',
    );
    expect(lendStep({ kind: 'new' }, true)).toBe('addNow');
    expect(lendStep({ kind: 'new' }, false)).toBe('addFirst');
  });
});

describe('labels', () => {
  const now = Date.UTC(2026, 2, 10, 6);
  test('loanLineText for each side and state', () => {
    expect(loanLineText(loan({ state: 'offered' }), now, TZ)).toBe(
      'Offered to Ana',
    );
    expect(loanLineText(loan(), now, TZ)).toBe('Lent to Ana');
    expect(
      loanLineText(
        loan({ progress: progress(120, 1), progressAt: now - 2 * DAY_MS }),
        now,
        TZ,
      ),
    ).toBe('Lent to Ana · page 120 of 880 · seen 2 days ago');
    expect(
      loanLineText(
        loan({ progress: progress(1, 1), progressAt: now - 60_000 }),
        now,
        TZ,
      ),
    ).toBe('Lent to Ana · page 1 of 880 · seen today');
    expect(loanLineText(loan({ state: 'giving_back' }), now, TZ)).toBe(
      'Ana is giving back Middlemarch',
    );
    const b = {
      role: 'borrower' as const,
      peer: { address: 'x', name: 'Dev', emoji: '', colour: '' },
    };
    expect(loanLineText(loan({ ...b, state: 'offered' }), now, TZ)).toBe(
      'Dev wants to lend you Middlemarch (Penguin, 2003)',
    );
    expect(loanLineText(loan({ ...b }), now, TZ)).toBe('Borrowed from Dev');
    expect(loanLineText(loan({ ...b, state: 'giving_back' }), now, TZ)).toBe(
      'Giving back to Dev',
    );
    expect(loanLineText(loan({ ...b, state: 'returned' }), now, TZ)).toBe(
      'Returned to Dev',
    );
  });
  test('historyLine', () => {
    const jan = Date.UTC(2026, 0, 5);
    const mar = Date.UTC(2026, 2, 5);
    expect(
      historyLine(
        loan({ state: 'returned', createdAt: jan, closedAt: mar }),
        TZ,
      ),
    ).toBe('Lent to Ana, Jan–Mar');
    expect(
      historyLine(
        loan({ state: 'returned', createdAt: jan, closedAt: jan + DAY_MS }),
        TZ,
      ),
    ).toBe('Lent to Ana, Jan');
    expect(
      historyLine(
        loan({ state: 'withdrawn', createdAt: jan, closedAt: mar }),
        TZ,
      ),
    ).toBeNull();
  });
});

describe('a lost accept', () => {
  test('progress or give back while offered counts as the accept', () => {
    const offered = loan({ state: 'offered' });
    expect(
      applyLoanSignal(
        offered,
        { rc: 'loan', id: 'L1', t: 'progress', progress: progress(5, 1) },
        2,
      ),
    ).toMatchObject({ state: 'active', progress: { page: 5 } });
    expect(
      applyLoanSignal(
        offered,
        { rc: 'loan', id: 'L1', t: 'giveback', extras: {} },
        2,
      ),
    ).toMatchObject({ state: 'giving_back' });
  });
});

describe('the Lent shelf', () => {
  const books = [
    book({ id: 'b1', title: 'Middlemarch', status: 'finished', owned: true }),
    book({ id: 'b2', title: 'Circe', status: 'reading', owned: true }),
    book({ id: 'b3', title: 'Emma', status: 'want', owned: true }),
  ];
  test('accepted loans only, newest first, each book in its own pile', () => {
    const loans = [
      loan({ id: 'a', bookId: 'b1', state: 'active', createdAt: 1 }),
      loan({ id: 'b', bookId: 'b2', state: 'giving_back', createdAt: 3 }),
      loan({ id: 'c', bookId: 'b3', state: 'active', createdAt: 2 }),
    ];
    const out = lentOut(loans, books);
    expect(out.map(x => x.loan.id)).toEqual(['b', 'c', 'a']);
    // The book is the library's own, untouched.
    expect(out[2].book.status).toBe('finished');
  });
  test('a lent copy is on no other shelf until it is home, then where it was', () => {
    const on = (state: Loan['state']) =>
      notLentOut([loan({ bookId: 'b1', state })], books).map(b => b.id);
    const all = books.map(b => b.id);
    expect(on('offered')).toEqual(all);
    expect(on('active')).toEqual(all.filter(id => id !== 'b1'));
    expect(on('giving_back')).toEqual(all.filter(id => id !== 'b1'));
    for (const home of ['returned', 'withdrawn', 'declined'] as const)
      expect(on(home)).toEqual(all);
    // One borrowed stays where it is read.
    expect(
      notLentOut([loan({ bookId: 'b1', role: 'borrower' })], books),
    ).toHaveLength(books.length);
  });
  test('an offer not yet accepted stays off the shelf: the book is still here', () => {
    expect(lentOut([loan({ state: 'offered' })], books)).toEqual([]);
  });
  test('nothing once returned, withdrawn or declined, and never a borrowed book', () => {
    const loans = [
      loan({ id: 'a', bookId: 'b1', state: 'returned', closedAt: 5 }),
      loan({ id: 'b', bookId: 'b2', state: 'withdrawn', closedAt: 5 }),
      loan({ id: 'c', bookId: 'b3', state: 'declined', closedAt: 5 }),
      loan({ id: 'd', bookId: 'b2', role: 'borrower', state: 'active' }),
    ];
    expect(lentOut(loans, books)).toEqual([]);
  });
  test('a loan whose book is gone from the library is left out', () => {
    expect(lentOut([loan({ bookId: 'gone' })], books)).toEqual([]);
  });
  test('Borrowed holds what friends lent me, from Accept until it is back', () => {
    const loans = [
      loan({ id: 'a', bookId: 'b1', role: 'borrower', createdAt: 1 }),
      loan({
        id: 'b',
        bookId: 'b2',
        role: 'borrower',
        state: 'giving_back',
        createdAt: 2,
      }),
      loan({
        id: 'c',
        bookId: 'b3',
        role: 'borrower',
        state: 'returned',
        closedAt: 5,
      }),
      loan({ id: 'd', bookId: '', role: 'borrower', state: 'offered' }),
      loan({ id: 'e', bookId: 'b3' }),
    ];
    const out = borrowedNow(loans, books);
    expect(out.map(x => x.loan.id)).toEqual(['b', 'a']);
    expect(out.map(x => borrowedShelfCaption(x.loan))).toEqual([
      'Going back to Ana',
      'From Ana',
    ]);
    expect(copyOf(loans[0])).toBe("Ana's copy");
    expect(borrowedOn(loans, 'b1')?.id).toBe('a');
    expect(borrowedOn(loans, 'b3')).toBeNull();
  });
  test('the caption says who has it', () => {
    expect(lentShelfCaption(loan())).toBe('With Ana');
    expect(lentShelfCaption(loan({ state: 'giving_back' }))).toBe(
      'Ana is giving it back',
    );
    expect(
      lentShelfCaption(
        loan({ peer: { address: null, name: '', emoji: '', colour: '' } }),
      ),
    ).toBe('With your friend');
  });
  test('when it was lent', () => {
    expect(
      lentSinceLabel(loan({ createdAt: Date.UTC(2026, 1, 3, 6) }), TZ),
    ).toBe('Lent on 3 Feb');
  });
});

describe('lendableBooks', () => {
  const owned = (patch: Partial<LibraryBook> = {}) =>
    book({ owned: true, isbn: '9780141439549', ...patch });

  it('leaves out books that are not owned', () => {
    expect(lendableBooks([book({ isbn: '1' })], [])).toEqual([]);
  });

  it('marks an owned book with an ISBN and pages ready', () => {
    const rows = lendableBooks([owned()], []);
    expect(rows).toEqual([{ book: owned(), state: 'ready' }]);
  });

  it('asks for a scan when the ISBN or the page count is missing', () => {
    const rows = lendableBooks(
      [owned({ id: 'a', isbn: null }), owned({ id: 'b', totalPages: 0 })],
      [],
    );
    expect(rows.map(r => r.state)).toEqual(['needsScan', 'needsScan']);
  });

  it('greys a book with an open lender loan and names the borrower', () => {
    const rows = lendableBooks([owned()], [loan({ state: 'offered' })]);
    expect(rows[0]).toMatchObject({ state: 'lent', lentTo: 'Ana' });
  });

  it('lent wins over needing a scan', () => {
    const rows = lendableBooks([owned({ isbn: null })], [loan()]);
    expect(rows[0].state).toBe('lent');
  });

  it('ignores closed loans and loans where you borrowed', () => {
    const rows = lendableBooks(
      [owned()],
      [
        loan({ id: 'L1', state: 'returned' }),
        loan({ id: 'L2', state: 'declined' }),
        loan({ id: 'L3', state: 'withdrawn' }),
        loan({ id: 'L4', role: 'borrower', state: 'active' }),
      ],
    );
    expect(rows[0].state).toBe('ready');
  });

  it('lists ready books first, then by title', () => {
    const rows = lendableBooks(
      [
        owned({ id: 'z', title: 'Zed' }),
        owned({ id: 'n', title: 'Alpha', isbn: null }),
        owned({ id: 'm', title: 'Mid' }),
      ],
      [],
    );
    expect(rows.map(r => r.book.id)).toEqual(['m', 'z', 'n']);
  });
});
