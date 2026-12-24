// SPDX-License-Identifier: AGPL-3.0-or-later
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
import { DEMO_COPY, demoLibrary } from '../../src/domain/demo';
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
  await me.start();
});

test('adds five circles (one for chat only), Dune with a week of logs and a meetup, once', async () => {
  expect(await demoAdded()).toBe(false);
  await addDemo();

  const circles = useCircles.getState().circles;
  expect(circles.map(c => c.name).sort()).toEqual([
    'Arrakis Readers',
    'Hail Mary Crew',
    'Night Owls',
    'Sunday Classics',
    'Thursday Chats',
  ]);
  const dune = circles.find(c => c.name === 'Arrakis Readers')!;
  const log = memberLogFromDoc(await me.docJson(dune.id, 'p.off1me'));
  expect(log.sessions).toHaveLength(7);
  expect(log.page).toBe(197);
  await useEvents.getState().refresh(dune.id);
  expect(JSON.stringify(useEvents.getState())).toContain('Book One: Dune');

  expect(dune.books.map(b => b.title)).toEqual([
    'Dune',
    'Dune Messiah',
    'Children of Dune',
  ]);

  // The library has a book on every pile, with ratings, a reason and notes, and a goal.
  const library = useLibrary.getState();
  const byTitle = (title: string) =>
    library.books.find(b => b.title === title)!;
  expect(byTitle('The Hobbit')).toMatchObject({
    status: 'finished',
    rating: 4.5,
  });
  expect(byTitle('Ulysses').status).toBe('dnf');
  expect(byTitle('Piranesi').status).toBe('want');
  expect(byTitle('Project Hail Mary')).toMatchObject({
    status: 'reading',
    isbn: '9780593135204',
  });
  expect(library.goal).toBe(24);
  expect(
    library.sessions.some(
      s => s.bookId === byTitle('Project Hail Mary').id && s.notes?.quote,
    ),
  ).toBe(true);

  // 0.11.0: scanned books are owned, a circle wears a painting, one is chat only, a list exists,
  // and Arrakis Readers has a quote shared with it.
  expect(byTitle('Project Hail Mary').owned).toBe(true);
  const made = useCircles.getState().circles;
  expect(made.some(c => c.background !== null)).toBe(true);
  expect(made.find(c => c.name === 'Thursday Chats')?.books).toEqual([]);
  expect(useLists.getState().lists.length).toBeGreaterThan(0);
  const arrakis = made.find(c => c.name === 'Arrakis Readers')!;
  await useCircle.getState().load(arrakis.id);
  expect(useCircle.getState().shared.some(c => c.kind === 'quote')).toBe(true);

  expect(await demoAdded()).toBe(true);
  await addDemo();
  expect(useCircles.getState().circles).toHaveLength(5);
});

test('fills People for every filter, even when phones nearby are not remembered', async () => {
  usePeople.setState({ rememberNearby: false });
  await addDemo();
  await usePeople.getState().refresh();
  const people = usePeople.getState().people;
  expect(people.length).toBeGreaterThanOrEqual(6);
  expect(people.some(p => p.lastMessage !== null)).toBe(true);
  expect(people.some(p => p.lastNear !== null && p.name === null)).toBe(true);
  expect(people.some(p => p.name === 'Chani')).toBe(true);
});

test('the demo earns no Bloom, then or at the next launch', async () => {
  await useLibrary.getState().refresh();
  const before = useBloom.getState().balance;
  expect(before).toBe(50);
  await addDemo();
  // The next launch: back-pay for circles you made, and milestones your reads have passed.
  await useLibrary.getState().refresh();
  await useBloom.getState().refresh();
  expect(useBloom.getState().balance).toBe(before);
  const paid = (await listBloom(db)).filter(r => r.amount !== 0);
  expect(paid.map(r => r.kind)).toEqual(['welcome']);
});

test('the demo adds its messages', async () => {
  await addDemo();
  const rows = await inbox(db, 'off1me');
  const circleId = (name: string) =>
    useCircles.getState().circles.find(c => c.name === name)!.id;
  expect(rows.find(r => r.id === 'demo1wren')).toMatchObject({ unread: 2 });
  expect(rows.find(r => r.id === circleId('Arrakis Readers'))).toMatchObject({
    unread: 3,
  });
  expect(rows.find(r => r.id === circleId('Night Owls'))).toMatchObject({
    last: null,
  });
  expect(rows.filter(r => r.id === 'demo1wren')).toHaveLength(1);
  const counts = await db.execute(
    "SELECT COUNT(*) AS n FROM messages WHERE peer = 'demo1wren'",
  );
  expect(Number(counts.rows[0].n)).toBe(8);
  const stilgar = (await listFriends(db)).find(
    f => f.address === 'demo1stilgar',
  )!;
  expect(friendState(stilgar, Date.now())).toBe('lapsed');
  // One unread conversation is older than every read one, so unread-first shows.
  const firstRead = rows.findIndex(r => r.unread === 0);
  const older = rows.findIndex(r => r.id === 'demo1elinor');
  expect(older).toBeLessThan(firstRead);
  expect(rows[older].ts!).toBeLessThan(
    Math.min(...rows.filter(r => r.unread === 0 && r.ts).map(r => r.ts!)),
  );
  expect(await listBlocked(db)).toEqual(['demo1nearby3m9x']);
});

const hailMary = () => {
  const { books, sessions } = useLibrary.getState();
  const book = books.find(b => b.title === 'Project Hail Mary')!;
  return {
    book,
    sessions: sessions.filter(s => s.bookId === book.id),
  };
};

test('Project Hail Mary has more words, quotes and notes than a list first shows', async () => {
  await addDemo();
  const { book, sessions } = hailMary();
  expect(savedQuotes(sessions, []).length).toBeGreaterThan(3);
  expect(savedThoughts(sessions).length).toBeGreaterThan(3);
  const words = (await listWords(db)).filter(w => w.bookId === book.id);
  expect(words.length).toBeGreaterThan(3);
});

test('the demo lends and borrows', async () => {
  await addDemo();
  const loans = await listLoans(db);
  expect(loans).toHaveLength(6);
  const books = useLibrary.getState().books;
  const circe = books.find(b => b.title === 'Circe')!;
  expect(circe.owned).toBe(true);
  expect(loans.find(l => l.id === 'demo-loan-circe')?.bookId).toBe(circe.id);
  const borrowed = loans.find(l => l.id === 'demo-loan-borrowed')!;
  expect(books.find(b => b.id === borrowed.bookId)).toMatchObject({
    title: 'The Remains of the Day',
    status: 'reading',
  });
});

test('the demo leaves a reading session waiting on the dial, once, and never over your own', async () => {
  await addDemo();
  const draft = parseDraft(await kvGet(db, KV_LOG_DRAFT));
  const book = useLibrary
    .getState()
    .books.find(b => b.title === 'Project Hail Mary')!;
  expect(draft).toMatchObject({ bookId: book.id, tab: 'notes' });
  expect(draft!.endPage).toBeGreaterThan(draft!.startPage);
  expect(useLog.getState().timer).toMatchObject({
    bookId: book.id,
    runningSince: null,
  });
  expect(useLogPage.getState()).toMatchObject({ minimized: true });
  expect(useLogPage.getState().open?.bookId).toBe(book.id);

  // A phone with its own session waiting keeps it.
  await removeDemo();
  const mine = { ...draft!, thought: 'My own' };
  await kvSet(db, KV_LOG_DRAFT, JSON.stringify(mine));
  await addDemo();
  expect(parseDraft(await kvGet(db, KV_LOG_DRAFT))?.thought).toBe('My own');
});

test('the demo’s books show their Open Library ID in Edit book (2026-12-16)', async () => {
  await addDemo();
  const inCatalog = (title: string) =>
    PICKS_CATALOG.find(p => p.title.toLowerCase() === title.toLowerCase());
  const demoTitles = new Set(demoLibrary(Date.now()).map(b => b.title));
  const books = () =>
    useLibrary
      .getState()
      .books.filter(b => demoTitles.has(b.title) && inCatalog(b.title));
  expect(books().length).toBeGreaterThan(0);
  for (const book of books())
    expect(book.olWork).toBe(inCatalog(book.title)!.workId);
});

test('a demo circle reads a book already on the shelf, which stays there once (1.1)', async () => {
  await addDemo();
  const copies = () =>
    useLibrary.getState().books.filter(b => b.title === 'Project Hail Mary');
  const crews = () =>
    useCircles.getState().circles.filter(c => c.name === 'Hail Mary Crew');
  expect(copies()).toHaveLength(1);
  expect(useLibrary.getState().links).toContainEqual({
    bookId: copies()[0]!.id,
    circleId: crews()[0]!.id,
    circleBookId: 'main',
  });
});

test('demo reading never lands on your own copy of a demo book (1.1)', async () => {
  const mine = await useLibrary.getState().addBook({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 896,
  });
  if (!mine.ok) throw new Error('add failed');
  await addDemo();
  expect(
    useLibrary.getState().sessions.filter(s => s.bookId === mine.id),
  ).toEqual([]);
});

test('the demo has a book whose page was moved back, with its sessions kept, once (1.1)', async () => {
  await addDemo();
  const state = () => {
    const { books, sessions } = useLibrary.getState();
    const book = books.find(b => b.title === 'Pride and Prejudice')!;
    const own = sessions.filter(s => s.bookId === book.id);
    return { page: bookPage(book, own), ends: own.map(s => s.endPage).sort() };
  };
  expect(state()).toEqual({ page: 42, ends: [30, 42, 55] });
});

test('the demo has a book with weeks of timed reading (1.1)', async () => {
  await addDemo();
  const janes = () =>
    useLibrary.getState().books.filter(b => b.title === 'Jane Eyre');
  expect(janes()).toHaveLength(1);
  const own = () =>
    useLibrary.getState().sessions.filter(s => s.bookId === janes()[0]!.id);
  expect(own()).toHaveLength(16);
  expect(own().every(s => s.source === 'timer')).toBe(true);
});

test('your own Jane Eyre gets no made-up reading (1.1)', async () => {
  const mine = await useLibrary.getState().addBook({
    title: 'Jane Eyre',
    author: 'Charlotte Brontë',
    totalPages: 500,
  });
  if (!mine.ok) throw new Error('add failed');
  await addDemo();
  const { books, sessions } = useLibrary.getState();
  expect(books.filter(b => b.title === 'Jane Eyre')).toHaveLength(1);
  expect(sessions.filter(s => s.bookId === mine.id)).toEqual([]);
});

test('Shelf opens on a demo book with its circle’s painting behind it (1.1)', async () => {
  await addDemo();
  const { books, links, selectedId } = useLibrary.getState();
  const { circles } = useCircles.getState();
  expect(books.find(b => b.id === selectedId)?.status).toBe('reading');
  expect(
    readingPainting(circlesOfBook(links, circles, selectedId!)),
  ).not.toBeNull();
  // The next launch opens on the book whose reading session waits: it has one too.
  const waiting = useLog.getState().timer!.bookId;
  expect(
    readingPainting(circlesOfBook(links, circles, waiting)),
  ).not.toBeNull();
});

const twice = () =>
  useLibrary
    .getState()
    .books.filter(b => b.title === 'The Left Hand of Darkness');

test('the demo has a book on the shelf twice, to merge (1.1)', async () => {
  await addDemo();
  expect(twice()).toHaveLength(2);
  const [first, second] = twice();
  expect(first!.totalPages).not.toBe(second!.totalPages);
  const { books, links, sessions } = useLibrary.getState();
  expect(
    doubledBooks(books, { links, onLoan: new Set(), kept: new Set() }),
  ).toHaveLength(1);
  // The one typed in has reading of its own; the other is the circle's.
  const typed = twice().find(b => !links.some(l => l.bookId === b.id))!;
  expect(sessions.some(s => s.bookId === typed.id)).toBe(true);
  await addDemo();
  expect(twice()).toHaveLength(2);
});

test('with your own copy on the shelf, the demo adds no third one (1.1)', async () => {
  const mine = await useLibrary.getState().addBook({
    title: 'The Left Hand of Darkness',
    author: 'Ursula K. Le Guin',
    totalPages: 304,
  });
  if (!mine.ok) throw new Error('add failed');
  await addDemo();
  expect(twice().length).toBeLessThanOrEqual(2);
  expect(
    useLibrary.getState().sessions.filter(s => s.bookId === mine.id),
  ).toEqual([]);
  await removeDemo();
  expect(twice().map(b => b.id)).toEqual([mine.id]);
});

describe('the one button (1.1)', () => {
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
  const library = () => useLibrary.getState();
  const book = (title: string) => library().books.find(b => b.title === title);
  const names = () => useCircles.getState().circles.map(c => c.name);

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
      name: 'Night Owls',
      title: 'Emma',
      author: 'Jane Austen',
      totalPages: 400,
      startDate: '2026-12-01',
      targetFinish: '2026-12-31',
    });
    if (!circle.ok) throw new Error('circle failed');
    await library().addPicks(['Horror']);
    await library().setGoal(12);
    return mine.id;
  }

  test('adding then removing leaves everything of yours as it was', async () => {
    await ownThings();
    const before = await snapshot();
    const { balance } = useBloom.getState();
    await addDemo();
    expect(library().goal).toBe(12);
    expect(useDemo.getState().phase).toBe('added');
    await removeDemo();
    expect(await snapshot()).toEqual(before);
    expect(library().goal).toBe(12);
    expect(useBloom.getState().balance).toBe(balance);
    expect(await demoAdded()).toBe(false);
    expect(useDemo.getState().phase).toBe('none');
    expect(useLog.getState().timer).toBeNull();
    expect(useLogPage.getState().open).toBeNull();
  });

  test('the goal the demo set goes, and one you changed since stays', async () => {
    await library().refresh();
    await addDemo();
    expect(library().goal).toBe(24);
    await removeDemo();
    expect(library().goal).toBeNull();
    await addDemo();
    await library().setGoal(30);
    await removeDemo();
    expect(library().goal).toBe(30);
  });

  test('no launch brings a removed circle back, and the demo can be added again', async () => {
    await addDemo();
    await removeDemo();
    expect(await me.listCircles()).toHaveLength(5);
    // The next launch: the mesh comes up and its circles are looked through.
    useIdentity.setState({ address: null });
    useIdentity.setState({ address: 'off1me' });
    await new Promise<void>(done => setTimeout(done, 20));
    expect(names()).toEqual([]);

    await addDemo();
    expect(names()).toHaveLength(5);
    expect(library().books.filter(b => b.title === 'Dune')).toHaveLength(1);
  });

  test('the doubled book goes with the demo, merged or not, and comes back with it', async () => {
    await addDemo();
    const [a, b] = twice();
    await useDoubles.getState().merge(a!.id, b!.id);
    expect(twice()).toHaveLength(1);
    await removeDemo();
    expect(library().books).toEqual([]);

    await addDemo();
    expect(twice()).toHaveLength(2);
    await removeDemo();
    expect(library().books).toEqual([]);
    expect(library().sessions).toEqual([]);
  });

  test('a merged demo book you read stays, with your reading alone', async () => {
    await addDemo();
    const [a, b] = twice();
    const kept = await useDoubles.getState().merge(a!.id, b!.id);
    await useLog.getState().log(kept, {
      startPage: 24,
      endPage: 60,
      minutes: 50,
      source: 'manual',
    });
    await removeDemo();
    expect(twice().map(copy => copy.id)).toEqual([kept]);
    expect(library().sessions.map(s => s.endPage)).toEqual([60]);
  });

  test('quotes kept from scanned pages, and a book with no page count (1.1)', async () => {
    await addDemo();
    const pride = book('Pride and Prejudice')!;
    expect(pride.owned).toBe(true);
    await useQuotes.getState().load();
    const kept = useQuotes.getState().quotes.filter(q => q.bookId === pride.id);
    expect(kept.map(q => q.page).sort()).toEqual([3, 4, null]);
    // One runs over two paragraphs, as a scanned passage can (1.2).
    expect(kept.find(q => q.page === 4)!.text.split('\n')).toHaveLength(2);
    expect(book('Frankenstein')).toMatchObject({
      totalPages: 0,
      owned: true,
      status: 'want',
    });
    await removeDemo();
    expect(library().books).toEqual([]);
    await useQuotes.getState().load();
    expect(useQuotes.getState().quotes).toEqual([]);
  });

  test('your copy has a story, and another owned book wears another cover (1.2)', async () => {
    const cover = jest.fn(async (id: number) => `data:edition-${id}`);
    setBookLookup({
      online: async () => true,
      cover,
      coverFor: async () => 'data:own',
      coverByIsbn: async () => 'data:own',
      details: async () => null,
      find: async () => null,
      findMany: async () => ({}),
      editions: async () => [{ editionKey: 'OL1M', coverId: 5, year: 2021 }],
    } as unknown as BookLookup);
    useAppearance.setState({ internet: 'always' });
    await addDemo({ lookups: true });
    const pride = book('Pride and Prejudice')!;
    expect(await getCopy(db, pride.id)).toMatchObject({
      cameFrom: DEMO_COPY.cameFrom,
      condition: 'read',
    });
    const mary = book('Project Hail Mary')!;
    expect(library().covers[mary.id]).toBe('data:edition-5');
    expect((await getCopy(db, mary.id))?.front).toBe('data:own');
    await removeDemo();
    expect(library().books).toEqual([]);
    expect(await listCopies(db)).toEqual([]);
  });

  test('a demo book whose copy you wrote about stays, without the made-up story', async () => {
    await addDemo();
    const mary = book('Project Hail Mary')!;
    await useBookCopies.getState().setStory(mary.id, { cameFrom: 'My gift' });
    await removeDemo();
    expect(library().books.map(b => b.id)).toEqual([mary.id]);
    expect((await getCopy(db, mary.id))?.cameFrom).toBe('My gift');
  });

  test('a demo book you kept a quote from stays, with the quote', async () => {
    await addDemo();
    const pride = book('Pride and Prejudice')!;
    await useQuotes
      .getState()
      .add(pride.id, { text: 'It is a truth', page: 1 }, 432);
    await removeDemo();
    expect(library().books.map(b => b.id)).toEqual([pride.id]);
    await useQuotes.getState().load();
    expect(useQuotes.getState().quotes.map(q => q.text)).toEqual([
      'It is a truth',
    ]);
  });

  test('a demo book you read keeps your reading, without the made-up part', async () => {
    await addDemo();
    const hobbit = book('The Hobbit')!;
    const hail = book('Project Hail Mary')!;
    const pride = book('Pride and Prejudice')!;
    await library().finish(hobbit.id, { rating: 3, review: hobbit.review });
    await useLog.getState().log(hail.id, {
      startPage: 155,
      endPage: 200,
      minutes: 40,
      source: 'manual',
    });
    await useWords
      .getState()
      .add(pride.id, { word: 'entail', meaning: null, page: 20 }, 432);
    await removeDemo();

    expect(
      library()
        .books.map(b => b.title)
        .sort(),
    ).toEqual(['Pride and Prejudice', 'Project Hail Mary', 'The Hobbit']);
    expect(book('The Hobbit')).toMatchObject({ rating: 3, review: null });
    expect(library().sessions.map(s => [s.bookId, s.endPage])).toEqual([
      [hail.id, 200],
    ]);
    expect((await listWords(db)).map(w => w.word)).toEqual(['entail']);
    expect(bookPage(book('Pride and Prejudice')!, [])).toBe(0);
  });

  test('a reading session of your own under way on a demo book is kept', async () => {
    await addDemo();
    const jane = book('Jane Eyre')!;
    useLog.setState({
      timer: { bookId: jane.id, runningSince: Date.now(), accumulatedMs: 0 },
    });
    await removeDemo();
    expect(book('Jane Eyre')).toBeTruthy();
    expect(useLog.getState().timer?.bookId).toBe(jane.id);
  });

  test('a circle a real person joined stays, with its book, without the made-up people', async () => {
    await addDemo();
    const dune = useCircles
      .getState()
      .circles.find(c => c.name === 'Arrakis Readers')!;
    const info = me.circleInfo.bind(me);
    jest.spyOn(me, 'circleInfo').mockImplementation(async id => {
      const found = await info(id);
      return found && id === dune.id
        ? { ...found, members: [...found.members, 'off1friend'] }
        : found;
    });
    await removeDemo();
    expect(names()).toEqual(['Arrakis Readers']);
    expect(library().books.map(b => b.title)).toEqual(['Dune']);
    expect(library().sessions).toHaveLength(7);
    const { rows } = await db.execute('SELECT sender FROM messages');
    expect(rows.filter(r => String(r.sender).startsWith('demo1'))).toEqual([]);
  });

  test('a list you put a book of yours on stays, and so does the demo book you listed', async () => {
    await addDemo();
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

  test('a demo from before 1.1, which kept no record, goes too, and your own copy stays', async () => {
    const mine = await ownThings();
    // Yours is from long before the demo ran.
    await db.execute('UPDATE books SET added_at = added_at - 90000000');
    await db.execute('UPDATE rooms SET joined_at = joined_at - 90000000');
    await db.execute('UPDATE lists SET created_at = created_at - 90000000');
    await library().refresh();
    const before = await snapshot();
    const ran = Date.now();
    await addDemo();
    await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_MADE]);
    expect(await demoAdded()).toBe(false);
    await kvSet(db, 'demo_added', String(ran));
    useDemo.setState({ phase: 'unknown' });
    await useDemo.getState().load();
    expect(useDemo.getState().phase).toBe('added');

    await removeDemo();
    expect(await snapshot()).toEqual(before);
    expect(library().books.some(b => b.id === mine)).toBe(true);
    expect(await demoAdded()).toBe(false);
  });

  test('a run that fails midway can be removed, then added whole', async () => {
    const create = me.createCircle.bind(me);
    let made = 0;
    const spy = jest
      .spyOn(me, 'createCircle')
      .mockImplementation(async name => {
        if (++made === 3) throw new Error('sync stopped');
        return create(name);
      });
    await expect(addDemo()).rejects.toThrow('sync stopped');
    expect(useDemo.getState().phase).toBe('added');
    spy.mockRestore();
    await removeDemo();
    expect(names()).toEqual([]);
    expect(library().books).toEqual([]);
    await addDemo();
    expect(names()).toHaveLength(5);
  });

  test('a run that made nothing offers Add again', async () => {
    const spy = jest
      .spyOn(me, 'createCircle')
      .mockRejectedValue(new Error('sync is off'));
    await expect(addDemo()).rejects.toThrow('sync is off');
    expect(useDemo.getState().phase).toBe('none');
    spy.mockRestore();
  });

  test('the bar only rises, and ends full, adding and removing', async () => {
    for (const run of [addDemo, removeDemo]) {
      const seen: number[] = [];
      const stop = useDemo.subscribe(state => seen.push(state.progress));
      await run();
      stop();
      expect(seen).toEqual([...seen].sort((a, b) => a - b));
      expect(seen[seen.length - 1]).toBe(1);
      expect(new Set(seen).size).toBeGreaterThan(8);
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
      await addDemo();
      const demo = [...notifier.scheduled.values()].filter(d =>
        d.id.startsWith('demo:'),
      );
      expect(demo.every(d => d.at > now)).toBe(true);
      expect(new Set(demo.map(d => d.at)).size).toBe(demo.length);
      expect(demo.map(d => d.id)).toEqual([
        'demo:direct',
        'demo:circle',
        'demo:spoiler',
        'demo:friend',
        'demo:invite',
        'demo:meetup',
        'demo:reading',
      ]);
      expect(demo.find(d => d.id === 'demo:spoiler')?.body).toBe('Spoiler');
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
      await addDemo();
      expect(
        [...notifier.scheduled.keys()].filter(id => id.startsWith('demo:')),
      ).toHaveLength(7);
      jest.restoreAllMocks();
    });

    test('a phone that can’t schedule them still gets the rest', async () => {
      jest
        .spyOn(notifier, 'replaceScheduled')
        .mockRejectedValue(new Error('refused'));
      await addDemo();
      expect(useDemo.getState().phase).toBe('added');
      jest.restoreAllMocks();
    });

    test('refused, the rest of the demo is still added', async () => {
      notifier.state = 'denied';
      await addDemo();
      expect(notifier.scheduled.size).toBe(0);
      expect(useDemo.getState().phase).toBe('added');
      expect(names()).toHaveLength(5);
    });
  });
});

test('a sample crash report waits for the next launch, and goes with the demo', async () => {
  await addDemo();
  expect(await kvGet(db, KV_CRASH_REPORT)).toBe(DEMO_CRASH);
  await removeDemo();
  expect(await kvGet(db, KV_CRASH_REPORT)).toBeNull();
});

test('a real crash report waiting is neither replaced nor removed by the demo', async () => {
  await kvSet(db, KV_CRASH_REPORT, 'a real one');
  await addDemo();
  await removeDemo();
  expect(await kvGet(db, KV_CRASH_REPORT)).toBe('a real one');
});
