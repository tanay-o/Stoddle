// SPDX-License-Identifier: AGPL-3.0-or-later
import { deleteFriend, upsertFriend } from '../../src/data/friends';
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { listCovers, putCover } from '../../src/data/library';
import { saveQuote } from '../../src/data/quotes';
import { getLoan, listLoans } from '../../src/data/loans';
import { useAppearance } from '../../src/stores/appearance';
import type { Db } from '../../src/data/schema';
import { NO_FACTS } from '../../src/domain/editionFacts';
import { DAY_MS } from '../../src/domain/friends';
import { decodeLoanSignal } from '../../src/domain/loans';
import type { LoanEdition, LoanSignal } from '../../src/domain/loans';
import { emptyDraft } from '../../src/domain/profiles';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { persistIncomingDirect } from '../../src/stores/friends';
import { useIdentity } from '../../src/stores/identity';
import { saveSession, useLibrary } from '../../src/stores/library';
import {
  adoptScan,
  attachLoans,
  handleLoanSignal,
  resetLoanResends,
  useLoans,
  YES_AGAIN_MS,
  tidyDoubledLoans,
} from '../../src/stores/loans';
import { useNearby } from '../../src/stores/nearby';
import { printedSizeOf } from '../../src/stores/printedSizes';
import { useProfiles } from '../../src/stores/profiles';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const settle = async () => {
  for (let i = 0; i < 12; i++)
    await new Promise<void>(r => setImmediate(() => r()));
};

let db: Db;
let mesh: FakeMeshService;
let sent: Array<{ peer: string; signal: LoanSignal | null }>;
const loans = () => useLoans.getState();
const library = () => useLibrary.getState();
const initialIdentity = useIdentity.getState();
const ANA = 'off1ana';
const edition: LoanEdition = {
  isbn: '9780141439549',
  title: 'Middlemarch',
  author: 'George Eliot',
  totalPages: 880,
  published: '2003',
  publisher: 'Penguin',
  coverId: 7,
};

async function befriend(address = ANA, lapses = Date.now() + 30 * DAY_MS) {
  await upsertFriend(db, {
    address,
    profileId: useProfiles.getState().profiles[0].id,
    days: 30,
    since: 0,
    lapsesAt: lapses,
    lastReviewed: Date.now(),
    state: 'active',
    card: {
      name: 'Ana',
      handle: 'ana',
      symbol: null,
      colour: null,
      about: null,
      genres: [],
      formats: [],
      pace: null,
      languages: [],
      interests: [],
      favourites: [],
      pastNames: [],
    },
  });
}

async function ownedBook(): Promise<string> {
  const added = await library().addBook({
    title: 'Middlemarch',
    author: 'George Eliot',
    totalPages: 880,
    status: 'want',
  });
  if (!added.ok) throw new Error('not added');
  await db.execute('UPDATE books SET isbn = ? WHERE id = ?', [
    edition.isbn,
    added.id,
  ]);
  await library().setOwned(added.id, true);
  await library().refresh();
  return added.id;
}

const last = () => sent[sent.length - 1]?.signal;
const offer = (id = 'L1'): LoanSignal => ({
  rc: 'loan',
  id,
  t: 'offer',
  edition,
  returnBy: null,
  from: { name: 'Ana' },
});

beforeEach(async () => {
  db = await migratedMemoryDb();
  mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve(db) });
  useIdentity.setState(initialIdentity, true);
  useProfiles.getState().reset();
  library().forget();
  loans().reset();
  resetLoanResends();
  await useIdentity.getState().bootstrap();
  await useIdentity
    .getState()
    .completeOnboarding({ ...emptyDraft('Dev'), genres: [] });
  await library().refresh();
  attachLoans();
  sent = [];
  jest.spyOn(mesh, 'sendDirect').mockImplementation(async (peer, body) => {
    sent.push({ peer, signal: decodeLoanSignal(body) });
    return `id${sent.length}`;
  });
});

describe('lender', () => {
  test('a yes is answered, so the friend knows it was heard', async () => {
    await befriend();
    const bookId = await ownedBook();
    const lent = await loans().lend({ bookId, friend: ANA, returnBy: null });
    if (!lent.ok) throw new Error(lent.error);
    sent = [];
    await handleLoanSignal(ANA, { rc: 'loan', id: lent.id, t: 'accept' }, 5);
    expect(sent.map(s => s.signal?.t)).toEqual(['due']);
  });

  test('the offer says how large the printed book is, where it is known', async () => {
    await befriend();
    const bookId = await ownedBook();
    const size = { height: 20.2, width: 13.3, thickness: 0.8 };
    useLibrary.setState({
      details: { [bookId]: { edition: { ...NO_FACTS, size } } as never },
    });
    await loans().lend({ bookId, friend: ANA, returnBy: null });
    expect(sent[0]!.signal).toMatchObject({ t: 'offer', edition: { size } });
  });

  test('a yes nobody answers goes again while the lender is near, and stops once they are heard', async () => {
    await befriend();
    await handleLoanSignal(ANA, offer(), 1);
    useNearby.setState({ present: [ANA], lostAt: {} });
    jest.useFakeTimers({
      doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'],
    });
    try {
      await loans().accept('L1');
      const yeses = () => sent.filter(x => x.signal?.t === 'accept').length;
      const wait = async () => {
        jest.advanceTimersByTime(YES_AGAIN_MS + 1);
        await settle();
      };
      expect(yeses()).toBe(1);
      await wait();
      expect(yeses()).toBe(2);
      // Apart, it waits for them to meet.
      useNearby.setState({ present: [] });
      await wait();
      expect(yeses()).toBe(2);
      useNearby.setState({ present: [ANA] });
      const heard: LoanSignal = {
        rc: 'loan',
        id: 'L1',
        t: 'due',
        returnBy: null,
      };
      await handleLoanSignal(ANA, heard, 3);
      await wait();
      expect(yeses()).toBe(2);
    } finally {
      jest.useRealTimers();
      useNearby.setState({ present: [] });
    }
  });

  test('a yes to an offer taken back is told so, at once', async () => {
    await befriend();
    const bookId = await ownedBook();
    const lent = await loans().lend({ bookId, friend: ANA, returnBy: null });
    if (!lent.ok) throw new Error(lent.error);
    await loans().withdraw(lent.id);
    sent = [];
    await handleLoanSignal(ANA, { rc: 'loan', id: lent.id, t: 'accept' }, 5);
    expect(sent.map(s => s.signal?.t)).toEqual(['withdraw']);
  });

  test('lend → accept → progress → give back → got it back', async () => {
    await befriend();
    const bookId = await ownedBook();
    const lent = await loans().lend({
      bookId,
      friend: ANA,
      returnBy: 123,
      coverId: 7,
    });
    if (!lent.ok) throw new Error(lent.error);
    expect(last()).toMatchObject({
      t: 'offer',
      returnBy: 123,
      edition: { isbn: edition.isbn, coverId: 7 },
    });
    expect(loans().byBook(bookId)).toMatchObject({
      state: 'offered',
      peer: { name: 'Ana', address: ANA },
    });

    await handleLoanSignal(ANA, { rc: 'loan', id: lent.id, t: 'accept' }, 10);
    const p = {
      page: 40,
      totalPages: 880,
      status: 'reading' as const,
      lastReadAt: 11,
    };
    await handleLoanSignal(
      ANA,
      { rc: 'loan', id: lent.id, t: 'progress', progress: p },
      12,
    );
    expect(loans().byBook(bookId)).toMatchObject({
      state: 'active',
      progress: p,
      progressAt: 12,
    });

    await handleLoanSignal(
      ANA,
      { rc: 'loan', id: lent.id, t: 'giveback', extras: { rating: 4 } },
      13,
    );
    expect(loans().byBook(bookId)?.state).toBe('giving_back');
    await loans().confirmGiveBack(lent.id, false);
    expect(loans().byBook(bookId)?.state).toBe('giving_back');
    await loans().confirmGiveBack(lent.id, true);
    expect(loans().byBook(bookId)).toMatchObject({
      state: 'returned',
      extras: { rating: 4 },
    });
    expect(last()).toEqual({
      rc: 'loan',
      id: lent.id,
      t: 'returned',
      have: [],
    });
  });

  test('lend refuses an unowned book, a non-friend, and a second open loan', async () => {
    const bookId = await ownedBook();
    expect(await loans().lend({ bookId, friend: ANA, returnBy: null })).toEqual(
      { ok: false, error: 'NOT_FRIEND' },
    );
    await befriend();
    await library().setOwned(bookId, false);
    expect(await loans().lend({ bookId, friend: ANA, returnBy: null })).toEqual(
      { ok: false, error: 'NOT_OWNED' },
    );
    await library().setOwned(bookId, true);
    expect(
      (await loans().lend({ bookId, friend: ANA, returnBy: null })).ok,
    ).toBe(true);
    expect(await loans().lend({ bookId, friend: ANA, returnBy: null })).toEqual(
      { ok: false, error: 'ALREADY_LENT' },
    );
  });

  test('withdraw an offer; mark returned any time', async () => {
    await befriend();
    const bookId = await ownedBook();
    const a = await loans().lend({ bookId, friend: ANA, returnBy: null });
    if (!a.ok) throw new Error();
    await loans().withdraw(a.id);
    expect(last()).toMatchObject({ t: 'withdraw' });
    const b = await loans().lend({ bookId, friend: ANA, returnBy: null });
    if (!b.ok) throw new Error();
    await handleLoanSignal(ANA, { rc: 'loan', id: b.id, t: 'accept' }, 1);
    await loans().markReturned(b.id);
    expect((await getLoan(db, b.id))?.state).toBe('returned');
    expect(last()).toMatchObject({ t: 'returned' });
  });

  test('signals from anyone but the peer are dropped', async () => {
    await befriend();
    const bookId = await ownedBook();
    const lent = await loans().lend({ bookId, friend: ANA, returnBy: null });
    if (!lent.ok) throw new Error();
    await handleLoanSignal(
      'off1eve',
      { rc: 'loan', id: lent.id, t: 'accept' },
      1,
    );
    expect(loans().byBook(bookId)?.state).toBe('offered');
  });

  test('a blocked peer’s signals are dropped', async () => {
    await befriend();
    const bookId = await ownedBook();
    const lent = await loans().lend({ bookId, friend: ANA, returnBy: null });
    if (!lent.ok) throw new Error();
    await db.execute(
      'INSERT INTO blocked_peers (address, blocked_at) VALUES (?, ?)',
      [ANA, 1],
    );
    const body = JSON.stringify({ rc: 'loan', id: lent.id, t: 'accept' });
    expect(
      await persistIncomingDirect({
        messageId: 'm1',
        sender: ANA,
        body,
        ts: 1,
      }),
    ).toBe(false);
    await settle();
    expect((await getLoan(db, lent.id))?.state).toBe('offered');
  });

  test('a loan keeps working after the friendship ends', async () => {
    await befriend();
    const bookId = await ownedBook();
    const lent = await loans().lend({ bookId, friend: ANA, returnBy: null });
    if (!lent.ok) throw new Error();
    await handleLoanSignal(ANA, { rc: 'loan', id: lent.id, t: 'accept' }, 1);
    await deleteFriend(db, ANA);
    const p = {
      page: 5,
      totalPages: 880,
      status: 'reading' as const,
      lastReadAt: 2,
    };
    await handleLoanSignal(
      ANA,
      { rc: 'loan', id: lent.id, t: 'progress', progress: p },
      3,
    );
    expect(loans().byBook(bookId)).toMatchObject({
      progress: p,
      peer: { name: 'Ana' },
    });
  });

  test('meeting again resends the offer', async () => {
    await befriend();
    const bookId = await ownedBook();
    const lent = await loans().lend({ bookId, friend: ANA, returnBy: null });
    if (!lent.ok) throw new Error();
    sent = [];
    mesh.emit({ type: 'neighbor_seen', address: ANA });
    await settle();
    expect(sent).toEqual([
      {
        peer: ANA,
        signal: expect.objectContaining({ t: 'offer', id: lent.id }),
      },
    ]);
    // In and out of range again within ten minutes: nothing more (2026-12-05).
    sent = [];
    mesh.emit({ type: 'neighbor_seen', address: ANA });
    await settle();
    expect(sent).toEqual([]);
  });
});

describe('borrower', () => {
  test('an offer from a friend waits; one from a stranger is dropped', async () => {
    await handleLoanSignal('off1eve', offer('X'), 1);
    expect(await listLoans(db)).toEqual([]);
    await befriend();
    await handleLoanSignal(ANA, offer(), 1);
    expect(loans().incoming()).toEqual([
      expect.objectContaining({ id: 'L1', state: 'offered' }),
    ]);
  });

  test('accept adds the book at Reading, tagged with its edition', async () => {
    await befriend();
    await handleLoanSignal(ANA, offer(), 1);
    await loans().accept('L1');
    expect(sent.map(x => x.signal?.t)).toEqual(['accept', 'progress']);
    const loan = (await getLoan(db, 'L1'))!;
    const book = library().books.find(b => b.id === loan.bookId)!;
    expect(book).toMatchObject({
      title: 'Middlemarch',
      status: 'reading',
      isbn: edition.isbn,
      owned: false,
    });
  });

  test('it is as large here as the lender’s phone says', async () => {
    await befriend();
    const size = { height: 20.2, width: 13.3, thickness: 0.8 };
    await handleLoanSignal(
      ANA,
      {
        ...offer(),
        edition: { ...edition, size },
      } as LoanSignal,
      1,
    );
    await loans().accept('L1');
    const loan = (await getLoan(db, 'L1'))!;
    expect(printedSizeOf(loan.bookId)).toEqual(size);
  });

  test('a lent book is a book of its own, beside mine with the same ISBN', async () => {
    await befriend();
    const mine = await ownedBook();
    await library().finish(mine, { rating: 4, review: 'Lovely' });
    await handleLoanSignal(ANA, offer(), 1);
    await loans().accept('L1');
    const lent = (await getLoan(db, 'L1'))!.bookId;
    expect(lent).not.toBe(mine);
    expect(library().books).toHaveLength(2);
    expect(library().books.find(b => b.id === mine)).toMatchObject({
      status: 'finished',
      rating: 4,
      review: 'Lovely',
    });
    expect(library().books.find(b => b.id === lent)).toMatchObject({
      borrowed: true,
      status: 'reading',
      rating: null,
      isbn: edition.isbn,
    });
  });

  test('the same copy borrowed again goes on in the same book; another friend’s is another', async () => {
    await befriend();
    await handleLoanSignal(ANA, offer(), 1);
    await loans().accept('L1');
    const first = (await getLoan(db, 'L1'))!.bookId;
    await handleLoanSignal(ANA, { rc: 'loan', id: 'L1', t: 'returned' }, 2);
    await loans().afterReturn('L1', 'dnf');
    await handleLoanSignal(ANA, offer('L2'), 3);
    await loans().accept('L2');
    expect((await getLoan(db, 'L2'))!.bookId).toBe(first);
    expect(library().books[0]).toMatchObject({ status: 'reading' });
    await befriend('off1ben');
    await handleLoanSignal('off1ben', offer('L3'), 4);
    await loans().accept('L3');
    expect((await getLoan(db, 'L3'))!.bookId).not.toBe(first);
    expect(library().books).toHaveLength(2);
  });

  test('reading sends progress to the lender', async () => {
    await befriend();
    await handleLoanSignal(ANA, offer(), 1);
    await loans().accept('L1');
    const bookId = (await getLoan(db, 'L1'))!.bookId;
    sent = [];
    await saveSession(bookId, {
      id: 's1',
      startPage: 0,
      endPage: 30,
      minutes: 20,
      endedAt: 1000,
      source: 'manual',
    });
    await settle();
    expect(sent.at(-1)?.signal).toMatchObject({
      t: 'progress',
      progress: { page: 30, totalPages: 880 },
    });
  });

  test('the page I’m on goes to the lender until I switch it off, and again once on', async () => {
    await befriend();
    await handleLoanSignal(ANA, offer(), 1);
    await loans().accept('L1');
    const { bookId, pageHidden } = (await getLoan(db, 'L1'))!;
    expect(pageHidden).toBeUndefined();
    const read = (id: string, endPage: number) =>
      saveSession(bookId, {
        id,
        startPage: 0,
        endPage,
        minutes: 20,
        endedAt: endPage * 1000,
        source: 'manual',
      });
    await loans().showPage('L1', false);
    expect(last()).toMatchObject({ t: 'accept', page: false });
    expect(await getLoan(db, 'L1')).toMatchObject({ pageHidden: true });
    sent = [];
    await read('s1', 30);
    await settle();
    expect(sent.filter(s => s.signal?.t === 'progress')).toEqual([]);

    await loans().showPage('L1', true);
    expect(last()).toMatchObject({ t: 'progress', progress: { page: 30 } });
    await read('s2', 45);
    await settle();
    expect(last()).toMatchObject({ t: 'progress', progress: { page: 45 } });
  });

  test('give back sends only what I ticked', async () => {
    await befriend();
    await handleLoanSignal(ANA, offer(), 1);
    await loans().accept('L1');
    const bookId = (await getLoan(db, 'L1'))!.bookId;
    await library().finish(bookId, { rating: 5, review: 'Wonderful' });
    await loans().giveBack('L1', {
      rating: true,
      review: false,
      quotes: false,
      notes: false,
      words: false,
    });
    expect(last()).toEqual({
      have: [],
      rc: 'loan',
      id: 'L1',
      t: 'giveback',
      extras: { rating: 5 },
    });
    expect((await getLoan(db, 'L1'))?.state).toBe('giving_back');
  });

  test('give back sends my quotes, those of their own too, only when ticked', async () => {
    await befriend();
    await handleLoanSignal(ANA, offer(), 1);
    await loans().accept('L1');
    const bookId = (await getLoan(db, 'L1'))!.bookId;
    await saveQuote(db, {
      id: 'q1',
      bookId,
      text: 'The sleeper must awaken.',
      page: 14,
      createdAt: 5,
    });
    await loans().giveBack('L1', {
      rating: false,
      review: false,
      quotes: true,
      notes: false,
      words: false,
    });
    expect(last()).toMatchObject({
      extras: { quotes: [{ text: 'The sleeper must awaken.', page: 14 }] },
    });
  });

  test('returned: my logs stay, and I choose what happens to the book', async () => {
    await befriend();
    await handleLoanSignal(ANA, offer(), 1);
    await loans().accept('L1');
    const bookId = (await getLoan(db, 'L1'))!.bookId;
    await saveSession(bookId, {
      id: 's1',
      startPage: 0,
      endPage: 30,
      minutes: 20,
      endedAt: 1000,
      source: 'manual',
    });
    await handleLoanSignal(ANA, { rc: 'loan', id: 'L1', t: 'returned' }, 9);
    expect(loans().needsAfterReturn()).toEqual([
      expect.objectContaining({ id: 'L1' }),
    ]);
    await loans().afterReturn('L1', 'dnf');
    expect(library().books[0]).toMatchObject({
      status: 'dnf',
      stoppedPage: 30,
    });
    expect(library().sessions).toHaveLength(1);
    expect(loans().needsAfterReturn()).toEqual([]);
  });
});

describe('cover', () => {
  const JPEG = 'data:image/jpeg;base64,QUJD';

  test('the lender sends the cover once accepted, with progress', async () => {
    await befriend();
    const bookId = await ownedBook();
    await putCover(db, bookId, JPEG);
    await library().refresh();
    const files: Array<[string, string, string]> = [];
    jest
      .spyOn(mesh, 'sendFile')
      .mockImplementation(async (peer, base64, name) => {
        files.push([peer, base64, name]);
        return 'file-1';
      });
    const lent = await loans().lend({ bookId, friend: ANA, returnBy: null });
    if (!lent.ok) throw new Error();
    expect(files).toEqual([]);
    await handleLoanSignal(ANA, { rc: 'loan', id: lent.id, t: 'accept' }, 1);
    await settle();
    expect(files).toEqual([[ANA, 'QUJD', `${lent.id}.jpg`]]);
    mesh.emit({ type: 'file_progress', fileId: 'file-1', percentage: 60 });
    expect(loans().coverProgress[lent.id]).toBe(60);
  });

  test('the lender sends the copy’s own cover, not the other one the book wears', async () => {
    await befriend();
    const bookId = await ownedBook();
    await putCover(db, bookId, JPEG);
    await putCover(db, bookId, 'data:image/jpeg;base64,T1RIRVI=');
    await library().refresh();
    const send = jest.spyOn(mesh, 'sendFile').mockResolvedValue('file-1');
    const lent = await loans().lend({ bookId, friend: ANA, returnBy: null });
    if (!lent.ok) throw new Error();
    await handleLoanSignal(ANA, { rc: 'loan', id: lent.id, t: 'accept' }, 1);
    await settle();
    expect(send).toHaveBeenCalledWith(ANA, 'QUJD', `${lent.id}.jpg`);
  });

  async function borrowed(): Promise<string> {
    await befriend();
    await handleLoanSignal(ANA, offer(), 1);
    await loans().accept('L1');
    return (await getLoan(db, 'L1'))!.bookId;
  }

  test('the borrower keeps the cover from the lender, and nobody else’s', async () => {
    const bookId = await borrowed();
    mesh.emit({
      type: 'file_received',
      fileId: 'f',
      sender: 'off1eve',
      fileName: 'L1.jpg',
      base64: 'RVZF',
    });
    await settle();
    expect((await listCovers(db))[bookId]).toBeUndefined();
    mesh.emit({
      type: 'file_received',
      fileId: 'f',
      sender: ANA,
      fileName: 'L1.jpg',
      base64: 'QUJD',
    });
    await settle();
    expect((await listCovers(db))[bookId]).toBe(JPEG);
  });

  test('a failed cover is fetched by its id only when lookups are always allowed', async () => {
    const cover = jest.fn(async () => JPEG);
    setBookLookup({ online: async () => true, cover } as unknown as BookLookup);
    const bookId = await borrowed();
    await useAppearance.getState().setInternet('never');
    mesh.emit({
      type: 'file_receive_failed',
      fileId: 'f',
      sender: ANA,
      fileName: 'L1.jpg',
      reason: 'x',
    });
    await settle();
    expect(cover).not.toHaveBeenCalled();
    await useAppearance.getState().setInternet('always');
    mesh.emit({
      type: 'file_receive_failed',
      fileId: 'f',
      sender: ANA,
      fileName: 'L1.jpg',
      reason: 'x',
    });
    await settle();
    expect(cover).toHaveBeenCalledWith(7);
    expect((await listCovers(db))[bookId]).toBe(JPEG);
  });
});

test('a lent cover never replaces a cover the borrower already has', async () => {
  await befriend();
  const added = await library().addBook({
    title: 'Middlemarch',
    author: 'George Eliot',
    totalPages: 880,
    status: 'want',
  });
  if (!added.ok) throw new Error();
  await putCover(db, added.id, 'data:image/jpeg;base64,TUlORQ==');
  await library().refresh();
  await handleLoanSignal(ANA, offer(), 1);
  await loans().accept('L1');
  mesh.emit({
    type: 'file_received',
    fileId: 'f',
    sender: ANA,
    fileName: 'L1.jpg',
    base64: 'QUJD',
  });
  await settle();
  expect((await listCovers(db))[added.id]).toBe(
    'data:image/jpeg;base64,TUlORQ==',
  );
});

test('adoptScan gives a book the scanned ISBN and marks it owned, keeping its log', async () => {
  const added = await library().addBook({
    title: 'Middlemarch',
    author: 'George Eliot',
    totalPages: 880,
    status: 'reading',
  });
  if (!added.ok) throw new Error();
  await saveSession(added.id, {
    id: 's1',
    startPage: 0,
    endPage: 30,
    minutes: 20,
    endedAt: 1000,
    source: 'manual',
  });
  await adoptScan(added.id, edition.isbn);
  expect(library().books[0]).toMatchObject({
    id: added.id,
    isbn: edition.isbn,
    owned: true,
    status: 'reading',
  });
  expect(library().sessions).toHaveLength(1);
});

test('a lost accept still starts the loan and sends the cover', async () => {
  await befriend();
  const bookId = await ownedBook();
  await putCover(db, bookId, 'data:image/jpeg;base64,QUJD');
  await library().refresh();
  const files = jest
    .spyOn(mesh, 'sendFile')
    .mockImplementation(async () => 'f1');
  const lent = await loans().lend({ bookId, friend: ANA, returnBy: null });
  if (!lent.ok) throw new Error();
  const p = {
    page: 3,
    totalPages: 880,
    status: 'reading' as const,
    lastReadAt: 1,
  };
  await handleLoanSignal(
    ANA,
    { rc: 'loan', id: lent.id, t: 'progress', progress: p },
    2,
  );
  expect(loans().byBook(bookId)?.state).toBe('active');
  expect(files).toHaveBeenCalledTimes(1);
});

test('lend refuses a book with no page count', async () => {
  await befriend();
  const bookId = await ownedBook();
  await db.execute('UPDATE books SET total_pages = 0 WHERE id = ?', [bookId]);
  await library().refresh();
  expect(await loans().lend({ bookId, friend: ANA, returnBy: null })).toEqual({
    ok: false,
    error: 'NO_PAGES',
  });
});

test('marking an unaccepted offer returned withdraws it, in one write', async () => {
  await befriend();
  const bookId = await ownedBook();
  const lent = await loans().lend({ bookId, friend: ANA, returnBy: null });
  if (!lent.ok) throw new Error();
  const states: string[] = [];
  const stop = useLoans.subscribe(s => states.push(s.loans[0]?.state ?? ''));
  await loans().markReturned(lent.id);
  stop();
  expect(states).not.toContain('returned');
  expect((await getLoan(db, lent.id))?.state).toBe('withdrawn');
  expect(last()).toMatchObject({ t: 'withdraw' });
});

describe('one copy is never on the shelf twice', () => {
  const borrowed = () => library().books.filter(b => b.borrowed);
  /** Two open loans of one copy, each with its book, as an older build left them. */
  async function doubled() {
    await befriend();
    await handleLoanSignal(ANA, offer('L1'), 1);
    await loans().accept('L1');
    await handleLoanSignal(ANA, offer('L2'), 2);
    await db.execute("UPDATE loans SET state = 'returned' WHERE id = 'L1'");
    await db.execute('UPDATE books SET borrowed = 0');
    await loans().load();
    await library().refresh();
    await loans().accept('L2');
    await db.execute(
      "UPDATE loans SET state = 'active', closed_at = NULL, created_at = 1 WHERE id = 'L1'",
    );
    await db.execute('UPDATE books SET borrowed = 1');
    await loans().load();
    await library().refresh();
    expect(borrowed()).toHaveLength(2);
    const of = async (id: string) => (await getLoan(db, id))!.bookId;
    return { first: await of('L1'), second: await of('L2') };
  }

  test('lent again before its return was heard of: the same book goes on', async () => {
    await befriend();
    await handleLoanSignal(ANA, offer('L1'), 1);
    await loans().accept('L1');
    const [book] = borrowed();
    await handleLoanSignal(ANA, offer('L2'), 2);
    await loans().accept('L2');
    expect(borrowed().map(b => b.id)).toEqual([book.id]);
    expect((await getLoan(db, 'L1'))?.state).toBe('returned');
    expect(await getLoan(db, 'L2')).toMatchObject({
      state: 'active',
      bookId: book.id,
    });
    expect(loans().needsAfterReturn()).toEqual([]);
  });

  test('already there twice: the empty one goes', async () => {
    const { second } = await doubled();
    await tidyDoubledLoans();
    expect(borrowed().map(b => b.id)).toEqual([second]);
    expect((await getLoan(db, 'L1'))?.state).toBe('returned');
    expect((await getLoan(db, 'L2'))?.state).toBe('active');
  });

  test('already there twice, with reading in the older: that one stays, on the new loan', async () => {
    const { first } = await doubled();
    await db.execute('UPDATE books SET rating = 4 WHERE id = ?', [first]);
    await tidyDoubledLoans();
    expect(borrowed().map(b => [b.id, b.rating])).toEqual([[first, 4]]);
    expect((await getLoan(db, 'L2'))?.bookId).toBe(first);
  });

  test('already there twice, with reading in both: neither is removed', async () => {
    await doubled();
    await db.execute('UPDATE books SET rating = 4');
    await tidyDoubledLoans();
    expect(borrowed()).toHaveLength(2);
  });
});
