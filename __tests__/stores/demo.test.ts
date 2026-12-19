// SPDX-License-Identifier: AGPL-3.0-or-later
import { listBloom } from '../../src/data/bloom';
import type { Db } from '../../src/data/schema';
import { memberLogFromDoc } from '../../src/domain/memberDoc';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { useBloom } from '../../src/stores/bloom';
import {
  addDemoCircles,
  addDemoMessages,
  addDemoNotifications,
  demoAdded,
  demoNotificationsAdded,
  demoMessagesAdded,
  KV_DEMO_MESSAGES,
  KV_DEMO_LOANS,
  KV_DEMO_LOG_DRAFT,
  KV_DEMO_NOTES,
  KV_DEMO_OL_WORKS,
  KV_DEMO_SHELF_CIRCLE,
  KV_DEMO_PAGE_BACK,
  KV_DEMO_STATS,
  KV_DEMO_DOUBLE,
} from '../../src/stores/demo';
import { PICKS_CATALOG } from '../../src/domain/picksCatalog';
import { demoLibrary } from '../../src/domain/demo';
import { putCover } from '../../src/data/library';
import { doubledBooks } from '../../src/domain/circleBooks';
import { bookPage } from '../../src/domain/library';
import { kvGet, kvSet } from '../../src/data/kv';
import { parseDraft } from '../../src/domain/logDraft';
import { KV_LOG_DRAFT } from '../../src/stores/logDraft';
import { useLogPage } from '../../src/stores/logPage';
import { listWords } from '../../src/data/words';
import {
  NO_NOTES,
  savedQuotes,
  savedThoughts,
} from '../../src/domain/sessionNotes';
import { useLog } from '../../src/stores/log';
import { FakeNotifier } from '../../src/notify/FakeNotifier';
import { inbox, listBlocked } from '../../src/data/direct';
import { listLoans } from '../../src/data/loans';
import { listFriends } from '../../src/data/friends';
import { friendState } from '../../src/domain/friends';
import { useEvents } from '../../src/stores/events';
import { useIdentity } from '../../src/stores/identity';
import { useLists } from '../../src/stores/lists';
import { useCircle } from '../../src/stores/circle';
import { useLibrary } from '../../src/stores/library';
import { usePeople } from '../../src/stores/people';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let me: FakeMeshService;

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
  await me.start();
});

test('adds five circles (one for chat only), Dune with a week of logs and a meetup, once', async () => {
  expect(await demoAdded()).toBe(false);
  await addDemoCircles();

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
  await addDemoCircles();
  expect(useCircles.getState().circles).toHaveLength(5);
});

test('fills People for every filter, even when phones nearby are not remembered', async () => {
  usePeople.setState({ rememberNearby: false });
  await addDemoCircles();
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
  await addDemoCircles();
  // The next launch: back-pay for circles you made, and milestones your reads have passed.
  await useLibrary.getState().refresh();
  await useBloom.getState().refresh();
  expect(useBloom.getState().balance).toBe(before);
  const paid = (await listBloom(db)).filter(r => r.amount !== 0);
  expect(paid.map(r => r.kind)).toEqual(['welcome']);
});

test('adds messages once, also to a phone that already has the demo', async () => {
  // A phone that ran the demo before messages were part of it.
  await kvSet(db, KV_DEMO_MESSAGES, '1');
  await addDemoCircles();
  expect(await inbox(db, 'off1me')).toEqual(
    expect.not.arrayContaining([expect.objectContaining({ id: 'demo1wren' })]),
  );
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_MESSAGES]);
  expect(await demoMessagesAdded()).toBe(false);
  const bloomBefore = (await listBloom(db)).length;

  await addDemoMessages();
  await addDemoMessages();

  expect(await demoMessagesAdded()).toBe(true);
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
  expect((await listBloom(db)).length).toBe(bloomBefore);
});

test('the demo adds its messages too', async () => {
  await addDemoCircles();
  expect(await demoMessagesAdded()).toBe(true);
});

describe('demo notifications', () => {
  let notifier: FakeNotifier;
  beforeEach(() => {
    notifier = new FakeNotifier();
    configureServices({ mesh: me, db: Promise.resolve(db), notifier });
  });

  test('one of each kind, a few seconds apart, once, on a phone with the demo', async () => {
    await addDemoCircles();
    const now = Date.now();
    expect(await addDemoNotifications(now)).toBe(true);
    const demo = [...notifier.scheduled.values()];
    expect(demo.every(d => d.id.startsWith('demo:') && d.at > now)).toBe(true);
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
    expect(await demoNotificationsAdded()).toBe(true);

    notifier.scheduled.clear();
    await addDemoNotifications(now);
    expect(notifier.scheduled.size).toBe(0);
  });

  test('without permission nothing is scheduled, and it can be tried again', async () => {
    notifier.state = 'denied';
    expect(await addDemoNotifications()).toBe(false);
    expect(notifier.scheduled.size).toBe(0);
    expect(await demoNotificationsAdded()).toBe(false);
  });
});

test('a phone that ran the demo before gets the older unread message once', async () => {
  await addDemoCircles();
  // As a phone from before: the messages are there, the old unread one is not.
  await db.execute("DELETE FROM kv WHERE k = 'demo_old_unread_added'");
  await db.execute("DELETE FROM messages WHERE peer = 'demo1elinor'");
  expect(await demoMessagesAdded()).toBe(false);
  await addDemoMessages();
  await addDemoMessages();
  expect(await demoMessagesAdded()).toBe(true);
  const rows = await inbox(db, 'off1me');
  expect(rows.find(r => r.id === 'demo1elinor')).toMatchObject({ unread: 1 });
  const count = async (peer: string) => {
    const result = await db.execute(
      'SELECT COUNT(*) AS n FROM messages WHERE peer = ?',
      [peer],
    );
    return Number(result.rows[0].n);
  };
  expect(await count('demo1elinor')).toBe(1);
  // Nothing else of the messages demo ran again.
  expect(await count('demo1wren')).toBe(8);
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
  await addDemoCircles();
  const { book, sessions } = hailMary();
  expect(savedQuotes(sessions, []).length).toBeGreaterThan(3);
  expect(savedThoughts(sessions).length).toBeGreaterThan(3);
  const words = (await listWords(db)).filter(w => w.bookId === book.id);
  expect(words.length).toBeGreaterThan(3);
});

test('a phone with the older demo gains them once, and keeps every note it has', async () => {
  await addDemoCircles();
  const before = hailMary();
  // As the older demo left it: two sessions with nothing, one changed since.
  const [a, b, c] = before.sessions;
  await useLog.getState().edit(before.book.id, b!, NO_NOTES);
  await useLog.getState().edit(before.book.id, c!, NO_NOTES);
  await useLog
    .getState()
    .edit(before.book.id, a!, { ...NO_NOTES, note: 'My own words' });
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_NOTES]);
  await db.execute('DELETE FROM book_words');
  expect(await demoMessagesAdded()).toBe(false);

  await addDemoMessages();
  await addDemoMessages();

  const { book, sessions } = hailMary();
  const now = (id: string) => sessions.find(s => s.id === id)!.notes;
  expect(now(a!.id)).toEqual({ ...NO_NOTES, note: 'My own words' });
  expect(now(b!.id).quote).not.toBeNull();
  expect(now(c!.id).note).not.toBeNull();
  const words = (await listWords(db)).filter(w => w.bookId === book.id);
  expect(words).toHaveLength(5);
  expect(await demoMessagesAdded()).toBe(true);
});

test('the demo lends and borrows, once, also on a phone that ran it before', async () => {
  await addDemoCircles();
  await db.execute('DELETE FROM loans');
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_LOANS]);
  expect(await demoMessagesAdded()).toBe(false);
  await addDemoMessages();
  await addDemoMessages();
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
  expect(await demoMessagesAdded()).toBe(true);
});

test('the demo leaves a reading session waiting on the dial, once, and never over your own', async () => {
  await addDemoCircles();
  // As on a phone that ran the demo before this was part of it.
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_LOG_DRAFT]);
  await kvSet(db, KV_LOG_DRAFT, 'null');
  useLog.setState({ timer: null });
  useLogPage.setState({ open: null, minimized: false });
  await addDemoMessages();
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
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_LOG_DRAFT]);
  const mine = { ...draft!, thought: 'My own' };
  await kvSet(db, KV_LOG_DRAFT, JSON.stringify(mine));
  await addDemoMessages();
  expect(parseDraft(await kvGet(db, KV_LOG_DRAFT))?.thought).toBe('My own');
  expect(await demoMessagesAdded()).toBe(true);
});

test('the demo’s books show their Open Library ID in Edit book, once (2026-12-16)', async () => {
  await addDemoCircles();
  const inCatalog = (title: string) =>
    PICKS_CATALOG.find(p => p.title.toLowerCase() === title.toLowerCase());
  const demoTitles = new Set(demoLibrary(Date.now()).map(b => b.title));
  const books = () =>
    useLibrary.getState().books.filter(b => demoTitles.has(b.title) && inCatalog(b.title));
  expect(books().length).toBeGreaterThan(0);
  for (const book of books()) expect(book.olWork).toBe(inCatalog(book.title)!.workId);
  // A phone that ran the demo before gets them once, never over an ID of its own.
  const own = books()[0]!;
  await db.execute('UPDATE books SET ol_work = ? WHERE id = ?', ['OL1W', own.id]);
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_OL_WORKS]);
  expect(await demoMessagesAdded()).toBe(false);
  await addDemoMessages();
  expect(useLibrary.getState().books.find(b => b.id === own.id)!.olWork).toBe('OL1W');
  expect(await demoMessagesAdded()).toBe(true);
});

test('a demo circle reads a book already on the shelf, which stays there once (1.1)', async () => {
  await addDemoCircles();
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
  // A phone that ran the demo before gets it once.
  await useCircles.getState().refresh();
  await addDemoMessages();
  expect(crews()).toHaveLength(1);
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_SHELF_CIRCLE]);
  expect(await demoMessagesAdded()).toBe(false);
  await addDemoMessages();
  expect(await demoMessagesAdded()).toBe(true);
  expect(copies()).toHaveLength(1);
});

test('demo reading never lands on your own copy of a demo book (1.1)', async () => {
  const mine = await useLibrary.getState().addBook({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 896,
  });
  if (!mine.ok) throw new Error('add failed');
  await addDemoCircles();
  expect(
    useLibrary.getState().sessions.filter(s => s.bookId === mine.id),
  ).toEqual([]);
});

test('the demo has a book whose page was moved back, with its sessions kept, once (1.1)', async () => {
  await addDemoCircles();
  const state = () => {
    const { books, sessions } = useLibrary.getState();
    const book = books.find(b => b.title === 'Pride and Prejudice')!;
    const own = sessions.filter(s => s.bookId === book.id);
    return { page: bookPage(book, own), ends: own.map(s => s.endPage).sort() };
  };
  expect(state()).toEqual({ page: 42, ends: [30, 42, 55] });
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_PAGE_BACK]);
  expect(await demoMessagesAdded()).toBe(false);
  await addDemoMessages();
  expect(state()).toEqual({ page: 42, ends: [30, 42, 55] });
  expect(await demoMessagesAdded()).toBe(true);
});

test('the demo has a book with weeks of timed reading, once, also on a phone that ran it before (1.1)', async () => {
  await addDemoCircles();
  const janes = () =>
    useLibrary.getState().books.filter(b => b.title === 'Jane Eyre');
  expect(janes()).toHaveLength(1);
  const own = () =>
    useLibrary.getState().sessions.filter(s => s.bookId === janes()[0]!.id);
  expect(own()).toHaveLength(16);
  expect(own().every(s => s.source === 'timer')).toBe(true);

  await useLibrary.getState().remove(janes()[0]!.id);
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_STATS]);
  expect(await demoMessagesAdded()).toBe(false);
  await addDemoMessages();
  expect(own()).toHaveLength(16);
  expect(await demoMessagesAdded()).toBe(true);
  await addDemoMessages();
  expect(janes()).toHaveLength(1);
});

test('your own Jane Eyre gets no made-up reading (1.1)', async () => {
  const mine = await useLibrary.getState().addBook({
    title: 'Jane Eyre',
    author: 'Charlotte Brontë',
    totalPages: 500,
  });
  if (!mine.ok) throw new Error('add failed');
  await addDemoCircles();
  const { books, sessions } = useLibrary.getState();
  expect(books.filter(b => b.title === 'Jane Eyre')).toHaveLength(1);
  expect(sessions.filter(s => s.bookId === mine.id)).toEqual([]);
});

test('a book is on the shelf twice, with one cover and its own page count, also where the demo ran before', async () => {
  await addDemoCircles();
  const copies = () =>
    useLibrary
      .getState()
      .books.filter(b => b.title === 'The Left Hand of Darkness');
  expect(copies()).toHaveLength(2);
  const [first, second] = copies();
  const { links, sessions } = useLibrary.getState();
  expect(first!.totalPages).not.toBe(second!.totalPages);
  expect(
    doubledBooks(useLibrary.getState().books, {
      links,
      onLoan: new Set(),
      kept: new Set(),
    }),
  ).toHaveLength(1);
  // The one typed in has reading of its own; the other is the circle's.
  const typed = copies().find(b => !links.some(l => l.bookId === b.id))!;
  expect(sessions.some(s => s.bookId === typed.id)).toBe(true);

  // A phone that ran the demo before this: one copy, and no mark.
  const original = copies().find(b => b.id !== typed.id)!;
  await useLibrary.getState().remove(typed.id);
  await putCover(db, original.id, 'data:cover');
  await db.execute('DELETE FROM kv WHERE k = ?', [KV_DEMO_DOUBLE]);
  expect(await demoMessagesAdded()).toBe(false);
  await addDemoMessages();
  expect(copies()).toHaveLength(2);
  const { covers } = useLibrary.getState();
  expect(copies().map(b => covers[b.id])).toEqual(['data:cover', 'data:cover']);
  // Once only.
  await addDemoMessages();
  expect(copies()).toHaveLength(2);
});
