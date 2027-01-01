// SPDX-License-Identifier: AGPL-3.0-or-later
import { BACK_PAGE } from '../../src/domain/pagePlace';
import { NO_GOALS } from '../../src/domain/goals';
import { listBloom } from '../../src/data/bloom';
import { getCopy, listCopies } from '../../src/data/bookCopies';
import { bookLookup, setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import type { Db } from '../../src/data/schema';
import { memberLogFromDoc } from '../../src/domain/memberDoc';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { useAppearance } from '../../src/stores/appearance';
import { useBloom } from '../../src/stores/bloom';
import { useBookCopies } from '../../src/stores/bookCopies';
import {
  addDemo,
  demoAdded,
  KV_DEMO_MADE,
  removeDemo,
  useDemo,
} from '../../src/stores/demo';
import {
  circlesOfBook,
  readingPainting,
} from '../../src/features/log/bookCircles';
import { PICKS_CATALOG } from '../../src/domain/picksCatalog';
import { DEMO_COPY, DEMO_GOALS } from '../../src/domain/demo';
import { OLD_DEMO_BOOKS, OLD_DEMO_CAME_FROM } from '../../src/domain/oldDemo';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import { useBookPages } from '../../src/stores/bookPages';
import { useCelebrate } from '../../src/stores/celebrate';
import { pagesOfBook, putPage } from '../../src/data/bookPages';
import { doubledBooks } from '../../src/domain/circleBooks';
import { bookPage } from '../../src/domain/library';
import { kvGet, kvSet } from '../../src/data/kv';
import { DEMO_CRASH } from '../../src/domain/feedback';
import { KV_CRASH_REPORT } from '../../src/stores/crashReport';
import { parseDraft } from '../../src/domain/logDraft';
import { KV_LOG_DRAFT } from '../../src/stores/logDraft';
import { useLogPage } from '../../src/stores/logPage';
import { listWords } from '../../src/data/words';
import { savedQuotes, savedThoughts } from '../../src/domain/sessionNotes';
import { useLog } from '../../src/stores/log';
import { FakeNotifier } from '../../src/notify/FakeNotifier';
import { inbox, listBlocked } from '../../src/data/direct';
import { listLoans } from '../../src/data/loans';
import { listFriends } from '../../src/data/friends';
import { friendState } from '../../src/domain/friends';
import { useEvents } from '../../src/stores/events';
import { useIdentity } from '../../src/stores/identity';
import { useLists } from '../../src/stores/lists';
import { useWords } from '../../src/stores/words';
import { useDoubles } from '../../src/stores/doubles';
import { useQuotes } from '../../src/stores/quotes';
import { useCircle } from '../../src/stores/circle';
import { stopCoverRetries, useLibrary } from '../../src/stores/library';
import { usePeople } from '../../src/stores/people';
import { printedSizeOf } from '../../src/stores/printedSizes';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let me: FakeMeshService;

const realLookup = bookLookup();
const { internet } = useAppearance.getState();
afterEach(() => {
  // One test looks covers up: nothing of it, or of its retries, outlives it.
  setBookLookup(realLookup);
  useAppearance.setState({ internet });
  stopCoverRetries();
});

beforeEach(async () => {
  db = await migratedMemoryDb();
  me = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh: me, db: Promise.resolve(db) });
  // Its circles' books want covers too: no test asks the real Open Library for them.
  setBookLookup({ ...realLookup, online: async () => false });
  attachCircles();
  useCircles.setState({
    circles: [],
    activeCircleId: null,
    requests: [],
    alarms: {},
  });
  useIdentity.setState({ name: 'Ada' });
  usePeople.getState().reset();
  useLibrary.getState().forget();
  useLists.getState().reset();
  useLog.setState({ timer: null });
  useLogPage.setState({ open: null, minimized: false });
  useDemo.setState({ phase: 'unknown', progress: 0 });
  await me.startSync();
});

const ART = {
  front: 'data:demo-front',
  spine: 'data:demo-spine',
  back: 'data:demo-back',
  page: 'data:demo-page',
};
const add = (over: { lookups?: boolean } = {}) =>
  addDemo({ paint: async () => ART, ...over });

const library = () => useLibrary.getState();
const book = (title: string) => library().books.find(b => b.title === title);
const names = () =>
  useCircles
    .getState()
    .circles.map(c => c.name)
    .sort();
/** The first book, not its double. */
const pride = () =>
  library().books.find(b => b.title === 'Pride and Prejudice' && b.isbn)!;
const prides = () =>
  library().books.filter(b => b.title === 'Pride and Prejudice');

test('a few books, one on every shelf, and two circles', async () => {
  expect(await demoAdded()).toBe(false);
  await add();
  expect(
    library()
      .books.map(b => `${b.title}: ${b.status}`)
      .sort(),
  ).toEqual([
    'Children of Dune: want',
    'Circe: finished',
    'Frankenstein: want',
    'Pride and Prejudice: reading',
    'Pride and Prejudice: want',
    'The Lorax: want',
    'The Remains of the Day: reading',
    'The Very Hungry Caterpillar: want',
    'Ulysses: dnf',
  ]);
  expect(book('Circe')).toMatchObject({ rating: 4.5, owned: true });
  expect(book('Ulysses')!.dnfReason).toBeTruthy();
  expect(book('Frankenstein')).toMatchObject({ totalPages: 0, owned: true });
  expect(printedSizeOf(book('The Lorax')!.id)?.height).toBe(29);
  expect(library().goals).toEqual(DEMO_GOALS);
  expect(names()).toEqual(['Sunday Classics', 'Thursday Chats']);
  expect(useLists.getState().lists).toHaveLength(1);

  await add();
  expect(library().books).toHaveLength(9);
  expect(names()).toHaveLength(2);
});

test('the first book has reading, a page moved back, quotes, words and a story to its copy', async () => {
  await add();
  const { id } = pride();
  expect(library().selectedId).toBe(id);
  const own = library().sessions.filter(s => s.bookId === id);
  expect(own).toHaveLength(17);
  expect(bookPage(pride(), own)).toBe(341);
  // More than a list first shows.
  const kept = useQuotes.getState().quotes.filter(q => q.bookId === id);
  expect(savedQuotes(own, kept).length).toBeGreaterThan(3);
  expect(savedThoughts(own).length).toBeGreaterThan(3);
  expect((await listWords(db)).length).toBeGreaterThan(3);
  expect(await getCopy(db, id)).toMatchObject({
    front: ART.front,
    spine: ART.spine,
    back: ART.back,
    ...DEMO_COPY,
  });
  expect((await pagesOfBook(db, id)).map(p => [p.page, p.kind])).toEqual([
    [0, 'written'],
    [5, 'printed'],
    [8, 'photo'],
    [58, 'written'],
    [171, 'written'],
    [280, 'written'],
    [BACK_PAGE, 'written'],
  ]);
  // A page and a quote still being written.
  expect((await pagesOfBook(db, id)).filter(p => p.draft)).toHaveLength(1);
  expect(useQuotes.getState().drafts).toHaveLength(1);
  expect(pride().olWork).toBe(
    PICKS_CATALOG.find(p => p.title === 'Pride and Prejudice')!.workId,
  );
});

test('without its pictures the rest of the demo is still added', async () => {
  await addDemo({
    paint: async () => {
      throw new Error('no canvas');
    },
  });
  expect(library().books).toHaveLength(9);
  expect((await getCopy(db, pride().id))?.spine).toBeNull();
  expect((await pagesOfBook(db, pride().id)).map(p => p.kind)).toEqual([
    'written',
    'printed',
    'written',
    'written',
    'written',
    'written',
  ]);
  await removeDemo();
  expect(library().books).toEqual([]);
});

test('its circle reads the book from the shelf, with one after it, a meetup and a shared quote', async () => {
  await add();
  const circle = useCircles
    .getState()
    .circles.find(c => c.name === 'Sunday Classics')!;
  expect(circle.books.map(b => b.title)).toEqual([
    'Pride and Prejudice',
    'Persuasion',
  ]);
  expect(library().links).toEqual([
    { bookId: pride().id, circleId: circle.id, circleBookId: 'main' },
  ]);
  expect(
    readingPainting(
      circlesOfBook(library().links, [circle], library().selectedId!),
    ),
  ).not.toBeNull();
  const log = memberLogFromDoc(await me.docJson(circle.id, 'p.off1me'));
  expect(log.page).toBe(341);
  await useEvents.getState().refresh(circle.id);
  // One of your own, and one somebody else plans, which is news.
  expect(
    useEvents.getState().byCircle[circle.id]!.events.map(e => e.hostAddress),
  ).toEqual(['off1me', 'demo1wren']);
  await useCircle.getState().load(circle.id);
  expect(useCircle.getState().shared.some(c => c.kind === 'quote')).toBe(true);
  // Wren suggests a book, which waits for the reader, its admin.
  expect(useCircle.getState().suggestions).toMatchObject([
    { by: 'demo1wren', name: 'Wren', state: 'waiting' },
  ]);
});

test('the same book is there twice, to merge', async () => {
  await add();
  const { books, links } = library();
  const loans = await listLoans(db);
  const onLoan = new Set(
    loans.filter(l => l.state !== 'returned').map(l => l.bookId),
  );
  expect(doubledBooks(books, { links, onLoan, kept: new Set() })).toHaveLength(
    1,
  );
});

test('few messages, some unread, and people for every filter', async () => {
  usePeople.setState({ rememberNearby: false });
  await add();
  const { rows } = await db.execute('SELECT COUNT(*) AS n FROM messages');
  expect(Number(rows[0]!.n)).toBe(8);
  const boxes = await inbox(db, 'off1me');
  expect(boxes.find(r => r.id === 'demo1wren')).toMatchObject({ unread: 1 });
  expect(boxes.find(r => r.id === 'demo1marlow')).toMatchObject({ unread: 0 });
  for (const { id } of useCircles.getState().circles)
    expect(boxes.find(r => r.id === id)).toMatchObject({ unread: 1 });
  await usePeople.getState().refresh();
  const { people } = usePeople.getState();
  expect(people).toHaveLength(6);
  expect(people.some(p => p.lastMessage !== null)).toBe(true);
  expect(people.some(p => p.lastNear !== null && p.name === null)).toBe(true);
  const jonah = (await listFriends(db)).find(f => f.address === 'demo1jonah')!;
  expect(friendState(jonah, Date.now())).toBe('lapsed');
  expect(await listBlocked(db)).toEqual(['demo1nearby7k2q']);
});

test('what went with its loans is there, with a page a friend left and two picks', async () => {
  await addDemo();
  const count = async (sql: string) =>
    Number((await db.execute(`SELECT COUNT(*) AS n FROM ${sql}`)).rows[0]?.n);
  expect(await count("loan_files WHERE way = 'in' AND done = 1")).toBe(3);
  // Two pages of the book coming back wait for a yes.
  expect(await count("loan_files WHERE way = 'in' AND done = 0")).toBe(2);
  expect(await count("loan_files WHERE way = 'out' AND done = 0")).toBe(1);
  expect(await count('book_pages WHERE left_loan IS NOT NULL')).toBe(1);
  expect(await count('book_picks')).toBe(2);
});

test('it lends and borrows', async () => {
  await add();
  const loans = await listLoans(db);
  expect(loans).toHaveLength(6);
  for (const { id, bookId } of loans)
    if (id !== 'demo-loan-offer')
      expect(library().books.some(b => b.id === bookId)).toBe(true);
});

test('it earns no Bloom, then or at the next launch, and celebrates nothing', async () => {
  await library().refresh();
  const before = useBloom.getState().balance;
  const { count } = useCelebrate.getState();
  await add();
  expect(useCelebrate.getState().count).toBe(count);
  // The next launch: back-pay for circles you made, and milestones your reads have passed.
  await library().refresh();
  await useBloom.getState().refresh();
  expect(useBloom.getState().balance).toBe(before);
  const paid = (await listBloom(db)).filter(r => r.amount !== 0);
  expect(paid.map(r => r.kind).sort()).toEqual(['gift', 'welcome']);
  // Its photographed copy is settled at 0, for good.
  expect((await listBloom(db)).map(r => [r.key, r.amount])).toContainEqual([
    `photos:${pride().id}`,
    0,
  ]);
});

test('a reading session waits on the dial, and never over your own', async () => {
  await add();
  const draft = parseDraft(await kvGet(db, KV_LOG_DRAFT));
  expect(draft).toMatchObject({ bookId: pride().id, startPage: 341 });
  expect(useLog.getState().timer).toMatchObject({ runningSince: null });
  expect(useLogPage.getState()).toMatchObject({ minimized: true });
  await removeDemo();
  expect(useLog.getState().timer).toBeNull();
  const mine = { ...draft!, thought: 'My own' };
  await kvSet(db, KV_LOG_DRAFT, JSON.stringify(mine));
  await add();
  expect(parseDraft(await kvGet(db, KV_LOG_DRAFT))?.thought).toBe('My own');
});

test('your own copy of one of its books is left alone', async () => {
  const mine = await library().addBook({
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    totalPages: 400,
  });
  if (!mine.ok) throw new Error('add failed');
  await add();
  expect(library().sessions.some(s => s.bookId === mine.id)).toBe(false);
  expect(library().links.some(l => l.bookId === mine.id)).toBe(false);
  await removeDemo();
  expect(library().books.map(b => b.id)).toEqual([mine.id]);
});

describe('covers, in the background', () => {
  const lookup = (over: object = {}) =>
    setBookLookup({
      online: async () => true,
      cover: async (id: number) => `data:edition-${id}`,
      coverFor: async () => 'data:found',
      coverByIsbn: async () => 'data:printed',
      details: async () => null,
      find: async () => null,
      findMany: async () => ({}),
      editions: async () => [{ editionKey: 'OL1M', coverId: 5, year: 2021 }],
      ...over,
    } as unknown as BookLookup);
  const settle = () => new Promise<void>(done => setTimeout(done, 60));
  beforeEach(() => useAppearance.setState({ internet: 'always' }));

  test('the demo is in before any cover comes; then every book gets one', async () => {
    let answer = (_: string) => {};
    lookup({
      coverByIsbn: () =>
        new Promise<string>(done => {
          answer = done;
        }),
    });
    await add({ lookups: true });
    expect(useDemo.getState().phase).toBe('added');
    expect(library().covers[pride().id]).toBe(ART.front);
    await settle();
    lookup();
    answer('data:printed');
    await settle();
    // It wears a printed edition's, and its copy keeps its own: the round button shows.
    expect(library().covers[pride().id]).toBe('data:printed');
    expect((await getCopy(db, pride().id))?.front).toBe(ART.front);
    for (const b of library().books)
      expect([b.title, library().covers[b.id]]).toEqual([
        b.title,
        expect.any(String),
      ]);
    await removeDemo();
    expect(library().books).toEqual([]);
    expect(await listCopies(db)).toEqual([]);
  });

  test('a cover that comes after the demo was removed changes nothing', async () => {
    let answer = (_: string) => {};
    lookup({
      coverByIsbn: () =>
        new Promise<string>(done => {
          answer = done;
        }),
    });
    await add({ lookups: true });
    await settle();
    await removeDemo();
    answer('data:printed');
    await settle();
    expect(library().books).toEqual([]);
    expect(library().covers).toEqual({});
  });
});

describe('removing it', () => {
  /** Every row the reader could see, without the ledger, whose demo rows pay nothing. */
  const TABLES = [
    'rooms',
    'messages',
    'books',
    'book_sessions',
    'book_links',
    'book_reads',
    'book_words',
    'book_quotes',
    'book_pages',
    'book_copies',
    'lists',
    'list_books',
    'people',
    'friends',
    'blocked_peers',
    'direct_reads',
    'chat_reads',
    'circle_shared',
    'loans',
  ];
  const snapshot = async () => {
    const all: Record<string, unknown> = {};
    for (const table of TABLES)
      all[table] = (await db.execute(`SELECT * FROM ${table}`)).rows;
    return JSON.parse(JSON.stringify(all));
  };

  /** A phone with its own life: a copy of a demo book, a circle, a list, a friend, a goal. */
  async function ownThings() {
    const mine = await library().addBook({
      title: 'Circe',
      author: 'Madeline Miller',
      totalPages: 393,
      status: 'reading',
    });
    if (!mine.ok) throw new Error('add failed');
    await useLog.getState().log(mine.id, {
      startPage: 0,
      endPage: 20,
      minutes: 30,
      source: 'manual',
    });
    const list = await useLists.getState().create('Summer reads');
    await useLists.getState().add(list!, mine.id);
    const circle = await useCircles.getState().createCircle({
      name: 'Sunday Classics',
      title: 'Emma',
      author: 'Jane Austen',
      totalPages: 400,
      startDate: '2026-12-01',
      targetFinish: '2026-12-31',
    });
    if (!circle.ok) throw new Error('circle failed');
    await library().addPicks(['Horror'], 'spread');
    await library().setGoals({ ...NO_GOALS, books: 12 });
    return mine.id;
  }

  test('adding then removing leaves everything of yours as it was', async () => {
    await ownThings();
    const before = await snapshot();
    const { balance } = useBloom.getState();
    await add();
    expect(library().goals.books).toBe(12);
    expect(useDemo.getState().phase).toBe('added');
    await removeDemo();
    expect(await snapshot()).toEqual(before);
    expect(library().goals.books).toBe(12);
    expect(useBloom.getState().balance).toBe(balance);
    expect(await demoAdded()).toBe(false);
    expect(useDemo.getState().phase).toBe('none');
    expect(useLog.getState().timer).toBeNull();
    expect(useLogPage.getState().open).toBeNull();
  });

  test('the goal the demo set goes, and one you changed since stays', async () => {
    await library().refresh();
    await add();
    expect(library().goals).toEqual(DEMO_GOALS);
    await removeDemo();
    expect(library().goals).toEqual(NO_GOALS);
    await add();
    await library().setGoals({ ...DEMO_GOALS, books: 30 });
    await removeDemo();
    expect(library().goals).toEqual({ ...NO_GOALS, books: 30 });
  });

  test('no launch brings a removed circle back, and the demo can be added again', async () => {
    await add();
    await removeDemo();
    expect(await me.listCircles()).toHaveLength(2);
    // The next launch: the mesh comes up and its circles are looked through.
    useIdentity.setState({ address: null });
    useIdentity.setState({ address: 'off1me' });
    await new Promise<void>(done => setTimeout(done, 20));
    expect(names()).toEqual([]);

    await add();
    expect(names()).toHaveLength(2);
    expect(library().books).toHaveLength(9);
  });

  test('a demo book you joined an edition into is yours, and stays', async () => {
    await add();
    const { id } = pride();
    await library().joinEditions([
      { bookId: id, isbn: '9780340960196', pages: 604 },
    ]);
    await removeDemo();
    expect(library().books.map(b => b.id)).toContain(id);
  });

  test('the double goes with the demo, merged or not', async () => {
    await add();
    const [a, b] = prides();
    await useDoubles.getState().merge(a!.id, b!.id);
    expect(prides()).toHaveLength(1);
    await removeDemo();
    expect(library().books).toEqual([]);
    expect(library().sessions).toEqual([]);
  });

  test('nothing the demo wrote is left behind', async () => {
    await add();
    await removeDemo();
    for (const table of TABLES.filter(t => t !== 'rooms'))
      expect([
        table,
        (await db.execute(`SELECT * FROM ${table}`)).rows,
      ]).toEqual([table, []]);
    expect(useQuotes.getState().quotes).toEqual([]);
  });

  test('a demo page you drew on is yours, and stays', async () => {
    await add();
    const page = (await pagesOfBook(db, pride().id)).find(p => p.page === 280)!;
    await putPage(db, {
      ...page,
      drawing: [
        ...page.drawing,
        { tool: 'pen', colour: 'red', points: [10, 10, 40, 40] },
      ],
    });
    await removeDemo();
    expect((await pagesOfBook(db, page.bookId)).map(p => p.id)).toEqual([
      page.id,
    ]);
  });

  test('a demo book you read keeps your reading, without the made-up part', async () => {
    await add();
    const { id } = pride();
    await useLog.getState().log(id, {
      startPage: 341,
      endPage: 360,
      minutes: 40,
      source: 'manual',
    });
    await library().finish(book('Circe')!.id, {
      rating: 3,
      review: book('Circe')!.review,
    });
    await removeDemo();
    expect(
      library()
        .books.map(b => b.title)
        .sort(),
    ).toEqual(['Circe', 'Pride and Prejudice']);
    expect(library().sessions.map(s => [s.bookId, s.endPage])).toEqual([
      [id, 360],
    ]);
    expect(book('Circe')).toMatchObject({ rating: 3, review: null });
    expect(bookPage(pride(), [])).toBe(0);
    expect(await listWords(db)).toEqual([]);
    expect(await pagesOfBook(db, id)).toEqual([]);
    // Still owned, with a cover, so its copy has one: it stays a 3D book.
    expect(await getCopy(db, id)).toMatchObject({
      front: 'data:demo-front',
      frontSource: 'guess',
      spine: null,
      back: null,
      cameFrom: null,
      condition: null,
    });
  });

  test('merged and then read, it keeps your reading alone', async () => {
    await add();
    const [a, b] = prides();
    const kept = await useDoubles.getState().merge(a!.id, b!.id);
    await useLog.getState().log(kept, {
      startPage: 341,
      endPage: 350,
      minutes: 10,
      source: 'manual',
    });
    await removeDemo();
    expect(library().books.map(copy => copy.id)).toEqual([kept]);
    expect(library().sessions.map(s => s.endPage)).toEqual([350]);
  });

  test.each<[string, (id: string) => Promise<unknown>, () => Promise<unknown>]>(
    [
      [
        'a quote you kept',
        id => useQuotes.getState().add(id, { text: 'Mine', page: 1 }, 432),
        async () => useQuotes.getState().quotes.map(q => q.text),
      ],
      [
        'a word you kept',
        id =>
          useWords
            .getState()
            .add(id, { word: 'Mine', meaning: null, page: 20 }, 432),
        async () => (await listWords(db)).map(w => w.word),
      ],
      [
        'a page you added',
        id =>
          useBookPages
            .getState()
            .add(id, { page: 9, kind: 'written', text: 'Mine' }),
        async () => (await pagesOfBook(db, pride().id)).map(p => p.text),
      ],
      [
        'a demo page you wrote on',
        async id => {
          const [page] = await pagesOfBook(db, id);
          await useBookPages.getState().load(id);
          await useBookPages.getState().change(page!, { text: 'Mine' });
        },
        async () => (await pagesOfBook(db, pride().id)).map(p => p.text),
      ],
      [
        'where you say it came from',
        id => useBookCopies.getState().setStory(id, { cameFrom: 'Mine' }),
        async () => [(await getCopy(db, pride().id))?.cameFrom],
      ],
      [
        'a side you photographed',
        id => useBookCopies.getState().setSide(id, 'spine', 'Mine'),
        async () => [(await getCopy(db, pride().id))?.spine],
      ],
    ],
  )('%s keeps its book, and only yours stays on it', async (_, use, yours) => {
    await add();
    const { id } = pride();
    await use(id);
    await removeDemo();
    expect(library().books.map(b => b.id)).toEqual([id]);
    expect(library().sessions).toEqual([]);
    expect(await yours()).toEqual(['Mine']);
  });

  test('a reading session of your own under way on a demo book is kept', async () => {
    await add();
    const { id } = pride();
    useLog.setState({
      timer: { bookId: id, runningSince: Date.now(), accumulatedMs: 0 },
    });
    await removeDemo();
    expect(library().books.map(b => b.id)).toEqual([id]);
    expect(useLog.getState().timer?.bookId).toBe(id);
  });

  test('a circle a real person joined stays, with its book, without the made-up people', async () => {
    await add();
    const circle = useCircles
      .getState()
      .circles.find(c => c.name === 'Sunday Classics')!;
    const info = me.circleInfo.bind(me);
    jest.spyOn(me, 'circleInfo').mockImplementation(async id => {
      const found = await info(id);
      return found && id === circle.id
        ? { ...found, members: [...found.members, 'off1friend'] }
        : found;
    });
    await removeDemo();
    expect(names()).toEqual(['Sunday Classics']);
    expect(library().books.map(b => b.title)).toEqual(['Pride and Prejudice']);
    expect(library().sessions).toHaveLength(17);
    const { rows } = await db.execute('SELECT sender FROM messages');
    expect(rows.filter(r => String(r.sender).startsWith('demo1'))).toEqual([]);
  });

  test('a list you put a book of yours on stays, and so does the demo book you listed', async () => {
    await add();
    const mine = await useLists.getState().create('Favourites');
    await useLists.getState().add(mine!, book('Ulysses')!.id);
    const own = await library().addBook({
      title: 'Emma',
      author: 'Jane Austen',
      totalPages: 400,
    });
    if (!own.ok) throw new Error('add failed');
    const summer = useLists
      .getState()
      .lists.find(l => l.name === 'Summer reads')!;
    await useLists.getState().add(summer.id, own.id);
    await removeDemo();
    expect(
      useLists
        .getState()
        .lists.map(l => l.name)
        .sort(),
    ).toEqual(['Favourites', 'Summer reads']);
    expect(
      library()
        .books.map(b => b.title)
        .sort(),
    ).toEqual(['Emma', 'Ulysses']);
    expect(book('Ulysses')).toMatchObject({ dnfReason: null });
  });

  describe('a demo from before 1.2', () => {
    /** Its books, as 1.1 made them. */
    async function addOldBooks(
      write: (text: string) => string = text => text,
    ): Promise<string[]> {
      const ids: string[] = [];
      for (const old of OLD_DEMO_BOOKS) {
        const added = await library().addBook({
          title: old.title,
          author: old.author,
          totalPages: old.pages[0]!,
          status: old.status === 'want' ? 'want' : 'reading',
        });
        if (!added.ok) throw new Error('add failed');
        ids.push(added.id);
        for (const [startPage, endPage, minutes, notes] of old.sessions ?? [])
          await useLog.getState().log(added.id, {
            startPage,
            endPage,
            minutes,
            source: 'manual',
            notes: {
              ...NO_NOTES,
              ...notes,
              note: notes?.note ? write(notes.note) : null,
              quote: notes?.quote ? write(notes.quote) : null,
            },
          });
        if (old.status === 'finished')
          await library().finish(added.id, {
            rating: old.rating!,
            review: write(old.review!),
          });
        if (old.status === 'dnf')
          await library().stop(added.id, write(old.reason!));
      }
      await useBookCopies.getState().setStory(book('Pride and Prejudice')!.id, {
        cameFrom: OLD_DEMO_CAME_FROM,
        condition: 'read',
      });
      return ids;
    }

    test('goes by its record, and leaves what you added', async () => {
      const mine = await ownThings();
      const before = await snapshot();
      const ids = await addOldBooks();
      await kvSet(
        db,
        KV_DEMO_MADE,
        JSON.stringify({ circles: [], books: ids, list: null, goal: false }),
      );
      const hobbit = book('The Hobbit')!;
      await useQuotes.getState().add(hobbit.id, { text: 'Mine', page: 1 }, 300);
      await removeDemo();
      expect(library().books.map(b => b.id)).toContain(mine);
      expect(book('The Hobbit')).toMatchObject({ rating: null, review: null });
      expect(library().sessions.some(s => s.bookId === hobbit.id)).toBe(false);
      await library().remove(hobbit.id);
      expect(await snapshot()).toEqual(before);
    });

    test('goes when its apostrophes are curly, as they were until 1.2', async () => {
      const curly = (text: string) => text.replace(/'/g, '’');
      const before = await snapshot();
      const ran = Date.now();
      await addOldBooks(curly);
      await kvSet(db, 'demo_added', String(ran));
      await removeDemo();
      expect(await snapshot()).toEqual(before);
    });

    test('goes without a record too, by when it was added', async () => {
      const mine = await ownThings();
      // Yours is from long before the demo ran.
      await db.execute('UPDATE books SET added_at = added_at - 90000000');
      await db.execute('UPDATE rooms SET joined_at = joined_at - 90000000');
      await db.execute('UPDATE lists SET created_at = created_at - 90000000');
      await library().refresh();
      const before = await snapshot();
      const ran = Date.now();
      await addOldBooks();
      await kvSet(db, 'demo_added', String(ran));
      await useDemo.getState().load();
      expect(useDemo.getState().phase).toBe('added');
      await removeDemo();
      expect(await snapshot()).toEqual(before);
      expect(library().books.some(b => b.id === mine)).toBe(true);
      expect(await demoAdded()).toBe(false);
    });

    test('takes its sample crash report with it, never a real one', async () => {
      const record = JSON.stringify({
        circles: [],
        books: [],
        list: null,
        goal: false,
      });
      for (const [report, after] of [
        [DEMO_CRASH, null],
        ['a real one', 'a real one'],
      ] as const) {
        await kvSet(db, KV_DEMO_MADE, record);
        await kvSet(db, KV_CRASH_REPORT, report);
        await removeDemo();
        expect(await kvGet(db, KV_CRASH_REPORT)).toBe(after);
      }
    });
  });

  test('a run that fails midway can be removed, then added whole', async () => {
    const create = me.createCircle.bind(me);
    let made = 0;
    const spy = jest
      .spyOn(me, 'createCircle')
      .mockImplementation(async name => {
        if (++made === 2) throw new Error('sync stopped');
        return create(name);
      });
    await expect(add()).rejects.toThrow('sync stopped');
    expect(useDemo.getState().phase).toBe('added');
    spy.mockRestore();
    await removeDemo();
    expect(names()).toEqual([]);
    expect(library().books).toEqual([]);
    await add();
    expect(names()).toHaveLength(2);
  });

  test('a run stopped among its books leaves none, and offers Add again', async () => {
    const execute = db.execute.bind(db);
    const spy = jest
      .spyOn(db, 'execute')
      .mockImplementation((sql, params) =>
        sql.includes('INTO book_words')
          ? Promise.reject(new Error('no room'))
          : execute(sql, params),
      );
    await expect(add()).rejects.toThrow('no room');
    spy.mockRestore();
    expect(useDemo.getState().phase).toBe('none');
    for (const table of [
      'books',
      'book_sessions',
      'book_quotes',
      'book_covers',
    ])
      expect((await db.execute(`SELECT * FROM ${table}`)).rows).toEqual([]);
    await add();
    expect(names()).toHaveLength(2);
  });

  test('the bar only rises, and ends full, adding and removing', async () => {
    for (const run of [add, removeDemo]) {
      const seen: number[] = [];
      const stop = useDemo.subscribe(state => seen.push(state.progress));
      await run();
      stop();
      expect(seen).toEqual([...seen].sort((a, b) => a - b));
      expect(seen[seen.length - 1]).toBe(1);
      expect(new Set(seen).size).toBeGreaterThan(6);
    }
  });

  describe('with notifications', () => {
    let notifier: FakeNotifier;
    beforeEach(() => {
      notifier = new FakeNotifier();
      configureServices({ mesh: me, db: Promise.resolve(db), notifier });
    });

    test('one of each kind, a few seconds apart, gone with the demo', async () => {
      const now = Date.now();
      await add();
      const demo = [...notifier.scheduled.values()].filter(d =>
        d.id.startsWith('demo:'),
      );
      expect(demo.every(d => d.at > now)).toBe(true);
      expect(new Set(demo.map(d => d.at)).size).toBe(demo.length);
      expect(demo.map(d => d.id)).toEqual([
        'demo:message',
        'demo:friend',
        'demo:meetup',
        'demo:reading',
      ]);
      await removeDemo();
      expect(
        [...notifier.scheduled.keys()].filter(id => id.startsWith('demo:')),
      ).toEqual([]);
    });

    test('timed from the end of a slow run, since a phone refuses a past time', async () => {
      const real = Date.now;
      const create = me.createCircle.bind(me);
      let late = 0;
      jest.spyOn(Date, 'now').mockImplementation(() => real() + late);
      // The covers took two minutes.
      jest.spyOn(me, 'createCircle').mockImplementation(async name => {
        late = 120_000;
        return create(name);
      });
      const schedule = notifier.replaceScheduled.bind(notifier);
      jest
        .spyOn(notifier, 'replaceScheduled')
        .mockImplementation(async (prefix, next) => {
          if (next.some(n => n.at <= Date.now()))
            throw new Error('in the past');
          return schedule(prefix, next);
        });
      await add();
      expect(
        [...notifier.scheduled.keys()].filter(id => id.startsWith('demo:')),
      ).toHaveLength(4);
      jest.restoreAllMocks();
    });

    test('a phone that can’t schedule them still gets the rest', async () => {
      jest
        .spyOn(notifier, 'replaceScheduled')
        .mockRejectedValue(new Error('refused'));
      await add();
      expect(useDemo.getState().phase).toBe('added');
      jest.restoreAllMocks();
    });

    test('not allowed yet, the demo asks nothing and adds the rest', async () => {
      notifier.state = 'denied';
      await add();
      expect(notifier.scheduled.size).toBe(0);
      expect(useDemo.getState().phase).toBe('added');
      expect(names()).toHaveLength(2);
    });
  });
});
