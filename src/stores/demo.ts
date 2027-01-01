// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Adds the demo and takes it off again (rewritten for 1.2). What it adds is in `domain/demo.ts`.
 *
 * Adding is quick because nothing waits for the internet: the books, circles and messages go in, and
 * covers come afterwards in the background (`dressDemo`). As each thing is made it is written down, with
 * what it looked like (`DemoMade`). Removing compares: what is still as the demo left it goes, and
 * anything the reader changed or added stays.
 */
import { ulid } from 'ulid';
import { create } from 'zustand';

import { getCopy, putCopy, noteCopyFront } from '../data/bookCopies';
import { KV_DEMO_MADE } from '../data/demoMark';
import { bookLookup } from '../data/bookLookup';
import { deletePage, pagesOfBook, putPage } from '../data/bookPages';
import {
  recordMessage,
  recordName,
  recordNear,
  recordProfile,
} from '../data/people';
import { markChatRead } from '../data/circles';
import {
  insertOutboundDirect,
  markDirectRead,
  setBlocked,
} from '../data/direct';
import { upsertFriend } from '../data/friends';
import { kvDelete, kvGet, kvSet } from '../data/kv';
import {
  clearPageSet,
  deleteRead,
  deleteBook,
  deleteSessionRow,
  insertBook,
  listBooks,
  listSessions,
  putCover,
  putDetails,
  putSession,
  updateBook,
} from '../data/library';
import { putPick } from '../data/bookPicks';
import { putFile } from '../data/loanFiles';
import { upsertLoan } from '../data/loans';
import { insertOutbound } from '../data/messages';
import { deleteQuote, listQuotes, saveQuote } from '../data/quotes';
import { deleteWord, listWords, saveWord } from '../data/words';
import { UNLOCK_COST } from '../domain/bloom';
import type { BookCopy } from '../domain/bookCopy';
import type { OwnPage } from '../domain/bookPages';
import { NO_FACTS } from '../domain/editionFacts';
import {
  DEMO_BORROWED,
  DEMO_COPY,
  DEMO_DETAILS,
  DEMO_DOUBLE_PAGES,
  DEMO_JOINED,
  DEMO_DRAFT,
  DEMO_DRAFT_QUOTE,
  DEMO_FINISHED,
  DEMO_GOALS,
  DEMO_LIST,
  DEMO_PAGE_BACK,
  DEMO_QUOTES,
  DEMO_SHOWCASE,
  DEMO_SIZED,
  DEMO_STOPPED,
  DEMO_STRANGER,
  DEMO_TESSA,
  DEMO_WAITING,
  DEMO_WORDS,
  DEMO_WREN,
  demoCircles,
  demoSuggestion,
  demoFriends,
  DEMO_LEFT_PAGE,
  demoLoanFiles,
  demoLoans,
  demoMeetup,
  demoTheirMeetup,
  demoMessages,
  demoNextBook,
  demoNotifications,
  demoOtherSessions,
  demoPages,
  demoPeople,
  demoSessions,
} from '../domain/demo';
import type { DemoBookIds, DemoSession } from '../domain/demo';
import { SUGGESTED_COLLECTION, clearedBook } from '../domain/bookSuggestions';
import { PROFILE_COLLECTION, memberDocName, toJsonValue } from '../domain/docs';
import { isDemoCrash } from '../domain/feedback';
import { GOAL_KINDS } from '../domain/goals';
import type { Goals } from '../domain/goals';
import { lapsesAt } from '../domain/friends';
import { bookPage } from '../domain/library';
import type { BookStatus, LibraryBook } from '../domain/library';
import { parseDraft } from '../domain/logDraft';
import type { LogDraft } from '../domain/logDraft';
import {
  isOldDemoQuote,
  isOldDemoSession,
  isOldDemoWord,
  OLD_DEMO_CAME_FROM,
  OLD_DEMO_CIRCLES,
  OLD_DEMO_DRAFT,
  OLD_DEMO_LIST_BOOKS,
  oldDemoBook,
  sameText,
} from '../domain/oldDemo';
import { PICKS_CATALOG } from '../domain/picksCatalog';
import type { ReadingTimer } from '../domain/readingTimer';
import { NO_NOTES } from '../domain/sessionNotes';
import type { SessionNotes } from '../domain/sessionNotes';
import type { Session } from '../domain/types';
import { readNumberOf } from '../domain/unlocks';
import { earnBloom, useBloom, withoutEarning } from './bloom';
import { wearCover } from './bookCopies';
import { useBookPages } from './bookPages';
import { shareWithCircle, useCircle } from './circle';
import { useCirclePhotos } from './circlePhotos';
import { removeCircleForGood, useCircles } from './circles';
import { KV_CRASH_REPORT } from './crashReport';
import { quietly } from './celebrate';
import { useDirect } from './direct';
import { useEditionCovers } from './editionCovers';
import { useEvents } from './events';
import { useFriends } from './friends';
import { meshReady } from './identity';
import { sweepCovers, syncBook, useLibrary } from './library';
import { useLists } from './lists';
import { useLoans } from './loans';
import { KV_TIMER, useLog } from './log';
import { KV_LOG_DRAFT, useLogDraft } from './logDraft';
import { useLogPage } from './logPage';
import { useNoticeState } from './notices';
import { usePeople } from './people';
import { useProfiles } from './profiles';
import { useQuotes } from './quotes';
import { services } from './services';
import { readSuggestions } from './suggestedBooks';
import { deviceTimeZone } from './stats';
import { useUnlocks } from './unlocks';
import { useWords } from './words';

/** What the demo made, so Settings can remove it and nothing else (1.1). */
export { KV_DEMO_MADE };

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

/** The pictures of the demo's own copy, painted by the screen that adds it (`ui/demoPictures.ts`). */
export interface DemoArt {
  front: string;
  spine: string;
  back: string;
  page: string;
}

/** A demo book's own answers as the demo left them. */
interface BookLeft {
  title: string;
  author: string;
  totalPages: number;
  status: BookStatus;
  rating: number | null;
  review: string | null;
  reason: string | null;
  stoppedPage: number | null;
  pageSet: number | null;
}

interface DemoMade {
  circles: string[];
  books: string[];
  list: { id: string; books: string[] } | null;
  /** An older demo set the yearly goal to 24, since there was none. */
  goal: boolean;
  /** The goals the demo set (1.2), where there were none. */
  goals?: Partial<Goals>;
  /**
   * Since 1.2: each book as the demo left it, and a print of each session, word, quote, page and side
   * of a copy, by id. A record without them is of an older demo (`domain/oldDemo.ts`).
   */
  left?: Record<string, BookLeft>;
  prints?: Record<string, string>;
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
function counter(total: number): () => void {
  let done = 0;
  useDemo.setState({ progress: 0 });
  return () => {
    done = Math.min(total, done + 1);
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

/** Whether the demo, or a part of it, is on this phone. */
export async function demoAdded(): Promise<boolean> {
  const db = await services().db;
  if ((await kvGet(db, KV_DEMO_MADE)) !== null) return true;
  for (const old of OLD_DEMO_MARKS)
    if ((await kvGet(db, old)) !== null) return true;
  return false;
}

// What a thing looked like when the demo made it

/** A short mark of a long text, such as a picture: enough to see that it is another. */
function mark(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++)
    hash = (hash * 31 + text.charCodeAt(i)) % 4_294_967_291;
  return `${text.length}:${hash}`;
}
const sessionPrint = (s: Session & { notes?: SessionNotes }) =>
  mark(
    JSON.stringify([
      s.startPage,
      s.endPage,
      s.minutes,
      s.endedAt,
      Object.entries({ ...NO_NOTES, ...s.notes }).sort(),
    ]),
  );
const wordPrint = (w: {
  word: string;
  meaning: string | null;
  page: number | null;
}) => mark(JSON.stringify([w.word, w.meaning, w.page]));
const quotePrint = (q: { text: string; page: number | null }) =>
  mark(JSON.stringify([q.text, q.page]));
const pagePrint = (p: OwnPage) =>
  mark(
    JSON.stringify([
      p.page,
      p.kind,
      p.text,
      p.marks,
      p.stuck,
      p.photo,
      p.drawing,
    ]),
  );

const leftOf = (b: LibraryBook): BookLeft => ({
  title: b.title,
  author: b.author,
  totalPages: b.totalPages,
  status: b.status,
  rating: b.rating,
  review: b.review,
  reason: b.dnfReason,
  stoppedPage: b.stoppedPage,
  pageSet: b.pageSet ?? null,
});

const COPY_PARTS = ['front', 'spine', 'back', 'cameFrom', 'condition'] as const;

/** Writes down every demo book and what is on it, as it is now. */
async function noteMade(made: DemoMade): Promise<void> {
  const db = await services().db;
  const books = await listBooks(db);
  const sessions = await listSessions(db);
  const ours = (row: { bookId: string }) => made.books.includes(row.bookId);
  const prints: Record<string, string> = {};
  made.left = {};
  for (const book of books)
    if (made.books.includes(book.id)) made.left[book.id] = leftOf(book);
  for (const s of sessions.filter(ours)) prints[s.id] = sessionPrint(s);
  for (const w of (await listWords(db)).filter(ours))
    prints[w.id] = wordPrint(w);
  for (const q of (await listQuotes(db)).filter(ours))
    prints[q.id] = quotePrint(q);
  for (const id of made.books) {
    for (const page of await pagesOfBook(db, id))
      prints[page.id] = pagePrint(page);
    const copy = await getCopy(db, id);
    // A cover the app guessed is nobody's. A photographed side or a note is.
    if (copy)
      for (const part of COPY_PARTS)
        if (
          copy[part] !== null &&
          !(part === 'front' && copy.frontSource === 'guess')
        )
          prints[`${id} ${part}`] = mark(copy[part] ?? '');
  }
  made.prints = prints;
  await saveMade(made);
}

// Adding it

/** The steps of `makeDemo`, for the bar. */
const STEPS = 7;

/**
 * Adds the demo through the same store calls the screens use, so everything in it is real. Does
 * nothing while the demo is here. With `lookups` (the Internet setting allows it, the screen asked),
 * covers are looked up once it is in.
 */
export async function addDemo({
  lookups = false,
  paint,
}: {
  lookups?: boolean;
  /** Paints its copy's pictures. Without it, or if it fails, the demo is whole but for them. */
  paint?: () => Promise<DemoArt>;
} = {}): Promise<void> {
  if (busy(useDemo.getState().phase)) return;
  useDemo.setState({ phase: 'adding', progress: 0 });
  let whole = false;
  try {
    if (await demoAdded()) return;
    const art = paint
      ? await paint().catch(error => {
          console.warn('[demo]', error);
          return null;
        })
      : null;
    // Nothing the demo does earns or costs Bloom, then or later, or is celebrated.
    await quietly(() => withoutEarning(() => makeDemo(Date.now(), art)));
    whole = true;
  } catch (error) {
    const made = await readMade();
    if (made) {
      // Nothing was made (no room, say): there is nothing to remove, only to try again.
      if (made.circles.length === 0 && made.books.length === 0)
        await kvDelete(await services().db, KV_DEMO_MADE);
      else await noteMade(made);
    }
    throw error;
  } finally {
    useDemo.setState({ phase: (await demoAdded()) ? 'added' : 'none' });
  }
  if (whole && lookups)
    dressDemo().catch(error => console.warn('[demo]', error));
}

async function makeDemo(now: number, art: DemoArt | null): Promise<void> {
  const made: DemoMade = {
    circles: [],
    books: [],
    list: null,
    goal: false,
    left: {},
    prints: {},
  };
  await saveMade(made);
  const step = counter(STEPS);
  await meshReady();

  step();
  const ids = await makeBooks(now, made, art);
  step();
  await makeLoans(now, ids);
  step();
  await makeCircles(now, made, ids.showcase);
  step();
  await makePeople(now, made);
  step();
  await makeDraft(made, ids.showcase);

  // A goal of your own stays.
  const own = useLibrary.getState().goals;
  made.goals = {};
  for (const kind of GOAL_KINDS)
    if (own[kind] === null) made.goals[kind] = DEMO_GOALS[kind];
  if (Object.keys(made.goals).length > 0)
    await useLibrary.getState().setGoals({ ...own, ...made.goals });
  const list = await useLists.getState().create(DEMO_LIST);
  if (list) {
    made.list = { id: list, books: [ids.finished, ids.stopped] };
    await saveMade(made);
    for (const id of made.list.books) await useLists.getState().add(list, id);
  }
  await noteMade(made);
  // Shelf opens on the book with nearly everything on it.
  useLibrary.getState().select(ids.showcase);
  step();
  // Only samples: the demo is whole without them.
  await addNotifications(made).catch(error => console.warn('[demo]', error));
  step();
}

const newId = () => ulid(Date.now(), Math.random);

/**
 * The books with everything on them, straight to the tables in one go: through the stores each
 * session would load the whole library again. A run stopped here leaves nothing behind.
 */
async function makeBooks(
  now: number,
  made: DemoMade,
  art: DemoArt | null,
): Promise<DemoBookIds> {
  const db = await services().db;
  const day = 86_400_000;
  const logged: string[] = [];

  async function put(
    book: {
      title: string;
      author: string;
      totalPages: number;
      isbn: string | null;
    },
    more: Partial<LibraryBook>,
    sessions: readonly DemoSession[] = [],
    source: Session['source'] = 'manual',
  ): Promise<string> {
    const id = newId();
    const { title, author, totalPages, isbn } = book;
    await insertBook(db, {
      id,
      title,
      author,
      totalPages,
      isbn,
      binding: null,
      status: 'reading',
      addedAt: now,
      startedAt: sessions[0]?.endedAt ?? null,
      finishedAt: null,
      pageFloor: 0,
      rating: null,
      review: null,
      stoppedPage: null,
      dnfReason: null,
      importKey: null,
      owned: false,
      olWork: PICKS_CATALOG.find(p => p.title === title)?.workId ?? null,
      ...more,
    });
    made.books.push(id);
    for (const { notes, ...rest } of sessions) {
      const session: Session = {
        id: ulid(rest.endedAt, Math.random),
        ...rest,
        source,
      };
      await putSession(db, id, session, notes);
      logged.push(session.id);
    }
    return id;
  }

  await db.execute('BEGIN');
  try {
    // Read to the end of the last sitting, moved back a little, and read on.
    const sat = demoSessions(now, deviceTimeZone());
    const last = Math.max(...sat.map(s => s.endedAt));
    const showcase = await put(
      DEMO_SHOWCASE,
      {
        owned: true,
        pageSet: DEMO_PAGE_BACK.page,
        pageSetAt: last + 1,
        joined: [{ ...DEMO_JOINED, joinedAt: now - 3 * day }],
      },
      [
        ...sat,
        {
          ...DEMO_PAGE_BACK.session,
          endedAt: Math.max(last + 2, now - 2 * 3_600_000),
        },
      ],
      'timer',
    );
    for (const quote of DEMO_QUOTES) {
      const id = newId();
      if (quote === DEMO_QUOTES[0])
        await putPick(db, {
          bookId: showcase,
          kind: 'quote',
          ref: id,
          createdAt: now,
        });
      await saveQuote(db, {
        id,
        bookId: showcase,
        ...quote,
        createdAt: now,
      });
    }
    await saveQuote(db, {
      id: newId(),
      bookId: showcase,
      ...DEMO_DRAFT_QUOTE,
      createdAt: now,
      draft: true,
    });
    for (const word of DEMO_WORDS) {
      const id = newId();
      if (word === DEMO_WORDS[0])
        await putPick(db, {
          bookId: showcase,
          kind: 'word',
          ref: id,
          createdAt: now,
        });
      await saveWord(db, {
        id,
        bookId: showcase,
        ...word,
        createdAt: now,
      });
    }
    if (art) await putCover(db, showcase, art.front);
    await putDetails(db, showcase, { ...DEMO_DETAILS, fetchedAt: now });
    await putCopy(db, {
      bookId: showcase,
      front: art?.front ?? null,
      frontSource: art ? 'photo' : 'guess',
      spine: art?.spine ?? null,
      back: art?.back ?? null,
      ...DEMO_COPY,
      updatedAt: now,
    });
    // At 0, like all the demo does, so it never pays, also if the book is kept as the reader's.
    if (art) await earnBloom({ kind: 'photos', bookId: showcase });
    for (const page of demoPages())
      if (page.kind !== 'photo' || art)
        await putPage(db, {
          ...page,
          id: newId(),
          bookId: showcase,
          photo: page.kind === 'photo' ? art!.page : null,
          createdAt: now,
          updatedAt: now,
        });
    await putPage(db, {
      ...DEMO_LEFT_PAGE,
      id: newId(),
      bookId: showcase,
      photo: null,
      leftBy: { name: 'Jonah', loanId: 'demo-loan-back' },
      createdAt: now,
      updatedAt: now,
    });

    const finished = await put(
      DEMO_FINISHED,
      {
        status: 'finished',
        owned: true,
        finishedAt: now - 50 * day,
        ...DEMO_FINISHED.finish,
      },
      demoOtherSessions(
        DEMO_FINISHED,
        DEMO_FINISHED.totalPages,
        now - 50 * day,
      ),
    );
    const stoppedPage = 75;
    const stopped = await put(
      DEMO_STOPPED,
      {
        status: 'dnf',
        owned: true,
        finishedAt: now - 15 * day,
        stoppedPage,
        dnfReason: DEMO_STOPPED.stopped,
      },
      demoOtherSessions(DEMO_STOPPED, stoppedPage, now - 15 * day),
    );
    const waiting = await put(DEMO_WAITING, { status: 'want', owned: true });
    for (const { size, ...sized } of DEMO_SIZED) {
      const bookId = await put(sized, { status: 'want' });
      if (size)
        await putDetails(db, bookId, {
          publisher: null,
          published: null,
          subjects: [],
          description: null,
          series: null,
          edition: { ...NO_FACTS, size },
          fetchedAt: now,
        });
    }
    const borrowed = await put(DEMO_BORROWED, {
      startedAt: now,
      borrowed: true,
    });
    await put(
      { ...DEMO_SHOWCASE, isbn: null, totalPages: DEMO_DOUBLE_PAGES },
      { status: 'want' },
    );
    await noteMade(made);
    await db.execute('COMMIT');

    await useLibrary.getState().refresh();
    // Written in the ledger at 0 Bloom, so changing one of these later pays nothing either.
    await useBloom
      .getState()
      .earnAll([
        ...logged.map(sessionId => ({ kind: 'log' as const, sessionId })),
        { kind: 'rate', bookId: finished, readNumber: 1 },
      ]);
    await useQuotes.getState().load();
    await useWords.getState().load();
    return { showcase, finished, stopped, waiting, borrowed };
  } catch (error) {
    // Nothing to undo when it was the reload that failed.
    await db.execute('ROLLBACK').catch(() => made.books);
    throw error;
  }
}

/** Written straight to the table: demo addresses never send. */
async function makeLoans(now: number, ids: DemoBookIds): Promise<void> {
  const db = await services().db;
  const profileId = useProfiles.getState().profiles[0]?.id ?? '';
  for (const loan of demoLoans(now, ids))
    await upsertLoan(db, { ...loan, profileId });
  for (const file of demoLoanFiles()) await putFile(db, file);
  await useLoans.getState().load();
}

async function makeCircles(
  now: number,
  made: DemoMade,
  bookId: string,
): Promise<void> {
  const zone = deviceTimeZone();
  const { reading, chat } = demoCircles(now, zone);
  for (const input of [{ ...reading, libraryBookId: bookId }, chat]) {
    const created = await useCircles.getState().createCircle(input);
    if (!created.ok) throw new Error(created.errors.join(', '));
    made.circles.push(created.id);
    await saveMade(made);
  }
  const [circle] = made.circles;
  // As an admin who said yes: the way to their copy shows on the circle's page.
  await useCirclePhotos
    .getState()
    .share(circle!, 'main', bookId)
    .catch(error => console.warn('[demo] photos', error));
  await useEvents.getState().createEvent(circle!, {
    ...demoMeetup(now),
    hostAddress: services().mesh.address() ?? '',
  });
  // Your own meetup is no news to you: one of somebody else's waits on the dial in its colour.
  await useEvents.getState().createEvent(circle!, demoTheirMeetup(now));
  await useCircle.getState().load(circle!);
  await useCircle.getState().addBook(demoNextBook(now, zone));
  await suggestAsWren(circle!, now, zone);
  await shareWithCircle(circle!, [
    {
      key: 'quote.demo',
      item: {
        book: 'main',
        kind: 'quote',
        text: 'Till this moment I never knew myself.',
        page: 280,
        at: now,
      },
    },
  ]);
}

/** Wren's own document in the demo's circle: their name, and the book they suggest (F18). */
async function suggestAsWren(
  circle: string,
  now: number,
  zone: string,
): Promise<void> {
  const { mesh } = services();
  const doc = memberDocName(DEMO_WREN);
  await mesh.mapSet(circle, doc, PROFILE_COLLECTION, 'name', {
    kind: 'text',
    value: 'Wren',
  });
  await mesh.mapSet(
    circle,
    doc,
    SUGGESTED_COLLECTION,
    ulid(now, Math.random),
    toJsonValue({ book: clearedBook(demoSuggestion(now, zone)), at: now }),
  );
  mesh.flush(circle, doc);
  await useCircle.getState().load(circle);
  await useEvents.getState().refresh(circle);
}

/** A real person joined the demo's circle, so it stays: what Wren suggested there goes. */
async function dropWrensSuggestion(circle: string): Promise<void> {
  const { suggestions } = await readSuggestions(circle);
  const { mesh } = services();
  const doc = memberDocName(DEMO_WREN);
  for (const { id, by } of suggestions)
    if (by === DEMO_WREN)
      await mesh.mapDelete(circle, doc, SUGGESTED_COLLECTION, id);
  mesh.flush(circle, doc);
}

/** The made-up people, what they wrote, and their friendships. */
async function makePeople(now: number, made: DemoMade): Promise<void> {
  const db = await services().db;
  for (const { address, name, kind, at, look } of demoPeople(now)) {
    if (kind === 'messaged') await recordMessage(db, address, at);
    if (kind === 'nearby') await recordNear(db, address, at);
    if (name && look) await recordProfile(db, address, name, look, '', at);
    else if (name) await recordName(db, address, name, at);
  }

  const me = services().mesh.address() ?? '';
  const [reading, chat] = made.circles;
  const messages = demoMessages(now);
  for (const to of [...new Set(messages.map(m => m.to))]) {
    const thread = messages.filter(m => m.to === to);
    const circleId = to === 'reading' ? reading : to === 'chat' ? chat : null;
    const bookId = to === 'reading' ? 'main' : null;
    const read = () =>
      circleId ? markChatRead(db, circleId, bookId) : markDirectRead(db, to);
    let before: { id: string; sender: string; text: string } | null = null;
    let allRead = true;
    for (const m of thread) {
      // Everything up to here is read; what follows isn't.
      if (m.unread && allRead) {
        allRead = false;
        await read();
      }
      const id = ulid(now, Math.random);
      const sender = m.from ?? me;
      const shared = {
        id,
        sender,
        text: m.text,
        replyTo: m.replies && before ? before.id : null,
        ts: m.at,
        spoiler: m.spoiler === true,
      };
      if (circleId)
        await insertOutbound(db, {
          ...shared,
          circleId,
          page: m.page ?? 0,
          chapter: null,
          quote: null,
          status: 'delivered',
          bookId,
        });
      else
        await insertOutboundDirect(db, {
          ...shared,
          peer: to,
          quote:
            m.replies && before
              ? { sender: before.sender, text: before.text }
              : null,
          status: m.failed ? 'failed' : m.waiting ? 'waiting' : 'delivered',
        });
      before = { id, sender, text: m.text };
    }
    if (allRead) await read();
  }

  const profileId = useProfiles.getState().active()?.id ?? '';
  for (const friend of demoFriends(now))
    await upsertFriend(db, {
      ...friend,
      profileId,
      lapsesAt: lapsesAt(friend.since, friend.days),
      lastReviewed: friend.since,
      card: null,
    });
  await setBlocked(db, DEMO_STRANGER, true, now);
  await recordNear(db, DEMO_TESSA, now - 86_400_000);
  await useDirect.getState().refresh();
  await useFriends.getState().load(now);
  await usePeople.getState().refresh();
  await useCircles.getState().refresh();
  await useNoticeState.getState().load(now);
}

/** A session waiting on the dial, never over one or a timer of the reader's own. */
async function makeDraft(made: DemoMade, bookId: string): Promise<void> {
  const db = await services().db;
  const { books, sessions } = useLibrary.getState();
  const book = books.find(b => b.id === bookId);
  const yours =
    parseDraft(await kvGet(db, KV_LOG_DRAFT)) !== null ||
    useLog.getState().timer !== null ||
    useLogPage.getState().open !== null;
  if (yours || !book) return;
  const from = bookPage(
    book,
    sessions.filter(s => s.bookId === bookId),
  );
  const timer: ReadingTimer = {
    bookId,
    runningSince: null,
    accumulatedMs: DEMO_DRAFT.minutes * 60_000,
  };
  const draft: LogDraft = {
    v: 1,
    bookId,
    startPage: from,
    endPage: Math.min(book.totalPages, from + DEMO_DRAFT.pages),
    minutes: DEMO_DRAFT.minutes,
    quote: '',
    quotePage: '',
    thought: DEMO_DRAFT.thought,
    tab: 'notes',
  };
  useLog.setState({ timer });
  await kvSet(db, KV_TIMER, JSON.stringify(timer));
  await kvSet(db, KV_LOG_DRAFT, JSON.stringify(draft));
  await useLogDraft.getState().restoreDraft();
}

/** One of each kind, if the reader already allows notifications: the demo never asks. */
async function addNotifications(made: DemoMade): Promise<void> {
  const { notifier } = services();
  if (!notifier || (await notifier.permission()) !== 'allowed') return;
  const [circleId] = made.circles;
  const event = useEvents.getState().byCircle[circleId!]?.events[0];
  await notifier.replaceScheduled(
    'demo:',
    demoNotifications(
      // From now, not from when the run began: a phone refuses a time already past.
      Date.now(),
      event
        ? { type: 'meetup', circleId: circleId!, eventId: event.id, known: '' }
        : null,
    ),
  );
}

// Covers, once it is in

/** The demo's book, while the demo is here to stay. */
async function stillHere(id: string | undefined): Promise<LibraryBook | null> {
  if (useDemo.getState().phase !== 'added') return null;
  const made = await readMade();
  if (!id || !made?.books.includes(id)) return null;
  return useLibrary.getState().books.find(b => b.id === id) ?? null;
}

/**
 * Covers for the demo's books, in the background: the first book wears a printed edition's, so the
 * round button to the reader's own copy shows, the others get theirs through the app's own cover run,
 * and the finished one finds more covers and opens one. It stops when the demo is removed, and what
 * can't be reached is left for the cover run's own retries.
 */
async function dressDemo(): Promise<void> {
  const made = await readMade();
  if (
    !(await bookLookup()
      .online()
      .catch(() => false))
  )
    return;
  const [first] = made?.books ?? [];
  const printed = await bookLookup()
    .coverByIsbn(DEMO_SHOWCASE.isbn)
    .catch(() => null);
  const showcase = await stillHere(first);
  const copy = showcase && (await getCopy(await services().db, showcase.id));
  // Only over the demo's own cover: the reader may have put another on by now.
  if (
    printed &&
    showcase &&
    copy?.front &&
    copy.front === useLibrary.getState().covers[showcase.id]
  )
    await wearCover(showcase.id, printed);

  await sweepCovers();
  const [circleId] = made?.circles ?? [];
  if (circleId && useCircle.getState().circleId === circleId)
    await useCircle.getState().fetchCovers();

  const { books } = useLibrary.getState();
  const finished = books.find(
    b => made?.books.includes(b.id) && b.title === DEMO_FINISHED.title,
  );
  if (!(await stillHere(finished?.id))) return;
  await useEditionCovers.getState().findMore(finished!.id);
  if (!(await stillHere(finished?.id))) return;
  await useUnlocks.getState().refresh();
  const coverId = useUnlocks.getState().ahead.ready[finished!.id]?.[0];
  if (coverId === undefined || useBloom.getState().balance < UNLOCK_COST.normal)
    return;
  await withoutEarning(() =>
    useUnlocks
      .getState()
      .unlock(
        finished!.id,
        coverId,
        readNumberOf(finished!.id, useLibrary.getState().reads),
      ),
  );
}

// Removing it (1.1)

/** What tells the demo's own things from the reader's. */
interface Ours {
  /** The book as the demo left it, once for each way it may be. */
  books(book: LibraryBook): BookLeft[];
  session(
    book: LibraryBook,
    session: Session & { notes?: SessionNotes },
  ): boolean;
  word(word: {
    id: string;
    word: string;
    meaning: string | null;
    page: number | null;
  }): boolean;
  quote(quote: { id: string; text: string; page: number | null }): boolean;
  page(page: OwnPage): boolean;
  copyPart(copy: BookCopy, part: (typeof COPY_PARTS)[number]): boolean;
  draft: { thought: string; minutes: number };
}

/** By what was written down. */
function byRecord({ left = {}, prints = {} }: DemoMade): Ours {
  return {
    // The demo's double, once merged, leaves either copy, with answers of both.
    books: book =>
      Object.values(left).filter(
        l => l.title === book.title && l.author === book.author,
      ),
    session: (_book, s) => prints[s.id] === sessionPrint(s),
    word: w => prints[w.id] === wordPrint(w),
    quote: q => prints[q.id] === quotePrint(q),
    page: p => prints[p.id] === pagePrint(p),
    copyPart: (copy, part) => {
      const now = mark(copy[part] ?? '');
      return Object.entries(prints).some(
        ([key, print]) => key.endsWith(` ${part}`) && print === now,
      );
    },
    draft: DEMO_DRAFT,
  };
}

/** For a demo from before 1.2: by what those demos always added. */
const byOldDemo: Ours = {
  books: book => {
    const old = oldDemoBook(book);
    return (old?.pages ?? []).map(totalPages => ({
      title: book.title,
      author: book.author,
      totalPages,
      status: old!.status,
      rating: old!.rating ?? null,
      review: old!.review ?? null,
      reason: old!.reason ?? null,
      stoppedPage:
        old!.status === 'dnf'
          ? Math.max(0, ...(old!.sessions ?? []).map(([, end]) => end))
          : null,
      pageSet: old!.pageSet ?? null,
    }));
  },
  session: isOldDemoSession,
  word: isOldDemoWord,
  quote: isOldDemoQuote,
  page: () => false,
  copyPart: (copy, part) =>
    copy.cameFrom === OLD_DEMO_CAME_FROM &&
    (part === 'cameFrom' ||
      (part === 'condition' && copy.condition === 'read')),
  draft: OLD_DEMO_DRAFT,
};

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
  for (const old of OLD_DEMO_MARKS) {
    const at = Number((await kvGet(db, old)) ?? NaN);
    if (Number.isFinite(at)) runs.push(at);
  }
  const during = (at: number) =>
    runs.some(run => at >= run && at <= run + OLD_DEMO_RUN_MS);
  const rooms = await db.execute('SELECT id, name, joined_at FROM rooms');
  await useLists.getState().refresh();
  const books = useLibrary
    .getState()
    .books.filter(b => !b.pick && oldDemoBook(b) && during(b.addedAt));
  const list = useLists
    .getState()
    .lists.find(l => l.name === DEMO_LIST && during(l.createdAt));
  return {
    circles: rooms.rows
      .filter(
        r =>
          OLD_DEMO_CIRCLES.includes(String(r.name)) &&
          during(Number(r.joined_at)),
      )
      .map(r => String(r.id)),
    books: books.map(b => b.id),
    list: list
      ? {
          id: list.id,
          books: books
            .filter(b => OLD_DEMO_LIST_BOOKS.includes(b.title))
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
    const ours = made.left ? byRecord(made) : byOldDemo;
    const step = counter(made.circles.length + made.books.length + 3);
    await services().notifier?.replaceScheduled('demo:', []);
    // While its circles are still linked: a book of one that stays is the circle's.
    const { links } = useLibrary.getState();
    const kept = new Set<string>();
    for (const circle of made.circles) {
      if (await othersIn(circle)) {
        kept.add(circle);
        await dropWrensSuggestion(circle).catch(error =>
          console.warn('[demo]', error),
        );
      } else await removeCircleForGood(circle);
      step();
    }
    const circleBooks = new Set(
      links.filter(l => kept.has(l.circleId)).map(l => l.bookId),
    );
    await removeDemoList(made);
    step();
    for (const id of made.books) {
      if (!circleBooks.has(id)) await removeDemoBook(id, made, ours);
      step();
    }
    await removeDemoPeople();
    step();
    // One changed since is the reader's.
    const set = made.goals ?? (made.goal ? { books: DEMO_GOALS.books } : {});
    const goals = { ...useLibrary.getState().goals };
    const going = GOAL_KINDS.filter(
      kind => set[kind] !== undefined && goals[kind] === set[kind],
    );
    for (const kind of going) goals[kind] = null;
    if (going.length > 0) await useLibrary.getState().setGoals(goals);
    const db = await services().db;
    const report = await kvGet(db, KV_CRASH_REPORT);
    if (report !== null && isDemoCrash(report))
      await kvDelete(db, KV_CRASH_REPORT);
    for (const old of OLD_DEMO_MARKS) await kvDelete(db, old);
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

async function removeDemoBook(
  id: string,
  made: DemoMade,
  ours: Ours,
): Promise<void> {
  const db = await services().db;
  const state = useLibrary.getState();
  const book = state.books.find(b => b.id === id);
  if (!book) return;
  const sessions = state.sessions.filter(s => s.bookId === id);
  const words = (await listWords(db)).filter(w => w.bookId === id);
  const quotes = (await listQuotes(db)).filter(q => q.bookId === id);
  const pages = await pagesOfBook(db, id);
  const reads = state.reads.filter(r => r.bookId === id);
  const copy = await getCopy(db, id);

  // The session the demo left waiting goes; one of the reader's own means the book is in use.
  const draft = parseDraft(await kvGet(db, KV_LOG_DRAFT));
  const { timer } = useLog.getState();
  const timed = timer?.bookId === id;
  const waits = draft?.bookId === id || timed;
  const demoWaits =
    draft?.bookId === id &&
    (!timed ||
      (timer.runningSince === null &&
        timer.accumulatedMs === ours.draft.minutes * 60_000)) &&
    draft.thought === ours.draft.thought &&
    draft.minutes === ours.draft.minutes &&
    draft.quote === '';
  if (demoWaits) {
    if (useLogPage.getState().open?.bookId === id)
      useLogPage.getState().close();
    await useLogDraft.getState().clear();
    if (timed) useLog.getState().stopTimer();
  }

  /** Each answer as the demo left it, whichever of its two copies of the book this is. */
  const left = ours.books(book);
  const now = leftOf(book);
  const same = (part: keyof BookLeft) =>
    left.some(l => sameText(l[part], now[part]));
  const answered = (Object.keys(now) as (keyof BookLeft)[]).some(
    part =>
      !same(part) &&
      !(part === 'stoppedPage' || (part === 'pageSet' && now.pageSet === null)),
  );
  const ownCopy =
    copy !== null &&
    COPY_PARTS.some(
      part =>
        copy[part] !== null &&
        !(part === 'front' && copy.frontSource === 'guess') &&
        !ours.copyPart(copy, part),
    );
  // The demo joined one edition itself, and its two copies may be merged.
  const joinedByReader = (book.joined ?? []).some(
    ({ isbn, pages: long }) =>
      isbn !== DEMO_JOINED.isbn &&
      !(isbn === null && long === DEMO_DOUBLE_PAGES) &&
      !(isbn === DEMO_SHOWCASE.isbn && long === DEMO_SHOWCASE.totalPages) &&
      !(isbn === null && long === DEMO_SHOWCASE.totalPages),
  );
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
  // Anything in doubt counts as the reader's, and the book stays.
  const used =
    left.length === 0 ||
    answered ||
    joinedByReader ||
    reads.length > 0 ||
    sessions.some(s => !ours.session(book, s)) ||
    words.some(w => !ours.word(w)) ||
    quotes.some(q => !ours.quote(q)) ||
    pages.some(p => !ours.page(p)) ||
    ownCopy ||
    onOwnList ||
    state.links.some(l => l.bookId === id) ||
    (waits && !demoWaits) ||
    real.length > 0 ||
    bought.length > 0;
  if (!used) {
    // The library is loaded again once, after the last of them.
    await deleteBook(db, id);
    return;
  }

  for (const s of sessions)
    if (ours.session(book, s)) await deleteSessionRow(db, s.id);
  for (const w of words) if (ours.word(w)) await deleteWord(db, w.id);
  for (const q of quotes) if (ours.quote(q)) await deleteQuote(db, q.id);
  for (const p of pages) if (ours.page(p)) await deletePage(db, p.id);
  if (copy && COPY_PARTS.some(part => ours.copyPart(copy, part))) {
    const kept = { ...copy, updatedAt: Date.now() };
    for (const part of COPY_PARTS)
      if (copy[part] !== null && ours.copyPart(copy, part)) kept[part] = null;
    if (kept.front === null) kept.frontSource = 'guess';
    await putCopy(db, kept);
    // A book that stays is still owned: its copy takes the cover it wears.
    await noteCopyFront(db, id);
  }
  // The made-up finish, when the reader has since started the book again.
  for (const read of reads)
    if (
      left.some(
        l =>
          l.review !== null &&
          sameText(l.review, read.review) &&
          l.rating === read.rating,
      )
    )
      await deleteRead(db, id, read.finishedAt);
  await updateBook(db, {
    ...book,
    rating: same('rating') ? null : book.rating,
    review: same('review') ? null : book.review,
    dnfReason: same('reason') ? null : book.dnfReason,
    stoppedPage: same('stoppedPage') ? null : book.stoppedPage,
  });
  if (now.pageSet !== null && same('pageSet')) await clearPageSet(db, id);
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
  await db.execute("DELETE FROM loan_files WHERE loan_id GLOB 'demo-loan-*'");
}

async function refreshAll(): Promise<void> {
  await useLibrary.getState().refresh();
  await useLists.getState().refresh();
  await useWords.getState().load();
  await useQuotes.getState().load();
  useBookPages.setState({ pages: {} });
  await useLoans.getState().load();
  await useDirect.getState().refresh();
  await useFriends.getState().load();
  await usePeople.getState().refresh();
  await useCircles.getState().refresh();
  await useEvents.getState().refresh();
  await useNoticeState.getState().load();
}
