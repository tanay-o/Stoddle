// SPDX-License-Identifier: AGPL-3.0-or-later
import { ulid } from 'ulid';

import { kvGet, kvSet } from '../data/kv';
import { markChatRead } from '../data/circles';
import {
  insertOutboundDirect,
  markDirectRead,
  setBlocked,
} from '../data/direct';
import { upsertFriend } from '../data/friends';
import { putCover, putPageSet, setOlWork } from '../data/library';
import { PICKS_CATALOG } from '../domain/picksCatalog';
import { upsertLoan } from '../data/loans';
import { insertOutbound } from '../data/messages';
import { lapsesAt } from '../domain/friends';
import { bookLookup } from '../data/bookLookup';
import {
  DEMO_GOAL,
  demoCircles,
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
import { NO_NOTES, hasNotes } from '../domain/sessionNotes';
import type { SessionNotes } from '../domain/sessionNotes';
import { UNLOCK_COST } from '../domain/bloom';
import { readNumberOf } from '../domain/unlocks';
import { shareWithCircle, useCircle } from './circle';
import { useLists } from './lists';
import { useLoans } from './loans';
import { useCircles } from './circles';
import { useDirect } from './direct';
import { useFriends } from './friends';
import { useNoticeState } from './notices';
import { useProfiles } from './profiles';
import { useBloom, withoutEarning } from './bloom';
import { useEditionCovers } from './editionCovers';
import { useUnlocks } from './unlocks';
import { useEvents } from './events';
import { meshReady } from './identity';
import { sweepCovers, useLibrary } from './library';
import { KV_TIMER, useLog } from './log';
import { useWords } from './words';
import {
  noteDemoNear,
  noteMember,
  noteMessage,
  noteProfile,
  usePeople,
} from './people';
import { services } from './services';
import { deviceTimeZone } from './stats';
import { KV_LOG_DRAFT, useLogDraft } from './logDraft';
import { useLogPage } from './logPage';
import { bookPage } from '../domain/library';
import { parseDraft } from '../domain/logDraft';
import type { LogDraft } from '../domain/logDraft';
import type { ReadingTimer } from '../domain/readingTimer';

export const KV_DEMO_ADDED = 'demo_added';
export const KV_DEMO_MESSAGES = 'demo_messages_added';
/** The old unread message that shows unread-first (1.0.0), added to every phone once. */
export const KV_DEMO_OLD_UNREAD = 'demo_old_unread_added';

/** Project Hail Mary's quotes, notes and words, added to every phone once. */
export const KV_DEMO_NOTES = 'demo_notes_added';

/** Lending's demo loans (2026-12-02), added to every phone once. */
export const KV_DEMO_LOANS = 'demo_loans_added';

/** A Log reading session waiting on the dial (1.0.0), added to every phone once. */
export const KV_DEMO_LOG_DRAFT = 'demo_log_draft_added';

/**
 * Open Library IDs on the demo's books (2026-12-16), from the picks catalog by title, so Edit
 * book shows the field filled. Added to every phone once.
 */
export const KV_DEMO_OL_WORKS = 'demo_ol_works_added';

/** A circle made from a book on the shelf (1.1). Added to every phone once. */
export const KV_DEMO_SHELF_CIRCLE = 'demo_shelf_circle_added';

/** Pride and Prejudice's page moved back, with a session after it (1.1), on every phone once. */
export const KV_DEMO_PAGE_BACK = 'demo_page_back_added';

/** Jane Eyre with weeks of timed reading, for Reading stats (1.1), on every phone once. */
export const KV_DEMO_STATS = 'demo_stats_added';
/** The Left Hand of Darkness on the shelf twice, to merge (1.1), on every phone once. */
export const KV_DEMO_DOUBLE = 'demo_double_added';

export async function demoMessagesAdded(): Promise<boolean> {
  return (
    (await marked(KV_DEMO_MESSAGES)) &&
    (await marked(KV_DEMO_OLD_UNREAD)) &&
    (await marked(KV_DEMO_NOTES)) &&
    (await marked(KV_DEMO_LOANS)) &&
    (await marked(KV_DEMO_LOG_DRAFT)) &&
    (await marked(KV_DEMO_OL_WORKS)) &&
    (await marked(KV_DEMO_SHELF_CIRCLE)) &&
    (await marked(KV_DEMO_PAGE_BACK)) &&
    (await marked(KV_DEMO_STATS)) &&
    (await marked(KV_DEMO_DOUBLE))
  );
}

async function marked(key: string): Promise<boolean> {
  return (await kvGet(await services().db, key)) !== null;
}

export const KV_DEMO_NOTIFICATIONS = 'demo_notifications_added';

export async function demoNotificationsAdded(): Promise<boolean> {
  return (await kvGet(await services().db, KV_DEMO_NOTIFICATIONS)) !== null;
}

/**
 * Schedules a sample of every kind of notification, a few seconds apart, so they can be seen and
 * tapped. Runs once per phone, also one that ran the demo before. False, and not marked, while the
 * phone doesn't allow notifications.
 */
export async function addDemoNotifications(now = Date.now()): Promise<boolean> {
  const { notifier, db } = services();
  if (await demoNotificationsAdded()) return true;
  if (!notifier || (await notifier.permission()) !== 'allowed') return false;
  const circle = useCircles
    .getState()
    .circles.find(c => c.name === 'Arrakis Readers');
  const event = circle
    ? useEvents.getState().byCircle[circle.id]?.events[0]
    : undefined;
  await notifier.replaceScheduled(
    'demo:',
    demoNotifications(
      now,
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
  await kvSet(await db, KV_DEMO_NOTIFICATIONS, String(now));
  return true;
}

export async function demoAdded(): Promise<boolean> {
  return (await kvGet(await services().db, KV_DEMO_ADDED)) !== null;
}

/**
 * Makes the demo through the same store calls the screens use, so everything is real: three
 * circles (the phone owner is admin, logs and meetups sync; Arrakis Readers reads three books),
 * and a library with a book on every pile, with session notes, ratings, a review and a reason for
 * putting one down, and a yearly goal. With `lookups` (the Internet setting allows it, the screen
 * asked), every book's cover, details and editions come from Open Library, as a scan would fetch
 * them, and one finished book unlocks a cover. Runs once per phone; a reset clears the mark.
 */
export async function addDemoCircles(
  now = Date.now(),
  options: { lookups?: boolean } = {},
): Promise<void> {
  if (await demoAdded()) return;
  // Nothing the demo does earns or costs Bloom, then or later.
  await withoutEarning(() => makeDemo(now, options));
}

async function makeDemo(
  now: number,
  { lookups = false }: { lookups?: boolean },
): Promise<void> {
  await meshReady();
  const me = services().mesh.address() ?? '';
  for (const demo of demoCircles(now, deviceTimeZone())) {
    const created = await useCircles.getState().createCircle({
      ...demo.input,
      // A book of its own: made-up reading never lands on a book of yours (1.1).
      libraryBookId: null,
    });
    if (!created.ok) throw new Error(created.errors.join(', '));
    // A chat-only circle has no book to read or log (0.11.0).
    if (demo.input.noBook) continue;
    // Making the circle put its book in the library, linked; the reading goes there.
    const link = useLibrary
      .getState()
      .links.find(l => l.circleId === created.id);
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
    if (lookups)
      await useCircle
        .getState()
        .fetchCovers()
        .catch(error => console.warn('[demo]', error));
  }

  await addDemoPeople(now);

  const library = useLibrary.getState();
  await library.setGoal(DEMO_GOAL);
  const added: string[] = [];
  for (const book of demoLibrary(now)) {
    const result = await useLibrary.getState().addBook({
      title: book.title,
      author: book.author,
      totalPages: book.totalPages,
      isbn: book.isbn,
      status: book.status === 'want' ? 'want' : 'reading',
    });
    if (!result.ok) throw new Error(result.errors.join(', '));
    added.push(result.id);
    for (const { endedAt, notes, ...pages } of book.sessions)
      await useLog
        .getState()
        .log(result.id, { ...pages, source: 'manual', notes }, endedAt);
    if (book.finish) await useLibrary.getState().finish(result.id, book.finish);
    if (book.stopped) await useLibrary.getState().stop(result.id, book.stopped);
  }

  // A list of your own (0.10.0), so Me's wheel has one to open.
  const listId = await useLists.getState().create('Summer reads');
  if (listId)
    for (const bookId of added.slice(0, 2))
      await useLists.getState().add(listId, bookId);

  if (lookups) await lookUpDemoBooks(added);
  await kvSet(await services().db, KV_DEMO_ADDED, String(now));
  await useCircles.getState().refresh();
  await makeAllMessages(now);
}

/**
 * Conversations, circle chats, friends in every state, a blocked phone and phones seen nearby
 * lately, so every part of Messages has something to show (1.0.0). Needs the demo circles; runs
 * once per phone, also on one that ran the demo before messages were part of it.
 */
export async function addDemoMessages(now = Date.now()): Promise<void> {
  if (await demoMessagesAdded()) return;
  await withoutEarning(() => makeAllMessages(now));
}

async function makeAllMessages(now: number): Promise<void> {
  await makeDemoMessages(now);
  await makeOldUnread(now);
  await makeBookNotes(now);
  await makeDemoLoans(now);
  await makeDemoLogDraft(now);
  await makeDemoOlWorks(now);
  await makeDemoShelfCircle(now);
  await makeDemoPageBack(now);
  await makeDemoStats(now);
  await makeDemoDouble(now);
}

/**
 * The book whose timed sessions fill Reading stats and its own story (1.1). A copy you already
 * have is left alone, so made-up reading never lands on it.
 */
async function makeDemoStats(now: number): Promise<void> {
  if (await marked(KV_DEMO_STATS)) return;
  await useLibrary.getState().refresh();
  const { sessions, ...book } = demoStatsBook(now, deviceTimeZone());
  const here = useLibrary
    .getState()
    .books.some(b => b.isbn === book.isbn || b.title === book.title);
  if (!here) {
    const made = await useLibrary
      .getState()
      .addBook({ ...book, status: 'reading' });
    if (!made.ok) throw new Error(made.errors.join(', '));
    for (const { endedAt, notes, ...pages } of sessions)
      await useLog
        .getState()
        .log(made.id, { ...pages, source: 'timer', notes }, endedAt);
  }
  await kvSet(await services().db, KV_DEMO_STATS, String(now));
}

/**
 * The Left Hand of Darkness typed in a second time, with another page count and a session of its
 * own (1.1): Shelf offers to merge it with the copy a circle reads. It wears the same cover. Only
 * while the book is there once.
 */
async function makeDemoDouble(now: number): Promise<void> {
  if (await marked(KV_DEMO_DOUBLE)) return;
  const db = await services().db;
  await useLibrary.getState().refresh();
  const { books, covers, selectedId, select } = useLibrary.getState();
  const copies = books.filter(b => b.title === 'The Left Hand of Darkness');
  const book = copies[0];
  if (book && copies.length === 1) {
    const added = await useLibrary.getState().addBook({
      title: book.title,
      author: book.author,
      totalPages: book.totalPages + 16,
      status: 'reading',
    });
    if (!added.ok) throw new Error(added.errors.join(', '));
    if (book.olWork) await setOlWork(db, added.id, book.olWork, true);
    const cover = covers[book.id];
    if (cover) await putCover(db, added.id, cover);
    await useLog.getState().log(
      added.id,
      {
        startPage: 0,
        endPage: 24,
        minutes: 35,
        source: 'manual',
        notes: { ...NO_NOTES, note: 'The ice, and the two of them on it.' },
      },
      now - 30 * 3_600_000,
    );
    // The shelf stays on the book it was on.
    if (selectedId) select(selectedId);
  }
  await kvSet(db, KV_DEMO_DOUBLE, String(now));
}

/** A circle reading the demo's own Project Hail Mary, which stays on the shelf once. */
async function makeDemoShelfCircle(now: number): Promise<void> {
  if (await marked(KV_DEMO_SHELF_CIRCLE)) return;
  await useLibrary.getState().refresh();
  const input = demoShelfCircle(now, deviceTimeZone());
  const book = useLibrary
    .getState()
    .books.find(b => b.isbn === input.isbn && b.status === 'reading');
  if (book) {
    const made = await useCircles.getState().createCircle({
      ...input,
      totalPages: book.totalPages || input.totalPages,
      libraryBookId: book.id,
    });
    if (!made.ok) throw new Error(made.errors.join(', '));
  }
  await kvSet(await services().db, KV_DEMO_SHELF_CIRCLE, String(now));
}

/**
 * Pride and Prejudice was logged to page 55, then its page was moved back to 30 and read on to 42
 * (1.1): History keeps all three sessions. Only while the book holds just the demo's own reading.
 */
async function makeDemoPageBack(now: number): Promise<void> {
  if (await marked(KV_DEMO_PAGE_BACK)) return;
  const db = await services().db;
  await useLibrary.getState().refresh();
  const { books, sessions } = useLibrary.getState();
  const book = books.find(
    b =>
      b.title === 'Pride and Prejudice' &&
      b.status === 'reading' &&
      b.pageSet === undefined,
  );
  const own = sessions.filter(s => s.bookId === book?.id);
  if (book && own.length === 2 && bookPage(book, own) === 55) {
    const last = Math.max(...own.map(s => s.endedAt));
    await putPageSet(db, book.id, 30, last + 1);
    await useLog
      .getState()
      .log(
        book.id,
        { startPage: 30, endPage: 42, minutes: 18, source: 'manual' },
        Math.max(last + 2, now - 2 * 3_600_000),
      );
  }
  await kvSet(db, KV_DEMO_PAGE_BACK, String(now));
}

/** Each demo book the picks catalog has gets its ID, unless it has one. */
async function makeDemoOlWorks(now: number): Promise<void> {
  if (await marked(KV_DEMO_OL_WORKS)) return;
  const db = await services().db;
  await useLibrary.getState().refresh();
  const titles = new Set(demoLibrary(now).map(b => b.title.toLowerCase()));
  for (const book of useLibrary.getState().books) {
    if (book.olWork || !titles.has(book.title.toLowerCase())) continue;
    const pick = PICKS_CATALOG.find(
      p => p.title.toLowerCase() === book.title.toLowerCase(),
    );
    if (pick) await setOlWork(db, book.id, pick.workId, true);
  }
  await useLibrary.getState().refresh();
  await kvSet(db, KV_DEMO_OL_WORKS, String(now));
}

/**
 * A Log reading session on Project Hail Mary, paused at 18 minutes with a few pages turned and a
 * thought typed, so the dial shows it waiting (1.0.0). Never over a session or timer of your own.
 */
async function makeDemoLogDraft(now: number): Promise<void> {
  if (await marked(KV_DEMO_LOG_DRAFT)) return;
  const db = await services().db;
  const mark = () => kvSet(db, KV_DEMO_LOG_DRAFT, String(now));
  const yours =
    parseDraft(await kvGet(db, KV_LOG_DRAFT)) !== null ||
    useLog.getState().timer !== null ||
    useLogPage.getState().open !== null;
  if (yours) {
    await mark();
    return;
  }
  await useLibrary.getState().refresh();
  const { books, sessions } = useLibrary.getState();
  const book = books.find(b => b.title === 'Project Hail Mary');
  if (!book) {
    await mark();
    return;
  }
  const from = bookPage(
    book,
    sessions.filter(s => s.bookId === book.id),
  );
  const timer: ReadingTimer = {
    bookId: book.id,
    runningSince: null,
    accumulatedMs: 18 * 60_000,
  };
  useLog.setState({ timer });
  await kvSet(db, KV_TIMER, JSON.stringify(timer));
  const draft: LogDraft = {
    v: 1,
    bookId: book.id,
    startPage: from,
    endPage: Math.min(book.totalPages, from + 12),
    minutes: 18,
    quote: '',
    quotePage: '',
    thought: 'Rocky is the best part so far.',
    tab: 'notes',
  };
  await kvSet(db, KV_LOG_DRAFT, JSON.stringify(draft));
  await mark();
  await useLogDraft.getState().restoreDraft();
}

/**
 * A loan in every state (`demoLoans`): the lent books become owned, and the borrowed one is added
 * at Reading. Written straight to the table: demo addresses never send.
 */
async function makeDemoLoans(now: number): Promise<void> {
  if (await marked(KV_DEMO_LOANS)) return;
  const db = await services().db;
  const library = useLibrary.getState();
  await library.refresh();
  const ids: Record<string, string> = {};
  for (const title of ['Circe', 'Piranesi', 'The Hobbit', 'Ulysses']) {
    const book = useLibrary.getState().books.find(b => b.title === title);
    if (!book) continue;
    ids[title] = book.id;
    if (!book.owned) await useLibrary.getState().setOwned(book.id, true);
  }
  const have = useLibrary
    .getState()
    .books.find(b => b.title === DEMO_BORROWED.title);
  if (have) ids.borrowed = have.id;
  else {
    const added = await useLibrary.getState().addBook({
      title: DEMO_BORROWED.title,
      author: DEMO_BORROWED.author,
      totalPages: DEMO_BORROWED.totalPages,
      status: 'reading',
    });
    if (added.ok) ids.borrowed = added.id;
  }
  const profileId = useProfiles.getState().profiles[0]?.id ?? '';
  for (const loan of demoLoans(now, ids))
    if (loan.bookId !== '' || loan.state === 'offered')
      await upsertLoan(db, { ...loan, profileId });
  await useLoans.getState().load();
  await kvSet(db, KV_DEMO_LOANS, String(now));
}

/**
 * Gives Project Hail Mary its notes and words. A fresh demo logged the notes already; on a phone
 * that ran an older one, only the demo's own sessions that hold nothing are filled, so nothing
 * you wrote or changed is replaced.
 */
async function makeBookNotes(now: number): Promise<void> {
  if (await marked(KV_DEMO_NOTES)) return;
  const db = await services().db;
  await useLibrary.getState().refresh();
  const demo = demoLibrary(now).find(b => b.title === 'Project Hail Mary');
  const book = useLibrary
    .getState()
    .books.find(b => b.title === demo?.title && b.isbn === demo?.isbn);
  if (demo && book) {
    for (const { notes, startPage, endPage, minutes } of demo.sessions) {
      const session = useLibrary
        .getState()
        .sessions.find(
          s =>
            s.bookId === book.id &&
            s.startPage === startPage &&
            s.endPage === endPage &&
            s.minutes === minutes,
        );
      if (notes && session && isBlank(session.notes))
        await useLog.getState().edit(book.id, session, notes);
    }
    await useWords.getState().load();
    const kept = new Set(
      useWords
        .getState()
        .words.filter(w => w.bookId === book.id)
        .map(w => w.word.toLowerCase()),
    );
    for (const word of demoWords())
      if (!kept.has(word.word.toLowerCase()))
        await useWords.getState().add(book.id, word, book.totalPages);
  }
  await kvSet(db, KV_DEMO_NOTES, String(now));
}

const isBlank = (notes: SessionNotes) =>
  !hasNotes(notes) && notes.quotePage === null;

/**
 * One unread message older than every read conversation, so it shows at the top of Messages all
 * the same. Its own mark: a phone that ran the messages demo before gets just this.
 */
async function makeOldUnread(now: number): Promise<void> {
  if (await marked(KV_DEMO_OLD_UNREAD)) return;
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
  await kvSet(db, KV_DEMO_OLD_UNREAD, String(now));
  await useDirect.getState().refresh();
}

async function makeDemoMessages(now: number): Promise<void> {
  if (await marked(KV_DEMO_MESSAGES)) return;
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
  const circles = useCircles.getState().circles;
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

  await kvSet(db, KV_DEMO_MESSAGES, String(now));
  await useDirect.getState().refresh();
  await useFriends.getState().load(now);
  await usePeople.getState().refresh();
  await useCircles.getState().refresh();
  await useNoticeState.getState().load(now);
}

/**
 * People for every People filter: circle mates by name, people who messaged you, and phones seen
 * nearby. Reset this phone, the demo's only way out, wipes them with everything else.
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
 * The covers, details and editions of the demo's own books, then the first finished book's locked
 * covers found and one of them unlocked. The covers come through the one cover run (2026-12-16), so the demo shows its
 * order, Reading now first and down Shelf, each cover as it comes, and on Android the "Getting
 * covers" notification. Anything that can't be reached is left for the run's retries and the
 * book view.
 */
async function lookUpDemoBooks(ids: string[]): Promise<void> {
  const lookup = bookLookup();
  if (!(await lookup.online().catch(() => false))) return;
  await sweepCovers().catch(error => console.warn('[demo]', error));
  for (const id of ids) {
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
