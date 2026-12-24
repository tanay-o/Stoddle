// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Loan } from './loans';
import { DEFAULT_NOTIFICATIONS } from './notificationPrefs';
import { messagePost } from './notify';
import type { NotifyTarget, Post } from './notify';
import type { Scheduled } from './reminders';
import type { FriendState } from './friends';
import type { BookStatus, FinishAnswers, LibraryBook } from './library';
import { NO_NOTES } from './sessionNotes';
import type { SessionNotes } from './sessionNotes';
import type { CircleInput } from './validate';
import { addDays, localDate, localTime } from './week';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** A past reading session to log, already back-dated. */
export interface DemoSession {
  startPage: number;
  endPage: number;
  minutes: number;
  endedAt: number;
}

export interface DemoMeetup {
  title: string;
  place: string;
  startsAt: number;
  endsAt: number;
}

/** A further book a demo circle reads, as an admin adds it. */
export interface DemoCircleBook {
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  startDate: string;
  targetFinish: string;
}

export interface DemoCircle {
  input: CircleInput;
  /** The ISBN its own book is given once made, so its cover and details can be found. */
  isbn: string;
  sessions: DemoSession[];
  meetup?: DemoMeetup;
  /** More books the circle reads, after the one it was made with. */
  more?: DemoCircleBook[];
}

/** A book in the demo library: on its pile, with its reading, notes, rating or reason. */
export interface DemoBook {
  title: string;
  author: string;
  isbn: string;
  totalPages: number;
  status: BookStatus;
  sessions: (DemoSession & { notes?: SessionNotes })[];
  /** A finished book's rating and review. */
  finish?: FinishAnswers;
  /** Why a book was put down. */
  stopped?: string;
}

/** The demo's yearly goal, in books. */
export const DEMO_GOAL = 24;

/** Pages read and minutes taken, oldest first; each one ends on its own evening. */
type Reads = [pages: number, minutes: number][];

function backdate(reads: Reads, now: number): DemoSession[] {
  let page = 0;
  return reads.map(([pages, minutes], index) => {
    const daysAgo = reads.length - 1 - index;
    const session = {
      startPage: page,
      endPage: page + pages,
      minutes,
      endedAt: now - daysAgo * DAY_MS - HOUR_MS,
    };
    page += pages;
    return session;
  });
}

/**
 * Demo circles for showing the app on one phone: the user's own Dune circle
 * with a week of reading and a meetup, and two more circles to fill Home.
 * Every log is the phone owner's own, since other members can't be faked.
 */
export function demoCircles(now: number, timeZone: string): DemoCircle[] {
  const today = localDate(now, timeZone);
  const nextMeetup = Math.ceil((now + 4 * DAY_MS) / HOUR_MS) * HOUR_MS;
  return [
    {
      input: {
        name: 'Arrakis Readers',
        background: 8,
        title: 'Dune',
        author: 'Frank Herbert',
        totalPages: 896,
        startDate: addDays(today, -8),
        targetFinish: addDays(today, 40),
      },
      isbn: '9780441172719',
      more: [
        {
          title: 'Dune Messiah',
          author: 'Frank Herbert',
          isbn: '9780441172696',
          totalPages: 336,
          startDate: addDays(today, 41),
          targetFinish: addDays(today, 70),
        },
        {
          title: 'Children of Dune',
          author: 'Frank Herbert',
          isbn: '9780441104024',
          totalPages: 444,
          startDate: addDays(today, 71),
          targetFinish: addDays(today, 110),
        },
      ],
      sessions: backdate(
        [
          [22, 35],
          [31, 45],
          [18, 25],
          [40, 60],
          [27, 40],
          [35, 50],
          [24, 30],
        ],
        now,
      ),
      meetup: {
        title: 'Book One: Dune',
        place: 'The café by the library',
        startsAt: nextMeetup,
        endsAt: nextMeetup + 90 * 60 * 1000,
      },
    },
    {
      input: {
        name: 'Sunday Classics',
        background: 7,
        title: 'Pride and Prejudice',
        author: 'Jane Austen',
        totalPages: 432,
        startDate: addDays(today, -20),
        targetFinish: addDays(today, 10),
        binding: 'oxblood',
      },
      isbn: '9780141439518',
      sessions: backdate(
        [
          [30, 40],
          [25, 35],
        ],
        now - 2 * DAY_MS,
      ),
    },
    {
      input: {
        name: 'Night Owls',
        title: 'The Left Hand of Darkness',
        author: 'Ursula K. Le Guin',
        totalPages: 304,
        startDate: addDays(today, 3),
        targetFinish: addDays(today, 33),
        binding: 'marbledTeal',
      },
      isbn: '9780441478125',
      sessions: [],
    },
    {
      // A circle for chat and meetups only, with a painting (0.11.0).
      input: {
        name: 'Thursday Chats',
        noBook: true,
        background: 6,
        title: '',
        author: '',
        totalPages: 0,
        startDate: '',
        targetFinish: '',
      },
      isbn: '',
      sessions: [],
    },
  ];
}

/** The demo circle made from a book already on the shelf (1.1): `demoLibrary`'s own copy. */
export function demoShelfCircle(now: number, timeZone: string): CircleInput {
  const today = localDate(now, timeZone);
  return {
    name: 'Hail Mary Crew',
    // Its book has the session waiting on the dial, so a launch opens Shelf on it.
    background: 2,
    title: 'Project Hail Mary',
    author: 'Andy Weir',
    isbn: '9780593135204',
    totalPages: 476,
    startDate: addDays(today, -4),
    targetFinish: addDays(today, 24),
  };
}

const notes = (over: Partial<SessionNotes>): SessionNotes => ({
  chapter: null,
  feeling: null,
  note: null,
  quote: null,
  quotePage: null,
  ...over,
});

/**
 * The notes on Project Hail Mary's sessions, oldest first: a quote and a thought on each, so
 * both lists are longer than they first show.
 */
export function demoBookNotes(): SessionNotes[] {
  return [
    notes({
      chapter: 'Chapter 1',
      feeling: 'gripped',
      note: 'Waking up with no memory is such a good hook.',
      quote: "What's two plus two?",
      quotePage: 1,
    }),
    notes({
      feeling: 'enjoying',
      note: 'The classroom flashbacks explain just enough.',
      quote: 'Good good good.',
      quotePage: 62,
    }),
    notes({
      chapter: 'Chapter 6',
      feeling: 'calm',
      note: 'I like how each experiment answers one thing.',
      quote: 'You are leaky space blob.',
      quotePage: 118,
    }),
    notes({
      chapter: 'Chapter 9',
      feeling: 'enjoying',
      note: 'Rocky changes the whole book.',
      quote: 'Fist my bump.',
      quotePage: 150,
    }),
  ];
}

/** Words kept from Project Hail Mary. */
export function demoWords(): {
  word: string;
  meaning: string;
  page: number;
}[] {
  return [
    { word: 'astrophage', meaning: 'the microbe eating the Sun', page: 24 },
    { word: 'albedo', meaning: 'how much light a surface reflects', page: 51 },
    { word: 'xenonite', meaning: "Rocky's building material", page: 97 },
    { word: 'parsec', meaning: 'about 3.26 light years', page: 120 },
    { word: 'spectrometer', meaning: 'splits light to read it', page: 142 },
  ];
}

/** The demo book whose page count isn't known, so Edit book can scan its last page (1.1). */
export const DEMO_NO_PAGES = 'Frankenstein';

/**
 * Quotes kept from scanned pages of Pride and Prejudice (1.1): one from a page with no number, and
 * one over two paragraphs (1.2).
 */
export function demoScannedQuotes(): { text: string; page: number | null }[] {
  return [
    { text: 'Mr. Bennet replied that he had not.', page: 3 },
    {
      text: 'You have no compassion for my poor nerves.',
      page: null,
    },
    {
      text: '“Is he married or single?”\n“Oh, single, my dear, to be sure! A single man of large fortune; four or five thousand a year.”',
      page: 4,
    },
  ];
}

/** Where the demo's copy of Pride and Prejudice came from, and how worn it is (1.2, F27). */
export const DEMO_COPY = {
  title: 'Pride and Prejudice',
  cameFrom:
    'Second-hand, the market by the station. Someone wrote “read this twice” inside.',
  condition: 'read',
} as const;

/** The owned demo book that wears another cover, so the round copy button shows (1.2). */
export const DEMO_OTHER_COVER = 'Project Hail Mary';

/**
 * Demo books of your own, outside any circle, one or more on every pile: one you're reading with
 * notes on its sessions, two finished with a rating and a review, one put down with why, and one
 * waiting. Every one has a real ISBN, so its cover, details and editions can be looked up.
 */
export function demoLibrary(now: number): DemoBook[] {
  const read = (reads: Reads, endedAgo: number) =>
    backdate(reads, now - endedAgo * DAY_MS);
  const hailMary: DemoBook['sessions'] = read(
    [
      [34, 45],
      [41, 50],
      [28, 35],
      [52, 70],
    ],
    0,
  );
  demoBookNotes().forEach((given, i) => {
    hailMary[i]!.notes = given;
  });
  return [
    {
      title: 'Project Hail Mary',
      author: 'Andy Weir',
      isbn: '9780593135204',
      totalPages: 476,
      status: 'reading',
      sessions: hailMary,
    },
    {
      title: 'The Hobbit',
      author: 'J. R. R. Tolkien',
      isbn: '9780547928227',
      totalPages: 300,
      status: 'finished',
      sessions: read(
        [
          [60, 80],
          [75, 95],
          [90, 110],
          [75, 90],
        ],
        30,
      ),
      finish: {
        rating: 4.5,
        review: 'Cosy and brave. The riddles in the dark are the best part.',
      },
    },
    {
      title: 'Circe',
      author: 'Madeline Miller',
      isbn: '9780316556347',
      totalPages: 393,
      status: 'finished',
      sessions: read(
        [
          [80, 100],
          [95, 110],
          [110, 120],
          [108, 115],
        ],
        12,
      ),
      finish: { rating: 5, review: 'Read it in a week. Gorgeous.' },
    },
    {
      title: 'Ulysses',
      author: 'James Joyce',
      isbn: '9780679722762',
      totalPages: 783,
      status: 'dnf',
      sessions: read(
        [
          [40, 70],
          [35, 65],
        ],
        45,
      ),
      stopped: 'Lost the thread. Maybe with a guide next year.',
    },
    {
      title: 'Piranesi',
      author: 'Susanna Clarke',
      isbn: '9781635575637',
      totalPages: 272,
      status: 'want',
      sessions: [],
    },
    {
      title: DEMO_NO_PAGES,
      author: 'Mary Shelley',
      isbn: '9780141439471',
      // Taken off again by the store, once the book has been looked up.
      totalPages: 273,
      status: 'want',
      sessions: [],
    },
  ];
}

/** Someone the demo has crossed paths with: a circle mate, someone who messaged, or a phone nearby. */
/**
 * Weeks of timed reading (1.1), so Reading stats and a book's story have every part to show: short,
 * medium and long sittings, mornings and late evenings, two sessions minutes apart, one that ran
 * past midnight, a quiet week, feelings, quotes, and a finish near enough to draw.
 */
export function demoStatsBook(
  now: number,
  timeZone: string,
): Omit<DemoBook, 'status' | 'finish' | 'stopped'> {
  const today = localDate(now, timeZone);
  type Sat = [
    daysAgo: number,
    endedAt: string,
    pages: number,
    minutes: number,
    notes?: SessionNotes,
  ];
  const sat: Sat[] = [
    [
      40,
      '21:30',
      22,
      35,
      notes({
        feeling: 'enjoying',
        quote: 'There was no possibility of taking a walk that day.',
        quotePage: 9,
      }),
    ],
    [38, '22:10', 18, 30],
    [36, '08:20', 12, 15],
    [33, '22:00', 30, 52, notes({ feeling: 'calm' })],
    [31, '00:20', 26, 45, notes({ feeling: 'gripped' })],
    [20, '21:40', 20, 34],
    [19, '08:15', 13, 16, notes({ feeling: 'slow' })],
    [17, '22:05', 34, 60],
    [15, '21:20', 14, 18],
    [15, '21:50', 16, 25, notes({ feeling: 'enjoying' })],
    [12, '21:30', 18, 30],
    [10, '08:25', 11, 14],
    [
      8,
      '22:30',
      40,
      75,
      notes({ feeling: 'gripped', note: "Couldn't put it down." }),
    ],
    [
      5,
      '21:45',
      21,
      36,
      notes({
        quote: 'I am no bird; and no net ensnares me.',
        quotePage: 293,
      }),
    ],
    [3, '20:50', 36, 62],
    [1, '22:15', 23, 38, notes({ feeling: 'enjoying' })],
  ];
  let page = 0;
  return {
    title: 'Jane Eyre',
    author: 'Charlotte Brontë',
    isbn: '9780141441146',
    totalPages: 578,
    sessions: sat.map(([daysAgo, endedAt, pages, minutes, given]) => {
      const [hour = 0, minute = 0] = endedAt.split(':').map(Number);
      const startPage = page;
      page += pages;
      return {
        startPage,
        endPage: page,
        minutes,
        endedAt: localTime(
          addDays(today, -daysAgo),
          hour * 60 + minute,
          timeZone,
        ),
        ...(given && { notes: given }),
      };
    }),
  };
}

export interface DemoPerson {
  /** Made up, and never shaped like a real `off1…` address. */
  address: string;
  name: string | null;
  kind: 'member' | 'messaged' | 'nearby';
  at: number;
}

/**
 * People for the demo's People tab, met over the last four weeks. Members are named as readers of
 * the demo circles, but other members can't be faked into a circle, so they are people known by
 * name; two strangers nearby have no name.
 */
export function demoPeople(now: number): DemoPerson[] {
  const ago = (days: number, hours = 0) =>
    now - days * DAY_MS - hours * HOUR_MS;
  return [
    { address: 'demo1chani', name: 'Chani', kind: 'member', at: ago(26) },
    {
      address: 'demo1stilgar',
      name: 'Stilgar',
      kind: 'member',
      at: ago(19, 3),
    },
    { address: 'demo1elinor', name: 'Elinor', kind: 'member', at: ago(12, 5) },
    { address: 'demo1marlow', name: 'Marlow', kind: 'messaged', at: ago(9, 2) },
    { address: 'demo1irulan', name: 'Irulan', kind: 'messaged', at: ago(3, 7) },
    { address: 'demo1wren', name: 'Wren', kind: 'messaged', at: ago(0, 4) },
    { address: 'demo1nearby7k2q', name: null, kind: 'nearby', at: ago(15, 1) },
    { address: 'demo1nearby3m9x', name: null, kind: 'nearby', at: ago(6, 6) },
    { address: 'demo1tessa', name: 'Tessa', kind: 'nearby', at: ago(1, 9) },
  ];
}

/** One direct message in the demo. `quoteOf` is the index of the quoted one in the same peer's list. */
export interface DemoDirect {
  peer: string;
  fromMe: boolean;
  text: string;
  at: number;
  status: 'delivered' | 'failed';
  spoiler?: boolean;
  quoteOf?: number;
}

/** One message in a demo circle's chat: `book` 'main' for its book's chat, null for the circle's own. */
export interface DemoCircleChat {
  circle: string;
  book: 'main' | null;
  sender: string;
  text: string;
  at: number;
  page: number;
  /** The index of the message it replies to, in the same circle and chat. */
  replyTo?: number;
}

export interface DemoFriend {
  address: string;
  state: FriendState;
  days: number;
  since: number;
}

export interface DemoMessaging {
  directs: DemoDirect[];
  /** Peer → how many of their newest messages stay unread. */
  unreadFrom: Record<string, number>;
  circleChats: DemoCircleChat[];
  /** Circle name → how many of its newest messages stay unread. */
  circleUnread: Record<string, number>;
  friends: DemoFriend[];
  blocked: string[];
  /** Address → when their phone was last nearby. */
  nearAgo: Record<string, number>;
}

/** An unread message older than every read conversation (1.0.0). */
export function demoOldUnread(now: number) {
  return {
    peer: 'demo1elinor',
    text: 'Did my last note reach you?',
    at: now - 6 * DAY_MS,
  };
}

/**
 * Everything Messages can show (1.0.0): conversations with an unread count, a spoiler, a quote and
 * a message that failed; circle chats with a message past your page and a reply; every friend
 * state; a blocked phone; phones seen nearby lately; and a circle with no messages (Night Owls).
 */
export function demoMessaging(now: number): DemoMessaging {
  const ago = (days: number, hours = 0, minutes = 0) =>
    now - days * DAY_MS - hours * HOUR_MS - minutes * 60_000;
  const wren = 'demo1wren';
  const marlow = 'demo1marlow';
  const direct = (
    peer: string,
    fromMe: boolean,
    text: string,
    at: number,
    more: Partial<DemoDirect> = {},
  ): DemoDirect => ({ peer, fromMe, text, at, status: 'delivered', ...more });
  return {
    directs: [
      direct(wren, false, 'Did you start Middlemarch yet?', ago(2, 5)),
      direct(wren, true, 'Two chapters in. Dorothea is a lot.', ago(2, 4)),
      direct(
        wren,
        false,
        'Wait until you meet Casaubon properly.',
        ago(2, 4, 50),
      ),
      direct(wren, true, 'Is it worth sticking with?', ago(1, 9)),
      direct(
        wren,
        false,
        'Completely. Book two is where it opens up.',
        ago(1, 8),
      ),
      direct(wren, true, "Then I'm in.", ago(1, 7), { quoteOf: 4 }),
      direct(
        wren,
        false,
        'Casaubon dies before the end of book five.',
        ago(0, 5),
        {
          spoiler: true,
        },
      ),
      direct(wren, false, 'Coffee on Saturday to talk it through?', ago(0, 4)),
      direct(marlow, false, 'Have you got my copy of Dune Messiah?', ago(4, 3)),
      direct(marlow, true, "Yes, I'll bring it Thursday.", ago(4, 2)),
      direct(marlow, true, 'Actually, can we make it Friday?', ago(3, 6), {
        status: 'failed',
      }),
      direct(marlow, true, 'Friday works better for me.', ago(3, 1)),
      direct('demo1irulan', false, 'Loved your review of Piranesi.', ago(3)),
    ],
    unreadFrom: { [wren]: 2 },
    circleChats: [
      {
        circle: 'Arrakis Readers',
        book: 'main',
        sender: 'demo1chani',
        text: 'The dinner scene is so tense.',
        at: ago(1, 6),
        page: 150,
      },
      {
        circle: 'Arrakis Readers',
        book: 'main',
        sender: 'demo1stilgar',
        text: 'Every glance is a move.',
        at: ago(1, 5),
        page: 160,
        replyTo: 0,
      },
      {
        circle: 'Arrakis Readers',
        book: 'main',
        sender: 'demo1chani',
        text: 'Jessica knew all along.',
        at: ago(1, 2),
        page: 180,
      },
      {
        circle: 'Arrakis Readers',
        book: 'main',
        sender: 'demo1stilgar',
        text: 'The ending in the desert floored me.',
        at: ago(0, 9),
        page: 600,
      },
      {
        circle: 'Arrakis Readers',
        book: 'main',
        sender: 'demo1chani',
        text: 'No spoilers, Stilgar!',
        at: ago(0, 8),
        page: 190,
      },
      {
        circle: 'Arrakis Readers',
        book: null,
        sender: 'demo1chani',
        text: 'Is the meetup still at the café?',
        at: ago(0, 7),
        page: 0,
      },
      {
        circle: 'Arrakis Readers',
        book: null,
        sender: 'demo1stilgar',
        text: 'Yes, same table by the window.',
        at: ago(0, 6),
        page: 0,
      },
      {
        circle: 'Arrakis Readers',
        book: null,
        sender: 'demo1chani',
        text: "I'll bring the maps.",
        at: ago(0, 3),
        page: 0,
      },
      {
        circle: 'Sunday Classics',
        book: 'main',
        sender: 'demo1elinor',
        text: 'Chapter one reads like a letter.',
        at: ago(5, 4),
        page: 12,
      },
      {
        circle: 'Sunday Classics',
        book: 'main',
        sender: 'demo1elinor',
        text: 'Mrs Bennet is a delight.',
        at: ago(5, 2),
        page: 20,
      },
      {
        circle: 'Sunday Classics',
        book: null,
        sender: 'demo1elinor',
        text: 'See you Sunday.',
        at: ago(4),
        page: 0,
      },
      {
        circle: 'Thursday Chats',
        book: null,
        sender: 'demo1elinor',
        text: 'What is everyone reading this week?',
        at: ago(2, 3),
        page: 0,
      },
      {
        circle: 'Thursday Chats',
        book: null,
        sender: 'demo1marlow',
        text: 'Still on Dune Messiah.',
        at: ago(0, 2),
        page: 0,
      },
    ],
    circleUnread: { 'Arrakis Readers': 3, 'Thursday Chats': 1 },
    friends: [
      { address: wren, state: 'active', days: 30, since: ago(6) },
      { address: marlow, state: 'active', days: 182, since: ago(20) },
      { address: 'demo1stilgar', state: 'active', days: 30, since: ago(40) },
      { address: 'demo1tessa', state: 'pending_in', days: 30, since: ago(1) },
      { address: 'demo1elinor', state: 'pending_out', days: 30, since: ago(2) },
    ],
    blocked: ['demo1nearby3m9x'],
    nearAgo: { demo1tessa: ago(1), demo1nearby7k2q: ago(2) },
  };
}

const DEMO_NOTIFY_EVERY_MS = 5_000;

/**
 * One of every kind of notification, a few seconds apart, in the words the app itself would use.
 * Their ids start `demo:`, so the app's own scheduling leaves them alone.
 */
export function demoNotifications(
  now: number,
  circle: { id: string; name: string } | null,
  meetup: NotifyTarget | null,
): Scheduled[] {
  const message = (kind: 'direct' | 'circle', text: string, page = 0): Post =>
    messagePost({
      kind,
      messageId: 'demo',
      conversationId: kind === 'circle' && circle ? circle.id : 'demo1wren',
      senderName: kind === 'circle' ? 'Chani' : 'Wren',
      circleName: kind === 'circle' ? circle?.name ?? 'Arrakis Readers' : null,
      text,
      spoiler: false,
      page,
      readerPage: 0,
      prefs: DEFAULT_NOTIFICATIONS,
      active: false,
      viewing: false,
    })!;
  const request = (
    title: string,
    body: string,
    target: NotifyTarget,
  ): Post => ({
    id: '',
    channel: 'requests',
    title,
    body,
    threadId: 'requests',
    target,
  });
  const posts: [string, Post][] = [
    ['direct', message('direct', 'Did you start Middlemarch yet?')],
    ['circle', message('circle', 'The sandworms are my favourite part.')],
    ['spoiler', message('circle', 'I did not see that ending coming.', 400)],
    [
      'friend',
      request('Tessa', 'Would like to be friends', {
        type: 'person',
        address: 'demo1tessa',
      }),
    ],
    [
      'invite',
      request('Poetry Club', 'Marlow invited you', {
        type: 'invite',
        from: 'demo1marlow',
        name: 'Marlow',
        circleName: 'Poetry Club',
      }),
    ],
    [
      'meetup',
      {
        id: '',
        channel: 'meetups',
        title: 'Dune, part two',
        body: 'In 1 hour · Library · Arrakis Readers',
        threadId: 'meetups',
        target: meetup ?? { type: 'log' },
      },
    ],
    [
      'reading',
      {
        id: '',
        channel: 'reminder',
        title: 'A quiet moment to read',
        body: 'Pick up where you left off.',
        threadId: 'reading',
        target: { type: 'log' },
      },
    ],
  ];
  return posts.map(([id, post], i) => ({
    ...post,
    id: `demo:${id}`,
    at: now + (i + 1) * DEMO_NOTIFY_EVERY_MS,
  }));
}

// Lending (2026-12-02)

const LOAN_DAY = 86_400_000;

/** The book the demo borrows from Stilgar, added to the shelf at Reading. */
export const DEMO_BORROWED = {
  title: 'The Remains of the Day',
  author: 'Kazuo Ishiguro',
  isbn: '9780679731726',
  totalPages: 245,
};

/**
 * One loan in every state, on both sides: Circe lent to Wren (with her progress and a Return by),
 * Piranesi offered to Marlow, The Hobbit being given back by Marlow with his rating and a quote,
 * Ulysses back from Stilgar, an offer from Wren waiting, and a book borrowed from Stilgar.
 * `ids` maps the demo's titles (and `borrowed`) to the phone's book ids. Demo addresses never send.
 */
export function demoLoans(now: number, ids: Record<string, string>): Loan[] {
  const ago = (days: number) => now - days * LOAN_DAY;
  const peer = (address: string, name: string) => ({
    address,
    name,
    emoji: '',
    colour: '',
  });
  const edition = (
    title: string,
    author: string,
    isbn: string,
    totalPages: number,
  ) => ({
    isbn,
    title,
    author,
    totalPages,
    published: null,
    publisher: null,
    coverId: null,
  });
  const base = {
    profileId: '',
    returnBy: null,
    progress: null,
    progressAt: null,
    extras: null,
    coverFileId: null,
    restored: false,
    closedAt: null,
  };
  const loans: Loan[] = [
    {
      ...base,
      id: 'demo-loan-circe',
      bookId: ids.Circe ?? '',
      role: 'lender',
      peer: peer('demo1wren', 'Wren'),
      edition: edition('Circe', 'Madeline Miller', '9780316556347', 393),
      state: 'active',
      returnBy: now + 40 * LOAN_DAY,
      progress: {
        page: 120,
        totalPages: 393,
        status: 'reading',
        lastReadAt: ago(2),
      },
      progressAt: ago(2),
      createdAt: ago(20),
    },
    {
      ...base,
      id: 'demo-loan-piranesi',
      bookId: ids.Piranesi ?? '',
      role: 'lender',
      peer: peer('demo1marlow', 'Marlow'),
      edition: edition('Piranesi', 'Susanna Clarke', '9781635575637', 272),
      state: 'offered',
      createdAt: ago(1),
    },
    {
      ...base,
      id: 'demo-loan-hobbit',
      bookId: ids['The Hobbit'] ?? '',
      role: 'lender',
      peer: peer('demo1marlow', 'Marlow'),
      edition: edition('The Hobbit', 'J. R. R. Tolkien', '9780547928227', 300),
      state: 'giving_back',
      progress: {
        page: 300,
        totalPages: 300,
        status: 'finished',
        lastReadAt: ago(3),
      },
      progressAt: ago(3),
      extras: {
        rating: 5,
        quotes: [
          { text: 'In a hole in the ground there lived a hobbit.', page: 1 },
        ],
      },
      createdAt: ago(60),
    },
    {
      ...base,
      id: 'demo-loan-ulysses',
      bookId: ids.Ulysses ?? '',
      role: 'lender',
      peer: peer('demo1stilgar', 'Stilgar'),
      edition: edition('Ulysses', 'James Joyce', '9780679722762', 783),
      state: 'returned',
      // What is inside the copy when it opens (1.2, F27).
      extras: {
        rating: 4,
        review: 'Took me all winter. Worth it.',
        quotes: [{ text: 'Yes I said yes I will Yes.', page: 783 }],
        words: [
          {
            word: 'metempsychosis',
            meaning: 'a soul moving on into another body',
            page: 64,
          },
        ],
        notes: ['Read it with a map of Dublin open beside you.'],
      },
      createdAt: ago(150),
      closedAt: ago(90),
    },
    {
      ...base,
      id: 'demo-loan-offer',
      bookId: '',
      role: 'borrower',
      peer: peer('demo1wren', 'Wren'),
      edition: edition(
        'Klara and the Sun',
        'Kazuo Ishiguro',
        '9780593318171',
        303,
      ),
      state: 'offered',
      returnBy: now + 90 * LOAN_DAY,
      createdAt: ago(0),
    },
    {
      ...base,
      id: 'demo-loan-borrowed',
      bookId: ids.borrowed ?? '',
      role: 'borrower',
      peer: peer('demo1stilgar', 'Stilgar'),
      edition: edition(
        DEMO_BORROWED.title,
        DEMO_BORROWED.author,
        DEMO_BORROWED.isbn,
        DEMO_BORROWED.totalPages,
      ),
      state: 'active',
      returnBy: now + 30 * LOAN_DAY,
      createdAt: ago(10),
    },
  ];
  return loans;
}

// Removing the demo (1.1, 2026-12-19)

/** Where the demo moves Pride and Prejudice's page back to, and the session it logs after. */
export const DEMO_PAGE_BACK = {
  title: 'Pride and Prejudice',
  from: 55,
  page: 30,
  session: { startPage: 30, endPage: 42, minutes: 18 },
};

/** The second copy of The Left Hand of Darkness, typed in with another page count. */
export const DEMO_DOUBLE = {
  title: 'The Left Hand of Darkness',
  totalPages: 320,
  session: {
    startPage: 0,
    endPage: 24,
    minutes: 35,
    notes: { ...NO_NOTES, note: 'The ice, and the two of them on it.' },
  },
};

/** The thought typed in the demo's session waiting on the dial. */
export const DEMO_DRAFT_THOUGHT = 'Rocky is the best part so far.';
export const DEMO_DRAFT_MINUTES = 18;

/** The demo circles' names, the one made from a book on the shelf included. */
export function demoCircleNames(): string[] {
  return [
    ...demoCircles(0, 'UTC').map(c => c.input.name),
    demoShelfCircle(0, 'UTC').name,
  ];
}

type SessionPart = Pick<DemoSession, 'startPage' | 'endPage' | 'minutes'> & {
  notes?: SessionNotes;
};

/** A demo book as the demo leaves it: anything else about it is the reader's. */
export interface DemoOriginal {
  title: string;
  author: string;
  totalPages: number;
  /**
   * Another page count the demo leaves it with: its second copy's (merged, either may stay), or 0
   * for `DEMO_NO_PAGES`.
   */
  otherPages?: number;
  status: BookStatus;
  rating: number | null;
  review: string | null;
  reason: string | null;
  /** The page the demo set by hand, if it did. */
  pageSet?: number;
  sessions: SessionPart[];
}

/** Every library book the demo makes, as it leaves it. */
export function demoOriginals(): DemoOriginal[] {
  const plain = { rating: null, review: null, reason: null };
  return [
    ...demoCircles(0, 'UTC')
      .filter(c => !c.input.noBook)
      .map(({ input, sessions }): DemoOriginal => {
        const moved = input.title === DEMO_PAGE_BACK.title;
        const twice = input.title === DEMO_DOUBLE.title;
        return {
          ...plain,
          title: input.title,
          author: input.author,
          totalPages: input.totalPages,
          status: 'reading',
          ...(moved && { pageSet: DEMO_PAGE_BACK.page }),
          ...(twice && { otherPages: DEMO_DOUBLE.totalPages }),
          sessions: [
            ...sessions,
            ...(moved ? [DEMO_PAGE_BACK.session] : []),
            ...(twice ? [DEMO_DOUBLE.session] : []),
          ],
        };
      }),
    ...demoLibrary(0).map(
      (book): DemoOriginal => ({
        title: book.title,
        author: book.author,
        totalPages: book.totalPages,
        ...(book.title === DEMO_NO_PAGES && { otherPages: 0 }),
        status: book.status,
        rating: book.finish?.rating ?? null,
        review: book.finish?.review ?? null,
        reason: book.stopped ?? null,
        sessions: book.sessions,
      }),
    ),
    { ...plain, ...demoStatsBook(0, 'UTC'), status: 'reading' },
    {
      ...plain,
      title: DEMO_BORROWED.title,
      author: DEMO_BORROWED.author,
      totalPages: DEMO_BORROWED.totalPages,
      status: 'reading',
      sessions: [],
    },
  ];
}

export const demoOriginal = (
  book: Pick<LibraryBook, 'title' | 'author'>,
): DemoOriginal | undefined =>
  demoOriginals().find(o => o.title === book.title && o.author === book.author);

const sameNotes = (a: SessionNotes, b: SessionNotes) =>
  (Object.keys(NO_NOTES) as (keyof SessionNotes)[]).every(k => a[k] === b[k]);

/** Whether a session is one the demo logged, unchanged. An older demo logged some without notes. */
export function isDemoSession(
  original: DemoOriginal,
  session: SessionPart,
): boolean {
  const given = session.notes ?? NO_NOTES;
  return original.sessions.some(
    s =>
      s.startPage === session.startPage &&
      s.endPage === session.endPage &&
      s.minutes === session.minutes &&
      (sameNotes(given, NO_NOTES) || sameNotes(given, s.notes ?? NO_NOTES)),
  );
}

export const isDemoQuote = (quote: {
  text: string;
  page: number | null;
}): boolean =>
  demoScannedQuotes().some(q => q.text === quote.text && q.page === quote.page);

export const isDemoWord = (word: {
  word: string;
  meaning: string | null;
}): boolean =>
  demoWords().some(w => w.word === word.word && w.meaning === word.meaning);

/** What the reader may have done with a demo book, gathered by the store. */
export interface DemoBookUse {
  book: LibraryBook;
  sessions: SessionPart[];
  words: { word: string; meaning: string | null }[];
  /** Earlier reads kept: the demo makes none. */
  reads: number;
  /**
   * In a circle or on a list that isn't the demo's, with a quote of the reader's own kept, lent to a real
   * person, a cover bought with Bloom, or a reading session of the reader's own under way.
   */
  elsewhere: boolean;
}

/** Whether the reader made a demo book theirs, so it stays. Anything in doubt counts as theirs. */
export function demoBookUsed(use: DemoBookUse): boolean {
  const { book, sessions, words, reads, elsewhere } = use;
  const original = demoOriginal(book);
  if (!original || elsewhere || reads > 0) return true;
  return (
    (book.totalPages !== original.totalPages &&
      book.totalPages !== original.otherPages) ||
    book.status !== original.status ||
    book.rating !== original.rating ||
    book.review !== original.review ||
    book.dnfReason !== original.reason ||
    (book.pageSet !== undefined && book.pageSet !== original.pageSet) ||
    sessions.some(s => !isDemoSession(original, s)) ||
    words.some(w => !isDemoWord(w))
  );
}

/** A used demo book without the demo's own rating, review, reason and stopping page. */
export function withoutDemoAnswers(book: LibraryBook): LibraryBook {
  const original = demoOriginal(book);
  if (!original) return book;
  const stoppedAt = Math.max(0, ...original.sessions.map(s => s.endPage));
  return {
    ...book,
    rating: book.rating === original.rating ? null : book.rating,
    review: book.review === original.review ? null : book.review,
    dnfReason: book.dnfReason === original.reason ? null : book.dnfReason,
    stoppedPage:
      original.status === 'dnf' && book.stoppedPage === stoppedAt
        ? null
        : book.stoppedPage,
  };
}
