// SPDX-License-Identifier: AGPL-3.0-or-later
import { NO_GOALS } from '../../src/domain/goals';
import { kvGet, kvSet } from '../../src/data/kv';
import { listBloom } from '../../src/data/bloom';
import { LookupError, setBookLookup } from '../../src/data/bookLookup';
import { useUnlocks } from '../../src/stores/unlocks';
import type { BookLookup } from '../../src/data/bookLookup';
import { listReads, putCover } from '../../src/data/library';
import { listCircleCovers, putCircleCover } from '../../src/data/circleCovers';
import { useAppearance } from '../../src/stores/appearance';
import { useCelebrate } from '../../src/stores/celebrate';
import { readImport } from '../../src/domain/importCsv';
import { readImportFiles } from '../../src/domain/importAny';
import type { Db } from '../../src/data/schema';
import { CIRCLE_DOC } from '../../src/domain/docs';
import { memberLogFromDoc } from '../../src/domain/memberDoc';
import { leaderboard } from '../../src/domain/circleStats';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import type { MeshService } from '../../src/mesh/MeshService';
import { useIdentity } from '../../src/stores/identity';
import {
  adoptCircleReading,
  importCircleBooks,
  pageOf,
  saveSession,
  useLibrary,
} from '../../src/stores/library';
import {
  KV_TIMER,
  SessionInvalidError,
  attachLog,
  useLog,
} from '../../src/stores/log';
import { attachCircle, useCircle } from '../../src/stores/circle';
import { resetCoverRequests } from '../../src/stores/circleCoverSync';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { configureServices } from '../../src/stores/services';
import {
  attachStats,
  STATS_DEBOUNCE_MS,
  useStats,
} from '../../src/stores/stats';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const settle = () =>
  new Promise<void>(resolve => setImmediate(() => resolve()));
const flushAll = async () => {
  for (let i = 0; i < 12; i++) await settle();
};
/** Settles until `done` holds, or gives up after a while. */
const until = async (done: () => boolean) => {
  for (let i = 0; i < 200 && !done(); i++) await settle();
};

let db: Db;
let peerDb: Db;
let bookId: string;
let me: FakeMeshService;
let peer: FakeMeshService;
let network: FakeMeshNetwork;
let circleId: string;

const log = () => useLog.getState();
/** The debounce test swaps `refresh` for a mock; every other test needs the real one. */
const realRefresh = useStats.getState().refresh;
const own = async (mesh: FakeMeshService, address: string) =>
  memberLogFromDoc(await mesh.docJson(circleId, `p.${address}`));
const manual = (startPage: number, endPage: number, minutes: number) =>
  ({ startPage, endPage, minutes, source: 'manual' } as const);

/** Points the stores at one phone and loads the circle and library as that phone sees them. */
async function viewFrom(mesh: MeshService, database: Db = db): Promise<void> {
  configureServices({ mesh, db: Promise.resolve(database) });
  useLibrary.setState({ selectedId: null });
  await useLibrary.getState().refresh();
  useCircles.setState({ activeCircleId: circleId });
  await useCircle.getState().load(circleId);
  await useStats.getState().refresh();
}

/** The library book a phone reads the circle's book in. */
const readingIn = () =>
  useLibrary.getState().links.find(l => l.circleId === circleId)?.bookId ?? '';

beforeEach(async () => {
  db = await migratedMemoryDb();
  peerDb = await migratedMemoryDb();
  network = new FakeMeshNetwork();
  me = network.createDevice('off1me');
  peer = network.createDevice('off1peer');
  configureServices({ mesh: me, db: Promise.resolve(db) });
  resetCoverRequests();
  // No lookup carries over from an earlier test: offline until a test says otherwise.
  setBookLookup({ online: async () => false } as unknown as BookLookup);
  useAppearance.setState({ internet: 'ask' });
  attachCircles();
  attachCircle();
  useCircles.setState({
    circles: [],
    activeCircleId: null,
    requests: [],
    alarms: {},
  });
  useCircle.setState({
    circleId: null,
    name: null,
    books: [],
    bookId: null,
    book: null,
    members: [],
    myRole: null,
    isLastAdmin: false,
  });
  useStats.setState({
    circleId: null,
    members: [],
    summary: null,
    mine: null,
    myLog: null,
    refresh: realRefresh,
  });
  useLog.setState({ timer: null });
  useLibrary.getState().forget();
  useIdentity.setState({ name: 'Ada' });
  await me.startSync();
  await peer.startSync();
  const result = await useCircles.getState().createCircle({
    name: 'Sunday Readers',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    startDate: '2026-11-01',
    targetFinish: '2026-12-31',
  });
  if (!result.ok) throw new Error('create failed');
  circleId = result.id;
  await viewFrom(me);
  bookId = readingIn();
});

describe('logging', () => {
  test('writes the session, rollups and page, and the stats follow', async () => {
    await log().log(bookId, manual(0, 30, 45));
    const stored = await own(me, 'off1me');
    expect(stored.sessions).toEqual([
      expect.objectContaining({ startPage: 0, endPage: 30, minutes: 45 }),
    ]);
    expect(stored.page).toBe(30);
    expect(Object.values(stored.weeks)).toEqual([
      { minutes: 45, pages: 30, sessions: 1 },
    ]);
    expect(Object.values(stored.days)).toEqual([45]);
    expect(useStats.getState().mine).toMatchObject({
      currentPage: 30,
      minutesThisWeek: 45,
      streak: 1,
    });
  });

  test('log resolves with the saved session', async () => {
    const saved = await log().log(bookId, manual(0, 30, 45));
    expect(typeof saved.id).toBe('string');
    expect(saved).toMatchObject({ startPage: 0, endPage: 30, minutes: 45 });
    const stored = useLibrary
      .getState()
      .sessions.find(s => s.bookId === bookId);
    expect(stored?.id).toBe(saved.id);
  });

  test('a session pays 5 Bloom once, however often it is saved', async () => {
    await log().log(bookId, manual(0, 30, 45));
    const session = useLibrary
      .getState()
      .sessions.find(s => s.bookId === bookId);
    if (!session) throw new Error('no session');
    await saveSession(bookId, { ...session, endPage: 40 });
    const logs = (await listBloom(db)).filter(r => r.kind === 'log');
    expect(logs).toEqual([
      expect.objectContaining({ key: `log:${session.id}`, amount: 5 }),
    ]);
  });

  test('the circle knows which of its books each member reads', async () => {
    expect(useCircle.getState().reading.off1me?.bookIds).toEqual([]);
    await log().log(bookId, manual(0, 30, 45));
    await useCircle.getState().load(circleId);
    expect(useCircle.getState().reading.off1me).toMatchObject({
      bookIds: ['main'],
      pages: { main: 30 },
    });
  });

  test('editing and deleting recompute the rollups and the page', async () => {
    await log().log(bookId, manual(0, 30, 45));
    await log().log(bookId, manual(30, 80, 60));
    const [first, second] = (await own(me, 'off1me')).sessions;

    await log().edit(bookId, { ...first, endPage: 25, minutes: 40 });
    let stored = await own(me, 'off1me');
    expect(Object.values(stored.weeks)).toEqual([
      { minutes: 100, pages: 75, sessions: 2 },
    ]);
    expect(stored.page).toBe(80);

    await log().remove(bookId, second.id);
    stored = await own(me, 'off1me');
    expect(stored.sessions.map(s => s.id)).toEqual([first.id]);
    expect(Object.values(stored.weeks)).toEqual([
      { minutes: 40, pages: 25, sessions: 1 },
    ]);
    expect(Object.values(stored.days)).toEqual([40]);
    expect(stored.page).toBe(25);
    expect(useStats.getState().myLog?.sessions).toHaveLength(1);
  });

  test('the page goes back when you say so: sessions stay, the circle follows, no Bloom (1.1)', async () => {
    await log().log(bookId, manual(0, 80, 30));
    const bloom = (await listBloom(db)).length;
    await useLibrary.getState().setPage(bookId, 40);
    const library = useLibrary.getState();
    expect(library.books.find(b => b.id === bookId)?.pageSet).toBe(40);
    expect(library.sessions.filter(s => s.bookId === bookId)).toHaveLength(1);
    expect(await own(me, 'off1me')).toMatchObject({
      page: 40,
      sessions: [{ endPage: 80 }],
    });
    expect(await listBloom(db)).toHaveLength(bloom);

    await settle();
    await log().log(bookId, manual(40, 55, 20), Date.now() + 5);
    expect((await own(me, 'off1me')).page).toBe(55);
  });

  test('a page outside the book is refused (1.1)', async () => {
    await useLibrary.getState().setPage(bookId, 100_000);
    await useLibrary.getState().setPage(bookId, -1);
    expect(
      useLibrary.getState().books.find(b => b.id === bookId)?.pageSet,
    ).toBeUndefined();
  });

  test('a session from an earlier page moves your page only when you say so (1.1)', async () => {
    await log().log(bookId, manual(0, 80, 30));
    await log().log(bookId, manual(20, 30, 20));
    expect((await own(me, 'off1me')).page).toBe(80);
    await log().log(bookId, { ...manual(20, 35, 20), movePage: true });
    const mine = await own(me, 'off1me');
    expect(mine.page).toBe(35);
    expect(mine.sessions).toHaveLength(3);
  });

  test('a session that breaks the rules is refused before anything is written', async () => {
    const mapSet = jest.spyOn(me, 'mapSet');
    await expect(log().log(bookId, manual(50, 40, 0))).rejects.toEqual(
      new SessionInvalidError(['END_NOT_AFTER_START', 'MINUTES_OUT_OF_RANGE']),
    );
    await expect(log().log(bookId, manual(0, 700, 30))).rejects.toBeInstanceOf(
      SessionInvalidError,
    );
    expect(mapSet).not.toHaveBeenCalled();
  });

  test('two phones log while apart, then come together and show the same leaderboard', async () => {
    peer.on('connection_request', e => peer.acceptConnection(e.from, 'Bo'));
    await useCircle.getState().invite('off1peer');
    await flushAll();
    await peer.mapSet(circleId, 'p.off1peer', 'profile', 'name', {
      kind: 'text',
      value: 'Bo',
    });
    peer.flush(circleId, 'p.off1peer');
    await flushAll();

    network.partition(['off1me'], ['off1peer']);
    await log().log(bookId, manual(0, 100, 60));
    await viewFrom(peer, peerDb);
    const main = useCircle.getState().books[0];
    const peerBook = await useLibrary.getState().readCircleBook(circleId, main);
    await log().log(peerBook, manual(0, 150, 90));
    expect(
      leaderboard(useStats.getState().members, 'progress').map(e => e.address),
    ).toEqual(['off1peer', 'off1me']);
    await viewFrom(me);
    expect(
      useStats.getState().members.find(m => m.address === 'off1peer')?.stats
        .currentPage,
    ).toBe(0);

    network.heal();
    await flushAll();
    await viewFrom(me);
    const onMine = leaderboard(useStats.getState().members, 'progress');
    await viewFrom(peer, peerDb);
    const onTheirs = leaderboard(useStats.getState().members, 'progress');
    expect(onMine).toEqual(onTheirs);
    expect(onMine.map(e => [e.rank, e.name, e.value])).toEqual([
      [1, 'Bo', 0.25],
      [2, 'Ada', 100 / 600],
    ]);
  });
});

describe('timer', () => {
  test('runs until paused, through the app being closed, and stops with whole minutes', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    log().startTimer(bookId);
    clock.mockReturnValue(1_000_000 + 10 * 60_000);
    log().pauseTimer();
    clock.mockReturnValue(1_000_000 + 30 * 60_000);
    log().resumeTimer();
    clock.mockReturnValue(1_000_000 + 35 * 60_000 + 20_000);
    await flushAll();
    expect(JSON.parse((await kvGet(db, KV_TIMER)) ?? 'null')).toMatchObject({
      bookId,
      accumulatedMs: 10 * 60_000,
    });

    useLog.setState({ timer: null });
    await log().restoreTimer();
    // Closed by the phone while it ran, such as when locked: that time counts, then it waits.
    expect(log().timer).toEqual({
      bookId,
      accumulatedMs: 15 * 60_000 + 20_000,
      runningSince: null,
      pausedBy: 'away',
    });
    clock.mockReturnValue(1_000_000 + 80 * 60_000);
    log().shown();
    clock.mockReturnValue(1_000_000 + 85 * 60_000);
    expect(log().stopTimer()).toBe(20);
    expect(log().timer).toBeNull();
    clock.mockRestore();
  });

  test('a very short read still counts as one minute', () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(5_000);
    log().startTimer(bookId);
    clock.mockReturnValue(15_000);
    expect(log().stopTimer()).toBe(1);
    clock.mockRestore();
  });
});

describe('stats recompute on doc changes', () => {
  test('a burst of changes recomputes once, after 300 ms', async () => {
    jest.useFakeTimers();
    const refresh = jest.fn(async () => {});
    useStats.setState({ refresh });
    attachStats();
    for (let i = 0; i < 5; i++)
      me.emit({ type: 'doc_changed', circle: circleId, doc: 'p.off1peer' });
    me.emit({ type: 'doc_changed', circle: 'another-circle', doc: 'room' });
    jest.advanceTimersByTime(STATS_DEBOUNCE_MS - 1);
    expect(refresh).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});

describe('the library', () => {
  const library = () => useLibrary.getState();

  test('a book of your own stays on the phone', async () => {
    const listPush = jest.spyOn(me, 'listPush');
    const added = await library().addBook({
      title: 'Emma',
      author: 'Jane Austen',
      totalPages: 400,
    });
    if (!added.ok) throw new Error('add failed');
    await log().log(added.id, manual(0, 40, 50));
    expect(listPush).not.toHaveBeenCalled();
    expect(library().sessions.filter(s => s.bookId === added.id)).toHaveLength(
      1,
    );
    expect(library().selectedId).toBe(added.id);
  });

  test('Get details keeps the details on the phone, and changes nothing of yours', async () => {
    const listPush = jest.spyOn(me, 'listPush');
    const added = await library().addBook({
      title: 'Emma',
      author: 'Jane Austen',
      totalPages: 400,
      cover: 'data:image/jpeg;base64,/9j/MINE',
    });
    if (!added.ok) throw new Error('add failed');
    await log().log(added.id, manual(0, 40, 50));
    const before = library().books.find(b => b.id === added.id);
    const details = jest.fn(async () => ({
      publisher: 'John Murray',
      published: '1815',
      subjects: ['Courtship'],
      description: 'Handsome, clever and rich.',
    }));
    setBookLookup({
      online: async () => true,
      details,
    } as unknown as BookLookup);

    expect(await library().fetchDetails(added.id)).toBe(true);
    expect(details).toHaveBeenCalledWith({
      isbn: null,
      title: 'Emma',
      author: 'Jane Austen',
      olWork: null,
    });
    expect(library().details[added.id]).toMatchObject({
      publisher: 'John Murray',
      published: '1815',
    });
    expect(library().books.find(b => b.id === added.id)).toEqual(before);
    expect(library().covers[added.id]).toBe('data:image/jpeg;base64,/9j/MINE');
    expect(library().sessions.filter(s => s.bookId === added.id)).toHaveLength(
      1,
    );
    expect(listPush).not.toHaveBeenCalled();

    // Kept across a restart, and gone with the book.
    library().forget();
    await library().refresh();
    expect(library().details[added.id]?.description).toBe(
      'Handsome, clever and rich.',
    );
    await library().remove(added.id);
    expect(library().details[added.id]).toBeUndefined();
    const { rows } = await db.execute('SELECT * FROM book_details');
    expect(rows).toHaveLength(0);
  });

  test('a book added from the camera earns its scan Bloom; a typed one does not', async () => {
    const scanned = await library().addBook({
      isbn: '9780441172719',
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 600,
    });
    const typed = await library().addBook({
      title: 'Notes',
      author: 'Me',
      totalPages: 10,
    });
    if (!scanned.ok || !typed.ok) throw new Error('add failed');
    expect(
      (await listBloom(db))
        .filter(r => r.key.endsWith(':scan'))
        .map(r => `${r.ref}=${r.amount}`),
    ).toEqual([`${scanned.id}=10`]);
  });

  test('a details lookup also keeps the editions list behind the locked cards', async () => {
    const added = await library().addBook({
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 600,
    });
    if (!added.ok) throw new Error('add failed');
    const editions = jest.fn(async () => [
      { editionKey: '/books/OL1M', coverId: 11, year: 1965 },
      { editionKey: '/books/OL2M', coverId: 12, year: null },
    ]);
    setBookLookup({
      online: async () => true,
      details: async () => ({
        publisher: null,
        published: null,
        subjects: [],
        description: null,
      }),
      editions,
    } as unknown as BookLookup);
    expect(await library().fetchDetails(added.id)).toBe(true);
    expect(editions).toHaveBeenCalledWith({
      isbn: null,
      title: 'Dune',
      author: 'Frank Herbert',
      olWork: null,
    });
    expect(useUnlocks.getState().editions[added.id]).toHaveLength(2);
  });

  test('editions that cannot be had leave the details, and the old list, in place', async () => {
    const added = await library().addBook({
      title: 'Dune',
      author: 'Frank Herbert',
      totalPages: 600,
    });
    if (!added.ok) throw new Error('add failed');
    setBookLookup({
      online: async () => true,
      details: async () => ({
        publisher: 'Chilton',
        published: null,
        subjects: [],
        description: null,
      }),
      editions: async () => {
        throw new Error('offline');
      },
    } as unknown as BookLookup);
    expect(await library().fetchDetails(added.id)).toBe(true);
    expect(library().details[added.id]?.publisher).toBe('Chilton');
  });

  test('Get details for a book Open Library does not know keeps nothing', async () => {
    const added = await library().addBook({
      title: 'Notes',
      author: 'Me',
      totalPages: 10,
    });
    if (!added.ok) throw new Error('add failed');
    setBookLookup({
      online: async () => true,
      details: async () => null,
    } as unknown as BookLookup);
    expect(await library().fetchDetails(added.id)).toBe(false);
    expect(library().details[added.id]).toBeUndefined();
  });

  test('a cover from the lookup is kept with its book, and never reaches a circle', async () => {
    const cover = 'data:image/jpeg;base64,/9j/COVER';
    const writes = [
      jest.spyOn(me, 'listPush'),
      jest.spyOn(me, 'mapSet'),
      jest.spyOn(me, 'sendChat'),
    ];
    const added = await library().addBook({
      title: 'Emma',
      author: 'Jane Austen',
      totalPages: 400,
      isbn: '9780141439587',
      cover,
    });
    if (!added.ok) throw new Error('add failed');
    expect(library().covers[added.id]).toBe(cover);
    const main = useCircle.getState().books[0];
    await library().readCircleBook(circleId, main, added.id);
    await log().log(added.id, manual(0, 40, 50));
    await flushAll();
    expect(writes[0]).toHaveBeenCalled();
    for (const write of writes)
      expect(JSON.stringify(write.mock.calls)).not.toContain('COVER');
    await library().remove(added.id);
    expect(library().covers[added.id]).toBeUndefined();
  });

  test('a session’s notes stay on the phone and survive an edit of its pages', async () => {
    const notes = {
      chapter: 'Chapter 3',
      feeling: 'gripped' as const,
      note: 'SECRET-THOUGHT',
      quote: 'Fear is the mind-killer.',
      quotePage: 12,
    };
    await log().log(bookId, { ...manual(0, 30, 45), notes });
    await flushAll();
    const [stored] = library().sessions.filter(s => s.bookId === bookId);
    expect(stored.notes).toEqual(notes);
    expect(
      JSON.stringify(await me.docJson(circleId, 'p.off1me')),
    ).not.toContain('SECRET-THOUGHT');

    // An edit that leaves the notes out keeps them.
    const kept = stored.notes;
    const { id, startPage, endPage, minutes, endedAt, source } = stored;
    const session = { id, startPage, endPage, minutes, endedAt, source };
    await log().edit(bookId, { ...session, endPage: 35 });
    let after = library().sessions.find(s => s.id === stored.id);
    expect(after).toMatchObject({ endPage: 35, notes: kept });

    // An edit that gives notes replaces them.
    await log().edit(
      bookId,
      { ...session, endPage: 35 },
      {
        ...notes,
        note: 'Changed my mind',
      },
    );
    after = library().sessions.find(s => s.id === stored.id);
    expect(after?.notes.note).toBe('Changed my mind');
  });

  test('Read It Again starts at page 0, here and in the circle, with the first read kept (1.1)', async () => {
    await log().log(bookId, manual(0, 80, 30));
    await library().finish(bookId, { rating: 4, review: null });
    await library().move(bookId, 'reading');
    const book = library().books.find(b => b.id === bookId);
    expect(book).toMatchObject({ status: 'reading', pageSet: 0 });
    expect(library().reads.filter(r => r.bookId === bookId)).toHaveLength(1);
    expect(await own(me, 'off1me')).toMatchObject({
      page: 0,
      sessions: [{ endPage: 80 }],
    });
  });

  test('a session logged as a re-read begins counts from page 0 (1.1)', async () => {
    await log().log(bookId, manual(0, 80, 30));
    await library().finish(bookId, { rating: 4, review: null });
    const finishedAt = library().books.find(b => b.id === bookId)?.finishedAt;
    // What Log reading does on Done: the move, then the session.
    await library().move(bookId, 'reading');
    await new Promise<void>(next => setTimeout(next, 2));
    await log().log(bookId, manual(0, 12, 10));
    expect(pageOf(library().books.find(b => b.id === bookId)!)).toBe(12);
    expect(library().reads.filter(r => r.bookId === bookId)).toEqual([
      expect.objectContaining({ finishedAt, rating: 4 }),
    ]);
  });

  test('a session logged on a finished book leaves it finished (1.1)', async () => {
    await library().finish(bookId, { rating: 4, review: null });
    const before = library().books.find(b => b.id === bookId);
    await log().log(bookId, manual(0, 12, 10));
    expect(library().books.find(b => b.id === bookId)).toEqual(before);
  });

  test('finishing a re-read keeps the first read and its rating', async () => {
    await library().finish(bookId, { rating: 4.5, review: ' First time ' });
    let book = library().books.find(b => b.id === bookId);
    expect(book).toMatchObject({
      status: 'finished',
      rating: 4.5,
      review: 'First time',
    });
    const firstFinish = book?.finishedAt;

    await library().move(bookId, 'reading');
    await library().finish(bookId, { rating: 3, review: null });
    book = library().books.find(b => b.id === bookId);
    expect(book).toMatchObject({ status: 'finished', rating: 3, review: null });
    expect(await listReads(db)).toEqual([
      expect.objectContaining({
        bookId,
        finishedAt: firstFinish,
        stoppedPage: null,
        rating: 4.5,
        review: 'First time',
      }),
    ]);

    // Rating it again changes only this read, and saves no other read.
    await library().finish(bookId, { rating: 3.5, review: 'Better' });
    expect(library().books.find(b => b.id === bookId)).toMatchObject({
      finishedAt: book?.finishedAt,
      rating: 3.5,
    });
    expect(await listReads(db)).toHaveLength(1);
  });

  test('a stopped book keeps why when it moves on', async () => {
    await library().stop(bookId, 'Lost interest');
    expect(library().books.find(b => b.id === bookId)).toMatchObject({
      status: 'dnf',
      dnfReason: 'Lost interest',
    });
    await library().move(bookId, 'want');
    expect(library().books.find(b => b.id === bookId)?.dnfReason).toBeNull();
    expect(await listReads(db)).toEqual([
      expect.objectContaining({ bookId, reason: 'Lost interest' }),
    ]);
  });

  test('a mis-tap off Finished puts the finish back, so the year counts it once', async () => {
    await library().finish(bookId, { rating: 4, review: 'Good' });
    const first = library().books.find(b => b.id === bookId);
    await library().move(bookId, 'want');
    expect(await listReads(db)).toHaveLength(1);
    await library().finish(bookId, { rating: 4, review: 'Good' });
    expect(library().books.find(b => b.id === bookId)).toEqual(first);
    expect(await listReads(db)).toEqual([]);
    expect(library().reads).toEqual([]);
  });

  test('celebrations: a book added, a finish, and the finish that reaches the goal', async () => {
    const kinds: string[] = [];
    const stop = useCelebrate.subscribe(state => kinds.push(state.kind ?? ''));
    const added = await library().addBook({
      title: 'Emma',
      author: 'Jane Austen',
      totalPages: 400,
    });
    if (!added.ok) throw new Error('add failed');
    await library().setGoals({ ...NO_GOALS, books: 2 });
    await library().finish(added.id, { rating: null, review: null });
    await library().finish(bookId, { rating: null, review: null });
    stop();
    expect(kinds).toEqual(['bookAdded', 'finished', 'goal']);
  });

  test('the finish that brings the last new author wanted is celebrated too', async () => {
    const kinds: string[] = [];
    const stop = useCelebrate.subscribe(state => kinds.push(state.kind ?? ''));
    await library().setGoals({ ...NO_GOALS, books: 9, authors: 1 });
    await library().finish(bookId, { rating: null, review: null });
    stop();
    expect(kinds).toEqual(['goal']);
  });

  test('goals are kept on the phone, and can be cleared', async () => {
    expect(library().goals).toEqual(NO_GOALS);
    const goals = { books: 24, authors: 7, days: null, minutes: 30 };
    await library().setGoals(goals);
    // The books goal stays where 1.1 kept it.
    expect(await kvGet(db, 'reading.goal')).toBe('24');
    useLibrary.setState({ goals: NO_GOALS });
    await library().refresh();
    expect(library().goals).toEqual(goals);
    await library().setGoals(NO_GOALS);
    await library().refresh();
    expect(library().goals).toEqual(NO_GOALS);
  });

  test('a book goal from 1.1 is still there', async () => {
    await kvSet(db, 'reading.goal', '18');
    await library().refresh();
    expect(library().goals).toEqual({ ...NO_GOALS, books: 18 });
  });

  test('editing a book keeps its sessions, dates, rating and circle link', async () => {
    await log().log(bookId, manual(0, 60, 45));
    await flushAll();
    await library().finish(bookId, { rating: 4, review: 'Good' });
    const before = library().books.find(b => b.id === bookId)!;
    const sessions = library().sessions.filter(s => s.bookId === bookId);
    const links = library().links;
    const circleDoc = JSON.stringify(await me.docJson(circleId, CIRCLE_DOC));
    expect(circleDoc).toContain('title');

    expect(
      await library().editBook(bookId, {
        title: 'New title',
        author: before.author,
        totalPages: 50,
        binding: null,
      }),
    ).toEqual({ ok: false, errors: ['PAGES_BELOW_REACHED'] });

    const COVER = 'data:image/jpeg;base64,/9j/AAAA';
    await library().editBook(
      bookId,
      {
        title: 'New title',
        author: 'Someone',
        totalPages: 700,
        binding: 'moss',
      },
      COVER,
    );
    const after = library().books.find(b => b.id === bookId)!;
    expect(after).toEqual({
      ...before,
      title: 'New title',
      author: 'Someone',
      totalPages: 700,
      binding: 'moss',
    });
    expect(library().sessions.filter(s => s.bookId === bookId)).toEqual(
      sessions,
    );
    expect(library().links).toEqual(links);
    expect(library().covers[bookId]).toBe(COVER);
    // The circle's own book is left as its admins set it.
    expect(JSON.stringify(await me.docJson(circleId, CIRCLE_DOC))).toBe(
      circleDoc,
    );

    await library().editBook(
      bookId,
      {
        title: 'New title',
        author: 'Someone',
        totalPages: 700,
        binding: 'moss',
      },
      null,
    );
    // Never back to the binding (2026-12-16): with no other cover anywhere, this one stays.
    expect(library().covers[bookId]).toBe(COVER);
  });

  test('importing an export twice adds each book once, and Get covers fills only what is missing', async () => {
    const csv = [
      'Title,Authors,ISBN/UID,Read Status,Date Added,Last Date Read,Dates Read,Star Rating,Review',
      'Piranesi,Susanna Clarke,9781635575637,read,2025/01/01,,"2024/02/01-2024/02/20, 2025/03/01-2025/03/10",4.5,Good',
      'Known Pages,Some One,9780441172719,to-read,2025/01/01,,,,',
      'No Isbn,Some One,,to-read,2025/01/01,,,,',
    ].join('\n');
    const read = readImport(csv, 'Europe/London', Date.now());
    if (!read.ok) throw new Error('read');
    expect(await library().importBooks(read.books)).toEqual({
      added: 3,
      already: 0,
      filled: 0,
    });
    expect(await library().importBooks(read.books)).toEqual({
      added: 0,
      already: 3,
      filled: 0,
    });
    const piranesi = library().books.find(b => b.title === 'Piranesi')!;
    expect(piranesi).toMatchObject({
      status: 'finished',
      rating: 4.5,
      isbn: null,
      importKey: '9781635575637',
    });
    expect(library().reads.filter(r => r.bookId === piranesi.id)).toHaveLength(
      1,
    );

    // One already has its pages and cover: Get covers leaves them alone.
    const known = library().books.find(b => b.title === 'Known Pages')!;
    await library().editBook(
      known.id,
      {
        title: known.title,
        author: known.author,
        totalPages: 321,
        binding: null,
      },
      'data:image/jpeg;base64,/9j/MINE',
    );
    expect(
      library()
        .missingDetails()
        .map(b => b.title),
    ).toEqual(['Piranesi']);

    const findMany = jest.fn(async (isbns: string[]) =>
      Object.fromEntries(
        isbns.map(isbn => [
          isbn,
          { title: 'x', author: 'y', totalPages: 245, coverId: 1 },
        ]),
      ),
    );
    const cover = jest.fn(async () => 'data:image/jpeg;base64,/9j/FOUND');
    setBookLookup({
      online: async () => true,
      findMany,
      cover,
    } as unknown as BookLookup);
    expect(await library().fillDetails()).toEqual({
      filled: 1,
      failed: 0,
      left: 0,
    });
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith(['9781635575637']);
    expect(cover).toHaveBeenCalledWith(1);
    expect(library().books.find(b => b.id === piranesi.id)).toEqual({
      ...piranesi,
      totalPages: 245,
    });
    expect(library().covers[piranesi.id]).toBe(
      'data:image/jpeg;base64,/9j/FOUND',
    );
    expect(library().books.find(b => b.id === known.id)?.totalPages).toBe(321);
    expect(library().covers[known.id]).toBe('data:image/jpeg;base64,/9j/MINE');
    expect(library().missingDetails()).toEqual([]);
  });

  test('a Goodreads export fills books an earlier import gave only titles, and adds none twice', async () => {
    // First the account data download: titles and piles only.
    const shelvings = JSON.stringify([
      { book: 'Piranesi', read_status: 'read', rating: 3 },
      { book: 'Beloved', read_status: 'to-read' },
    ]);
    const first = readImportFiles(
      [{ name: 'shelvings.json', text: shelvings }],
      'Europe/London',
      Date.now(),
    );
    if (!first.ok) throw new Error('read');
    expect(await library().importBooks(first.books)).toMatchObject({
      added: 2,
    });
    const dune = library().books.find(b => b.title === 'Piranesi')!;
    expect(dune.author).toBe('');
    // The rating the reader already has stays: the file's 5 doesn't replace it.
    expect(dune.rating).toBe(3);

    const csv = [
      'Book Id,Title,Author,ISBN,ISBN13,My Rating,Number of Pages,Date Read,Date Added,Exclusive Shelf,My Review',
      '1,Piranesi,Susanna Clarke,"=""""","=""9781635575637""",5,272,2024/03/15,2024/01/02,read,Loved it.',
      '2,Beloved,Toni Morrison,"=""""","=""9781400033416""",0,324,,2024/01/03,to-read,',
      '3,Kindred,Octavia Butler,"=""""","=""9780807083697""",4,264,2024/05/01,2024/01/04,read,',
    ].join('\n');
    const second = readImport(csv, 'Europe/London', Date.now());
    if (!second.ok) throw new Error('read');
    expect(await library().importBooks(second.books)).toEqual({
      added: 1,
      already: 2,
      filled: 2,
    });
    // The two from before, Kindred, and the Dune this library started with.
    expect(library().books).toHaveLength(4);
    const filledDune = library().books.find(b => b.id === dune.id)!;
    expect(filledDune).toMatchObject({
      author: 'Susanna Clarke',
      importKey: '9781635575637',
      totalPages: 272,
      rating: 3,
      review: 'Loved it.',
      status: 'finished',
    });
    expect(filledDune.finishedAt).not.toBeNull();
    expect(library().books.find(b => b.title === 'Beloved')).toMatchObject({
      author: 'Toni Morrison',
      importKey: '9781400033416',
      status: 'want',
      finishedAt: null,
    });
    // Now they have ISBNs, Get covers can look them up.
    expect(
      library()
        .missingDetails()
        .map(b => b.title),
    ).toEqual(expect.arrayContaining(['Piranesi', 'Beloved']));
    // A third time: nothing to add, nothing left to fill.
    expect(await library().importBooks(second.books)).toEqual({
      added: 0,
      already: 3,
      filled: 0,
    });
  });

  test('a book a file gave only the ISBN for gets its title and author from Open Library', async () => {
    const read = readImportFiles(
      [
        {
          name: 'list.txt',
          text: '9780441172719\nKindred by Octavia Butler 9780807083697\n',
        },
      ],
      'Europe/London',
      Date.now(),
    );
    if (!read.ok) throw new Error('read');
    expect(await library().importBooks(read.books)).toEqual({
      added: 2,
      already: 0,
      filled: 0,
    });
    const untitled = library().books.find(
      b => b.title === 'ISBN 9780441172719',
    )!;
    expect(untitled.author).toBe('');
    expect(
      library()
        .missingDetails()
        .map(b => b.id),
    ).toContain(untitled.id);
    const findMany = jest.fn(async (isbns: string[]) =>
      Object.fromEntries(
        isbns.map(isbn => [
          isbn,
          {
            title: 'Dune',
            author: 'Frank Herbert',
            totalPages: null,
            coverId: null,
          },
        ]),
      ),
    );
    setBookLookup({
      online: async () => true,
      findMany,
    } as unknown as BookLookup);
    await library().fillDetails();
    expect(library().books.find(b => b.id === untitled.id)).toMatchObject({
      title: 'Dune',
      author: 'Frank Herbert',
    });
    // A title and author the file gave stay as they are.
    expect(library().books.find(b => b.title === 'Kindred')?.author).toBe(
      'Octavia Butler',
    );
    // Importing the list again adds nothing, though the title has changed.
    expect(await library().importBooks(read.books)).toEqual({
      added: 0,
      already: 2,
      filled: 0,
    });
  });

  test('Get covers stops when Open Library is busy, keeps the rest, and goes on from there', async () => {
    const csv = [
      'Title,Authors,ISBN/UID,Read Status,Date Added,Last Date Read,Dates Read,Star Rating,Review',
      'One,A,9780000000019,to-read,2025/01/01,,,,',
      'Two,A,9780000000026,to-read,2025/01/01,,,,',
      'Three,A,9780000000033,to-read,2025/01/01,,,,',
    ].join('\n');
    const read = readImport(csv, 'Europe/London', Date.now());
    if (!read.ok) throw new Error('read');
    await library().importBooks(read.books);
    const found = (isbns: string[]) =>
      Object.fromEntries(
        isbns.map(isbn => [
          isbn,
          { title: 'x', author: 'y', totalPages: 200, coverId: 1 },
        ]),
      );
    const findMany = jest
      .fn()
      .mockRejectedValueOnce(
        new LookupError('busy', 'Open Library answered 429', 'limit'),
      );
    const cover = jest.fn(async () => 'data:image/jpeg;base64,/9j/FOUND');
    setBookLookup({
      online: async () => true,
      findMany,
      cover,
    } as unknown as BookLookup);
    expect(await library().fillDetails()).toEqual({
      filled: 0,
      failed: 0,
      left: 3,
      stoppedBy: 'busy',
      stoppedBusy: 'limit',
    });
    expect(findMany).toHaveBeenCalledTimes(1);

    findMany.mockReset();
    findMany.mockImplementation(async (isbns: string[]) => found(isbns));
    expect(await library().fillDetails()).toEqual({
      filled: 3,
      failed: 0,
      left: 0,
    });
    // Three books, one request.
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(library().missingDetails()).toEqual([]);
  });

  test('Get covers asks about 20 books to a request (2026-12-16)', async () => {
    // Real ISBN-13s: the twelve digits, then their check digit.
    const isbn13 = (twelve: string) => {
      const sum = [...twelve].reduce(
        (total, d, i) => total + Number(d) * (i % 2 ? 3 : 1),
        0,
      );
      return `${twelve}${(10 - (sum % 10)) % 10}`;
    };
    const rows = Array.from({ length: 45 }, (_, i) => {
      const isbn = isbn13(`97800000${String(i).padStart(4, '0')}`);
      return `Book ${i},A,${isbn},to-read,2025/01/01,,,,`;
    });
    const csv = [
      'Title,Authors,ISBN/UID,Read Status,Date Added,Last Date Read,Dates Read,Star Rating,Review',
      ...rows,
    ].join('\n');
    const read = readImport(csv, 'Europe/London', Date.now());
    if (!read.ok) throw new Error('read');
    await library().importBooks(read.books);
    const findMany = jest.fn(async () => ({}));
    setBookLookup({
      online: async () => true,
      findMany,
    } as unknown as BookLookup);
    await library().fillDetails();
    expect(
      findMany.mock.calls.map(call => (call as unknown[][])[0].length),
    ).toEqual([20, 20, 5]);
  });

  test('the cover run waits for Get covers, then goes on (2026-12-16)', async () => {
    const csv = [
      'Title,Authors,ISBN/UID,Read Status,Date Added,Last Date Read,Dates Read,Star Rating,Review',
      'One,A,9780000000019,to-read,2025/01/01,,,,',
    ].join('\n');
    const read = readImport(csv, 'Europe/London', Date.now());
    if (!read.ok) throw new Error('read');
    await library().importBooks(read.books);
    let answer: (value: Record<string, never>) => void = () => {};
    const findMany = jest
      .fn()
      .mockImplementationOnce(
        () => new Promise<Record<string, never>>(resolve => (answer = resolve)),
      )
      .mockResolvedValue({});
    const coverFor = jest.fn(async () => null);
    setBookLookup({
      online: async () => true,
      findMany,
      coverFor,
    } as unknown as BookLookup);
    const filling = library().fillDetails();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    const covers = library().fetchMissingCovers();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    expect(coverFor).not.toHaveBeenCalled();
    answer({});
    await filling;
    expect((await covers).fetched).toBe(0);
    expect(coverFor).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'One' }),
      { background: true },
    );
  });

  test('a circle that missed a log catches up on the next one', async () => {
    jest
      .spyOn(me, 'listPush')
      .mockRejectedValueOnce(new Error('SessionNotReady'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await log().log(bookId, manual(0, 30, 45));
    expect((await own(me, 'off1me')).sessions).toHaveLength(0);
    await log().log(bookId, manual(30, 50, 20));
    // Both sessions can end in the same millisecond, so their order is not fixed.
    expect(
      (await own(me, 'off1me')).sessions
        .map(s => s.endPage)
        .sort((a, b) => a - b),
    ).toEqual([30, 50]);
  });

  test('the first 0.9 launch adds a 0.8 circle’s book with its sessions, and moves its timer', async () => {
    // A 0.8 phone: sessions in the circle, no library, a timer saved against the circle.
    await log().log(bookId, manual(0, 30, 45));
    await db.execute('DELETE FROM book_links');
    await db.execute('DELETE FROM books');
    await db.execute('DELETE FROM book_sessions');
    await db.execute("DELETE FROM kv WHERE k = 'library_imported'");
    await db.execute('INSERT INTO kv (k, v) VALUES (?, ?)', [
      KV_TIMER,
      JSON.stringify({ circleId, runningSince: null, accumulatedMs: 60_000 }),
    ]);
    attachLog();
    await library().refresh();
    await log().restoreTimer();
    expect(log().timer).toBeNull();

    expect(await importCircleBooks()).toEqual([circleId]);
    const [book] = library().books;
    expect(book).toMatchObject({ title: 'Dune', totalPages: 600 });
    expect(library().sessions.map(s => s.endPage)).toEqual([30]);
    expect(log().timer).toMatchObject({
      bookId: book.id,
      accumulatedMs: 60_000,
    });
    // Only once.
    expect(await importCircleBooks()).toEqual([]);
  });

  test('a circle joined in 0.9 adds nothing until you start reading', async () => {
    peer.on('connection_request', e => peer.acceptConnection(e.from, 'Bo'));
    await useCircle.getState().invite('off1peer');
    await flushAll();
    await viewFrom(peer, peerDb);
    await importCircleBooks();
    expect(library().books).toEqual([]);
  });

  test('leaving a circle keeps the book but drops the link', async () => {
    peer.on('connection_request', e => peer.acceptConnection(e.from, 'Bo'));
    await useCircle.getState().invite('off1peer');
    await flushAll();
    await useCircle.getState().setRole('off1peer', 'admin');
    await useCircle.getState().leave();
    expect(library().books).toHaveLength(1);
    expect(library().links).toEqual([]);
  });
});

describe('several books in a circle', () => {
  const second = {
    title: 'Emma',
    author: 'Jane Austen',
    totalPages: 400,
    startDate: '2026-11-01',
    targetFinish: '2026-12-31',
  };

  test('an admin adds a book; its logs go to their own collections and its own leaderboard', async () => {
    const added = await useCircle.getState().addBook(second);
    if (!added.ok) throw new Error('add failed');
    expect(useCircle.getState().books.map(b => b.book.title)).toEqual([
      'Dune',
      'Emma',
    ]);
    expect(useCircle.getState().bookId).toBe(added.id);

    const emma = useCircle.getState().books[1];
    const libraryBook = await useLibrary
      .getState()
      .readCircleBook(circleId, emma);
    await log().log(libraryBook, manual(0, 100, 60));
    const doc = await me.docJson(circleId, 'p.off1me');
    expect(memberLogFromDoc(doc, added.id).page).toBe(100);
    expect(memberLogFromDoc(doc).page).toBe(0);

    await useStats.getState().refresh();
    expect(useStats.getState().mine?.currentPage).toBe(100);
    useCircle.getState().selectBook('main');
    await useStats.getState().refresh();
    expect(useStats.getState().mine?.currentPage).toBe(0);
  });

  test('reading a circle book you have on Want to read puts it on Reading now, with its dates kept', async () => {
    const added = await useCircle.getState().addBook(second);
    if (!added.ok) throw new Error('add failed');
    const mine = await useLibrary.getState().addBook({
      title: 'emma ',
      author: 'Jane Austen',
      totalPages: 400,
      status: 'want',
    });
    if (!mine.ok) throw new Error('add failed');
    const emma = useCircle.getState().books[1];
    const linked = await useLibrary
      .getState()
      .readCircleBook(circleId, emma, mine.id);
    expect(linked).toBe(mine.id);
    expect(
      useLibrary.getState().books.find(b => b.id === mine.id),
    ).toMatchObject({ status: 'reading', addedAt: expect.any(Number) });
    expect(
      useLibrary
        .getState()
        .books.filter(b => b.title.trim().toLowerCase() === 'emma'),
    ).toHaveLength(1);
  });

  test("starting a circle book brings the circle's cover with it, but never over your own", async () => {
    useAppearance.setState({ internet: 'never' });
    const added = await useCircle.getState().addBook(second);
    if (!added.ok) throw new Error('add failed');
    await putCircleCover(db, circleId, added.id, {
      isbn: 'cover:9',
      image: 'data:image/jpeg;base64,CIRCLE',
    });
    const emma = useCircle.getState().books[1];
    const fresh = await useLibrary.getState().readCircleBook(circleId, emma);
    expect(useLibrary.getState().covers[fresh]).toBe(
      'data:image/jpeg;base64,CIRCLE',
    );

    const mine = await useLibrary.getState().addBook({
      title: 'Middlemarch',
      author: 'George Eliot',
      totalPages: 880,
      status: 'want',
    });
    if (!mine.ok) throw new Error('add failed');
    await putCover(db, mine.id, 'data:image/jpeg;base64,MINE');
    await useLibrary.getState().refresh();
    await useLibrary.getState().readCircleBook(circleId, emma, mine.id);
    expect(useLibrary.getState().covers[mine.id]).toBe(
      'data:image/jpeg;base64,MINE',
    );
  });

  test('a circle book you logged in but that is missing from Log joins Reading now, once, with its sessions', async () => {
    const added = await useCircle.getState().addBook(second);
    if (!added.ok) throw new Error('add failed');
    const emma = useCircle.getState().books[1];
    const libraryBook = await useLibrary
      .getState()
      .readCircleBook(circleId, emma);
    await log().log(libraryBook, manual(0, 80, 40));
    await flushAll();
    // Lost from the library, as on an older phone: the circle still holds the log.
    await db.execute('DELETE FROM book_links WHERE circle_book_id = ?', [
      added.id,
    ]);
    await db.execute('DELETE FROM book_sessions WHERE book_id = ?', [
      libraryBook,
    ]);
    await db.execute('DELETE FROM books WHERE id = ?', [libraryBook]);
    await useLibrary.getState().refresh();
    expect(useLibrary.getState().books.some(b => b.title === 'Emma')).toBe(
      false,
    );

    expect(await adoptCircleReading()).toBe(1);
    const back = useLibrary.getState().books.find(b => b.title === 'Emma');
    expect(back).toMatchObject({ status: 'reading', totalPages: 400 });
    expect(
      useLibrary
        .getState()
        .sessions.filter(s => s.bookId === back?.id)
        .map(s => s.endPage),
    ).toEqual([80]);
    expect(await adoptCircleReading()).toBe(0);
  });

  test('a circle book you never read stays out of Log', async () => {
    const added = await useCircle.getState().addBook(second);
    if (!added.ok) throw new Error('add failed');
    expect(await adoptCircleReading()).toBe(0);
    expect(useLibrary.getState().books.some(b => b.title === 'Emma')).toBe(
      false,
    );
  });

  test('a member cannot add a book', async () => {
    peer.on('connection_request', e => peer.acceptConnection(e.from, 'Bo'));
    await useCircle.getState().invite('off1peer');
    await flushAll();
    await viewFrom(peer, peerDb);
    await expect(useCircle.getState().addBook(second)).rejects.toMatchObject({
      code: 'NOT_ADMIN',
    });
  });

  test('an admin edits a book: its logs and when it was added stay, everywhere', async () => {
    const added = await useCircle.getState().addBook(second);
    if (!added.ok) throw new Error('add failed');
    const emma = useCircle.getState().books[1];
    const libraryBook = await useLibrary
      .getState()
      .readCircleBook(circleId, emma);
    await log().log(libraryBook, manual(0, 120, 60));

    expect(
      await useCircle.getState().editBook(added.id, {
        ...second,
        title: 'Emma (annotated)',
        isbn: '0441172717',
        totalPages: 420,
        binding: 'plum',
      }),
    ).toEqual({ ok: true });
    const edited = useCircle.getState().books[1];
    expect(edited).toEqual({
      id: added.id,
      book: {
        ...emma.book,
        title: 'Emma (annotated)',
        isbn: '9780441172719',
        totalPages: 420,
      },
      binding: 'plum',
      addedAt: emma.addedAt,
    });
    const doc = await me.docJson(circleId, 'p.off1me');
    expect(memberLogFromDoc(doc, added.id).page).toBe(120);
    expect(memberLogFromDoc(doc, added.id).sessions).toHaveLength(1);
  });

  test("an edit can't make a book shorter than someone's furthest page", async () => {
    await log().log(bookId, manual(0, 300, 60));
    const main = useCircle.getState().books[0];
    const input = { ...main.book, totalPages: 250 };
    expect(await useCircle.getState().editBook('main', input)).toEqual({
      ok: false,
      errors: ['PAGES_BELOW_LOGGED'],
    });
    expect(useCircle.getState().books[0].book.totalPages).toBe(600);
  });

  test('editing the main book keeps it where 0.8 phones read it', async () => {
    const main = useCircle.getState().books[0];
    await useCircle.getState().editBook('main', {
      ...main.book,
      targetFinish: '2027-01-15',
      binding: 'plum',
    });
    const meta = await me.docJson(circleId, CIRCLE_DOC);
    expect(useCircle.getState().books[0]).toMatchObject({
      id: 'main',
      book: { ...main.book, targetFinish: '2027-01-15' },
      binding: 'plum',
    });
    expect(JSON.stringify(meta)).toContain('2027-01-15');
  });

  test('a member cannot edit a book', async () => {
    peer.on('connection_request', e => peer.acceptConnection(e.from, 'Bo'));
    await useCircle.getState().invite('off1peer');
    await flushAll();
    await viewFrom(peer, peerDb);
    const main = useCircle.getState().books[0];
    await expect(
      useCircle.getState().editBook('main', { ...main.book, title: 'Mine' }),
    ).rejects.toMatchObject({ code: 'NOT_ADMIN' });
  });

  test('covers come on their own unless Internet is Never: ISBN, else title and author, else your own copy; dropped on leave', async () => {
    const find = jest.fn(async (isbn: string) => ({
      title: 'Found',
      author: 'Someone',
      pages: null,
      coverId: 1,
      cover: `data:image/jpeg;base64,${isbn}`,
    }));
    const coverFor = jest.fn(
      async (book: { title: string; isbn: string | null }) =>
        `data:image/jpeg;base64,${book.isbn ?? book.title}`,
    );
    setBookLookup({
      online: async () => true,
      find,
      coverFor,
    } as unknown as BookLookup);

    // Never: nothing is sent, and nothing shows but what this phone has.
    useAppearance.setState({ internet: 'never' });
    const added = await useCircle
      .getState()
      .addBook({ ...second, isbn: '9780441172719' });
    if (!added.ok) throw new Error('add failed');
    await flushAll();
    expect(find).not.toHaveBeenCalled();
    expect(coverFor).not.toHaveBeenCalled();
    expect(useCircle.getState().covers).toEqual({});

    // Ask each time (the default): fetched with no question (2026-12-05).
    useAppearance.setState({ internet: 'ask' });
    await useCircle.getState().load(circleId);
    await flushAll();
    // Nobody waits on these: they go at the background pace, one lookup each (2026-12-16).
    expect(coverFor).toHaveBeenCalledWith(
      { isbn: '9780441172719', title: second.title, author: second.author },
      { background: true },
    );
    expect(find).not.toHaveBeenCalled();
    // The main book has no ISBN: its title and author find it.
    expect(coverFor).toHaveBeenCalledWith(
      {
        isbn: null,
        title: 'Dune',
        author: 'Frank Herbert',
      },
      { background: true },
    );
    expect(useCircle.getState().covers).toEqual({
      main: 'data:image/jpeg;base64,Dune',
      [added.id]: 'data:image/jpeg;base64,9780441172719',
    });
    expect(useCircle.getState().coversWanted).toEqual([]);

    // A new ISBN fetches its cover on the next load, and replaces the old one.
    await useCircle
      .getState()
      .editBook(added.id, { ...second, isbn: '9780593098233' });
    await flushAll();
    expect(useCircle.getState().covers[added.id]).toBe(
      'data:image/jpeg;base64,9780593098233',
    );

    // No ISBN: the book is found by its title and author instead, and keeps a cover.
    await useCircle.getState().editBook(added.id, second);
    await flushAll();
    expect(useCircle.getState().covers[added.id]).toBe(
      `data:image/jpeg;base64,${second.title}`,
    );

    // Leaving drops every cover of the circle.
    peer.on('connection_request', e => peer.acceptConnection(e.from, 'Bo'));
    await useCircle.getState().invite('off1peer');
    await flushAll();
    await useCircle.getState().setRole('off1peer', 'admin');
    expect(await useCircle.getState().leave()).toBe(true);
    expect(await listCircleCovers(db, circleId)).toEqual({});
  });

  test("your own copy's cover needs no request; an unreachable Open Library marks nothing", async () => {
    const coverFor = jest.fn();
    setBookLookup({
      online: async () => true,
      coverFor,
    } as unknown as BookLookup);
    // Start with no circle covers and no fetch on load.
    useAppearance.setState({ internet: 'never' });
    await flushAll();
    await db.execute('DELETE FROM circle_covers');
    await useCircle.getState().load(circleId);
    await flushAll();
    expect(useCircle.getState().covers).toEqual({});

    // Your library copy's cover shows in the circle, with no request, even with Never.
    await putCover(db, bookId, 'data:image/jpeg;base64,/9j/MINE');
    await useLibrary.getState().refresh();
    expect(await useCircle.getState().fetchCovers()).toBe(true);
    expect(coverFor).not.toHaveBeenCalled();
    expect(useCircle.getState().covers.main).toBe(
      'data:image/jpeg;base64,/9j/MINE',
    );

    // A second book: Open Library unreachable, then reachable.
    const added = await useCircle.getState().addBook(second);
    if (!added.ok) throw new Error('add failed');
    await flushAll();
    useAppearance.setState({ internet: 'ask' });
    coverFor
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValue('data:image/jpeg;base64,LATER');
    expect(await useCircle.getState().fetchCovers()).toBe(false);
    expect(useCircle.getState().covers[added.id]).toBeUndefined();
    expect(await useCircle.getState().fetchCovers()).toBe(true);
    expect(useCircle.getState().covers[added.id]).toBe(
      'data:image/jpeg;base64,LATER',
    );
  });

  test('a circle cover dresses the library book on its binding at once (2026-12-16)', async () => {
    useAppearance.setState({ internet: 'ask' });
    setBookLookup({
      online: async () => true,
      coverFor: async () => 'data:image/jpeg;base64,/9j/CIRCLE',
    } as unknown as BookLookup);
    await db.execute('DELETE FROM circle_covers');
    await db.execute('DELETE FROM book_covers');
    await useLibrary.getState().refresh();
    expect(useLibrary.getState().covers[bookId]).toBeUndefined();
    await useCircle.getState().fetchCovers();
    expect(useLibrary.getState().covers[bookId]).toBe(
      'data:image/jpeg;base64,/9j/CIRCLE',
    );
  });

  test('a circle book too slow to look up goes on to the next (2026-12-16)', async () => {
    useAppearance.setState({ internet: 'ask' });
    await db.execute('DELETE FROM circle_covers');
    await db.execute('DELETE FROM book_covers');
    await useLibrary.getState().refresh();
    const added = await useCircle.getState().addBook(second);
    if (!added.ok) throw new Error('add failed');
    await flushAll();
    await db.execute('DELETE FROM circle_covers');
    const coverFor = jest.fn(async (book: { title: string }) => {
      if (book.title === 'Dune') throw new LookupError('timeout', 'Aborted');
      return 'data:image/jpeg;base64,/9j/EMMA';
    });
    setBookLookup({
      online: async () => true,
      coverFor,
    } as unknown as BookLookup);
    expect(await useCircle.getState().fetchCovers()).toBe(false);
    expect(coverFor).toHaveBeenCalledTimes(2);
    expect(useCircle.getState().covers[added.id]).toBe(
      'data:image/jpeg;base64,/9j/EMMA',
    );
  });

  test('covers over the mesh: a member who joins later gets the cover from a member nearby, with Internet Never', async () => {
    useAppearance.setState({ internet: 'never' });
    const lookupCalls = jest.fn();
    setBookLookup({
      online: async () => true,
      coverFor: lookupCalls,
      find: lookupCalls,
      cover: lookupCalls,
    } as unknown as BookLookup);
    await putCover(db, bookId, 'data:image/jpeg;base64,/9j/ADMIN');
    await useLibrary.getState().refresh();
    await useCircle.getState().fetchCovers();
    await flushAll();
    const holds = await me.docJson(circleId, 'p.off1me');
    expect(JSON.stringify(holds)).toContain('coverHolds');

    peer.on('connection_request', e => peer.acceptConnection(e.from, 'Bo'));
    await useCircle.getState().invite('off1peer');
    await flushAll();
    await viewFrom(peer, peerDb);
    attachCircle();
    await useCircle.getState().fetchCovers();
    await until(() => useCircle.getState().covers.main !== undefined);
    expect(useCircle.getState().covers.main).toBe(
      'data:image/jpeg;base64,/9j/ADMIN',
    );
    expect(lookupCalls).not.toHaveBeenCalled();
    // The joiner now holds it too, for the next member.
    await flushAll();
    const peerHolds = await peer.docJson(circleId, 'p.off1peer');
    expect(JSON.stringify(peerHolds)).toContain('coverHolds');
  });

  test('covers over the mesh: with nobody able to hand it over, Open Library fills in unless Never', async () => {
    useAppearance.setState({ internet: 'never' });
    setBookLookup({
      online: async () => true,
      coverFor: async () => 'data:image/jpeg;base64,/9j/OPENLIB',
      find: async () => null,
      cover: async () => null,
    } as unknown as BookLookup);
    await putCover(db, bookId, 'data:image/jpeg;base64,/9j/ADMIN');
    await useLibrary.getState().refresh();
    await useCircle.getState().fetchCovers();
    peer.on('connection_request', e => peer.acceptConnection(e.from, 'Bo'));
    await useCircle.getState().invite('off1peer');
    await flushAll();
    // The admin goes out of range before the joiner asks.
    network.partition(['off1me'], ['off1peer']);
    await viewFrom(peer, peerDb);
    attachCircle();
    await flushAll();
    expect(useCircle.getState().covers.main).toBeUndefined();
    useAppearance.setState({ internet: 'ask' });
    await useCircle.getState().fetchCovers();
    await useCircle.getState().fetchCovers();
    await until(() => useCircle.getState().covers.main !== undefined);
    expect(useCircle.getState().covers.main).toBe(
      'data:image/jpeg;base64,/9j/OPENLIB',
    );
  });

  test('the book needs a title, an author, pages and a schedule', async () => {
    expect(
      await useCircle
        .getState()
        .addBook({ ...second, title: '', totalPages: 0 }),
    ).toEqual({ ok: false, errors: ['TITLE_REQUIRED', 'PAGES_NOT_POSITIVE'] });
  });
});
