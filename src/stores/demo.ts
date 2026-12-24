// SPDX-License-Identifier: AGPL-3.0-or-later
import { ulid } from 'ulid';
import { create } from 'zustand';

import { kvDelete, kvGet, kvSet } from '../data/kv';
import { markChatRead } from '../data/circles';
import {
  insertOutboundDirect,
  markDirectRead,
  setBlocked,
} from '../data/direct';
import { upsertFriend } from '../data/friends';
import {
  clearPageSet,
  deleteRead,
  deleteSessionRow,
  putCover,
  putPageSet,
  setOlWork,
  updateBook,
} from '../data/library';
import { deleteQuote, listQuotes } from '../data/quotes';
import { deleteWord, listWords } from '../data/words';
import { PICKS_CATALOG } from '../domain/picksCatalog';
import { upsertLoan } from '../data/loans';
import { insertOutbound } from '../data/messages';
import { lapsesAt } from '../domain/friends';
import { getCopy, setCopyStory } from '../data/bookCopies';
import { bookLookup } from '../data/bookLookup';
import {
  DEMO_COPY,
  DEMO_OTHER_COVER,
  DEMO_DOUBLE,
  DEMO_DRAFT_MINUTES,
  DEMO_DRAFT_THOUGHT,
  DEMO_GOAL,
  DEMO_PAGE_BACK,
  DEMO_NO_PAGES,
  demoBookUsed,
  demoScannedQuotes,
  isDemoQuote,
  demoCircleNames,
  demoCircles,
  demoOriginal,
  isDemoSession,
  isDemoWord,
  withoutDemoAnswers,
  demoLibrary,
  demoMessaging,
  demoOldUnread,
  demoNotifications,
  demoPeople,
  demoWords,
  DEMO_BORROWED,
  demoLoans,
  demoShelfCircle,
  demoStatsBook,
} from '../domain/demo';
import { DEMO_CRASH, isDemoCrash } from '../domain/feedback';
import { UNLOCK_COST } from '../domain/bloom';
import { readNumberOf } from '../domain/unlocks';
import { shareWithCircle, useCircle } from './circle';
import { useLists } from './lists';
import { useLoans } from './loans';
import { removeCircleForGood, useCircles } from './circles';
import { useDirect } from './direct';
import { useFriends } from './friends';
import { useNoticeState } from './notices';
import { askToNotify } from './notifyPermission';
import { useProfiles } from './profiles';
import { useBloom, withoutEarning } from './bloom';
import { useBookCopies, wearCover } from './bookCopies';
import { useEditionCovers } from './editionCovers';
import { useUnlocks } from './unlocks';
import { useEvents } from './events';
import { meshReady } from './identity';
import { sweepCovers, syncBook, useLibrary } from './library';
import { KV_TIMER, useLog } from './log';
import { useQuotes } from './quotes';
import { useWords } from './words';
import {
  noteDemoNear,
  noteMember,
  noteMessage,
  noteProfile,
  usePeople,
} from './people';
import { services } from './services';
import { KV_CRASH_REPORT } from './crashReport';
import { deviceTimeZone } from './stats';
import { KV_LOG_DRAFT, useLogDraft } from './logDraft';
import { useLogPage } from './logPage';
import { bookPage } from '../domain/library';
import { parseDraft } from '../domain/logDraft';
import type { LogDraft } from '../domain/logDraft';
import type { ReadingTimer } from '../domain/readingTimer';

/** What the demo made, so Settings can remove it and nothing else (1.1). */
export const KV_DEMO_MADE = 'demo_made';

/**
 * The marks of demos added before 1.1, each holding when it ran: the demo came in parts, with no
 * record of what it made (`adoptOldDemo`).
 */
export const OLD_DEMO_MARKS = [
  'demo_added',
  'demo_messages_added',
  'demo_old_unread_added',
  'demo_notes_added',
  'demo_loans_added',
  'demo_log_draft_added',
  'demo_ol_works_added',
  'demo_shelf_circle_added',
  'demo_page_back_added',
  'demo_stats_added',
  'demo_notifications_added',
];

/** Every made-up address starts so; a real one starts `off1`. */
const DEMO_PEOPLE = 'demo1*';
const DEMO_LIST = 'Summer reads';

interface DemoMade {
  circles: string[];
  books: string[];
  list: { id: string; books: string[] } | null;
  /** The demo set the yearly goal, since there was none. */
  goal: boolean;
}

interface DemoState {
  /** `added` also while only a part is here, after a run that was stopped. */
  phase: 'unknown' | 'none' | 'adding' | 'added' | 'removing';
  /** 0 to 1, while adding or removing. */
  progress: number;
  /** Reads whether the demo is here. */
  load(): Promise<void>;
}

export const useDemo = create<DemoState>()((set, get) => ({
  phase: 'unknown',
  progress: 0,
  async load() {
    const here = await demoAdded();
    if (!busy(get().phase)) set({ phase: here ? 'added' : 'none' });
  },
}));

const busy = (phase: DemoState['phase']) =>
  phase === 'adding' || phase === 'removing';

/** Counts a run's steps for the progress bar, which never goes back. */
function counter(total: number): (steps?: number) => void {
  let done = 0;
  useDemo.setState({ progress: 0 });
  return (steps = 1) => {
    done = Math.min(total, done + steps);
    useDemo.setState({ progress: done / total });
  };
}

async function readMade(): Promise<DemoMade | null> {
  const raw = await kvGet(await services().db, KV_DEMO_MADE);
  return raw ? (JSON.parse(raw) as DemoMade) : null;
}

async function saveMade(made: DemoMade): Promise<void> {
  await kvSet(await services().db, KV_DEMO_MADE, JSON.stringify(made));
}

/** Schedules a sample of every kind of notification, a few seconds apart, if the phone allows. */
async function addDemoNotifications(made: DemoMade): Promise<void> {
  const { notifier } = services();
  await askToNotify();
  if (!notifier || (await notifier.permission()) !== 'allowed') return;
  const circle = useCircles
    .getState()
    .circles.find(
      c => made.circles.includes(c.id) && c.name === 'Arrakis Readers',
    );
  const event = circle
    ? useEvents.getState().byCircle[circle.id]?.events[0]
    : undefined;
  await notifier.replaceScheduled(
    'demo:',
    demoNotifications(
      // From now, not from when the run began: a phone refuses a time already past.
      Date.now(),
      circle ? { id: circle.id, name: circle.name } : null,
      circle && event
        ? {
            type: 'meetup',
            circleId: circle.id,
            eventId: event.id,
            known: '',
          }
        : null,
    ),
  );
}

/** Whether the demo, or a part of it, is on this phone. */
export async function demoAdded(): Promise<boolean> {
  const db = await services().db;
  if ((await kvGet(db, KV_DEMO_MADE)) !== null) return true;
  for (const mark of OLD_DEMO_MARKS)
    if ((await kvGet(db, mark)) !== null) return true;
  return false;
}

/** How much of the bar the covers of the demo's own books take. */
const COVER_STEPS = 10;
/** The words, loans, messages and so on that `makeDemo` adds after the books. */
const PART_STEPS = 12;

/**
 * Makes the demo through the same store calls the screens use, so everything is real: circles
 * (the phone owner is admin, logs and meetups sync; Arrakis Readers reads three books), a library
 * with a book on every pile, messages, people, loans and, last, sample notifications where the
 * phone allows them. With `lookups` (the Internet setting allows it, the screen asked), every
 * book's cover, details and editions come from Open Library, as a scan would fetch them, and one
 * finished book unlocks a cover. Does nothing while the demo is here. What it makes is written
 * down as it goes, so a run that fails or is stopped can be removed (`removeDemo`).
 */
export async function addDemo({
  lookups = false,
}: { lookups?: boolean } = {}): Promise<void> {
  if (busy(useDemo.getState().phase)) return;
  useDemo.setState({ phase: 'adding', progress: 0 });
  try {
    if (await demoAdded()) return;
    // Nothing the demo does earns or costs Bloom, then or later.
    await withoutEarning(() => makeDemo(Date.now(), lookups));
  } catch (error) {
    const made = await readMade();
    // Nothing was made (sync is off, say): there is nothing to remove, only to try again.
    if (made && made.circles.length === 0 && made.books.length === 0)
      await kvDelete(await services().db, KV_DEMO_MADE);
    throw error;
  } finally {
    useDemo.setState({ phase: (await demoAdded()) ? 'added' : 'none' });
  }
}

async function makeDemo(now: number, lookups: boolean): Promise<void> {
  const made: DemoMade = { circles: [], books: [], list: null, goal: false };
  await saveMade(made);
  const circleInputs = demoCircles(now, deviceTimeZone());
  const books = demoLibrary(now);
  const step = counter(
    circleInputs.length * 2 +
      books.length * 2 +
      COVER_STEPS +
      PART_STEPS +
      // People, the goal and list, and the finished book's other covers.
      3,
  );
  await meshReady();
  const me = services().mesh.address() ?? '';
  for (const demo of circleInputs) {
    const created = await useCircles.getState().createCircle({
      ...demo.input,
      // A book of its own: made-up reading never lands on a book of yours (1.1).
      libraryBookId: null,
    });
    if (!created.ok) throw new Error(created.errors.join(', '));
    // Making the circle put its book in the library, linked; the reading goes there.
    const link = useLibrary
      .getState()
      .links.find(l => l.circleId === created.id);
    made.circles.push(created.id);
    if (link) made.books.push(link.bookId);
    await saveMade(made);
    // A chat-only circle has no book to read or log (0.11.0).
    if (demo.input.noBook) {
      step(2);
      continue;
    }
    if (!link) throw new Error('The demo book is not in the library');
    for (const { endedAt, ...pages } of demo.sessions) {
      await useLog
        .getState()
        .log(link.bookId, { ...pages, source: 'manual' }, endedAt);
    }
    if (demo.meetup) {
      await useEvents
        .getState()
        .createEvent(created.id, { ...demo.meetup, hostAddress: me });
    }
    // The circle's own book gets its ISBN, and the admin adds the books it reads next.
    const circle = useCircle.getState();
    await circle.load(created.id);
    const main = useCircle.getState().books[0];
    if (main) {
      await useCircle.getState().editBook(main.id, {
        title: main.book.title,
        author: main.book.author,
        totalPages: main.book.totalPages,
        startDate: main.book.startDate,
        targetFinish: main.book.targetFinish,
        isbn: demo.isbn,
      });
    }
    for (const more of demo.more ?? [])
      await useCircle.getState().addBook(more);
    // The first circle has a quote shared with it, as a member would (0.11.0).
    if (demo.input.name === 'Arrakis Readers')
      await shareWithCircle(created.id, [
        {
          key: 'quote.demo',
          item: {
            book: 'main',
            kind: 'quote',
            text: 'Fear is the mind-killer.',
            page: 8,
            at: now,
          },
        },
      ]);
    step();
    if (lookups)
      await useCircle
        .getState()
        .fetchCovers()
        .catch(error => console.warn('[demo]', error));
    step();
  }

  await addDemoPeople(now);
  step();

  // Asked about at the next launch, as after a crash (spec F17). A real report waiting stays.
  const db = await services().db;
  if ((await kvGet(db, KV_CRASH_REPORT)) === null)
    await kvSet(db, KV_CRASH_REPORT, DEMO_CRASH);

  // A goal of your own stays.
  if (useLibrary.getState().goal === null) {
    await useLibrary.getState().setGoal(DEMO_GOAL);
    made.goal = true;
    await saveMade(made);
  }
  const added: string[] = [];
  for (const book of books) {
    const result = await useLibrary.getState().addBook({
      title: book.title,
      author: book.author,
      totalPages: book.totalPages,
      isbn: book.isbn,
      status: book.status === 'want' ? 'want' : 'reading',
    });
    if (!result.ok) throw new Error(result.errors.join(', '));
    added.push(result.id);
    made.books.push(result.id);
    await saveMade(made);
    for (const { endedAt, notes, ...pages } of book.sessions)
      await useLog
        .getState()
        .log(result.id, { ...pages, source: 'manual', notes }, endedAt);
    if (book.finish) await useLibrary.getState().finish(result.id, book.finish);
    if (book.stopped) await useLibrary.getState().stop(result.id, book.stopped);
    step();
  }

  // A list of your own (0.10.0), so Me's wheel has one to open.
  const listId = await useLists.getState().create(DEMO_LIST);
  if (listId) {
    made.list = { id: listId, books: added.slice(0, 2) };
    await saveMade(made);
    for (const bookId of made.list.books)
      await useLists.getState().add(listId, bookId);
  }
  step();

  if (lookups) await lookUpDemoBooks(added, step);
  else step(COVER_STEPS + added.length);
  step();
  await useCircles.getState().refresh();
  for (const part of [
    makeDemoMessages,
    makeOldUnread,
    makeDemoWords,
    makeDemoLoans,
    makeDemoLogDraft,
    makeDemoOlWorks,
    makeDemoShelfCircle,
    makeDemoPageBack,
    makeDemoStats,
    makeDemoDouble,
    makeDemoScans,
    (_now: number, demo: DemoMade) => makeDemoCopies(demo, lookups),
  ]) {
    await part(now, made);
    step();
  }
  // Shelf opens on a book whose circle has a painting, so it shows behind Reading now.
  const dune = demoBook(made, 'Dune');
  if (dune) useLibrary.getState().select(dune.id);
  // Only samples: the demo is whole without them.
  await addDemoNotifications(made).catch(error =>
    console.warn('[demo]', error),
  );
}

/** The demo's own copy of a book, never one of the reader's with the same title. */
const demoBook = (made: DemoMade, title: string) =>
  useLibrary
    .getState()
    .books.find(b => made.books.includes(b.id) && b.title === title);

/**
 * The book whose timed sessions fill Reading stats and its own story (1.1). A copy you already
 * have is left alone, so made-up reading never lands on it.
 */
async function makeDemoStats(now: number, made: DemoMade): Promise<void> {
  await useLibrary.getState().refresh();
  const { sessions, ...book } = demoStatsBook(now, deviceTimeZone());
  const here = useLibrary
    .getState()
    .books.some(b => b.isbn === book.isbn || b.title === book.title);
  if (!here) {
    const added = await useLibrary
      .getState()
      .addBook({ ...book, status: 'reading' });
    if (!added.ok) throw new Error(added.errors.join(', '));
    made.books.push(added.id);
    await saveMade(made);
    for (const { endedAt, notes, ...pages } of sessions)
      await useLog
        .getState()
        .log(added.id, { ...pages, source: 'timer', notes }, endedAt);
  }
}

/**
 * The Left Hand of Darkness typed in a second time, with another page count and a session of its
 * own (1.1): Shelf offers to merge it with the copy a circle reads. It wears the same cover. With
 * a copy of the reader's own on the shelf, there are two already.
 */
async function makeDemoDouble(now: number, made: DemoMade): Promise<void> {
  const db = await services().db;
  await useLibrary.getState().refresh();
  const { books, covers } = useLibrary.getState();
  const copies = books.filter(b => b.title === DEMO_DOUBLE.title);
  const book = demoBook(made, DEMO_DOUBLE.title);
  if (!book || copies.length > 1) return;
  const added = await useLibrary.getState().addBook({
    title: book.title,
    author: book.author,
    totalPages: DEMO_DOUBLE.totalPages,
    status: 'reading',
  });
  if (!added.ok) throw new Error(added.errors.join(', '));
  made.books.push(added.id);
  await saveMade(made);
  if (book.olWork) await setOlWork(db, added.id, book.olWork, true);
  const cover = covers[book.id];
  if (cover) await putCover(db, added.id, cover);
  await useLog
    .getState()
    .log(
      added.id,
      { ...DEMO_DOUBLE.session, source: 'manual' },
      now - 30 * 3_600_000,
    );
}

/**
 * What Scan a page leaves behind (1.1): quotes kept from pages of Pride and Prejudice, which is
 * marked as owned, and a book whose page count isn't known, to scan its last page in Edit book.
 */
async function makeDemoScans(_now: number, made: DemoMade): Promise<void> {
  const library = useLibrary.getState();
  const read = demoBook(made, DEMO_PAGE_BACK.title);
  if (read) {
    if (!read.owned) await library.setOwned(read.id, true);
    for (const quote of demoScannedQuotes())
      await useQuotes.getState().add(read.id, quote, read.totalPages);
  }
  const unknown = demoBook(made, DEMO_NO_PAGES);
  if (!unknown) return;
  const edited = await library.editBook(unknown.id, {
    title: unknown.title,
    author: unknown.author,
    totalPages: 0,
    binding: unknown.binding,
  });
  if (!edited.ok) throw new Error(edited.errors.join(', '));
}

/**
 * Your copy (1.2, F27): Pride and Prejudice says where it came from and is well read. With
 * lookups on, Project Hail Mary wears another edition's cover over its copy's own, so the round
 * copy button shows.
 */
async function makeDemoCopies(made: DemoMade, lookups: boolean): Promise<void> {
  const worn = demoBook(made, DEMO_COPY.title);
  if (worn)
    await useBookCopies.getState().setStory(worn.id, {
      cameFrom: DEMO_COPY.cameFrom,
      condition: DEMO_COPY.condition,
    });
  const other = demoBook(made, DEMO_OTHER_COVER);
  if (!other || !lookups) return;
  const own = useLibrary.getState().covers[other.id];
  const editions = useUnlocks.getState().editions[other.id] ?? [];
  if (!own) return;
  // The few after the first, which is often the cover it already has.
  for (const { coverId } of [
    ...editions.slice(1, 4),
    ...editions.slice(0, 1),
  ]) {
    const image = await bookLookup()
      .cover(coverId)
      .catch(() => null);
    if (!image || image === own) continue;
    await wearCover(other.id, image);
    return;
  }
}

/** A circle reading the demo's own Project Hail Mary, which stays on the shelf once. */
async function makeDemoShelfCircle(now: number, made: DemoMade): Promise<void> {
  const input = demoShelfCircle(now, deviceTimeZone());
  const book = demoBook(made, input.title);
  if (!book) return;
  const created = await useCircles
    .getState()
    .createCircle({ ...input, libraryBookId: book.id });
  if (!created.ok) throw new Error(created.errors.join(', '));
  made.circles.push(created.id);
  await saveMade(made);
}

/**
 * Pride and Prejudice was logged to page 55, then its page was moved back to 30 and read on to 42
 * (1.1): History keeps all three sessions.
 */
async function makeDemoPageBack(now: number, made: DemoMade): Promise<void> {
  const book = demoBook(made, DEMO_PAGE_BACK.title);
  if (!book) return;
  const own = useLibrary.getState().sessions.filter(s => s.bookId === book.id);
  const last = Math.max(...own.map(s => s.endedAt));
  await putPageSet(await services().db, book.id, DEMO_PAGE_BACK.page, last + 1);
  await useLog
    .getState()
    .log(
      book.id,
      { ...DEMO_PAGE_BACK.session, source: 'manual' },
      Math.max(last + 2, now - 2 * 3_600_000),
    );
}

/** Each demo book the picks catalog has gets its ID, unless a lookup gave it one. */
async function makeDemoOlWorks(_now: number, made: DemoMade): Promise<void> {
  const db = await services().db;
  for (const { title } of demoLibrary(0)) {
    const book = demoBook(made, title);
    const pick = PICKS_CATALOG.find(
      p => p.title.toLowerCase() === title.toLowerCase(),
    );
    if (book && !book.olWork && pick)
      await setOlWork(db, book.id, pick.workId, true);
  }
  await useLibrary.getState().refresh();
}

/**
 * A Log reading session on Project Hail Mary, paused at 18 minutes with a few pages turned and a
 * thought typed, so the dial shows it waiting (1.0.0). Never over a session or timer of your own.
 */
async function makeDemoLogDraft(_now: number, made: DemoMade): Promise<void> {
  const db = await services().db;
  const yours =
    parseDraft(await kvGet(db, KV_LOG_DRAFT)) !== null ||
    useLog.getState().timer !== null ||
    useLogPage.getState().open !== null;
  const book = demoBook(made, 'Project Hail Mary');
  if (yours || !book) return;
  const { sessions } = useLibrary.getState();
  const from = bookPage(
    book,
    sessions.filter(s => s.bookId === book.id),
  );
  const timer: ReadingTimer = {
    bookId: book.id,
    runningSince: null,
    accumulatedMs: DEMO_DRAFT_MINUTES * 60_000,
  };
  useLog.setState({ timer });
  await kvSet(db, KV_TIMER, JSON.stringify(timer));
  const draft: LogDraft = {
    v: 1,
    bookId: book.id,
    startPage: from,
    endPage: Math.min(book.totalPages, from + 12),
    minutes: DEMO_DRAFT_MINUTES,
    quote: '',
    quotePage: '',
    thought: DEMO_DRAFT_THOUGHT,
    tab: 'notes',
  };
  await kvSet(db, KV_LOG_DRAFT, JSON.stringify(draft));
  await useLogDraft.getState().restoreDraft();
}

/**
 * A loan in every state (`demoLoans`): the lent books become owned, and the borrowed one is added
 * at Reading. Written straight to the table: demo addresses never send.
 */
async function makeDemoLoans(now: number, made: DemoMade): Promise<void> {
  const db = await services().db;
  const ids: Record<string, string> = {};
  for (const title of ['Circe', 'Piranesi', 'The Hobbit', 'Ulysses']) {
    const book = demoBook(made, title);
    if (!book) continue;
    ids[title] = book.id;
    if (!book.owned) await useLibrary.getState().setOwned(book.id, true);
  }
  const added = await useLibrary.getState().addBook({
    title: DEMO_BORROWED.title,
    author: DEMO_BORROWED.author,
    totalPages: DEMO_BORROWED.totalPages,
    status: 'reading',
  });
  if (!added.ok) throw new Error(added.errors.join(', '));
  ids.borrowed = added.id;
  made.books.push(added.id);
  await saveMade(made);
  const profileId = useProfiles.getState().profiles[0]?.id ?? '';
  for (const loan of demoLoans(now, ids))
    if (loan.bookId !== '' || loan.state === 'offered')
      await upsertLoan(db, { ...loan, profileId });
  await useLoans.getState().load();
}

/** Project Hail Mary's words; its notes came with its sessions. */
async function makeDemoWords(_now: number, made: DemoMade): Promise<void> {
  const book = demoBook(made, 'Project Hail Mary');
  if (!book) return;
  for (const word of demoWords())
    await useWords.getState().add(book.id, word, book.totalPages);
}

/**
 * One unread message older than every read conversation, so it shows at the top of Messages all
 * the same.
 */
async function makeOldUnread(now: number): Promise<void> {
  const db = await services().db;
  const { peer, text, at } = demoOldUnread(now);
  await insertOutboundDirect(db, {
    id: ulid(now, Math.random),
    peer,
    sender: peer,
    text,
    replyTo: null,
    quote: null,
    ts: at,
    status: 'delivered',
    spoiler: false,
  });
  await useDirect.getState().refresh();
}

/**
 * Conversations, circle chats, friends in every state, a blocked phone and phones seen nearby
 * lately, so every part of Messages has something to show (1.0.0).
 */
async function makeDemoMessages(now: number, made: DemoMade): Promise<void> {
  const db = await services().db;
  await meshReady();
  const me = services().mesh.address() ?? '';
  const demo = demoMessaging(now);

  // Each person's thread: read up to the trailing unread ones, which go in after the mark.
  const peers = [...new Set(demo.directs.map(d => d.peer))];
  for (const peer of peers) {
    const thread = demo.directs.filter(d => d.peer === peer);
    const ids = thread.map(() => ulid(now, Math.random));
    const unread = demo.unreadFrom[peer] ?? 0;
    const write = async (i: number) => {
      const d = thread[i];
      const quoted = d.quoteOf === undefined ? null : thread[d.quoteOf];
      await insertOutboundDirect(db, {
        id: ids[i],
        peer,
        sender: d.fromMe ? me : peer,
        text: d.text,
        replyTo: quoted ? ids[d.quoteOf!] : null,
        quote: quoted
          ? { sender: quoted.fromMe ? me : peer, text: quoted.text }
          : null,
        ts: d.at,
        status: d.status,
        spoiler: d.spoiler === true,
      });
    };
    for (let i = 0; i < thread.length - unread; i++) await write(i);
    await markDirectRead(db, peer);
    for (let i = thread.length - unread; i < thread.length; i++) await write(i);
  }

  // Each circle's chats, the same way: everything before the last few is read.
  const circles = useCircles
    .getState()
    .circles.filter(c => made.circles.includes(c.id));
  for (const name of [...new Set(demo.circleChats.map(c => c.circle))]) {
    const circle = circles.find(c => c.name === name);
    if (!circle) continue;
    const chats = demo.circleChats.filter(c => c.circle === name);
    const ids = chats.map(() => ulid(now, Math.random));
    const unread = demo.circleUnread[name] ?? 0;
    const write = async (i: number) => {
      const c = chats[i];
      const replied = c.replyTo === undefined ? null : chats[c.replyTo];
      await insertOutbound(db, {
        id: ids[i],
        circleId: circle.id,
        sender: c.sender,
        text: c.text,
        page: c.page,
        chapter: null,
        replyTo: replied ? ids[c.replyTo!] : null,
        quote: null,
        ts: c.at,
        status: 'delivered',
        bookId: c.book,
        spoiler: false,
      });
    };
    for (let i = 0; i < chats.length - unread; i++) await write(i);
    for (const book of [...new Set(chats.map(c => c.book))])
      await markChatRead(db, circle.id, book);
    for (let i = chats.length - unread; i < chats.length; i++) await write(i);
  }

  const profileId = useProfiles.getState().active()?.id ?? '';
  for (const f of demo.friends)
    await upsertFriend(db, {
      address: f.address,
      profileId,
      days: f.days,
      since: f.since,
      lapsesAt: lapsesAt(f.since, f.days),
      lastReviewed: f.since,
      state: f.state,
      card: null,
    });
  for (const address of demo.blocked) await setBlocked(db, address, true, now);
  for (const [address, at] of Object.entries(demo.nearAgo))
    await noteDemoNear(address, at);

  await useDirect.getState().refresh();
  await useFriends.getState().load(now);
  await usePeople.getState().refresh();
  await useCircles.getState().refresh();
  await useNoticeState.getState().load(now);
}

/**
 * People for every People filter: circle mates by name, people who messaged you, and phones seen
 * nearby.
 */
async function addDemoPeople(now: number): Promise<void> {
  for (const person of demoPeople(now)) {
    if (person.kind === 'member' && person.name)
      await noteMember(person.address, person.name, person.at);
    if (person.kind === 'messaged') {
      await noteMessage(person.address, person.at);
      await noteProfile(person.address, person.name, person.at);
    }
    if (person.kind === 'nearby') {
      await noteDemoNear(person.address, person.at);
      await noteProfile(person.address, person.name, person.at);
    }
  }
  await usePeople.getState().refresh();
}

/**
 * Starts the cover run and waits for the demo's own books, not for every bare book the reader
 * has: the run goes on without it. The bar follows the covers as they come.
 */
async function demoCovers(
  ids: string[],
  step: (steps?: number) => void,
): Promise<void> {
  let taken = 0;
  const follow = () => {
    const { covers } = useLibrary.getState();
    const here = ids.filter(id => covers[id]).length;
    const due = Math.floor((here / ids.length) * COVER_STEPS);
    if (due > taken) step(due - taken);
    taken = Math.max(taken, due);
    return here === ids.length;
  };
  let stop = () => {};
  const allHere = new Promise<void>(resolve => {
    stop = useLibrary.subscribe((state, previous) => {
      if (state.covers !== previous.covers && follow()) resolve();
    });
    if (follow()) resolve();
  });
  const run = sweepCovers().catch(error => console.warn('[demo]', error));
  await Promise.race([allHere, run]);
  stop();
  step(COVER_STEPS - taken);
}

/**
 * The covers, details and editions of the demo's own books, then the first finished book's locked
 * covers found and one of them unlocked. The covers come through the one cover run (2026-12-16), so the demo shows its
 * order, Reading now first and down Shelf, each cover as it comes, and on Android the "Getting
 * covers" notification. Anything that can't be reached is left for the run's retries and the
 * book view.
 */
async function lookUpDemoBooks(
  ids: string[],
  step: (steps?: number) => void,
): Promise<void> {
  const lookup = bookLookup();
  if (!(await lookup.online().catch(() => false))) {
    step(COVER_STEPS + ids.length);
    return;
  }
  await demoCovers(ids, step);
  for (const id of ids) {
    step();
    const book = useLibrary.getState().books.find(b => b.id === id);
    if (!book?.isbn) continue;
    try {
      await useLibrary.getState().fetchDetails(id);
    } catch (error) {
      console.warn('[demo]', error);
    }
  }
  await useUnlocks.getState().refresh();
  const finished = useLibrary
    .getState()
    .books.find(b => ids.includes(b.id) && b.status === 'finished');
  if (!finished) return;
  // Its covers are found as a Find more covers tap would (2026-12-16), then one is opened from
  // the phone: the pull card shows the rest. The other books show the dotted box.
  await useEditionCovers
    .getState()
    .findMore(finished.id)
    .catch(error => console.warn('[demo]', error));
  const coverId = useUnlocks.getState().ahead.ready[finished.id]?.[0];
  if (
    coverId !== undefined &&
    useBloom.getState().balance >= UNLOCK_COST.normal
  )
    await useUnlocks
      .getState()
      .unlock(
        finished.id,
        coverId,
        Math.random,
        readNumberOf(finished.id, useLibrary.getState().reads),
      )
      .catch(error => console.warn('[demo]', error));
}

// Removing it (1.1)

/** How long after an old mark's time what its run made can be dated. */
const OLD_DEMO_RUN_MS = 3_600_000;

/**
 * What a demo added before 1.1 made, which wrote nothing down: circles by name, books by title and
 * author, and its list, each only when made within the hour after a part of the demo ran, so a
 * copy of the reader's own is never taken for the demo's. Its goal can't be told from the reader's.
 */
async function adoptOldDemo(): Promise<DemoMade> {
  const db = await services().db;
  const runs: number[] = [];
  for (const mark of OLD_DEMO_MARKS) {
    const at = Number((await kvGet(db, mark)) ?? NaN);
    if (Number.isFinite(at)) runs.push(at);
  }
  const during = (at: number) =>
    runs.some(run => at >= run && at <= run + OLD_DEMO_RUN_MS);
  const names = demoCircleNames();
  const rooms = await db.execute('SELECT id, name, joined_at FROM rooms');
  await useLists.getState().refresh();
  const books = useLibrary
    .getState()
    .books.filter(b => !b.pick && demoOriginal(b) && during(b.addedAt));
  const list = useLists
    .getState()
    .lists.find(l => l.name === DEMO_LIST && during(l.createdAt));
  return {
    circles: rooms.rows
      .filter(
        r => names.includes(String(r.name)) && during(Number(r.joined_at)),
      )
      .map(r => String(r.id)),
    books: books.map(b => b.id),
    list: list
      ? {
          id: list.id,
          books: books
            .filter(b =>
              demoLibrary(0)
                .slice(0, 2)
                .some(d => d.title === b.title),
            )
            .map(b => b.id),
        }
      : null,
    goal: false,
  };
}

/**
 * Removes everything the demo made, and nothing else (1.1). A demo book the reader used stays with
 * what they added, without the made-up reading; a circle a real person joined stays with its book.
 * Sends nothing. The record goes last, so a removal that was stopped can be run again.
 */
export async function removeDemo(): Promise<void> {
  if (busy(useDemo.getState().phase)) return;
  useDemo.setState({ phase: 'removing', progress: 0 });
  try {
    await useLibrary.getState().refresh();
    const made = (await readMade()) ?? (await adoptOldDemo());
    await saveMade(made);
    const step = counter(made.circles.length + made.books.length + 3);
    await services().notifier?.replaceScheduled('demo:', []);
    // While its circles are still linked: a book of one that stays is the circle's.
    const { links } = useLibrary.getState();
    const kept = new Set<string>();
    for (const circle of made.circles) {
      if (await othersIn(circle)) kept.add(circle);
      else await removeCircleForGood(circle);
      step();
    }
    const circleBooks = new Set(
      links.filter(l => kept.has(l.circleId)).map(l => l.bookId),
    );
    await removeDemoList(made);
    step();
    for (const id of made.books) {
      if (!circleBooks.has(id)) await removeDemoBook(id, made);
      step();
    }
    await removeDemoPeople();
    step();
    if (made.goal && useLibrary.getState().goal === DEMO_GOAL)
      await useLibrary.getState().setGoal(null);
    const db = await services().db;
    const report = await kvGet(db, KV_CRASH_REPORT);
    if (report !== null && isDemoCrash(report))
      await kvDelete(db, KV_CRASH_REPORT);
    for (const mark of OLD_DEMO_MARKS) await kvDelete(db, mark);
    await kvDelete(db, KV_DEMO_MADE);
    await refreshAll();
    step();
  } finally {
    useDemo.setState({ phase: (await demoAdded()) ? 'added' : 'none' });
  }
}

/** Whether anyone real is in a circle with you. The demo can't put anyone in one. */
async function othersIn(circle: string): Promise<boolean> {
  await meshReady();
  const { mesh } = services();
  const me = mesh.address();
  const info = await mesh.circleInfo(circle);
  return info !== null && info.members.some(address => address !== me);
}

/** The demo's list, unless it was renamed or holds a book the reader put there. */
async function removeDemoList(made: DemoMade): Promise<void> {
  if (!made.list) return;
  await useLists.getState().refresh();
  const { id, books } = made.list;
  const { lists, members } = useLists.getState();
  const untouched =
    lists.find(l => l.id === id)?.name === DEMO_LIST &&
    (members[id] ?? []).every(book => books.includes(book));
  if (untouched) await useLists.getState().remove(id);
}

async function removeDemoBook(id: string, made: DemoMade): Promise<void> {
  const db = await services().db;
  const state = useLibrary.getState();
  const book = state.books.find(b => b.id === id);
  if (!book) return;
  const sessions = state.sessions.filter(s => s.bookId === id);
  const words = (await listWords(db)).filter(w => w.bookId === id);
  const quotes = (await listQuotes(db)).filter(q => q.bookId === id);
  const reads = state.reads.filter(r => r.bookId === id);
  // The session the demo left waiting goes; one of the reader's own means the book is in use.
  const draft = parseDraft(await kvGet(db, KV_LOG_DRAFT));
  const { timer } = useLog.getState();
  const timed = timer?.bookId === id;
  const waits = draft?.bookId === id || timed;
  const demoWaits =
    draft?.bookId === id &&
    (!timed ||
      (timer.runningSince === null &&
        timer.accumulatedMs === DEMO_DRAFT_MINUTES * 60_000)) &&
    draft.thought === DEMO_DRAFT_THOUGHT &&
    draft.minutes === DEMO_DRAFT_MINUTES &&
    draft.quote === '';
  const onOwnList = Object.entries(useLists.getState().members).some(
    ([list, members]) =>
      members.includes(id) &&
      !(list === made.list?.id && made.list.books.includes(id)),
  );
  const { rows: real } = await db.execute(
    `SELECT 1 FROM loans WHERE book_id = ? AND id NOT GLOB 'demo-loan-*' LIMIT 1`,
    [id],
  );
  const { rows: bought } = await db.execute(
    'SELECT 1 FROM bloom_ledger WHERE key GLOB ? AND amount < 0 LIMIT 1',
    [`unlock:${id}:*`],
  );
  // A side photographed or a note of the reader's own makes the copy theirs (1.2).
  const copy = await getCopy(db, id);
  const ownCopy =
    copy !== null &&
    (copy.frontSource === 'photo' ||
      copy.spine !== null ||
      copy.back !== null ||
      (copy.cameFrom !== null && copy.cameFrom !== DEMO_COPY.cameFrom));
  const elsewhere =
    ownCopy ||
    state.links.some(l => l.bookId === id) ||
    onOwnList ||
    quotes.some(q => !isDemoQuote(q)) ||
    (waits && !demoWaits) ||
    real.length > 0 ||
    bought.length > 0;
  if (demoWaits) {
    if (useLogPage.getState().open?.bookId === id)
      useLogPage.getState().close();
    await useLogDraft.getState().clear();
    if (timed) useLog.getState().stopTimer();
  }
  if (
    !demoBookUsed({ book, sessions, words, reads: reads.length, elsewhere })
  ) {
    await state.remove(id);
    return;
  }
  const original = demoOriginal(book);
  if (!original) return;
  for (const session of sessions)
    if (isDemoSession(original, session))
      await deleteSessionRow(db, session.id);
  for (const word of words) if (isDemoWord(word)) await deleteWord(db, word.id);
  for (const quote of quotes)
    if (isDemoQuote(quote)) await deleteQuote(db, quote.id);
  if (copy?.cameFrom === DEMO_COPY.cameFrom)
    await setCopyStory(db, id, { cameFrom: null, condition: null }, Date.now());
  // The made-up finish, when the reader has since started the book again.
  for (const read of reads)
    if (
      original.review !== null &&
      read.rating === original.rating &&
      read.review === original.review
    )
      await deleteRead(db, id, read.finishedAt);
  await updateBook(db, withoutDemoAnswers(book));
  if (original.pageSet !== undefined && book.pageSet === original.pageSet)
    await clearPageSet(db, id);
  await useLibrary.getState().refresh();
  await syncBook(id);
}

/** The made-up people with their conversations, friendships and loans. */
async function removeDemoPeople(): Promise<void> {
  const db = await services().db;
  for (const [table, column] of [
    ['messages', 'peer'],
    // Their messages in a circle that stays.
    ['messages', 'sender'],
    ['direct_reads', 'peer'],
    ['friends', 'address'],
    ['blocked_peers', 'address'],
    ['people', 'address'],
  ])
    await db.execute(`DELETE FROM ${table} WHERE ${column} GLOB ?`, [
      DEMO_PEOPLE,
    ]);
  await db.execute("DELETE FROM loans WHERE id GLOB 'demo-loan-*'");
}

async function refreshAll(): Promise<void> {
  await useLibrary.getState().refresh();
  await useLists.getState().refresh();
  await useWords.getState().load();
  await useQuotes.getState().load();
  await useLoans.getState().load();
  await useDirect.getState().refresh();
  await useFriends.getState().load();
  await usePeople.getState().refresh();
  await useCircles.getState().refresh();
  await useEvents.getState().refresh();
  await useNoticeState.getState().load();
}
