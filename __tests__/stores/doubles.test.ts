// SPDX-License-Identifier: AGPL-3.0-or-later
/** Books on the shelf twice (1.1): merged when the reader says so, and nothing lost. */
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { kvGet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { pairKey } from '../../src/domain/circleBooks';
import { planImport } from '../../src/domain/importCsv';
import type { ImportedBook } from '../../src/domain/importCsv';
import { memberLogFromDoc } from '../../src/domain/memberDoc';
import { NO_NOTES } from '../../src/domain/sessionNotes';
import { addDays, localDate } from '../../src/domain/week';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { useBloom } from '../../src/stores/bloom';
import { attachCircle } from '../../src/stores/circle';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { KV_DOUBLES_KEPT, useDoubles } from '../../src/stores/doubles';
import { useIdentity } from '../../src/stores/identity';
import { pageOf, useLibrary } from '../../src/stores/library';
import { attachLog, KV_TIMER, useLog } from '../../src/stores/log';
import { KV_LOG_DRAFT, useLogDraft } from '../../src/stores/logDraft';
import { useLogPage } from '../../src/stores/logPage';
import { useQuotes } from '../../src/stores/quotes';
import { configureServices } from '../../src/stores/services';
import { deviceTimeZone } from '../../src/stores/stats';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const DAY = 86_400_000;
const ISBN = '9780441172719';
let db: Db;
let me: FakeMeshService;
const library = () => useLibrary.getState();
const doubles = () => useDoubles.getState();

async function add(over: object = {}): Promise<string> {
  const added = await library().addBook({
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 412,
    ...over,
  });
  if (!added.ok) throw new Error('add failed');
  return added.id;
}

const log = (id: string, endPage: number, ago: number, notes = NO_NOTES) =>
  useLog
    .getState()
    .log(
      id,
      { startPage: 0, endPage, minutes: 20, source: 'manual', notes },
      Date.now() - ago,
    );

beforeAll(attachLog);

beforeEach(async () => {
  db = await migratedMemoryDb();
  me = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh: me, db: Promise.resolve(db) });
  // Offline: no test may reach Open Library.
  setBookLookup({ online: async () => false } as unknown as BookLookup);
  attachCircles();
  attachCircle();
  useCircles.setState({ circles: [], activeCircleId: null });
  library().forget();
  useBloom.getState().reset();
  useLog.setState({ timer: null });
  useLogPage.setState({ open: null, minimized: false });
  useDoubles.setState({ kept: null });
  useIdentity.setState({ name: 'Ada' });
  await me.startSync();
});

test('merging keeps every session, the page and the Bloom, also after a relaunch', async () => {
  const typed = await add({ totalPages: 400 });
  const scanned = await add({ isbn: ISBN });
  await log(typed, 110, 3 * DAY);
  await log(typed, 210, 2 * DAY);
  // Further than the copy that stays: its marks were paid to the one that goes.
  await log(scanned, 330, DAY);
  const before = useBloom.getState().balance;

  expect(await doubles().merge(typed, scanned)).toBe(typed);

  expect(library().books).toMatchObject([
    { id: typed, isbn: ISBN, totalPages: 412, status: 'reading' },
  ]);
  expect(library().sessions).toHaveLength(3);
  expect(pageOf(library().books[0]!)).toBe(330);
  expect(useBloom.getState().balance).toBe(before);

  library().forget();
  useBloom.getState().reset();
  await library().refresh();
  expect(library().books).toHaveLength(1);
  expect(useBloom.getState().balance).toBe(before);
});

test('the book selected, its timer and a session being logged go on with the copy that stays', async () => {
  const stays = await add();
  await log(stays, 10, DAY);
  const goes = await add({ isbn: ISBN });
  expect(library().selectedId).toBe(goes);
  useLog.getState().startTimer(goes);
  useLogPage.getState().show({ bookId: goes, as: { mode: 'new' }, from: null });
  useLogDraft.getState().save({
    v: 1,
    bookId: goes,
    startPage: 0,
    endPage: 5,
    minutes: 3,
    quote: '',
    quotePage: '',
    thought: 'Sand',
    tab: 'notes',
  });
  await useLogDraft.getState().flush();

  expect(await doubles().merge(stays, goes)).toBe(stays);

  expect(library().selectedId).toBe(stays);
  expect(useLog.getState().timer?.bookId).toBe(stays);
  expect(JSON.parse((await kvGet(db, KV_TIMER))!).bookId).toBe(stays);
  expect(useLogPage.getState().open?.bookId).toBe(stays);
  expect(JSON.parse((await kvGet(db, KV_LOG_DRAFT))!)).toMatchObject({
    bookId: stays,
    thought: 'Sand',
  });
});

test('a circle gets the merged sessions, without their notes', async () => {
  const today = localDate(Date.now(), deviceTimeZone());
  const mine = await add();
  const made = await useCircles.getState().createCircle({
    name: 'Readers',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 412,
    startDate: today,
    targetFinish: addDays(today, 30),
    libraryBookId: mine,
  });
  if (!made.ok) throw new Error('circle failed');
  await log(mine, 30, 2 * DAY);
  const other = await add({ isbn: ISBN });
  await log(other, 60, DAY, { ...NO_NOTES, note: 'Only for me' });

  const kept = await doubles().merge(mine, other);

  expect(library().links).toEqual([
    { bookId: kept, circleId: made.id, circleBookId: 'main' },
  ]);
  const doc = await me.docJson(made.id, 'p.off1me');
  const sent = memberLogFromDoc(doc);
  expect(sent.sessions).toHaveLength(2);
  expect(sent.page).toBe(60);
  expect(JSON.stringify(doc)).not.toContain('Only for me');
  expect(
    library().sessions.map(s => s.notes.note).filter(Boolean),
  ).toEqual(['Only for me']);
});

test('importing the file either copy came from adds nothing after a merge', async () => {
  const a = await add({ isbn: ISBN });
  const b = await add();
  await doubles().merge(a, b);
  const imported = {
    title: 'Dune',
    author: 'Frank Herbert',
    isbn: null,
    importKey: 'title:dune|frank herbert',
    earlierReads: [],
  } as unknown as ImportedBook;
  for (const file of [imported, { ...imported, isbn: ISBN, importKey: ISBN }])
    expect(planImport(library().books, [file])).toMatchObject({
      add: [],
      already: 1,
    });
});

test('Keep Both is remembered, and adds to the pairs kept before', async () => {
  await doubles().load();
  expect(doubles().kept).toEqual(new Set());
  await doubles().keepBoth('b', 'a');
  await doubles().keepBoth('a', 'c');
  useDoubles.setState({ kept: null });
  await doubles().load();
  expect(doubles().kept).toEqual(new Set([pairKey('a', 'b'), pairKey('a', 'c')]));
  expect(await kvGet(db, KV_DOUBLES_KEPT)).toContain('a|b');
});

test('two books that aren’t one are never merged', async () => {
  const a = await add();
  const b = await add({ title: 'Emma', author: 'Jane Austen' });
  await expect(doubles().merge(a, b)).rejects.toThrow();
  expect(library().books).toHaveLength(2);
});

test('a quote kept on its own is on the copy that stays at once, without a relaunch', async () => {
  const stays = await add();
  await log(stays, 10, DAY);
  const goes = await add({ isbn: ISBN });
  await useQuotes.getState().load();
  await useQuotes
    .getState()
    .add(goes, { text: 'Fear is the mind-killer.', page: 8 }, 412);
  expect(useQuotes.getState().quotes).toMatchObject([{ bookId: goes }]);

  expect(await doubles().merge(stays, goes)).toBe(stays);

  expect(useQuotes.getState().quotes).toMatchObject([
    { bookId: stays, text: 'Fear is the mind-killer.' },
  ]);
});
